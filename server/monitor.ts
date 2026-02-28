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

const fiveMinAlertSent = new Set<number>();

function getTransporter() {
  const host = process.env.SMTP_HOST;
  const port = process.env.SMTP_PORT;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!host || !port || !user || !pass) return null;

  return nodemailer.createTransport({
    host,
    port: parseInt(port),
    secure: parseInt(port) === 465,
    auth: { user, pass },
  });
}

async function sendEmailToRecipients(recipients: string[], subject: string, textBody: string, htmlBody: string) {
  const transporter = getTransporter();
  if (!transporter) {
    log("SMTP not configured, skipping email", "monitor");
    return;
  }

  const user = process.env.SMTP_USER!;
  const to = recipients.join(", ");
  if (!to) {
    log("No recipients configured, skipping email", "monitor");
    return;
  }

  try {
    await transporter.sendMail({ from: user, to, subject, text: textBody, html: htmlBody });
    log(`Email sent to: ${to} | Subject: ${subject}`, "monitor");
  } catch (err: any) {
    log(`Failed to send email: ${err.message}`, "monitor");
  }
}

async function sendAlertEmail(subject: string, body: string, recipientEmails?: string[]) {
  const envTo = process.env.ALERT_TO_EMAIL;
  const allRecipients = [...(recipientEmails || [])];
  if (envTo && !allRecipients.includes(envTo)) allRecipients.push(envTo);

  if (allRecipients.length === 0) {
    log("No alert recipients, skipping email", "monitor");
    return;
  }

  const htmlBody = `
    <div style="font-family:'Inter',Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;background:#f8fafc;border-radius:8px">
      <div style="background:#3b82f6;color:white;padding:16px 24px;border-radius:8px 8px 0 0;margin:-24px -24px 24px">
        <h2 style="margin:0;font-size:18px">ZenexCloud Monitor</h2>
      </div>
      <div style="background:white;padding:24px;border-radius:8px;border:1px solid #e2e8f0">
        <h3 style="margin:0 0 12px;color:#1e293b">${subject}</h3>
        <p style="margin:0;color:#475569;line-height:1.6;white-space:pre-line">${body}</p>
      </div>
      <p style="text-align:center;margin:16px 0 0;color:#94a3b8;font-size:12px">Sent by ZenexCloud Monitor</p>
    </div>`;

  await sendEmailToRecipients(allRecipients, subject, body, htmlBody);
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

  const instantRecipients = await storage.getInstantAlertRecipients(domain.userId);
  const recipientEmails = instantRecipients.map((r) => r.email);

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
      `${domain.name} (${domain.url}) went DOWN.\n\nReason: ${reason || "Unknown"}\nTime: ${new Date().toISOString()}`,
      recipientEmails
    );
    fiveMinAlertSent.delete(domain.id);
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
      `${domain.name} (${domain.url}) has recovered and is back UP.\n\nTime: ${new Date().toISOString()}`,
      recipientEmails
    );
    fiveMinAlertSent.delete(domain.id);
  }

  if (!isUp && !fiveMinAlertSent.has(domain.id)) {
    const recentChecks = await storage.getRecentChecksForDomain(domain.id, 5);
    if (recentChecks.length >= 5 && recentChecks.every((c) => !c.isUp)) {
      fiveMinAlertSent.add(domain.id);
      log(`5-MIN ALERT: ${domain.name} (${domain.url}) down for 5+ minutes`, "monitor");
      await sendAlertEmail(
        `[CRITICAL] ${domain.name} has been DOWN for 5+ minutes`,
        `URGENT: ${domain.name} (${domain.url}) has been continuously DOWN for more than 5 minutes.\n\nLatest reason: ${reason || "Unknown"}\nTime: ${new Date().toISOString()}\n\nPlease investigate immediately.`,
        recipientEmails
      );
    }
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

async function sendDailyReport() {
  try {
    log("Generating daily report...", "report");
    const recipients = await storage.getDailyReportRecipients();
    if (recipients.length === 0) {
      log("No daily report recipients configured, skipping", "report");
      return;
    }

    const recipientsByUser = new Map<number, string[]>();
    for (const r of recipients) {
      const list = recipientsByUser.get(r.userId) || [];
      list.push(r.email);
      recipientsByUser.set(r.userId, list);
    }

    for (const [userId, emails] of recipientsByUser) {
      const domainsWithStatus = await storage.getDomainsWithStatus(userId);
      const total = domainsWithStatus.length;
      if (total === 0) continue;

      const upDomains = domainsWithStatus.filter((d) => d.latestCheck?.isUp);
      const downDomains = domainsWithStatus.filter((d) => d.latestCheck && !d.latestCheck.isUp);
      const pendingDomains = domainsWithStatus.filter((d) => !d.latestCheck);

      const now = new Date();
      const dateStr = now.toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" });

      let downListText = "";
      let downListHtml = "";
      if (downDomains.length > 0) {
        downListText = "\n\nDOWN Sites:\n" + downDomains.map((d) =>
          `  - ${d.name} (${d.url}) - Reason: ${d.latestCheck?.reason || "Unknown"}`
        ).join("\n");

        downListHtml = `
          <div style="margin-top:16px">
            <h4 style="color:#dc2626;margin:0 0 8px">Down Sites</h4>
            <table style="width:100%;border-collapse:collapse">
              <tr style="background:#fef2f2">
                <th style="text-align:left;padding:8px 12px;border-bottom:1px solid #fecaca;font-size:13px;color:#991b1b">Site</th>
                <th style="text-align:left;padding:8px 12px;border-bottom:1px solid #fecaca;font-size:13px;color:#991b1b">URL</th>
                <th style="text-align:left;padding:8px 12px;border-bottom:1px solid #fecaca;font-size:13px;color:#991b1b">Reason</th>
              </tr>
              ${downDomains.map((d) => `
                <tr>
                  <td style="padding:8px 12px;border-bottom:1px solid #f1f5f9;font-size:13px">${d.name}</td>
                  <td style="padding:8px 12px;border-bottom:1px solid #f1f5f9;font-size:13px;color:#64748b">${d.url}</td>
                  <td style="padding:8px 12px;border-bottom:1px solid #f1f5f9;font-size:13px;color:#dc2626">${d.latestCheck?.reason || "Unknown"}</td>
                </tr>
              `).join("")}
            </table>
          </div>`;
      }

      const textBody = `Daily Uptime Report - ${dateStr}\n\nSummary:\n  Total sites: ${total}\n  UP: ${upDomains.length}\n  DOWN: ${downDomains.length}\n  Pending: ${pendingDomains.length}${downListText}\n\n${upDomains.length > 0 ? "UP Sites:\n" + upDomains.map((d) => `  - ${d.name} (${d.url}) - ${d.latestCheck?.responseTimeMs || "?"}ms`).join("\n") : ""}`;

      const htmlBody = `
        <div style="font-family:'Inter',Arial,sans-serif;max-width:640px;margin:0 auto;padding:24px;background:#f8fafc;border-radius:8px">
          <div style="background:#3b82f6;color:white;padding:16px 24px;border-radius:8px 8px 0 0;margin:-24px -24px 24px">
            <h2 style="margin:0;font-size:18px">ZenexCloud Monitor - Daily Report</h2>
            <p style="margin:4px 0 0;font-size:13px;opacity:0.9">${dateStr}</p>
          </div>
          <div style="background:white;padding:24px;border-radius:8px;border:1px solid #e2e8f0">
            <div style="display:flex;gap:12px;margin-bottom:20px">
              <div style="flex:1;text-align:center;padding:16px;background:#f0fdf4;border-radius:8px">
                <div style="font-size:28px;font-weight:700;color:#16a34a">${upDomains.length}</div>
                <div style="font-size:12px;color:#15803d;margin-top:4px">Sites UP</div>
              </div>
              <div style="flex:1;text-align:center;padding:16px;background:${downDomains.length > 0 ? '#fef2f2' : '#f8fafc'};border-radius:8px">
                <div style="font-size:28px;font-weight:700;color:${downDomains.length > 0 ? '#dc2626' : '#94a3b8'}">${downDomains.length}</div>
                <div style="font-size:12px;color:${downDomains.length > 0 ? '#991b1b' : '#94a3b8'};margin-top:4px">Sites DOWN</div>
              </div>
              <div style="flex:1;text-align:center;padding:16px;background:#f8fafc;border-radius:8px">
                <div style="font-size:28px;font-weight:700;color:#3b82f6">${total}</div>
                <div style="font-size:12px;color:#64748b;margin-top:4px">Total</div>
              </div>
            </div>
            ${downListHtml}
            ${upDomains.length > 0 ? `
              <div style="margin-top:16px">
                <h4 style="color:#16a34a;margin:0 0 8px">Up Sites</h4>
                <table style="width:100%;border-collapse:collapse">
                  <tr style="background:#f0fdf4">
                    <th style="text-align:left;padding:8px 12px;border-bottom:1px solid #bbf7d0;font-size:13px;color:#166534">Site</th>
                    <th style="text-align:left;padding:8px 12px;border-bottom:1px solid #bbf7d0;font-size:13px;color:#166534">URL</th>
                    <th style="text-align:left;padding:8px 12px;border-bottom:1px solid #bbf7d0;font-size:13px;color:#166534">Response</th>
                  </tr>
                  ${upDomains.map((d) => `
                    <tr>
                      <td style="padding:8px 12px;border-bottom:1px solid #f1f5f9;font-size:13px">${d.name}</td>
                      <td style="padding:8px 12px;border-bottom:1px solid #f1f5f9;font-size:13px;color:#64748b">${d.url}</td>
                      <td style="padding:8px 12px;border-bottom:1px solid #f1f5f9;font-size:13px;color:#16a34a">${d.latestCheck?.responseTimeMs || "?"}ms</td>
                    </tr>
                  `).join("")}
                </table>
              </div>
            ` : ""}
          </div>
          <p style="text-align:center;margin:16px 0 0;color:#94a3b8;font-size:12px">Sent by ZenexCloud Monitor</p>
        </div>`;

      await sendEmailToRecipients(emails, `ZenexCloud Daily Report - ${dateStr}`, textBody, htmlBody);
    }

    log("Daily report sent successfully", "report");
  } catch (err: any) {
    log(`Daily report error: ${err.message}`, "report");
  }
}

export function startMonitor() {
  log("Starting uptime monitor (every 60 seconds)", "monitor");
  log("Daily report scheduled for 8:00 AM", "report");

  setTimeout(() => {
    runChecks();
  }, 5000);

  cron.schedule("* * * * *", () => {
    runChecks();
  });

  cron.schedule("0 8 * * *", () => {
    sendDailyReport();
  });
}

async function sendWelcomeEmail(email: string, name: string) {
  const htmlBody = `
    <div style="font-family:'Inter',Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;background:#f8fafc;border-radius:8px">
      <div style="background:#3b82f6;color:white;padding:16px 24px;border-radius:8px 8px 0 0;margin:-24px -24px 24px">
        <h2 style="margin:0;font-size:18px">Welcome to ZenexCloud Monitor</h2>
      </div>
      <div style="background:white;padding:24px;border-radius:8px;border:1px solid #e2e8f0">
        <h3 style="margin:0 0 12px;color:#1e293b">Hello ${name}!</h3>
        <p style="margin:0 0 12px;color:#475569;line-height:1.6">Your account has been created on ZenexCloud Monitor. You have been automatically enrolled to receive daily reports and instant alerts for your monitored sites.</p>
        <p style="margin:0;color:#475569;line-height:1.6">You can manage your alert preferences in the Settings page after logging in.</p>
      </div>
      <p style="text-align:center;margin:16px 0 0;color:#94a3b8;font-size:12px">Sent by ZenexCloud Monitor</p>
    </div>`;
  await sendEmailToRecipients([email], "Welcome to ZenexCloud Monitor", `Hello ${name}! Your account has been created on ZenexCloud Monitor.`, htmlBody);
}

async function sendInviteEmail(email: string, name: string, tempPassword: string) {
  const htmlBody = `
    <div style="font-family:'Inter',Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;background:#f8fafc;border-radius:8px">
      <div style="background:#3b82f6;color:white;padding:16px 24px;border-radius:8px 8px 0 0;margin:-24px -24px 24px">
        <h2 style="margin:0;font-size:18px">You're Invited to ZenexCloud Monitor</h2>
      </div>
      <div style="background:white;padding:24px;border-radius:8px;border:1px solid #e2e8f0">
        <h3 style="margin:0 0 12px;color:#1e293b">Hello ${name}!</h3>
        <p style="margin:0 0 16px;color:#475569;line-height:1.6">You've been invited to join ZenexCloud Monitor. Here are your login credentials:</p>
        <div style="background:#f1f5f9;padding:16px;border-radius:8px;margin:0 0 16px">
          <p style="margin:0 0 8px;font-size:14px"><strong>Email:</strong> ${email}</p>
          <p style="margin:0;font-size:14px"><strong>Temporary Password:</strong> ${tempPassword}</p>
        </div>
        <p style="margin:0 0 12px;color:#475569;line-height:1.6">You have been automatically enrolled to receive daily reports and instant alerts. You can manage your preferences in Settings.</p>
        <p style="margin:0;color:#ef4444;font-size:13px">Please change your password after your first login.</p>
      </div>
      <p style="text-align:center;margin:16px 0 0;color:#94a3b8;font-size:12px">Sent by ZenexCloud Monitor</p>
    </div>`;
  await sendEmailToRecipients([email], "You're Invited to ZenexCloud Monitor", `Hello ${name}! You've been invited to ZenexCloud Monitor. Email: ${email}, Temporary Password: ${tempPassword}`, htmlBody);
}

async function sendPasswordResetEmail(email: string, name: string, token: string) {
  const htmlBody = `
    <div style="font-family:'Inter',Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;background:#f8fafc;border-radius:8px">
      <div style="background:#3b82f6;color:white;padding:16px 24px;border-radius:8px 8px 0 0;margin:-24px -24px 24px">
        <h2 style="margin:0;font-size:18px">Password Reset Request</h2>
      </div>
      <div style="background:white;padding:24px;border-radius:8px;border:1px solid #e2e8f0">
        <h3 style="margin:0 0 12px;color:#1e293b">Hello ${name},</h3>
        <p style="margin:0 0 16px;color:#475569;line-height:1.6">A password reset was requested for your account. Use the token below to reset your password:</p>
        <div style="background:#f1f5f9;padding:16px;border-radius:8px;margin:0 0 16px;text-align:center">
          <p style="margin:0;font-size:14px;font-family:monospace;word-break:break-all"><strong>${token}</strong></p>
        </div>
        <p style="margin:0 0 8px;color:#475569;line-height:1.6">This token expires in 1 hour.</p>
        <p style="margin:0;color:#94a3b8;font-size:13px">If you didn't request this, you can safely ignore this email.</p>
      </div>
      <p style="text-align:center;margin:16px 0 0;color:#94a3b8;font-size:12px">Sent by ZenexCloud Monitor</p>
    </div>`;
  await sendEmailToRecipients([email], "ZenexCloud Monitor - Password Reset", `Hello ${name}, use this token to reset your password: ${token}. It expires in 1 hour.`, htmlBody);
}

export { sendDailyReport, sendWelcomeEmail, sendInviteEmail, sendPasswordResetEmail };
