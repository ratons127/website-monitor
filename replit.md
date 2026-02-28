# ZenexCloud Monitor - Website Uptime Monitoring

## Overview
A full-stack website uptime monitoring application that checks domain availability every 60 seconds, tracks SSL certificate expiry, and records incidents when sites change status.

## Architecture
- **Frontend**: React + Vite + Tailwind CSS + shadcn/ui components
- **Backend**: Node.js + Express with JWT authentication
- **Database**: PostgreSQL with Drizzle ORM
- **Monitoring**: node-cron running every 60 seconds

## Key Files
- `shared/schema.ts` - Database schema (users, domains, statusChecks, incidents) and Zod validation schemas
- `server/routes.ts` - API endpoints for auth, domains, status, and incidents
- `server/storage.ts` - Database storage layer with IStorage interface
- `server/auth.ts` - JWT authentication (hashPassword, comparePassword, generateToken, authMiddleware)
- `server/monitor.ts` - Background monitoring service using node-cron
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

## Demo Credentials
- Email: admin@zenexcloud.com
- Password: admin123

## Environment Variables
- `SESSION_SECRET` - JWT signing secret
- `DATABASE_URL` - PostgreSQL connection string (auto-configured)
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` - Email alerts (optional)
- `ALERT_TO_EMAIL` - Alert recipient email (optional)

## PWA
Includes manifest.json for Android installability. Add to home screen for native app experience.
