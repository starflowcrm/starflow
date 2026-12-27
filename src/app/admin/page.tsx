"use client";

import { useCallback, useEffect, useState } from "react";
import { adminApi } from "@/lib/adminApi";
import { AdminPage, shortDate, Stats, usd } from "@/components/admin/AdminPage";
import { SeriesChart } from "@/components/admin/SeriesChart";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { DataTable } from "@/components/ui/data-table";
import { Loading, Notice } from "@/components/ui/states";
import { errorMessage } from "@/lib/api";
import Link from "next/link";
import { useRouter } from "next/navigation";

interface Stats {
  total_agencies: number;
  active_subscriptions: number;
  mrr: number;
  total_credit_balance: number;
  total_commission_earned: number;
  total_sales_count: number;
}

interface AgencySummary {
  id: number;
  name: string;
  email: string;
  subscription_status: string | null;
  comped?: boolean;
  account_count: number;
  credit_balance: number;
  created_at: string | null;
}

export default function AdminDashboard() {
  const router = useRouter();
  const [stats, setStats] = useState<Stats | null>(null);
  const [agencies, setAgencies] = useState<AgencySummary[]>([]);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [overview, setOverview] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [statsData, agencyData] = await Promise.all([adminApi.getStats(), adminApi.getAgencies()]);
      setStats(statsData);
      adminApi.overview(90, "week").then(setOverview).catch(() => {});
      setAgencies(agencyData.slice(0, 10));
    } catch (err) {
      setError(errorMessage(err, "Could not load the dashboard"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <AdminPage title="Dashboard">
      {error && <Notice onRetry={load}>{error}</Notice>}
      {loading && <Loading />}
      {stats && (
        <Stats
          items={[
            { label: "Total agencies", value: stats.total_agencies },
            { label: "Active subscriptions", value: stats.active_subscriptions },
            { label: "Monthly revenue", value: usd(stats.mrr) },
            { label: "Starflow fees in total", value: usd(stats.total_commission_earned) },
          ]}
        />
      )}
      {overview && (
        <>
          <Stats
            items={[
              { label: "Paying", value: overview.plans.paying },
              { label: "Comped", value: overview.plans.comped },
              { label: "Unpaid", value: overview.plans.unpaid },
              { label: "Solo creators", value: overview.solo_creators },
            ]}
          />
          <Stats
            items={[
              { label: "Sales volume, 90 days", value: usd(overview.sales_volume) },
              { label: "Starflow fees, 90 days", value: usd(overview.commission_revenue) },
              { label: "Signups, 90 days", value: overview.signups_by_week.reduce((n: number, w: { count: number }) => n + w.count, 0) },
              { label: "Deletion requests", value: overview.deletion_requests },
            ]}
          />
          <div className="grid gap-3 lg:grid-cols-3">
            <SeriesChart title="Signups by week" points={overview.signups_by_week.map((w: { bucket: string; count: number }) => ({ bucket: w.bucket, value: w.count }))} />
            <SeriesChart title="Sales volume by week" format={usd} points={(overview.sales_series ?? []).map((w: { bucket: string; volume: number }) => ({ bucket: w.bucket, value: w.volume }))} />
            <SeriesChart title="Starflow fees by week" format={usd} points={(overview.sales_series ?? []).map((w: { bucket: string; commission: number }) => ({ bucket: w.bucket, value: w.commission }))} />
          </div>
          {!overview.mail_configured && (
            <Notice tone="info">Email sending is not set up. Password reset links wait under <Link href="/admin/reset-links" className="font-semibold underline">Links</Link>.</Notice>
          )}
        </>
      )}
      {!loading && !error && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Recent agencies</h2>
            <Link href="/admin/agencies" className="py-3 font-medium text-brand underline-offset-2 hover:underline">View all</Link>
          </div>
          <DataTable
            rows={agencies}
            rowKey={(a) => a.id}
            rowLabel={(a) => `Open ${a.name}`}
            onRowClick={(a) => router.push(`/admin/agencies/${a.id}`)}
            empty="No agencies yet"
            columns={[
              { label: "Name", primary: true, render: (a) => a.name },
              { label: "Email", render: (a) => a.email },
              { label: "Status", render: (a) => <StatusBadge status={a.comped ? "comped" : a.subscription_status} /> },
              { label: "Accounts", align: "right", render: (a) => a.account_count },
              { label: "Credit balance", align: "right", render: (a) => usd(a.credit_balance) },
              { label: "Joined", align: "right", render: (a) => shortDate(a.created_at) },
            ]}
          />
        </section>
      )}
    </AdminPage>
  );
}
