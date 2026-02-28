import { sql } from "drizzle-orm";
import { pgTable, text, varchar, integer, boolean, timestamp, serial } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  password: text("password").notNull(),
  name: text("name").notNull(),
  role: text("role").notNull().default("user"),
});

export const domains = pgTable("domains", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id),
  url: text("url").notNull(),
  name: text("name").notNull(),
  group: text("group"),
  enabled: boolean("enabled").notNull().default(true),
});

export const statusChecks = pgTable("status_checks", {
  id: serial("id").primaryKey(),
  domainId: integer("domain_id").notNull().references(() => domains.id, { onDelete: "cascade" }),
  isUp: boolean("is_up").notNull(),
  statusCode: integer("status_code"),
  responseTimeMs: integer("response_time_ms"),
  sslDaysLeft: integer("ssl_days_left"),
  reason: text("reason"),
  checkedAt: timestamp("checked_at").notNull().defaultNow(),
});

export const incidents = pgTable("incidents", {
  id: serial("id").primaryKey(),
  domainId: integer("domain_id").notNull().references(() => domains.id, { onDelete: "cascade" }),
  oldStatus: text("old_status").notNull(),
  newStatus: text("new_status").notNull(),
  message: text("message"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const alertRecipients = pgTable("alert_recipients", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id),
  email: text("email").notNull(),
  name: text("name").notNull(),
  receiveDailyReport: boolean("receive_daily_report").notNull().default(true),
  receiveInstantAlerts: boolean("receive_instant_alerts").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const passwordResetTokens = pgTable("password_reset_tokens", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id),
  token: text("token").notNull().unique(),
  expiresAt: timestamp("expires_at").notNull(),
  used: boolean("used").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertUserSchema = createInsertSchema(users).omit({ id: true });
export const insertDomainSchema = createInsertSchema(domains).omit({ id: true });
export const insertStatusCheckSchema = createInsertSchema(statusChecks).omit({ id: true });
export const insertIncidentSchema = createInsertSchema(incidents).omit({ id: true });
export const insertAlertRecipientSchema = createInsertSchema(alertRecipients).omit({ id: true, createdAt: true });

export const loginSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

export const registerSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  name: z.string().min(1, "Name is required"),
});

export const addDomainSchema = z.object({
  url: z.string().url("Must be a valid URL"),
  name: z.string().min(1, "Name is required"),
  group: z.string().optional(),
});

export const addRecipientSchema = z.object({
  email: z.string().email("Must be a valid email"),
  name: z.string().min(1, "Name is required"),
  receiveDailyReport: z.boolean().default(true),
  receiveInstantAlerts: z.boolean().default(true),
});

export const createUserSchema = z.object({
  email: z.string().email("Must be a valid email"),
  name: z.string().min(1, "Name is required"),
  role: z.enum(["admin", "user"]).default("user"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  sendInviteEmail: z.boolean().default(true),
});

export const resetPasswordRequestSchema = z.object({
  email: z.string().email("Invalid email address"),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(1, "Token is required"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;
export type InsertDomain = z.infer<typeof insertDomainSchema>;
export type Domain = typeof domains.$inferSelect;
export type InsertStatusCheck = z.infer<typeof insertStatusCheckSchema>;
export type StatusCheck = typeof statusChecks.$inferSelect;
export type InsertIncident = z.infer<typeof insertIncidentSchema>;
export type Incident = typeof incidents.$inferSelect;
export type AlertRecipient = typeof alertRecipients.$inferSelect;
export type InsertAlertRecipient = z.infer<typeof insertAlertRecipientSchema>;

export type DomainWithStatus = Domain & {
  latestCheck?: StatusCheck | null;
};
