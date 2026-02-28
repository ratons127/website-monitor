import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { Plus, Pencil, Trash2, Globe, Power, PowerOff } from "lucide-react";
import type { Domain } from "@shared/schema";

export default function DomainsPage() {
  const { token } = useAuth();
  const { toast } = useToast();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingDomain, setEditingDomain] = useState<Domain | null>(null);
  const [formUrl, setFormUrl] = useState("");
  const [formName, setFormName] = useState("");
  const [formGroup, setFormGroup] = useState("");

  const headers = { Authorization: `Bearer ${token}` };

  const { data: domains, isLoading } = useQuery<Domain[]>({
    queryKey: ["/api/domains"],
    queryFn: async () => {
      const res = await fetch("/api/domains", { headers });
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json();
    },
  });

  const addMutation = useMutation({
    mutationFn: async (data: { url: string; name: string; group?: string }) => {
      const res = await fetch("/api/domains", {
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
      queryClient.invalidateQueries({ queryKey: ["/api/domains"] });
      queryClient.invalidateQueries({ queryKey: ["/api/status/latest"] });
      toast({ title: "Domain added", description: "Monitoring will begin shortly" });
      resetForm();
    },
    onError: (err: any) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: number; data: Partial<Domain> }) => {
      const res = await fetch(`/api/domains/${id}`, {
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
      queryClient.invalidateQueries({ queryKey: ["/api/domains"] });
      queryClient.invalidateQueries({ queryKey: ["/api/status/latest"] });
      toast({ title: "Domain updated" });
      resetForm();
    },
    onError: (err: any) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`/api/domains/${id}`, {
        method: "DELETE",
        headers,
      });
      if (!res.ok) throw new Error("Failed to delete");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/domains"] });
      queryClient.invalidateQueries({ queryKey: ["/api/status/latest"] });
      toast({ title: "Domain deleted" });
    },
    onError: (err: any) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const resetForm = () => {
    setFormUrl("");
    setFormName("");
    setFormGroup("");
    setEditingDomain(null);
    setDialogOpen(false);
  };

  const openEdit = (domain: Domain) => {
    setEditingDomain(domain);
    setFormUrl(domain.url);
    setFormName(domain.name);
    setFormGroup(domain.group || "");
    setDialogOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingDomain) {
      updateMutation.mutate({
        id: editingDomain.id,
        data: { url: formUrl, name: formName, group: formGroup || null },
      });
    } else {
      addMutation.mutate({ url: formUrl, name: formName, group: formGroup || undefined });
    }
  };

  const toggleEnabled = (domain: Domain) => {
    updateMutation.mutate({
      id: domain.id,
      data: { enabled: !domain.enabled },
    });
  };

  if (isLoading) {
    return (
      <div className="p-6 space-y-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Domains</h1>
            <p className="text-muted-foreground text-sm mt-1">Manage your monitored websites</p>
          </div>
        </div>
        <Card>
          <CardContent className="pt-6">
            <div className="space-y-3">
              {[1, 2, 3, 4, 5].map((i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6" data-testid="domains-page">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Domains</h1>
          <p className="text-muted-foreground text-sm mt-1">Manage your monitored websites</p>
        </div>
        <Dialog open={dialogOpen} onOpenChange={(open) => { if (!open) resetForm(); setDialogOpen(open); }}>
          <DialogTrigger asChild>
            <Button data-testid="button-add-domain">
              <Plus className="w-4 h-4 mr-2" />
              Add Domain
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editingDomain ? "Edit Domain" : "Add Domain"}</DialogTitle>
              <DialogDescription>
                {editingDomain ? "Update the domain details" : "Add a new website to monitor"}
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="domain-url">URL</Label>
                <Input
                  id="domain-url"
                  placeholder="https://example.com"
                  value={formUrl}
                  onChange={(e) => setFormUrl(e.target.value)}
                  required
                  data-testid="input-domain-url"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="domain-name">Name</Label>
                <Input
                  id="domain-name"
                  placeholder="My Website"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  required
                  data-testid="input-domain-name"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="domain-group">Group / Tag (optional)</Label>
                <Input
                  id="domain-group"
                  placeholder="e.g. Client A, Server-1"
                  value={formGroup}
                  onChange={(e) => setFormGroup(e.target.value)}
                  data-testid="input-domain-group"
                />
              </div>
              <Button
                type="submit"
                className="w-full"
                disabled={addMutation.isPending || updateMutation.isPending}
                data-testid="button-submit-domain"
              >
                {addMutation.isPending || updateMutation.isPending
                  ? "Saving..."
                  : editingDomain
                  ? "Update Domain"
                  : "Add Domain"}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardContent className="pt-6">
          {!domains || domains.length === 0 ? (
            <div className="text-center py-12">
              <Globe className="w-12 h-12 mx-auto text-muted-foreground/30 mb-4" />
              <p className="text-muted-foreground font-medium">No domains yet</p>
              <p className="text-sm text-muted-foreground mt-1">Click "Add Domain" to start monitoring</p>
            </div>
          ) : (
            <div className="overflow-x-auto -mx-6">
              <div className="min-w-[600px] px-6">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>URL</TableHead>
                      <TableHead>Group</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {domains.map((domain) => (
                      <TableRow key={domain.id} data-testid={`row-manage-domain-${domain.id}`}>
                        <TableCell className="font-medium">{domain.name}</TableCell>
                        <TableCell>
                          <span className="text-sm text-muted-foreground truncate block max-w-[250px]">{domain.url}</span>
                        </TableCell>
                        <TableCell>
                          {domain.group ? (
                            <Badge variant="secondary" className="text-xs">{domain.group}</Badge>
                          ) : (
                            <span className="text-muted-foreground text-sm">-</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge variant={domain.enabled ? "default" : "secondary"}>
                            {domain.enabled ? "Enabled" : "Disabled"}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => toggleEnabled(domain)}
                              data-testid={`button-toggle-${domain.id}`}
                            >
                              {domain.enabled ? <PowerOff className="w-4 h-4" /> : <Power className="w-4 h-4" />}
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => openEdit(domain)}
                              data-testid={`button-edit-${domain.id}`}
                            >
                              <Pencil className="w-4 h-4" />
                            </Button>
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button size="icon" variant="ghost" data-testid={`button-delete-${domain.id}`}>
                                  <Trash2 className="w-4 h-4 text-destructive" />
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>Delete {domain.name}?</AlertDialogTitle>
                                  <AlertDialogDescription>
                                    This will permanently delete this domain and all its monitoring history.
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                                  <AlertDialogAction
                                    onClick={() => deleteMutation.mutate(domain.id)}
                                    data-testid={`button-confirm-delete-${domain.id}`}
                                  >
                                    Delete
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
    </div>
  );
}
