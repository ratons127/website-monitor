import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { hashPassword, comparePassword, generateToken, authMiddleware, type AuthRequest } from "./auth";
import { loginSchema, registerSchema, addDomainSchema, addRecipientSchema } from "@shared/schema";
import { z } from "zod";
import { seedDatabase } from "./seed";
import { startMonitor, sendDailyReport } from "./monitor";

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

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  await seedDatabase();
  startMonitor();

  app.post("/api/auth/register", async (req, res) => {
    try {
      const parsed = registerSchema.safeParse(req.body);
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
      });

      const token = generateToken(user.id);
      return res.json({ token, user: { id: user.id, email: user.email, name: user.name } });
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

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
      return res.json({ token, user: { id: user.id, email: user.email, name: user.name } });
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/auth/me", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const user = await storage.getUser(req.userId!);
      if (!user) return res.status(404).json({ message: "User not found" });
      return res.json({ id: user.id, email: user.email, name: user.name });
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
