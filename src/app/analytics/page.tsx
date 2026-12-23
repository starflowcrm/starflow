"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Download } from "lucide-react";
import { AppShell } from "@/components/shell/AppShell";
import { AccountsCompare, ChattersCompare, Overview, PERIODS, TopFans, type ChatterStats, type Summary } from "@/components/AnalyticsView";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { Loading, Notice } from "@/components/ui/states";
import { analyticsApi, errorMessage, getAuthData } from "@/lib/api";

function Analytics() {
  const router = useRouter();
  const params = useSearchParams();
  const [period, setPeriod] = useState(1);
  const [accountId, setAccountId] = useState<number | undefined>(params.get("account") ? Number(params.get("account")) : undefined);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [agencyWide, setAgencyWide] = useState<Summary | null>(null);
  const [chatters, setChatters] = useState<ChatterStats | null>(null);
  const [error, setError] = useState("");
  const { days, bucket } = PERIODS[period];

  const load = useCallback(async () => {
    setError("");
    try {
      const [all, people] = await Promise.all([analyticsApi.summary({ days, bucket }), analyticsApi.chatters(days)]);
      setAgencyWide(all);
      setChatters(people);
      setSummary(accountId ? await analyticsApi.summary({ days, bucket, account_id: accountId }) : all);
    } catch (err) {
      setError(errorMessage(err, "Could not load analytics"));
    }
  }, [days, bucket, accountId]);

  useEffect(() => {
    const auth = getAuthData();
    if (!auth?.token) { router.replace("/login"); return; }
    if (auth.role !== "agency") { router.replace("/inbox"); return; }
    load();
  }, [router, load]);

  const exportCsv = (kind: "series" | "accounts" | "chatters") =>
    analyticsApi.exportCsv(kind, days, bucket).catch((err) => setError(errorMessage(err, "Could not export")));

  return (
    <AppShell title="Analytics" description="Revenue from paid unlocks, messages, new fans and reply times.">
      <div className="space-y-6">
        <div className="grid gap-3 sm:grid-cols-2">
          <Select aria-label="Period" value={period} onChange={(e) => setPeriod(Number(e.target.value))}>
            {PERIODS.map((p, i) => <option key={p.label} value={i}>{p.label}</option>)}
          </Select>
          <Select aria-label="Account" value={accountId ?? ""} onChange={(e) => setAccountId(e.target.value ? Number(e.target.value) : undefined)}>
            <option value="">All accounts</option>
            {agencyWide?.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </Select>
        </div>
        {error && <Notice onRetry={load}>{error}</Notice>}
        {!summary && !error && <Loading />}
        {summary && agencyWide && chatters && (
          <>
            <Overview summary={summary} />
            <Section title="Top fans"><TopFans summary={summary} /></Section>
            <Section title="Accounts side by side" onExport={() => exportCsv("accounts")}><AccountsCompare summary={agencyWide} /></Section>
            <Section title="Chatters side by side" onExport={() => exportCsv("chatters")}><ChattersCompare stats={chatters} /></Section>
            <Button variant="secondary" className="max-md:w-full" onClick={() => exportCsv("series")}><Download />Export the timeline as CSV</Button>
          </>
        )}
      </div>
    </AppShell>
  );
}

function Section({ title, onExport, children }: { title: string; onExport?: () => void; children: React.ReactNode }) {
  return (
    <section>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{title}</h2>
        {onExport && <Button variant="ghost" size="sm" onClick={onExport}><Download />CSV</Button>}
      </div>
      {children}
    </section>
  );
}

export default function AnalyticsPage() {
  return <Suspense fallback={<Loading />}><Analytics /></Suspense>;
}
