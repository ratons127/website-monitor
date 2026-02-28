import { eq, desc, and } from "drizzle-orm";
import { db } from "./db";
import {
  users, domains, statusChecks, incidents,
  type User, type InsertUser,
  type Domain, type InsertDomain,
  type StatusCheck, type InsertStatusCheck,
  type Incident, type InsertIncident,
  type DomainWithStatus,
} from "@shared/schema";

export interface IStorage {
  getUser(id: number): Promise<User | undefined>;
  getUserByEmail(email: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;

  getDomains(userId: number): Promise<Domain[]>;
  getDomain(id: number): Promise<Domain | undefined>;
  createDomain(domain: InsertDomain): Promise<Domain>;
  updateDomain(id: number, data: Partial<InsertDomain>): Promise<Domain | undefined>;
  deleteDomain(id: number): Promise<void>;
  getAllEnabledDomains(): Promise<Domain[]>;

  createStatusCheck(check: InsertStatusCheck): Promise<StatusCheck>;
  getLatestStatusForDomain(domainId: number): Promise<StatusCheck | undefined>;
  getDomainsWithStatus(userId: number): Promise<DomainWithStatus[]>;

  createIncident(incident: InsertIncident): Promise<Incident>;
  getIncidents(userId: number): Promise<(Incident & { domainUrl?: string; domainName?: string })[]>;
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
}

export const storage = new DatabaseStorage();
