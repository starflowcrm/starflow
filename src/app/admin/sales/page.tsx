"use client";

import { useCallback, useEffect, useState } from "react";
import { adminApi } from "@/lib/adminApi";
import { AdminPage, shortDate, usd } from "@/components/admin/AdminPage";
import { DataTable } from "@/components/ui/data-table";
import { Loading, Notice } from "@/components/ui/states";
import { errorMessage } from "@/lib/api";

interface Sale {
  id: number;
  agency_id: number;
  agency_name: string;
  star_count: number;
  usd_value: number;
  commission_amount: number;
  created_at: string | null;
}

export default function SalesPage() {
  const [sales, setSales] = useState<Sale[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setSales(await adminApi.getSales({ limit: 100 }));
    } catch (err) {
      setError(errorMessage(err, "Could not load sales"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const totalUsd = sales.reduce((s, x) => s + x.usd_value, 0);
  const totalCommission = sales.reduce((s, x) => s + x.commission_amount, 0);
  const totalStars = sales.reduce((s, x) => s + x.star_count, 0);

  return (
    <AdminPage title="Sales">
      {error && <Notice onRetry={load}>{error}</Notice>}
      {loading && <Loading />}
      {!loading && !error && (
        <DataTable
          rows={sales}
          rowKey={(s) => s.id}
          empty="No sales yet"
          columns={[
            { label: "Agency", primary: true, render: (s) => s.agency_name },
            { label: "Stars", align: "right", render: (s) => s.star_count },
            { label: "USD value", align: "right", render: (s) => usd(s.usd_value) },
            { label: "Commission (5%)", align: "right", render: (s) => usd(s.commission_amount) },
            { label: "Date", align: "right", render: (s) => shortDate(s.created_at) },
          ]}
          footer={["Totals", totalStars, usd(totalUsd), usd(totalCommission), ""]}
        />
      )}
    </AdminPage>
  );
}
