"use client";

import { useCallback, useEffect, useState } from "react";
import { adminApi } from "@/lib/adminApi";
import { AdminPage } from "@/components/admin/AdminPage";
import { Cards, Charts, InfoSheet, TableBlock, type Metrics, type SectionData, type Table } from "@/components/analytics/Sections";
import { Select } from "@/components/ui/input";
import { Loading, Notice } from "@/components/ui/states";
import { errorMessage } from "@/lib/api";
import glossary from "@/lib/metricsGlossary.json";

const metrics = glossary.metrics as Metrics;
const SECTIONS = [
  ["overview", "Overview"], ["revenue", "Earnings"], ["tips", "Tips"], ["vault", "Vault items"], ["pricing", "Offers and pricing"],
  ["scripts", "Scripts"], ["chatters", "Chatters"], ["fans", "Fans"], ["conversations", "Conversations"], ["channels", "Channels"],
  ["selling", "Games and menu"], ["health", "Account health"], ["report", "Payout report"],
];
const COLS = [
  { k: "name", label: "Agency", fmt: "text", m: "" }, { k: "accounts", label: "Accounts", fmt: "int", m: "" },
  { k: "stars", label: "Stars", fmt: "stars", m: "revenue" }, { k: "usd", label: "About", fmt: "usd", m: "usd" },
  { k: "sales", label: "Sales", fmt: "int", m: "sales" }, { k: "paying_fans", label: "Fans who paid", fmt: "int", m: "paying_fans" },
  { k: "messages_in", label: "Messages in", fmt: "int", m: "messages_in" }, { k: "messages_sent", label: "Messages sent", fmt: "int", m: "messages_sent" },
];

interface AgencyRow { agency_id: number; name: string; [k: string]: number | string }

export default function AdminAnalyticsPage() {
  const [days, setDays] = useState(30);
  const [rows, setRows] = useState<AgencyRow[] | null>(null);
  const [agencyId, setAgencyId] = useState(0);
  const [section, setSection] = useState("overview");
  const [data, setData] = useState<SectionData | null>(null);
  const [info, setInfo] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      setRows((await adminApi.analyticsAgencies(days)).rows);
      setData(agencyId ? await adminApi.analyticsSection(agencyId, section, days) : null);
    } catch (err) {
      setError(errorMessage(err, "Could not load analytics"));
    }
  }, [days, agencyId, section]);

  useEffect(() => { load(); }, [load]);

  const across: Table | null = rows && { key: "agencies", title: "All agencies", m: "", empty: "No agency yet.", cols: COLS, rows };

  return (
    <AdminPage title="Analytics">
      <p className="text-muted-foreground">Numbers only. Fans show as a number, never a name, and no message text is shown here. Days are in UTC in the first table and in the agency&apos;s own timezone below it.</p>
      <div className="grid gap-2 sm:grid-cols-3 md:max-w-3xl">
        <Select aria-label="Period" value={days} onChange={(e) => setDays(Number(e.target.value))}>
          <option value={7}>Last 7 days</option>
          <option value={30}>Last 30 days</option>
          <option value={90}>Last 90 days</option>
          <option value={365}>Last 12 months</option>
        </Select>
        <Select aria-label="Agency" value={agencyId} onChange={(e) => { setAgencyId(Number(e.target.value)); setData(null); }}>
          <option value={0}>Pick an agency for the full breakdown</option>
          {(rows ?? []).map((r) => <option key={r.agency_id} value={r.agency_id}>{r.name}</option>)}
        </Select>
        {agencyId > 0 && (
          <Select aria-label="Section" value={section} onChange={(e) => { setSection(e.target.value); setData(null); }}>
            {SECTIONS.map(([k, title]) => <option key={k} value={k}>{title}</option>)}
          </Select>
        )}
      </div>
      {error && <Notice onRetry={load}>{error}</Notice>}
      {!rows && !error && <Loading />}
      {across && <TableBlock table={across} metrics={metrics} onInfo={setInfo} />}
      {agencyId > 0 && !data && !error && <Loading />}
      {data && (
        <div className="space-y-5">
          <h2 className="text-xl font-semibold">{rows?.find((r) => r.agency_id === agencyId)?.name}: {data.title}</h2>
          <p className="text-sm text-muted-foreground">{data.scope.from} to {data.scope.to}, days in {data.scope.timezone} time. Dollar amounts are an estimate at ${data.scope.usd_per_star} per Star.</p>
          <Cards cards={data.cards} metrics={metrics} compare onInfo={setInfo} />
          <Charts charts={data.charts} metrics={metrics} onInfo={setInfo} />
          {data.tables.map((t) => <TableBlock key={`${data.key}-${t.key}`} table={t} metrics={metrics} onInfo={setInfo} />)}
        </div>
      )}
      {info && metrics[info] && <InfoSheet metric={metrics[info]} onClose={() => setInfo("")} />}
    </AdminPage>
  );
}
