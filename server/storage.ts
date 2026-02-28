import { eq, desc, and, gte } from "drizzle-orm";
import { db } from "./db";
import {
  users, domains, statusChecks, incidents, alertRecipients, passwordResetTokens,
  type User, type InsertUser,
  type Domain, type InsertDomain,
  type StatusCheck, type InsertStatusCheck,
  type Incident, type InsertIncident,
  type AlertRecipient, type InsertAlertRecipient,
  type DomainWithStatus,
} from "@shared/schema";

export interface IStorage {
  getUser(id: number): Promise<User | undefined>;
  getUserByEmail(email: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  updateUser(id: number, data: Partial<InsertUser>): Promise<User | undefined>;
  getAllUsers(): Promise<User[]>;
  deleteUser(id: number): Promise<void>;

  getDomains(userId: number): Promise<Domain[]>;
  getDomain(id: number): Promise<Domain | undefined>;
  createDomain(domain: InsertDomain): Promise<Domain>;
  updateDomain(id: number, data: Partial<InsertDomain>): Promise<Domain | undefined>;
  deleteDomain(id: number): Promise<void>;
  getAllEnabledDomains(): Promise<Domain[]>;

  createStatusCheck(check: InsertStatusCheck): Promise<StatusCheck>;
  getLatestStatusForDomain(domainId: number): Promise<StatusCheck | undefined>;
  getDomainsWithStatus(userId: number): Promise<DomainWithStatus[]>;
  getRecentChecksForDomain(domainId: number, minutes: number): Promise<StatusCheck[]>;

  createIncident(incident: InsertIncident): Promise<Incident>;
  getIncidents(userId: number): Promise<(Incident & { domainUrl?: string; domainName?: string })[]>;

  getAlertRecipients(userId: number): Promise<AlertRecipient[]>;
  getAlertRecipient(id: number): Promise<AlertRecipient | undefined>;
  createAlertRecipient(recipient: InsertAlertRecipient): Promise<AlertRecipient>;
  updateAlertRecipient(id: number, data: Partial<InsertAlertRecipient>): Promise<AlertRecipient | undefined>;
  deleteAlertRecipient(id: number): Promise<void>;
  getDailyReportRecipients(): Promise<{ email: string; name: string; userId: number }[]>;
  getInstantAlertRecipients(userId: number): Promise<{ email: string; name: string }[]>;

  createPasswordResetToken(userId: number, token: string, expiresAt: Date): Promise<void>;
  getPasswordResetToken(token: string): Promise<{ id: number; userId: number; token: string; expiresAt: Date; used: boolean } | undefined>;
  markPasswordResetTokenUsed(id: number): Promise<void>;
}

export class DatabaseStorage implements IStorage {
  async getUser(id: number): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.email, email));
    return user;
  }

  async createUser(user: InsertUser): Promise<User> {
    const [created] = await db.insert(users).values(user).returning();
    return created;
  }

  async updateUser(id: number, data: Partial<InsertUser>): Promise<User | undefined> {
    const [updated] = await db.update(users).set(data).where(eq(users.id, id)).returning();
    return updated;
  }

  async getAllUsers(): Promise<User[]> {
    return db.select().from(users);
  }

  async deleteUser(id: number): Promise<void> {
    await db.delete(alertRecipients).where(eq(alertRecipients.userId, id));
    await db.delete(users).where(eq(users.id, id));
  }

  async getDomains(userId: number): Promise<Domain[]> {
    return db.select().from(domains).where(eq(domains.userId, userId));
  }

  async getDomain(id: number): Promise<Domain | undefined> {
    const [domain] = await db.select().from(domains).where(eq(domains.id, id));
    return domain;
  }

  async createDomain(domain: InsertDomain): Promise<Domain> {
    const [created] = await db.insert(domains).values(domain).returning();
    return created;
  }

  async updateDomain(id: number, data: Partial<InsertDomain>): Promise<Domain | undefined> {
    const [updated] = await db.update(domains).set(data).where(eq(domains.id, id)).returning();
    return updated;
  }

  async deleteDomain(id: number): Promise<void> {
    await db.delete(domains).where(eq(domains.id, id));
  }

  async getAllEnabledDomains(): Promise<Domain[]> {
    return db.select().from(domains).where(eq(domains.enabled, true));
  }

  async createStatusCheck(check: InsertStatusCheck): Promise<StatusCheck> {
    const [created] = await db.insert(statusChecks).values(check).returning();
    return created;
  }

  async getLatestStatusForDomain(domainId: number): Promise<StatusCheck | undefined> {
    const [check] = await db
      .select()
      .from(statusChecks)
      .where(eq(statusChecks.domainId, domainId))
      .orderBy(desc(statusChecks.checkedAt))
      .limit(1);
    return check;
  }

  async getRecentChecksForDomain(domainId: number, minutes: number): Promise<StatusCheck[]> {
    const cutoff = new Date(Date.now() - minutes * 60 * 1000);
    return db
      .select()
      .from(statusChecks)
      .where(and(eq(statusChecks.domainId, domainId), gte(statusChecks.checkedAt, cutoff)))
      .orderBy(desc(statusChecks.checkedAt));
  }

  async getDomainsWithStatus(userId: number): Promise<DomainWithStatus[]> {
    const userDomains = await this.getDomains(userId);
    const result: DomainWithStatus[] = [];

    for (const domain of userDomains) {
      const latestCheck = await this.getLatestStatusForDomain(domain.id);
      result.push({ ...domain, latestCheck });
    }

    return result;
  }

  async createIncident(incident: InsertIncident): Promise<Incident> {
    const [created] = await db.insert(incidents).values(incident).returning();
    return created;
  }

  async getIncidents(userId: number): Promise<(Incident & { domainUrl?: string; domainName?: string })[]> {
    const userDomains = await this.getDomains(userId);
    const domainIds = userDomains.map((d) => d.id);
    if (domainIds.length === 0) return [];

    const allIncidents = await db
      .select()
      .from(incidents)
      .orderBy(desc(incidents.createdAt));

    const domainMap = new Map(userDomains.map((d) => [d.id, d]));

    return allIncidents
      .filter((i) => domainIds.includes(i.domainId))
      .map((i) => ({
        ...i,
        domainUrl: domainMap.get(i.domainId)?.url,
        domainName: domainMap.get(i.domainId)?.name,
      }));
  }

  async getAlertRecipients(userId: number): Promise<AlertRecipient[]> {
    return db.select().from(alertRecipients).where(eq(alertRecipients.userId, userId)).orderBy(desc(alertRecipients.createdAt));
  }

  async getAlertRecipient(id: number): Promise<AlertRecipient | undefined> {
    const [r] = await db.select().from(alertRecipients).where(eq(alertRecipients.id, id));
    return r;
  }

  async createAlertRecipient(recipient: InsertAlertRecipient): Promise<AlertRecipient> {
    const [created] = await db.insert(alertRecipients).values(recipient).returning();
    return created;
  }

  async updateAlertRecipient(id: number, data: Partial<InsertAlertRecipient>): Promise<AlertRecipient | undefined> {
    const [updated] = await db.update(alertRecipients).set(data).where(eq(alertRecipients.id, id)).returning();
    return updated;
  }

  async deleteAlertRecipient(id: number): Promise<void> {
    await db.delete(alertRecipients).where(eq(alertRecipients.id, id));
  }

  async getDailyReportRecipients(): Promise<{ email: string; name: string; userId: number }[]> {
    return db
      .select({ email: alertRecipients.email, name: alertRecipients.name, userId: alertRecipients.userId })
      .from(alertRecipients)
      .where(eq(alertRecipients.receiveDailyReport, true));
  }

  async getInstantAlertRecipients(userId: number): Promise<{ email: string; name: string }[]> {
    return db
      .select({ email: alertRecipients.email, name: alertRecipients.name })
      .from(alertRecipients)
      .where(and(eq(alertRecipients.userId, userId), eq(alertRecipients.receiveInstantAlerts, true)));
  }

  async createPasswordResetToken(userId: number, token: string, expiresAt: Date): Promise<void> {
    await db.insert(passwordResetTokens).values({ userId, token, expiresAt });
  }

  async getPasswordResetToken(token: string): Promise<{ id: number; userId: number; token: string; expiresAt: Date; used: boolean } | undefined> {
    const [row] = await db.select().from(passwordResetTokens).where(eq(passwordResetTokens.token, token));
    return row ? { id: row.id, userId: row.userId, token: row.token, expiresAt: row.expiresAt, used: row.used } : undefined;
  }

  async markPasswordResetTokenUsed(id: number): Promise<void> {
    await db.update(passwordResetTokens).set({ used: true }).where(eq(passwordResetTokens.id, id));
  }
}

export const storage = new DatabaseStorage();
