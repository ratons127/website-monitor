import { storage } from "./storage";
import { hashPassword } from "./auth";
import { log } from "./index";

const DEMO_DOMAINS = [
  { url: "https://google.com", name: "Google", group: "Search Engines" },
  { url: "https://github.com", name: "GitHub", group: "Development" },
  { url: "https://stackoverflow.com", name: "Stack Overflow", group: "Development" },
  { url: "https://cloudflare.com", name: "Cloudflare", group: "Infrastructure" },
  { url: "https://npmjs.com", name: "NPM Registry", group: "Development" },
  { url: "https://vercel.com", name: "Vercel", group: "Infrastructure" },
  { url: "https://aws.amazon.com", name: "AWS", group: "Infrastructure" },
  { url: "https://example.com", name: "Example Site", group: "Client A" },
  { url: "https://httpbin.org", name: "HTTPBin", group: "Testing" },
  { url: "https://jsonplaceholder.typicode.com", name: "JSON Placeholder", group: "Testing" },
];

export async function seedDatabase() {
  try {
    const existingAdmin = await storage.getUserByEmail("admin@zenexcloud.com");
    if (existingAdmin) {
      log("Seed data already exists, skipping", "seed");
      return;
    }

    const hashedPassword = await hashPassword("admin123");
    const admin = await storage.createUser({
      email: "admin@zenexcloud.com",
      password: hashedPassword,
      name: "Admin User",
      role: "admin",
    });

    log(`Created admin user: admin@zenexcloud.com / admin123`, "seed");

    for (const d of DEMO_DOMAINS) {
      await storage.createDomain({
        userId: admin.id,
        url: d.url,
        name: d.name,
        group: d.group,
        enabled: true,
      });
    }

    log(`Seeded ${DEMO_DOMAINS.length} demo domains`, "seed");
  } catch (err: any) {
    log(`Seed error: ${err.message}`, "seed");
  }
}
