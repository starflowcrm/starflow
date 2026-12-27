"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Printer, SlidersHorizontal } from "lucide-react";
import { AppShell } from "@/components/shell/AppShell";
import { Cards, Charts, InfoSheet, TableBlock, type Metrics, type SectionData } from "@/components/analytics/Sections";
import { CompareChatters, ShareLinks, TeamEditor } from "@/components/analytics/Extras";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { CardsSkeleton, Notice } from "@/components/ui/states";
import { analyticsApi, errorMessage, getAuthData, type AnalyticsQuery } from "@/lib/api";
import { cn } from "@/lib/utils";
import { newestOnly } from "@/lib/guard";

interface Choice { id: number | string; name: string; team?: string }
interface Meta {
  sections: { key: string; title: string }[];
  metrics: Metrics;
  timezone: string;
  usd_per_star: number;
  own_numbers_only: boolean;
  can_edit: boolean;
  accounts: Choice[];
  people: Choice[];
  teams: string[];
  chatters_see_all: boolean;
  categories: Choice[];
  filters: Choice[];
  sale_types: string[];
  splits: Record<string, number | null>;
}

const PERIODS = [
  { label: "Last 7 days", days: 7 }, { label: "Last 30 days", days: 30 }, { label: "Last 90 days", days: 90 },
  { label: "Last 12 months", days: 365 }, { label: "Pick dates", days: 0 },
];

function timezones(): string[] {
  try {
    return (Intl as unknown as { supportedValuesOf: (k: string) => string[] }).supportedValuesOf("timeZone");
  } catch {
    return ["UTC", "America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "Europe/London", "Europe/Berlin", "Asia/Manila"];
  }
}

function Analytics() {
  const router = useRouter();
  const params = useSearchParams();
  // Earnings are money: last time's numbers show only while the fresh ones load. They are asked for
  // again on every visit, and dropped after anything is saved anywhere (lib/cache.ts).
  const [meta, setMeta] = useState<Meta | null>(() => analyticsApi.meta.last() ?? null);
  const [section, setSection] = useState(params.get("section") || "overview");
  const [period, setPeriod] = useState(1);
  const [dates, setDates] = useState({ start: "", end: "" });
  const [compare, setCompare] = useState(true);
  const [query, setQuery] = useState<AnalyticsQuery>(params.get("account") ? { account_id: Number(params.get("account")) } : {});
  const [showFilters, setShowFilters] = useState(false);
  const [info, setInfo] = useState("");
  const [error, setError] = useState("");
  const [split, setSplit] = useState("");

  const days = PERIODS[period].days;
  const range = days ? { days } : dates.start && dates.end ? dates : { days: 30 };
  const full = JSON.stringify({ ...query, ...range });
  const [data, setData] = useState<SectionData | null>(() => analyticsApi.section.last(section, JSON.parse(full)) ?? null);
  // True once what is on screen was loaded in this visit
  const fresh = useRef(false);

  const loadMeta = useCallback(() => analyticsApi.meta().then(setMeta).catch((err) => setError(errorMessage(err, "Could not load analytics"))), []);

  // Only the newest question counts: a slow answer for an earlier tab, date range or filter is dropped
  const turn = useRef(newestOnly()).current;
  // True while the numbers on screen still belong to the question before
  const [waiting, setWaiting] = useState(false);
  const load = useCallback(async () => {
    const mine = turn();
    setError("");
    setWaiting(true);
    try {
      const answer = await analyticsApi.section(section, JSON.parse(full));
      if (!mine()) return;
      fresh.current = true;
      setData(answer);
    } catch (err) {
      if (!mine()) return;
      // A copy from an earlier visit is not left on screen once the fresh one failed
      if (!fresh.current) setData(null);
      setError(errorMessage(err, "Could not load analytics"));
    }
    setWaiting(false);
  }, [section, full, turn]);

  useEffect(() => {
    if (!getAuthData()?.token) { router.replace("/login"); return; }
    loadMeta();
  }, [router, loadMeta]);

  useEffect(() => { if (getAuthData()?.token) load(); }, [load]);

  const set = (key: keyof AnalyticsQuery, value: string) =>
    setQuery((q) => ({ ...q, [key]: value === "" ? undefined : ["account_id", "category_id", "filter_id"].includes(key) ? Number(value) : value }));
  const active = Object.values(query).filter((v) => v !== undefined).length;
  const pick = (key: string) => { setSection(key); fresh.current = false; setData(analyticsApi.section.last(key, JSON.parse(full)) ?? null); };

  const saveTimezone = async (timezone: string) => {
    try {
      await analyticsApi.saveSettings({ timezone });
      await Promise.all([loadMeta(), load()]);
    } catch (err) { setError(errorMessage(err, "Could not save the timezone")); }
  };
  const saveSeeAll = async (on: boolean) => {
    try {
      await analyticsApi.saveSettings({ chatters_see_all: on });
      await loadMeta();
    } catch (err) { setError(errorMessage(err, "Could not save the setting")); }
  };
  // Whole weeks (Monday to Sunday) and whole months, for payout reports
  const preset = (kind: "week" | "month", back: number) => {
    const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const now = new Date();
    let first: Date, last: Date;
    if (kind === "week") {
      first = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7) - 7 * back);
      last = new Date(first.getFullYear(), first.getMonth(), first.getDate() + 6);
    } else {
      first = new Date(now.getFullYear(), now.getMonth() - back, 1);
      last = new Date(now.getFullYear(), now.getMonth() - back + 1, 0);
    }
    setDates({ start: iso(first), end: iso(last) });
    setPeriod(PERIODS.length - 1);
  };
  const saveSplit = async () => {
    if (!query.account_id) return;
    try {
      await analyticsApi.saveSettings(split === "" ? { account_id: query.account_id, clear_split: true } : { account_id: query.account_id, creator_split_pct: Number(split) });
      await Promise.all([loadMeta(), load()]);
    } catch (err) { setError(errorMessage(err, "Could not save the split")); }
  };

  const filters = meta && (
    <div className={cn("grid gap-3 sm:grid-cols-2 lg:grid-cols-4", !showFilters && "max-md:hidden")}>
      <Select aria-label="Account" value={query.account_id ?? ""} onChange={(e) => set("account_id", e.target.value)}>
        <option value="">All accounts</option>
        {meta.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
      </Select>
      {!meta.own_numbers_only && (
        <Select aria-label="Person" value={query.chatter ?? ""} onChange={(e) => set("chatter", e.target.value)}>
          <option value="">Everyone</option>
          {meta.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Select>
      )}
      {!meta.own_numbers_only && meta.teams.length > 0 && (
        <Select aria-label="Team" value={query.team ?? ""} onChange={(e) => set("team", e.target.value)}>
          <option value="">All teams</option>
          {meta.teams.map((t) => <option key={t} value={t}>Team: {t}</option>)}
        </Select>
      )}
      <Select aria-label="Fan category" value={query.category_id ?? ""} onChange={(e) => set("category_id", e.target.value)}>
        <option value="">All fan categories</option>
        {meta.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </Select>
      <Select aria-label="Saved inbox filter" value={query.filter_id ?? ""} onChange={(e) => set("filter_id", e.target.value)}>
        <option value="">No saved inbox filter</option>
        {meta.filters.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
      </Select>
      <Select aria-label="Where the sale happened" value={query.place ?? ""} onChange={(e) => set("place", e.target.value)}>
        <option value="">Private chats and channels</option>
        <option value="private">Private chats only</option>
        <option value="channel">Channels only</option>
      </Select>
      <Select aria-label="Sale type" value={query.sale_type ?? ""} onChange={(e) => set("sale_type", e.target.value)}>
        <option value="">All sale types</option>
        {meta.sale_types.map((t) => <option key={t} value={t}>{t}</option>)}
      </Select>
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" className="h-5 w-5 accent-[hsl(var(--primary))]" checked={compare} onChange={(e) => setCompare(e.target.checked)} />
        Compare with the period before
      </label>
      {meta.can_edit && (
        <Select aria-label="Timezone" value={meta.timezone} onChange={(e) => saveTimezone(e.target.value)}>
          {Array.from(new Set([meta.timezone, ...timezones()])).map((z) => <option key={z} value={z}>Timezone: {z}</option>)}
        </Select>
      )}
      {meta.can_edit && (
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" className="h-5 w-5 accent-[hsl(var(--primary))]" checked={meta.chatters_see_all} onChange={(e) => saveSeeAll(e.target.checked)} />
          Chatters can see everyone&apos;s numbers
        </label>
      )}
    </div>
  );

  return (
    <AppShell title="Analytics" description={meta?.own_numbers_only ? "Your own numbers, on the accounts you work." : "Every number comes from recorded sales and messages. Tap the (i) next to any number to see how it is counted."}>
      <div className="space-y-5">
        {meta && (
          <nav aria-label="Analytics sections" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0 print:hidden">
            {meta.sections.map((s) => (
              <button key={s.key} type="button" onClick={() => pick(s.key)} aria-current={section === s.key ? "page" : undefined}
                className={cn("min-h-10 shrink-0 whitespace-nowrap rounded-full border px-4 text-sm font-medium",
                  section === s.key ? "border-primary bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:text-foreground")}>
                {s.title}
              </button>
            ))}
          </nav>
        )}
        <div className="space-y-3 print:hidden">
          <div className="flex gap-3">
            <Select aria-label="Period" className="flex-1 md:max-w-xs" value={period} onChange={(e) => setPeriod(Number(e.target.value))}>
              {PERIODS.map((p, i) => <option key={p.label} value={i}>{p.label}</option>)}
            </Select>
            <Button variant="secondary" className="md:hidden" onClick={() => setShowFilters((v) => !v)} aria-expanded={showFilters}>
              <SlidersHorizontal />Filters{active ? ` (${active})` : ""}
            </Button>
          </div>
          {!days && (
            <div className="grid grid-cols-2 gap-3 md:max-w-md">
              <Input type="date" aria-label="From" value={dates.start} onChange={(e) => setDates((d) => ({ ...d, start: e.target.value }))} />
              <Input type="date" aria-label="To" value={dates.end} onChange={(e) => setDates((d) => ({ ...d, end: e.target.value }))} />
            </div>
          )}
          {filters}
        </div>
        {error && <Notice onRetry={load}>{error}</Notice>}
        {(!data || !meta) && !error && <CardsSkeleton cards={3} />}
        {data && meta && (
          <div className={cn("space-y-5 transition-opacity", waiting && "opacity-60")} aria-busy={waiting}>
            <p className="text-sm text-muted-foreground">
              {data.scope.from} to {data.scope.to}, days in {data.scope.timezone} time. Dollar amounts are an estimate at ${data.scope.usd_per_star} per Star.
              {compare && ` Compared with ${data.scope.previous.from} to ${data.scope.previous.to}${data.scope.previous.until ? `, up to ${data.scope.previous.until} on its last day (the same time of day as now)` : ""}.`}{" "}
              <Link href="/docs/glossary" className="font-medium text-brand underline-offset-2 hover:underline print:hidden">Every number explained</Link>
            </p>
            {section === "report" && (
              <div className="flex flex-wrap items-end gap-3 print:hidden">
                <Button variant="secondary" size="sm" onClick={() => preset("week", 0)}>This week</Button>
                <Button variant="secondary" size="sm" onClick={() => preset("week", 1)}>Last week</Button>
                <Button variant="secondary" size="sm" onClick={() => preset("month", 0)}>This month</Button>
                <Button variant="secondary" size="sm" onClick={() => preset("month", 1)}>Last month</Button>
              </div>
            )}
            {section === "report" && (
              <div className="flex flex-wrap items-end gap-3 print:hidden">
                <Button variant="secondary" onClick={() => window.print()}><Printer />Print or save as PDF</Button>
                {meta.can_edit && query.account_id && (
                  <>
                    <Input type="number" min={0} max={100} aria-label="Creator share in percent" placeholder={`Creator share %${meta.splits[String(query.account_id)] != null ? ` (now ${meta.splits[String(query.account_id)]})` : ""}`}
                      className="w-56" value={split} onChange={(e) => setSplit(e.target.value)} />
                    <Button variant="secondary" onClick={saveSplit}>Save share</Button>
                  </>
                )}
                {meta.can_edit && !query.account_id && <span className="text-sm text-muted-foreground">Pick one account in the filters to set its creator share.</span>}
              </div>
            )}
            <Cards cards={data.cards} metrics={meta.metrics} compare={compare} onInfo={setInfo} />
            <Charts charts={data.charts} metrics={meta.metrics} onInfo={setInfo} />
            {data.tables.map((t) => (
              <TableBlock key={`${data.key}-${t.key}`} table={t} metrics={meta.metrics} onInfo={setInfo}
                onCsv={() => analyticsApi.csv(section, t.key, JSON.parse(full)).catch((err) => setError(errorMessage(err, "Could not export")))} />
            ))}
            {section === "chatters" && data.key === "chatters" && !meta.own_numbers_only && data.tables[0] && <CompareChatters table={data.tables[0]} />}
            {section === "chatters" && meta.can_edit && <TeamEditor people={meta.people} onSaved={() => { loadMeta(); load(); }} onError={setError} />}
            {section === "report" && data.key === "report" && meta.can_edit && (
              <ShareLinks start={data.scope.from} end={data.scope.to} accountId={query.account_id} onError={setError} />
            )}
            {data.notes.length > 0 && (
              <section className="rounded-xl border bg-card p-4">
                <h2 className="mb-2 font-semibold">Good to know</h2>
                <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">{data.notes.map((n) => <li key={n}>{n}</li>)}</ul>
              </section>
            )}
          </div>
        )}
      </div>
      {info && meta?.metrics[info] && <InfoSheet metric={meta.metrics[info]} onClose={() => setInfo("")} />}
    </AppShell>
  );
}

export default function AnalyticsPage() {
  return <Suspense fallback={<AppShell title="Analytics"><CardsSkeleton cards={3} /></AppShell>}><Analytics /></Suspense>;
}
