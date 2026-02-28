import { useAuth } from "@/lib/auth";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Settings, Mail, Key, Server } from "lucide-react";

export default function SettingsPage() {
  const { user } = useAuth();

  const envVars = [
    { key: "SESSION_SECRET", desc: "JWT signing secret for authentication tokens", icon: Key, category: "Auth" },
    { key: "SMTP_HOST", desc: "SMTP server hostname (e.g., smtp.gmail.com)", icon: Mail, category: "Email" },
    { key: "SMTP_PORT", desc: "SMTP port (e.g., 587 for TLS)", icon: Mail, category: "Email" },
    { key: "SMTP_USER", desc: "SMTP authentication username", icon: Mail, category: "Email" },
    { key: "SMTP_PASS", desc: "SMTP authentication password", icon: Mail, category: "Email" },
    { key: "ALERT_TO_EMAIL", desc: "Email address to receive alert notifications", icon: Mail, category: "Email" },
    { key: "DATABASE_URL", desc: "PostgreSQL connection string (auto-configured)", icon: Server, category: "Database" },
  ];

  return (
    <div className="p-6 space-y-6" data-testid="settings-page">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <p className="text-muted-foreground text-sm mt-1">Configuration and environment variables</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Account</CardTitle>
          <CardDescription>Your account information</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Name</Label>
              <Input value={user?.name || ""} readOnly data-testid="input-settings-name" />
            </div>
            <div className="space-y-2">
              <Label>Email</Label>
              <Input value={user?.email || ""} readOnly data-testid="input-settings-email" />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Environment Variables</CardTitle>
          <CardDescription>
            These environment variables control the application behavior. Set them in the Replit Secrets tab or your .env file.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {envVars.map((v) => (
              <div key={v.key} className="flex items-start gap-3 py-3 border-b last:border-b-0">
                <div className="w-8 h-8 rounded-md bg-muted flex items-center justify-center flex-shrink-0 mt-0.5">
                  <v.icon className="w-4 h-4 text-muted-foreground" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <code className="text-sm font-mono font-medium">{v.key}</code>
                    <Badge variant="secondary" className="text-[10px]">{v.category}</Badge>
                  </div>
                  <p className="text-sm text-muted-foreground mt-0.5">{v.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">How It Works</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-muted-foreground">
          <p>
            ZenexCloud Monitor checks each enabled domain every 60 seconds by sending an HTTP GET request with a 10-second timeout.
          </p>
          <p>
            For each check, it records: HTTP status code, response time in milliseconds, whether the site is UP or DOWN,
            and SSL certificate expiry days (for HTTPS sites).
          </p>
          <p>
            If a page response contains critical error patterns like "Error establishing a database connection", 
            the site will be marked as DOWN even if the HTTP status is 200.
          </p>
          <p>
            When a site changes from UP to DOWN (or vice versa), an incident is recorded and an email alert is sent
            (if SMTP is configured).
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
