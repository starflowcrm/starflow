"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { SlidersHorizontal } from "lucide-react";
import { adminApi } from "@/lib/adminApi";
import { AdminPage, shortDate, usd } from "@/components/admin/AdminPage";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loading, Notice } from "@/components/ui/states";
import { errorMessage } from "@/lib/api";

interface Agency {
  id: number; name: string; email: string; kind: string | null; plan: "paying" | "comped" | "unpaid";
  subscription_status: string | null; credit_balance: number; created_at: string | null; deletion_requested: boolean;
  accounts_connected: number; accounts_dead: number; chatters: number; sales: number; sales_volume: number;
  commission: number; last_activity: string | null;
}

const SORTS: Record<string, { label: string; value: (a: Agency) => number | string }> = {
  last_activity: { label: "Last activity", value: (a) => a.last_activity ?? "" },
  sales_volume: { label: "Sales volume", value: (a) => a.sales_volume },
  commission: { label: "Starflow fee", value: (a) => a.commission },
  accounts_connected: { label: "Connected accounts", value: (a) => a.accounts_connected },
  created_at: { label: "Newest signup", value: (a) => a.created_at ?? "" },
  credit_balance: { label: "Credit balance", value: (a) => a.credit_balance },
};

export default function AgenciesPage() {
  const router = useRouter();
  const [agencies, setAgencies] = useState<Agency[]>([]);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("last_activity");
  const [plan, setPlan] = useState("");
  const [sheet, setSheet] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setAgencies(await adminApi.agencyList());
    } catch (err) {
      setError(errorMessage(err, "Could not load agencies"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const value = SORTS[sort].value;
    return agencies
      .filter((a) => (!q || a.name.toLowerCase().includes(q) || a.email.toLowerCase().includes(q)) && (!plan || a.plan === plan))
      .sort((a, b) => (value(a) < value(b) ? 1 : value(a) > value(b) ? -1 : 0));
  }, [agencies, search, sort, plan]);

  const controls = (
    <>
      <div className="space-y-1.5">
        <Label htmlFor="agency-sort">Sort by</Label>
        <Select id="agency-sort" value={sort} onChange={(e) => setSort(e.target.value)}>
          {Object.entries(SORTS).map(([key, s]) => <option key={key} value={key}>{s.label}</option>)}
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="agency-plan">Plan</Label>
        <Select id="agency-plan" value={plan} onChange={(e) => setPlan(e.target.value)}>
          <option value="">All plans</option>
          <option value="paying">Paying</option>
          <option value="comped">Comped</option>
          <option value="unpaid">Unpaid</option>
        </Select>
      </div>
    </>
  );

  return (
    <AdminPage title="Agencies">
      <div className="flex gap-2">
        <Input type="search" aria-label="Search agencies" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or email" className="min-w-0 flex-1 md:max-w-72" />
        <Button variant="secondary" className="md:hidden" onClick={() => setSheet(true)} aria-haspopup="dialog"><SlidersHorizontal />Sort and filter</Button>
        <div className="hidden items-end gap-2 md:flex [&_label]:sr-only">{controls}</div>
      </div>
      {error && <Notice onRetry={load}>{error}</Notice>}
      {loading && <Loading />}
      {!loading && !error && (
        <DataTable
          rows={rows}
          rowKey={(a) => a.id}
          rowLabel={(a) => `Open ${a.name}`}
          onRowClick={(a) => router.push(`/admin/agencies/${a.id}`)}
          empty={search || plan ? "No agencies match" : "No agencies yet"}
          columns={[
            { label: "Name", primary: true, render: (a) => <>{a.name}{a.kind === "solo" && <span className="ml-2 text-xs font-normal text-muted-foreground">Solo</span>}{a.deletion_requested && <span className="ml-2 text-xs font-normal text-destructive">Deletion requested</span>}</> },
            { label: "Plan", render: (a) => <StatusBadge status={a.plan === "comped" ? "comped" : a.subscription_status} /> },
            { label: "Accounts", align: "right", render: (a) => (a.accounts_dead ? `${a.accounts_connected} (${a.accounts_dead} dead)` : a.accounts_connected) },
            { label: "Chatters", align: "right", render: (a) => a.chatters },
            { label: "Sales volume", align: "right", render: (a) => usd(a.sales_volume) },
            { label: "Starflow fee", align: "right", render: (a) => usd(a.commission) },
            { label: "Credit", align: "right", render: (a) => usd(a.credit_balance) },
            { label: "Last activity", align: "right", render: (a) => shortDate(a.last_activity) },
          ]}
        />
      )}
      <Dialog open={sheet} onOpenChange={setSheet}>
        <DialogContent>
          <DialogHeader><DialogTitle>Sort and filter</DialogTitle></DialogHeader>
          <div className="mt-4 space-y-4">
            {sheet && controls}
            <Button className="w-full" onClick={() => setSheet(false)}>Show {rows.length} agencies</Button>
          </div>
        </DialogContent>
      </Dialog>
    </AdminPage>
  );
}
