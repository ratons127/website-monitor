import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import { queryClient } from "@/lib/queryClient";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { Mail, Key, Server, Plus, Trash2, Pencil, Send, Users, Clock, Zap } from "lucide-react";
import type { AlertRecipient } from "@shared/schema";

export default function SettingsPage() {
  const { user, token } = useAuth();
  const { toast } = useToast();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingRecipient, setEditingRecipient] = useState<AlertRecipient | null>(null);
  const [formEmail, setFormEmail] = useState("");
  const [formName, setFormName] = useState("");
  const [formDailyReport, setFormDailyReport] = useState(true);
  const [formInstantAlerts, setFormInstantAlerts] = useState(true);

  const headers = { Authorization: `Bearer ${token}` };

  const { data: recipients, isLoading: recipientsLoading } = useQuery<AlertRecipient[]>({
    queryKey: ["/api/alert-recipients"],
    queryFn: async () => {
      const res = await fetch("/api/alert-recipients", { headers });
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json();
    },
  });

  const addMutation = useMutation({
    mutationFn: async (data: { email: string; name: string; receiveDailyReport: boolean; receiveInstantAlerts: boolean }) => {
      const res = await fetch("/api/alert-recipients", {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message);
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/alert-recipients"] });
      toast({ title: "Recipient added" });
      resetForm();
    },
    onError: (err: any) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: number; data: Partial<AlertRecipient> }) => {
      const res = await fetch(`/api/alert-recipients/${id}`, {
        method: "PUT",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message);
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/alert-recipients"] });
      toast({ title: "Recipient updated" });
      resetForm();
    },
    onError: (err: any) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`/api/alert-recipients/${id}`, {
        method: "DELETE",
        headers,
      });
      if (!res.ok) throw new Error("Failed to delete");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/alert-recipients"] });
      toast({ title: "Recipient removed" });
    },
    onError: (err: any) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const sendReportMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/reports/daily", {
        method: "POST",
        headers,
      });
      if (!res.ok) throw new Error("Failed to send report");
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Daily report sent", description: "Report has been sent to all configured recipients" });
    },
    onError: (err: any) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const resetForm = () => {
    setFormEmail("");
    setFormName("");
    setFormDailyReport(true);
    setFormInstantAlerts(true);
    setEditingRecipient(null);
    setDialogOpen(false);
  };

  const openEdit = (r: AlertRecipient) => {
    setEditingRecipient(r);
    setFormEmail(r.email);
    setFormName(r.name);
    setFormDailyReport(r.receiveDailyReport);
    setFormInstantAlerts(r.receiveInstantAlerts);
    setDialogOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingRecipient) {
      updateMutation.mutate({
        id: editingRecipient.id,
        data: { email: formEmail, name: formName, receiveDailyReport: formDailyReport, receiveInstantAlerts: formInstantAlerts },
      });
    } else {
      addMutation.mutate({ email: formEmail, name: formName, receiveDailyReport: formDailyReport, receiveInstantAlerts: formInstantAlerts });
    }
  };

  const toggleDailyReport = (r: AlertRecipient) => {
    updateMutation.mutate({ id: r.id, data: { receiveDailyReport: !r.receiveDailyReport } });
  };

  const toggleInstantAlerts = (r: AlertRecipient) => {
    updateMutation.mutate({ id: r.id, data: { receiveInstantAlerts: !r.receiveInstantAlerts } });
  };

  const envVars = [
    { key: "SESSION_SECRET", desc: "JWT signing secret for authentication tokens", icon: Key, category: "Auth" },
    { key: "SMTP_HOST", desc: "SMTP server hostname (e.g., smtp.gmail.com)", icon: Mail, category: "Email" },
    { key: "SMTP_PORT", desc: "SMTP port (e.g., 587 for TLS)", icon: Mail, category: "Email" },
    { key: "SMTP_USER", desc: "SMTP authentication username", icon: Mail, category: "Email" },
    { key: "SMTP_PASS", desc: "SMTP authentication password", icon: Mail, category: "Email" },
    { key: "ALERT_TO_EMAIL", desc: "Fallback email for alerts (in addition to recipients below)", icon: Mail, category: "Email" },
    { key: "DATABASE_URL", desc: "PostgreSQL connection string (auto-configured)", icon: Server, category: "Database" },
  ];

  return (
    <div className="p-6 space-y-6" data-testid="settings-page">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <p className="text-muted-foreground text-sm mt-1">Configuration, alert recipients, and email reports</p>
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
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div>
              <CardTitle className="text-lg flex items-center gap-2">
                <Users className="w-5 h-5" />
                Email Recipients
              </CardTitle>
              <CardDescription className="mt-1">
                Manage who receives daily reports and instant down alerts. Add team members, support staff, or stakeholders.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => sendReportMutation.mutate()}
                disabled={sendReportMutation.isPending || !recipients?.length}
                data-testid="button-send-report"
              >
                <Send className="w-4 h-4 mr-2" />
                {sendReportMutation.isPending ? "Sending..." : "Send Report Now"}
              </Button>
              <Dialog open={dialogOpen} onOpenChange={(open) => { if (!open) resetForm(); setDialogOpen(open); }}>
                <DialogTrigger asChild>
                  <Button size="sm" data-testid="button-add-recipient">
                    <Plus className="w-4 h-4 mr-2" />
                    Add Recipient
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>{editingRecipient ? "Edit Recipient" : "Add Email Recipient"}</DialogTitle>
                    <DialogDescription>
                      {editingRecipient ? "Update the recipient details" : "Add someone to receive uptime reports and alerts via email"}
                    </DialogDescription>
                  </DialogHeader>
                  <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="recipient-name">Name</Label>
                      <Input
                        id="recipient-name"
                        placeholder="John Doe"
                        value={formName}
                        onChange={(e) => setFormName(e.target.value)}
                        required
                        data-testid="input-recipient-name"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="recipient-email">Email</Label>
                      <Input
                        id="recipient-email"
                        type="email"
                        placeholder="john@example.com"
                        value={formEmail}
                        onChange={(e) => setFormEmail(e.target.value)}
                        required
                        data-testid="input-recipient-email"
                      />
                    </div>
                    <div className="space-y-4 pt-2">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <Clock className="w-4 h-4 text-muted-foreground" />
                          <div>
                            <p className="text-sm font-medium">Daily Report</p>
                            <p className="text-xs text-muted-foreground">Receive a summary every day at 8 AM</p>
                          </div>
                        </div>
                        <Switch
                          checked={formDailyReport}
                          onCheckedChange={setFormDailyReport}
                          data-testid="switch-daily-report"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <Zap className="w-4 h-4 text-muted-foreground" />
                          <div>
                            <p className="text-sm font-medium">Instant Alerts</p>
                            <p className="text-xs text-muted-foreground">Get notified immediately when a site goes down or stays down for 5+ minutes</p>
                          </div>
                        </div>
                        <Switch
                          checked={formInstantAlerts}
                          onCheckedChange={setFormInstantAlerts}
                          data-testid="switch-instant-alerts"
                        />
                      </div>
                    </div>
                    <Button
                      type="submit"
                      className="w-full"
                      disabled={addMutation.isPending || updateMutation.isPending}
                      data-testid="button-submit-recipient"
                    >
                      {addMutation.isPending || updateMutation.isPending
                        ? "Saving..."
                        : editingRecipient
                        ? "Update Recipient"
                        : "Add Recipient"}
                    </Button>
                  </form>
                </DialogContent>
              </Dialog>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {recipientsLoading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : !recipients || recipients.length === 0 ? (
            <div className="text-center py-10">
              <Mail className="w-10 h-10 mx-auto text-muted-foreground/30 mb-3" />
              <p className="text-muted-foreground font-medium text-sm">No recipients configured</p>
              <p className="text-xs text-muted-foreground mt-1">
                Add team members to receive daily reports and instant down alerts
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto -mx-6">
              <div className="min-w-[550px] px-6">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead className="text-center">Daily Report</TableHead>
                      <TableHead className="text-center">Instant Alerts</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {recipients.map((r) => (
                      <TableRow key={r.id} data-testid={`row-recipient-${r.id}`}>
                        <TableCell className="font-medium text-sm">{r.name}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">{r.email}</TableCell>
                        <TableCell className="text-center">
                          <Switch
                            checked={r.receiveDailyReport}
                            onCheckedChange={() => toggleDailyReport(r)}
                            data-testid={`switch-daily-${r.id}`}
                          />
                        </TableCell>
                        <TableCell className="text-center">
                          <Switch
                            checked={r.receiveInstantAlerts}
                            onCheckedChange={() => toggleInstantAlerts(r)}
                            data-testid={`switch-instant-${r.id}`}
                          />
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => openEdit(r)}
                              data-testid={`button-edit-recipient-${r.id}`}
                            >
                              <Pencil className="w-4 h-4" />
                            </Button>
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button size="icon" variant="ghost" data-testid={`button-delete-recipient-${r.id}`}>
                                  <Trash2 className="w-4 h-4 text-destructive" />
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>Remove {r.name}?</AlertDialogTitle>
                                  <AlertDialogDescription>
                                    {r.name} will no longer receive daily reports or instant alerts.
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                                  <AlertDialogAction
                                    onClick={() => deleteMutation.mutate(r.id)}
                                    data-testid={`button-confirm-delete-recipient-${r.id}`}
                                  >
                                    Remove
                                  </AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Clock className="w-5 h-5" />
              Daily Report
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p>
              A comprehensive daily report is sent every day at <span className="font-medium text-foreground">8:00 AM</span> to all recipients with "Daily Report" enabled.
            </p>
            <p>The report includes:</p>
            <ul className="list-disc list-inside space-y-1 ml-1">
              <li>Total number of monitored sites</li>
              <li>How many are currently UP and DOWN</li>
              <li>A detailed list of any DOWN sites with reasons</li>
              <li>Response times for all UP sites</li>
            </ul>
            <p>
              You can also send a report immediately using the "Send Report Now" button above.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Zap className="w-5 h-5" />
              Instant Alerts
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p>
              Recipients with "Instant Alerts" enabled will receive emails in real-time for:
            </p>
            <ul className="list-disc list-inside space-y-1 ml-1">
              <li><span className="font-medium text-foreground">Site goes DOWN</span> - Immediate notification when a site becomes unreachable</li>
              <li><span className="font-medium text-foreground">5-minute critical alert</span> - If a site stays down for 5+ consecutive minutes, an urgent escalation email is sent</li>
              <li><span className="font-medium text-foreground">Site recovers</span> - Notification when a site comes back online</li>
            </ul>
            <p>
              Make sure SMTP settings are configured in the environment variables below for emails to work.
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Environment Variables</CardTitle>
          <CardDescription>
            Set these in the Replit Secrets tab or your .env file. SMTP variables are required for email delivery.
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
    </div>
  );
}
