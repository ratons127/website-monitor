import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertTriangle, ArrowDown, ArrowUp } from "lucide-react";
import { formatDistanceToNow, format } from "date-fns";
import type { Incident } from "@shared/schema";

type IncidentWithDomain = Incident & { domainUrl?: string; domainName?: string };

export default function IncidentsPage() {
  const { token } = useAuth();

  const { data: incidents, isLoading } = useQuery<IncidentWithDomain[]>({
    queryKey: ["/api/incidents"],
    queryFn: async () => {
      const res = await fetch("/api/incidents", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json();
    },
    refetchInterval: 30000,
  });

  if (isLoading) {
    return (
      <div className="p-6 space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Incidents</h1>
          <p className="text-muted-foreground text-sm mt-1">Status change history for your monitored sites</p>
        </div>
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i}>
              <CardContent className="pt-6">
                <Skeleton className="h-16 w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6" data-testid="incidents-page">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Incidents</h1>
        <p className="text-muted-foreground text-sm mt-1">Status change history for your monitored sites</p>
      </div>

      {!incidents || incidents.length === 0 ? (
        <Card>
          <CardContent className="pt-6">
            <div className="text-center py-12">
              <AlertTriangle className="w-12 h-12 mx-auto text-muted-foreground/30 mb-4" />
              <p className="text-muted-foreground font-medium">No incidents yet</p>
              <p className="text-sm text-muted-foreground mt-1">
                Incidents will appear here when a site changes status
              </p>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {incidents.map((incident) => {
            const isDown = incident.newStatus === "DOWN";
            return (
              <Card key={incident.id} data-testid={`card-incident-${incident.id}`}>
                <CardContent className="pt-5 pb-5">
                  <div className="flex items-start gap-4">
                    <div className={`w-9 h-9 rounded-md flex items-center justify-center flex-shrink-0 ${
                      isDown
                        ? "bg-status-busy/10"
                        : "bg-status-online/10"
                    }`}>
                      {isDown ? (
                        <ArrowDown className="w-4 h-4 text-status-busy" />
                      ) : (
                        <ArrowUp className="w-4 h-4 text-status-online" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <span className="font-medium text-sm">{incident.domainName || "Unknown"}</span>
                        <Badge variant={isDown ? "destructive" : "secondary"} className={!isDown ? "bg-status-online/15 text-status-online border-status-online/20" : ""}>
                          {incident.oldStatus} → {incident.newStatus}
                        </Badge>
                      </div>
                      {incident.message && (
                        <p className="text-sm text-muted-foreground mb-1">{incident.message}</p>
                      )}
                      <p className="text-xs text-muted-foreground">
                        {incident.createdAt
                          ? `${format(new Date(incident.createdAt), "MMM d, yyyy HH:mm:ss")} (${formatDistanceToNow(new Date(incident.createdAt), { addSuffix: true })})`
                          : "Unknown time"}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
