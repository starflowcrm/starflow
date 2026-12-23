"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { adminApi } from "@/lib/adminApi";
import { AdminPage, shortDate, usd } from "@/components/admin/AdminPage";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { DataTable } from "@/components/ui/data-table";
import { Loading, Notice } from "@/components/ui/states";
import { Input } from "@/components/ui/input";
import { errorMessage } from "@/lib/api";

interface Agency {
  id: number;
  name: string;
  email: string;
  subscription_status: string | null;
  comped?: boolean;
  account_count: number;
  team_member_count: number;
  credit_balance: number;
  total_sales_usd: number;
  total_commission_usd: number;
  created_at: string | null;
}

export default function AgenciesPage() {
  const router = useRouter();
  const [agencies, setAgencies] = useState<Agency[]>([]);
  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setAgencies(await adminApi.getAgencies());
    } catch (err) {
      setError(errorMessage(err, "Could not load agencies"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = agencies.filter(
    (a) =>
      a.name.toLowerCase().includes(search.toLowerCase()) ||
      a.email.toLowerCase().includes(search.toLowerCase())
  );

  const monthly = (a: Agency) =>
    a.subscription_status === "active" && !a.comped ? 29.99 + Math.max(0, a.account_count - 1) * 4.99 : 0;

  return (
    <AdminPage
      title="Agencies"
      actions={
        <Input type="search" aria-label="Search agencies" value={search} onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name or email" className="md:w-72" />
      }
    >
      {error && <Notice onRetry={load}>{error}</Notice>}
      {loading && <Loading />}
      {!loading && !error && (
        <DataTable
          rows={filtered}
          rowKey={(a) => a.id}
          rowLabel={(a) => `Open ${a.name}`}
          onRowClick={(a) => router.push(`/admin/agencies/${a.id}`)}
          empty={search ? "No agencies match your search" : "No agencies yet"}
          columns={[
            { label: "Name", primary: true, render: (a) => a.name },
            { label: "Email", render: (a) => a.email },
            { label: "Status", render: (a) => <StatusBadge status={a.comped ? "comped" : a.subscription_status} /> },
            { label: "Accounts", align: "right", render: (a) => a.account_count },
            { label: "Team", align: "right", render: (a) => a.team_member_count },
            { label: "Credit balance", align: "right", render: (a) => usd(a.credit_balance) },
            { label: "Monthly", align: "right", render: (a) => usd(monthly(a)) },
            { label: "Joined", align: "right", render: (a) => shortDate(a.created_at) },
          ]}
        />
      )}
    </AdminPage>
  );
}
