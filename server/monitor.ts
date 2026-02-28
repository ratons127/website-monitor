import cron from "node-cron";
import https from "https";
import nodemailer from "nodemailer";
import { storage } from "./storage";
import { log } from "./index";
import type { Domain } from "@shared/schema";

const KEYWORD_DOWN_PATTERNS = [
  "critical error",
  "Error establishing a database connection",
  "502 Bad Gateway",
  "503 Service Unavailable",
];

async function sendAlertEmail(subject: string, body: string) {
  const host = process.env.SMTP_HOST;
  const port = process.env.SMTP_PORT;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const to = process.env.ALERT_TO_EMAIL;

  if (!host || !port || !user || !pass || !to) {
    log("SMTP not configured, skipping email alert", "monitor");
    return;
  }

  try {
    const transporter = nodemailer.createTransport({
      host,
      port: parseInt(port),
      secure: parseInt(port) === 465,
      auth: { user, pass },
    });

    await transporter.sendMail({
      from: user,
      to,
      subject,
      text: body,
      html: `<div style="font-family:sans-serif;padding:20px"><h2>${subject}</h2><p>${body}</p></div>`,
    });

    log(`Alert email sent to ${to}`, "monitor");
  } catch (err: any) {
    log(`Failed to send alert email: ${err.message}`, "monitor");
  }
}

async function checkDomain(domain: Domain) {
  const startTime = Date.now();
  let isUp = false;
  let statusCode: number | null = null;
  let responseTimeMs: number | null = null;
  let sslDaysLeft: number | null = null;
  let reason: string | null = null;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);

    const response = await fetch(domain.url, {
      signal: controller.signal,
      redirect: "follow",
    });

    clearTimeout(timeout);
    responseTimeMs = Date.now() - startTime;
    statusCode = response.status;

    if (response.ok) {
      isUp = true;

      try {
        const text = await response.text();
        for (const pattern of KEYWORD_DOWN_PATTERNS) {
          if (text.toLowerCase().includes(pattern.toLowerCase())) {
            isUp = false;
            reason = `Page contains error pattern: "${pattern}"`;
            break;
          }
        }
      } catch {}
    } else {
      reason = `HTTP ${statusCode}`;
    }

    if (domain.url.startsWith("https://")) {
      try {
        sslDaysLeft = await getSSLDaysLeft(domain.url);
      } catch {}
    }
  } catch (err: any) {
    responseTimeMs = Date.now() - startTime;
    isUp = false;
    if (err.name === "AbortError") {
      reason = "Request timed out (10s)";
    } else {
      reason = err.message || "Connection failed";
    }
  }

  const previousCheck = await storage.getLatestStatusForDomain(domain.id);
  const wasUp = previousCheck?.isUp ?? true;

  await storage.createStatusCheck({
    domainId: domain.id,
    isUp,
    statusCode,
    responseTimeMs,
    sslDaysLeft,
    reason,
    checkedAt: new Date(),
  });

  if (wasUp && !isUp) {
    await storage.createIncident({
      domainId: domain.id,
      oldStatus: "UP",
      newStatus: "DOWN",
      message: reason || "Site went down",
      createdAt: new Date(),
    });
    log(`ALERT: ${domain.name} (${domain.url}) went DOWN - ${reason}`, "monitor");
    await sendAlertEmail(
      `[DOWN] ${domain.name} is unreachable`,
      `${domain.name} (${domain.url}) went DOWN.\n\nReason: ${reason || "Unknown"}\nTime: ${new Date().toISOString()}`
    );
  } else if (!wasUp && isUp) {
    await storage.createIncident({
      domainId: domain.id,
      oldStatus: "DOWN",
      newStatus: "UP",
      message: "Site recovered",
      createdAt: new Date(),
    });
    log(`RECOVERED: ${domain.name} (${domain.url}) is back UP`, "monitor");
    await sendAlertEmail(
      `[RECOVERED] ${domain.name} is back online`,
      `${domain.name} (${domain.url}) has recovered and is back UP.\n\nTime: ${new Date().toISOString()}`
    );
  }
}

function getSSLDaysLeft(urlStr: string): Promise<number | null> {
  return new Promise((resolve) => {
    try {
      const url = new URL(urlStr);
      const options = {
        hostname: url.hostname,
        port: 443,
        method: "HEAD",
        rejectUnauthorized: false,
        timeout: 5000,
      };

      const req = https.request(options, (res) => {
        const cert = (res.socket as any)?.getPeerCertificate?.();
        if (cert && cert.valid_to) {
          const expiryDate = new Date(cert.valid_to);
          const now = new Date();
          const diffMs = expiryDate.getTime() - now.getTime();
          const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
          resolve(diffDays);
        } else {
          resolve(null);
        }
        req.destroy();
      });

      req.on("error", () => resolve(null));
      req.on("timeout", () => {
        req.destroy();
        resolve(null);
      });
      req.end();
    } catch {
      resolve(null);
    }
  });
}

async function runChecks() {
  try {
    const enabledDomains = await storage.getAllEnabledDomains();
    log(`Checking ${enabledDomains.length} domains...`, "monitor");

    const batchSize = 5;
    for (let i = 0; i < enabledDomains.length; i += batchSize) {
      const batch = enabledDomains.slice(i, i + batchSize);
      await Promise.allSettled(batch.map((d) => checkDomain(d)));
    }

    log(`Completed checking ${enabledDomains.length} domains`, "monitor");
  } catch (err: any) {
    log(`Monitor error: ${err.message}`, "monitor");
  }
}

export function startMonitor() {
  log("Starting uptime monitor (every 60 seconds)", "monitor");

  setTimeout(() => {
    runChecks();
  }, 5000);

  cron.schedule("* * * * *", () => {
    runChecks();
  });
}
