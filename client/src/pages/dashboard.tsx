import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Activity, CheckCircle, XCircle, Clock, Shield, Search, ArrowUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useState, useMemo } from "react";
import type { DomainWithStatus } from "@shared/schema";
import { formatDistanceToNow } from "date-fns";

export default function Dashboard() {
  const { token } = useAuth();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [sortBy, setSortBy] = useState<"name" | "status" | "responseTime">("name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const { data: domains, isLoading } = useQuery<DomainWithStatus[]>({
    queryKey: ["/api/status/latest"],
    queryFn: async () => {
      const res = await fetch("/api/status/latest", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json();
    },
    refetchInterval: 30000,
  });

  const stats = useMemo(() => {
    if (!domains) return { total: 0, up: 0, down: 0, avgResponse: 0 };
    const up = domains.filter((d) => d.latestCheck?.isUp).length;
    const down = domains.filter((d) => d.latestCheck && !d.latestCheck.isUp).length;
    const responseTimes = domains
      .filter((d) => d.latestCheck?.responseTimeMs)
      .map((d) => d.latestCheck!.responseTimeMs!);
    const avgResponse = responseTimes.length
      ? Math.round(responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length)
      : 0;
    return { total: domains.length, up, down, avgResponse };
  }, [domains]);

  const filteredDomains = useMemo(() => {
    if (!domains) return [];
    let result = domains.filter((d) => {
      const matchesSearch =
        d.name.toLowerCase().includes(search.toLowerCase()) ||
        d.url.toLowerCase().includes(search.toLowerCase()) ||
        (d.group || "").toLowerCase().includes(search.toLowerCase());
      const matchesFilter =
        filter === "all" ||
        (filter === "up" && d.latestCheck?.isUp) ||
        (filter === "down" && d.latestCheck && !d.latestCheck.isUp) ||
        (filter === "pending" && !d.latestCheck);
      return matchesSearch && matchesFilter;
    });

    result.sort((a, b) => {
      let cmp = 0;
      if (sortBy === "name") cmp = a.name.localeCompare(b.name);
      else if (sortBy === "status") {
        const aUp = a.latestCheck?.isUp ? 1 : 0;
        const bUp = b.latestCheck?.isUp ? 1 : 0;
        cmp = aUp - bUp;
      } else if (sortBy === "responseTime") {
        cmp = (a.latestCheck?.responseTimeMs || 0) - (b.latestCheck?.responseTimeMs || 0);
      }
      return sortDir === "asc" ? cmp : -cmp;
    });

    return result;
  }, [domains, search, filter, sortBy, sortDir]);

  const toggleSort = (field: typeof sortBy) => {
    if (sortBy === field) {
      setSortDir(sortDir === "asc" ? "desc" : "asc");
    } else {
      setSortBy(field);
      setSortDir("asc");
    }
  };

  if (isLoading) {
    return (
      <div className="p-6 space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
          <p className="text-muted-foreground text-sm mt-1">Overview of all monitored websites</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i}>
              <CardContent className="pt-6">
                <Skeleton className="h-4 w-24 mb-2" />
                <Skeleton className="h-8 w-16" />
              </CardContent>
            </Card>
          ))}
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
    <div className="p-6 space-y-6" data-testid="dashboard-page">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
        <p className="text-muted-foreground text-sm mt-1">Overview of all monitored websites</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between gap-1">
              <div>
                <p className="text-sm text-muted-foreground">Total Sites</p>
                <p className="text-2xl font-bold" data-testid="text-total-sites">{stats.total}</p>
              </div>
              <div className="w-10 h-10 rounded-md bg-primary/10 flex items-center justify-center">
                <Activity className="w-5 h-5 text-primary" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between gap-1">
              <div>
                <p className="text-sm text-muted-foreground">Sites Up</p>
                <p className="text-2xl font-bold text-status-online" data-testid="text-sites-up">{stats.up}</p>
              </div>
              <div className="w-10 h-10 rounded-md bg-status-online/10 flex items-center justify-center">
                <CheckCircle className="w-5 h-5 text-status-online" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between gap-1">
              <div>
                <p className="text-sm text-muted-foreground">Sites Down</p>
                <p className="text-2xl font-bold text-status-busy" data-testid="text-sites-down">{stats.down}</p>
              </div>
              <div className="w-10 h-10 rounded-md bg-status-busy/10 flex items-center justify-center">
                <XCircle className="w-5 h-5 text-status-busy" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between gap-1">
              <div>
                <p className="text-sm text-muted-foreground">Avg Response</p>
                <p className="text-2xl font-bold" data-testid="text-avg-response">{stats.avgResponse}ms</p>
              </div>
              <div className="w-10 h-10 rounded-md bg-primary/10 flex items-center justify-center">
                <Clock className="w-5 h-5 text-primary" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <CardTitle className="text-lg">Monitored Websites</CardTitle>
            <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto">
              <div className="relative flex-1 sm:flex-initial">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  placeholder="Search domains..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9 w-full sm:w-[200px]"
                  data-testid="input-search-domains"
                />
              </div>
              <Select value={filter} onValueChange={setFilter}>
                <SelectTrigger className="w-[120px]" data-testid="select-filter">
                  <SelectValue placeholder="Filter" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All</SelectItem>
                  <SelectItem value="up">Up</SelectItem>
                  <SelectItem value="down">Down</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {filteredDomains.length === 0 ? (
            <div className="text-center py-12">
              <Activity className="w-12 h-12 mx-auto text-muted-foreground/30 mb-4" />
              <p className="text-muted-foreground font-medium">No domains found</p>
              <p className="text-sm text-muted-foreground mt-1">
                {search || filter !== "all" ? "Try adjusting your search or filter" : "Add some domains to start monitoring"}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto -mx-6">
              <div className="min-w-[700px] px-6">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>
                        <Button variant="ghost" size="sm" className="gap-1 -ml-3 font-medium" onClick={() => toggleSort("name")} data-testid="button-sort-name">
                          Domain <ArrowUpDown className="w-3 h-3" />
                        </Button>
                      </TableHead>
                      <TableHead>
                        <Button variant="ghost" size="sm" className="gap-1 -ml-3 font-medium" onClick={() => toggleSort("status")} data-testid="button-sort-status">
                          Status <ArrowUpDown className="w-3 h-3" />
                        </Button>
                      </TableHead>
                      <TableHead>Code</TableHead>
                      <TableHead>
                        <Button variant="ghost" size="sm" className="gap-1 -ml-3 font-medium" onClick={() => toggleSort("responseTime")} data-testid="button-sort-response">
                          Response <ArrowUpDown className="w-3 h-3" />
                        </Button>
                      </TableHead>
                      <TableHead>SSL</TableHead>
                      <TableHead>Last Checked</TableHead>
                      <TableHead>Group</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredDomains.map((domain) => {
                      const check = domain.latestCheck;
                      return (
                        <TableRow key={domain.id} data-testid={`row-domain-${domain.id}`}>
                          <TableCell>
                            <div>
                              <p className="font-medium text-sm">{domain.name}</p>
                              <p className="text-xs text-muted-foreground truncate max-w-[200px]">{domain.url}</p>
                            </div>
                          </TableCell>
                          <TableCell>
                            {!check ? (
                              <Badge variant="secondary">Pending</Badge>
                            ) : check.isUp ? (
                              <Badge className="bg-status-online/15 text-status-online border-status-online/20">UP</Badge>
                            ) : (
                              <Badge variant="destructive">DOWN</Badge>
                            )}
                          </TableCell>
                          <TableCell>
                            <span className="text-sm font-mono">{check?.statusCode || "-"}</span>
                          </TableCell>
                          <TableCell>
                            <span className="text-sm font-mono">
                              {check?.responseTimeMs != null ? `${check.responseTimeMs}ms` : "-"}
                            </span>
                          </TableCell>
                          <TableCell>
                            {check?.sslDaysLeft != null ? (
                              <div className="flex items-center gap-1.5">
                                <Shield className={`w-3.5 h-3.5 ${check.sslDaysLeft < 30 ? "text-status-away" : "text-status-online"}`} />
                                <span className="text-sm">{check.sslDaysLeft}d</span>
                              </div>
                            ) : (
                              <span className="text-sm text-muted-foreground">-</span>
                            )}
                          </TableCell>
                          <TableCell>
                            <span className="text-sm text-muted-foreground">
                              {check?.checkedAt
                                ? formatDistanceToNow(new Date(check.checkedAt), { addSuffix: true })
                                : "Never"}
                            </span>
                          </TableCell>
                          <TableCell>
                            {domain.group ? (
                              <Badge variant="secondary" className="text-xs">{domain.group}</Badge>
                            ) : (
                              <span className="text-sm text-muted-foreground">-</span>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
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
