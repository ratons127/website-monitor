import type { Express } from "express";
import { createServer, type Server } from "http";
import crypto from "crypto";
import { storage } from "./storage";
import { hashPassword, comparePassword, generateToken, authMiddleware, type AuthRequest } from "./auth";
import { loginSchema, addDomainSchema, addRecipientSchema, createUserSchema, resetPasswordRequestSchema, resetPasswordSchema } from "@shared/schema";
import { z } from "zod";
import { seedDatabase } from "./seed";
import { startMonitor, sendDailyReport, sendWelcomeEmail, sendInviteEmail, sendPasswordResetEmail } from "./monitor";

const updateDomainSchema = z.object({
  url: z.string().url().optional(),
  name: z.string().min(1).optional(),
  group: z.string().nullable().optional(),
  enabled: z.boolean().optional(),
});

const updateRecipientSchema = z.object({
  email: z.string().email().optional(),
  name: z.string().min(1).optional(),
  receiveDailyReport: z.boolean().optional(),
  receiveInstantAlerts: z.boolean().optional(),
});

const updateUserSchema = z.object({
  name: z.string().min(1).optional(),
  email: z.string().email().optional(),
  role: z.enum(["admin", "user"]).optional(),
  password: z.string().min(6).optional(),
});

async function requireAdmin(req: AuthRequest): Promise<boolean> {
  const user = await storage.getUser(req.userId!);
  return user?.role === "admin";
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  await seedDatabase();
  startMonitor();

  app.post("/api/auth/login", async (req, res) => {
    try {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.errors[0].message });
      }

      const user = await storage.getUserByEmail(parsed.data.email);
      if (!user) {
        return res.status(401).json({ message: "Invalid credentials" });
      }

      const valid = await comparePassword(parsed.data.password, user.password);
      if (!valid) {
        return res.status(401).json({ message: "Invalid credentials" });
      }

      const token = generateToken(user.id);
      return res.json({ token, user: { id: user.id, email: user.email, name: user.name, role: user.role } });
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/auth/me", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const user = await storage.getUser(req.userId!);
      if (!user) return res.status(404).json({ message: "User not found" });
      return res.json({ id: user.id, email: user.email, name: user.name, role: user.role });
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/auth/forgot-password", async (req, res) => {
    try {
      const parsed = resetPasswordRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.errors[0].message });
      }

      const user = await storage.getUserByEmail(parsed.data.email);
      if (!user) {
        return res.json({ success: true, message: "If that email exists, a reset link has been sent" });
      }

      const token = crypto.randomBytes(32).toString("hex");
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
      await storage.createPasswordResetToken(user.id, token, expiresAt);

      await sendPasswordResetEmail(user.email, user.name, token);

      return res.json({ success: true, message: "If that email exists, a reset link has been sent" });
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/auth/reset-password", async (req, res) => {
    try {
      const parsed = resetPasswordSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.errors[0].message });
      }

      const resetToken = await storage.getPasswordResetToken(parsed.data.token);
      if (!resetToken) {
        return res.status(400).json({ message: "Invalid or expired reset token" });
      }

      if (resetToken.used) {
        return res.status(400).json({ message: "This reset token has already been used" });
      }

      if (new Date() > resetToken.expiresAt) {
        return res.status(400).json({ message: "Reset token has expired" });
      }

      const hashedPassword = await hashPassword(parsed.data.password);
      await storage.updateUser(resetToken.userId, { password: hashedPassword });
      await storage.markPasswordResetTokenUsed(resetToken.id);

      return res.json({ success: true, message: "Password has been reset successfully" });
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/users", authMiddleware, async (req: AuthRequest, res) => {
    try {
      if (!(await requireAdmin(req))) {
        return res.status(403).json({ message: "Admin access required" });
      }

      const allUsers = await storage.getAllUsers();
      return res.json(allUsers.map((u) => ({ id: u.id, email: u.email, name: u.name, role: u.role })));
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/users", authMiddleware, async (req: AuthRequest, res) => {
    try {
      if (!(await requireAdmin(req))) {
        return res.status(403).json({ message: "Admin access required" });
      }

      const parsed = createUserSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.errors[0].message });
      }

      const existing = await storage.getUserByEmail(parsed.data.email);
      if (existing) {
        return res.status(409).json({ message: "Email already registered" });
      }

      const hashedPassword = await hashPassword(parsed.data.password);
      const user = await storage.createUser({
        email: parsed.data.email,
        password: hashedPassword,
        name: parsed.data.name,
        role: parsed.data.role,
      });

      await storage.createAlertRecipient({
        userId: user.id,
        email: user.email,
        name: user.name,
        receiveDailyReport: true,
        receiveInstantAlerts: true,
      });

      if (parsed.data.sendInviteEmail) {
        await sendInviteEmail(user.email, user.name, parsed.data.password);
      } else {
        await sendWelcomeEmail(user.email, user.name);
      }

      return res.json({ id: user.id, email: user.email, name: user.name, role: user.role });
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  app.put("/api/users/:id", authMiddleware, async (req: AuthRequest, res) => {
    try {
      if (!(await requireAdmin(req))) {
        return res.status(403).json({ message: "Admin access required" });
      }

      const id = parseInt(req.params.id);
      const existingUser = await storage.getUser(id);
      if (!existingUser) {
        return res.status(404).json({ message: "User not found" });
      }

      const parsed = updateUserSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.errors[0].message });
      }

      const updateData: any = {};
      if (parsed.data.name) updateData.name = parsed.data.name;
      if (parsed.data.email) updateData.email = parsed.data.email;
      if (parsed.data.role) updateData.role = parsed.data.role;
      if (parsed.data.password) updateData.password = await hashPassword(parsed.data.password);

      const updated = await storage.updateUser(id, updateData);
      if (!updated) return res.status(404).json({ message: "User not found" });

      return res.json({ id: updated.id, email: updated.email, name: updated.name, role: updated.role });
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  app.delete("/api/users/:id", authMiddleware, async (req: AuthRequest, res) => {
    try {
      if (!(await requireAdmin(req))) {
        return res.status(403).json({ message: "Admin access required" });
      }

      const id = parseInt(req.params.id);
      if (id === req.userId) {
        return res.status(400).json({ message: "Cannot delete your own account" });
      }

      const existingUser = await storage.getUser(id);
      if (!existingUser) {
        return res.status(404).json({ message: "User not found" });
      }

      await storage.deleteUser(id);
      return res.json({ success: true });
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/users/:id/reset-password", authMiddleware, async (req: AuthRequest, res) => {
    try {
      if (!(await requireAdmin(req))) {
        return res.status(403).json({ message: "Admin access required" });
      }

      const id = parseInt(req.params.id);
      const user = await storage.getUser(id);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      const token = crypto.randomBytes(32).toString("hex");
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
      await storage.createPasswordResetToken(user.id, token, expiresAt);

      await sendPasswordResetEmail(user.email, user.name, token);

      return res.json({ success: true, message: `Password reset email sent to ${user.email}` });
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/domains", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const domains = await storage.getDomains(req.userId!);
      return res.json(domains);
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/domains", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const parsed = addDomainSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.errors[0].message });
      }

      const domain = await storage.createDomain({
        userId: req.userId!,
        url: parsed.data.url,
        name: parsed.data.name,
        group: parsed.data.group || null,
        enabled: true,
      });

      return res.json(domain);
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  app.put("/api/domains/:id", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const id = parseInt(req.params.id);
      const domain = await storage.getDomain(id);
      if (!domain || domain.userId !== req.userId) {
        return res.status(404).json({ message: "Domain not found" });
      }

      const parsed = updateDomainSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.errors[0].message });
      }
      const updated = await storage.updateDomain(id, parsed.data);
      return res.json(updated);
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  app.delete("/api/domains/:id", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const id = parseInt(req.params.id);
      const domain = await storage.getDomain(id);
      if (!domain || domain.userId !== req.userId) {
        return res.status(404).json({ message: "Domain not found" });
      }

      await storage.deleteDomain(id);
      return res.json({ success: true });
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/status/latest", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const domainsWithStatus = await storage.getDomainsWithStatus(req.userId!);
      return res.json(domainsWithStatus);
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/incidents", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const incidentList = await storage.getIncidents(req.userId!);
      return res.json(incidentList);
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/alert-recipients", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const recipients = await storage.getAlertRecipients(req.userId!);
      return res.json(recipients);
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/alert-recipients", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const parsed = addRecipientSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.errors[0].message });
      }

      const recipient = await storage.createAlertRecipient({
        userId: req.userId!,
        email: parsed.data.email,
        name: parsed.data.name,
        receiveDailyReport: parsed.data.receiveDailyReport,
        receiveInstantAlerts: parsed.data.receiveInstantAlerts,
      });

      return res.json(recipient);
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  app.put("/api/alert-recipients/:id", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const id = parseInt(req.params.id);
      const recipient = await storage.getAlertRecipient(id);
      if (!recipient || recipient.userId !== req.userId) {
        return res.status(404).json({ message: "Recipient not found" });
      }

      const parsed = updateRecipientSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.errors[0].message });
      }

      const updated = await storage.updateAlertRecipient(id, parsed.data);
      return res.json(updated);
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  app.delete("/api/alert-recipients/:id", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const id = parseInt(req.params.id);
      const recipient = await storage.getAlertRecipient(id);
      if (!recipient || recipient.userId !== req.userId) {
        return res.status(404).json({ message: "Recipient not found" });
      }

      await storage.deleteAlertRecipient(id);
      return res.json({ success: true });
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/reports/daily", authMiddleware, async (req: AuthRequest, res) => {
    try {
      await sendDailyReport();
      return res.json({ success: true, message: "Daily report triggered" });
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  return httpServer;
}
