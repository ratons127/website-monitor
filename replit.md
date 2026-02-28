# ZenexCloud Monitor - Website Uptime Monitoring

## Overview
A full-stack website uptime monitoring application with role-based access control. Checks domain availability every 60 seconds, tracks SSL certificate expiry, records incidents, sends daily email reports, and 5-minute critical down alerts. Only admins can create user accounts.

## Architecture
- **Frontend**: React + Vite + Tailwind CSS + shadcn/ui components
- **Backend**: Node.js + Express with JWT authentication
- **Database**: PostgreSQL with Drizzle ORM
- **Monitoring**: node-cron running every 60 seconds
- **Email**: nodemailer for SMTP-based alerts, reports, invites, and password resets

## Key Files
- `shared/schema.ts` - Database schema (users, domains, statusChecks, incidents, alertRecipients, passwordResetTokens) and Zod validation schemas
- `server/routes.ts` - API endpoints for auth, users (admin), domains, status, incidents, and alert recipients
- `server/storage.ts` - Database storage layer with IStorage interface
- `server/auth.ts` - JWT authentication (hashPassword, comparePassword, generateToken, authMiddleware)
- `server/monitor.ts` - Background monitoring, email functions (welcome, invite, password reset, alerts, daily report)
- `server/seed.ts` - Seeds demo admin user (role=admin) and 10 sample domains
- `server/db.ts` - PostgreSQL database connection via pg + Drizzle
- `client/src/lib/auth.tsx` - React auth context provider (includes role)
- `client/src/App.tsx` - Main app with routing and sidebar layout
- `client/src/pages/` - Dashboard, Domains, Incidents, Settings, Users (admin) pages
- `client/src/components/app-sidebar.tsx` - Sidebar with admin-only "Users" section

## User Roles
- **Admin**: Full access. Can create/edit/delete users, manage all settings, access User Management page.
- **User**: Can view dashboard, manage own domains, configure own alert recipients.

## API Endpoints
### Auth
- `POST /api/auth/login` - Login with email/password
- `GET /api/auth/me` - Get current user (requires auth)
- `POST /api/auth/forgot-password` - Request password reset token (sends email)
- `POST /api/auth/reset-password` - Reset password using token

### Users (Admin only)
- `GET /api/users` - List all users
- `POST /api/users` - Create user (auto-enrolls as alert recipient, sends invite/welcome email)
- `PUT /api/users/:id` - Update user
- `DELETE /api/users/:id` - Delete user
- `POST /api/users/:id/reset-password` - Send password reset email to user

### Domains & Monitoring
- `GET/POST /api/domains` - List/create domains
- `PUT/DELETE /api/domains/:id` - Update/delete domain
- `GET /api/status/latest` - Get domains with latest check status
- `GET /api/incidents` - List status change incidents

### Alert Recipients
- `GET/POST /api/alert-recipients` - List/create email recipients
- `PUT/DELETE /api/alert-recipients/:id` - Update/delete recipients
- `POST /api/reports/daily` - Manually trigger daily report

## Email Features
- **Welcome Email**: Sent when a user account is created (without invite toggle)
- **Invite Email**: Sent when admin creates user with "Send Invite" enabled — includes login credentials
- **Password Reset Email**: Sent with reset token (valid 1 hour)
- **Daily Report**: Sent at 8 AM daily to recipients with "Daily Report" enabled
- **Instant Alerts**: Sent for site down, recovery, and 5-minute critical down events
- **Auto-Enrollment**: New users are automatically added as alert recipients for their own email

## Demo Credentials
- Email: admin@zenexcloud.com
- Password: admin123
- Role: admin

## Environment Variables
- `SESSION_SECRET` - JWT signing secret (required)
- `DATABASE_URL` - PostgreSQL connection string (auto-configured)
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` - SMTP config for email delivery
- `ALERT_TO_EMAIL` - Fallback alert recipient email

## No Self-Registration
Public registration has been removed. Only admin users can create new accounts via the User Management page.

## PWA
Includes manifest.json for Android installability. Add to home screen for native app experience.
