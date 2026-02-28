# ZenexCloud Monitor - Website Uptime Monitoring

## Overview
A full-stack website uptime monitoring application that checks domain availability every 60 seconds, tracks SSL certificate expiry, and records incidents when sites change status. Includes daily email reports and 5-minute critical down alerts.

## Architecture
- **Frontend**: React + Vite + Tailwind CSS + shadcn/ui components
- **Backend**: Node.js + Express with JWT authentication
- **Database**: PostgreSQL with Drizzle ORM
- **Monitoring**: node-cron running every 60 seconds
- **Email**: nodemailer for SMTP-based alerts and daily reports

## Key Files
- `shared/schema.ts` - Database schema (users, domains, statusChecks, incidents, alertRecipients) and Zod validation schemas
- `server/routes.ts` - API endpoints for auth, domains, status, incidents, and alert recipients
- `server/storage.ts` - Database storage layer with IStorage interface
- `server/auth.ts` - JWT authentication (hashPassword, comparePassword, generateToken, authMiddleware)
- `server/monitor.ts` - Background monitoring service with 5-min down alerts and daily report cron
- `server/seed.ts` - Seeds demo admin user and 10 sample domains
- `server/db.ts` - PostgreSQL database connection via pg + Drizzle
- `client/src/lib/auth.tsx` - React auth context provider
- `client/src/App.tsx` - Main app with routing and sidebar layout
- `client/src/pages/` - Dashboard, Domains, Incidents, Settings pages

## API Endpoints
- `POST /api/auth/register` - Register new user
- `POST /api/auth/login` - Login with email/password
- `GET /api/auth/me` - Get current user (requires auth)
- `GET/POST /api/domains` - List/create domains
- `PUT/DELETE /api/domains/:id` - Update/delete domain
- `GET /api/status/latest` - Get domains with latest check status
- `GET /api/incidents` - List status change incidents
- `GET/POST /api/alert-recipients` - List/create email recipients
- `PUT/DELETE /api/alert-recipients/:id` - Update/delete recipients
- `POST /api/reports/daily` - Manually trigger daily report

## Email Features
- **Daily Report**: Sent at 8 AM daily to recipients with "Daily Report" enabled. Shows up/down counts and lists down sites.
- **Instant Alerts**: Sent to recipients with "Instant Alerts" enabled when a site goes DOWN, recovers, or stays down 5+ minutes.
- **5-Minute Critical Alert**: If a site is continuously down for 5+ minutes (5 consecutive failed checks), an urgent escalation email is sent.
- **Alert Recipients**: Managed via Settings page. Admin controls who gets daily reports vs instant alerts.

## Demo Credentials
- Email: admin@zenexcloud.com
- Password: admin123

## Environment Variables
- `SESSION_SECRET` - JWT signing secret (required)
- `DATABASE_URL` - PostgreSQL connection string (auto-configured)
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` - SMTP config for email delivery
- `ALERT_TO_EMAIL` - Fallback alert recipient email

## PWA
Includes manifest.json for Android installability. Add to home screen for native app experience.
