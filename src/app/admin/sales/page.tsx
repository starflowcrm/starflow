"use client";

import { useCallback, useEffect, useState } from "react";
import { Download } from "lucide-react";
import { adminApi, getAdminToken } from "@/lib/adminApi";
import { AdminPage, shortDate, Stats, usd } from "@/components/admin/AdminPage";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { Select } from "@/components/ui/input";
import { Loading, Notice } from "@/components/ui/states";
import { downloadFile, errorMessage } from "@/lib/api";

interface Sale {
  id: number; agency_id: number; agency_name: string; star_count: number; usd_value: number;
  commission_amount: number; is_legacy: boolean; created_at: string | null; kind?: string;
}
interface Page { total: number; total_usd: number; total_commission: number; total_stars: number; legacy_count: number; tips?: number; tip_usd?: number; sales: Sale[] }

const PAGE = 50;

export default function SalesPage() {
  const [page, setPage] = useState<Page | null>(null);
  const [agencies, setAgencies] = useState<{ id: number; name: string }[]>([]);
  const [agencyId, setAgencyId] = useState(0);
  const [days, setDays] = useState(0);
  const [offset, setOffset] = useState(0);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      setPage(await adminApi.salesPage({ agency_id: agencyId || undefined, days: days || undefined, limit: PAGE, offset }));
    } catch (err) {
      setError(errorMessage(err, "Could not load sales"));
    }
  }, [agencyId, days, offset]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { adminApi.agencyList().then(setAgencies).catch(() => {}); }, []);

  const exportCsv = () =>
    downloadFile(adminApi.salesCsvPath({ agency_id: agencyId || undefined, days: days || undefined }), "starflow-sales.csv", getAdminToken())
      .catch((err) => setError(errorMessage(err, "Could not export")));

  return (
    <AdminPage title="Sales" actions={<Button variant="secondary" onClick={exportCsv}><Download />Export CSV</Button>}>
      <div className="grid gap-2 sm:grid-cols-2 md:max-w-xl">
        <Select aria-label="Agency" value={agencyId} onChange={(e) => { setAgencyId(Number(e.target.value)); setOffset(0); }}>
          <option value={0}>All agencies</option>
          {agencies.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </Select>
        <Select aria-label="Period" value={days} onChange={(e) => { setDays(Number(e.target.value)); setOffset(0); }}>
          <option value={0}>All time</option>
          <option value={7}>Last 7 days</option>
          <option value={30}>Last 30 days</option>
          <option value={90}>Last 90 days</option>
          <option value={365}>Last 12 months</option>
        </Select>
      </div>
      {error && <Notice onRetry={load}>{error}</Notice>}
      {!page && !error && <Loading />}
      {page && (
        <>
          <Stats
            items={[
              { label: "Sales", value: page.total },
              { label: "Volume", value: usd(page.total_usd) },
              { label: "Starflow fee", value: usd(page.total_commission) },
              { label: "Stars", value: page.total_stars },
              { label: "Tips", value: `${usd(page.tip_usd ?? 0)} (${page.tips ?? 0})` },
            ]}
          />
          <p className="text-muted-foreground">
            Totals cover every sale that matches, not only this page.
            {page.legacy_count > 0 && ` ${page.legacy_count} of them are older records kept from before the sales rebuild.`}
          </p>
          <DataTable
            rows={page.sales}
            rowKey={(s) => s.id}
            empty="No sales match"
            columns={[
              { label: "Agency", primary: true, render: (s) => <>{s.agency_name}{s.is_legacy && <span className="ml-2 text-xs font-normal text-muted-foreground">Older record</span>}</> },
              { label: "Kind", render: (s) => (s.kind === "tip" ? "Tip" : "Locked media") },
              { label: "Stars", align: "right", render: (s) => s.star_count },
              { label: "USD value", align: "right", render: (s) => usd(s.usd_value) },
              { label: "Starflow fee", align: "right", render: (s) => usd(s.commission_amount) },
              { label: "Date", align: "right", render: (s) => shortDate(s.created_at) },
            ]}
          />
          {page.total > PAGE && (
            <div className="flex items-center justify-between gap-3">
              <Button variant="secondary" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))}>Newer</Button>
              <span className="text-muted-foreground">{offset + 1} to {Math.min(offset + PAGE, page.total)} of {page.total}</span>
              <Button variant="secondary" disabled={offset + PAGE >= page.total} onClick={() => setOffset(offset + PAGE)}>Older</Button>
            </div>
          )}
        </>
      )}
    </AdminPage>
  );
}
