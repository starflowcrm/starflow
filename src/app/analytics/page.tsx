"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, Printer, SlidersHorizontal } from "lucide-react";
import { AppShell } from "@/components/shell/AppShell";
import { Cards, Charts, InfoSheet, TableBlock, TopLists, type Metrics, type SectionData } from "@/components/analytics/Sections";
import { CompareChatters, ShareLinks, TeamEditor } from "@/components/analytics/Extras";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { CardsSkeleton, Notice } from "@/components/ui/states";
import { analyticsApi, errorMessage, getAuthData, type AnalyticsQuery } from "@/lib/api";
import { cn } from "@/lib/utils";
import { newestOnly } from "@/lib/guard";

interface Choice { id: number | string; name: string; team?: string }
interface Meta {
  sections: { key: string; title: string; more?: boolean }[];   // more: behind the "More" tab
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

// "2026-12-26" reads "Dec 26"; the year shows only when the two ends are in different years
function dayLabel(iso: string, withYear: boolean) {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString("en-US", withYear ? { month: "short", day: "numeric", year: "numeric" } : { month: "short", day: "numeric" });
}
function spanLabel(from: string, to: string) {
  const years = from.slice(0, 4) !== to.slice(0, 4);
  return `${dayLabel(from, years)} to ${dayLabel(to, years)}`;
}
// "America/New_York" reads "New York"
const placeLabel = (zone: string) => (zone.split("/").pop() || zone).replace(/_/g, " ");

function Analytics() {
  const router = useRouter();
  const params = useSearchParams();
  // Earnings are money: last time's numbers show only while the fresh ones load. They are asked for
  // again on every visit, and dropped after anything is saved anywhere (lib/cache.ts).
  const [meta, setMeta] = useState<Meta | null>(() => analyticsApi.meta.last() ?? null);
  const [section, setSection] = useState(params.get("section") || "overview");
  const [period, setPeriod] = useState(1);
  const [dates, setDates] = useState({ start: "", end: "" });
  const [query, setQuery] = useState<AnalyticsQuery>(params.get("account") ? { account_id: Number(params.get("account")) } : {});
  const [showFilters, setShowFilters] = useState(false);
  const [moreTabs, setMoreTabs] = useState(false);
  const [detail, setDetail] = useState(false);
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
  // The filters kept behind "More filters"
  const tucked = [query.category_id, query.filter_id, query.place, query.sale_type].filter((v) => v !== undefined).length;
  // One picker for a person or a whole team: a pick replaces the other
  const who = query.team ? `team:${query.team}` : query.chatter ?? "";
  const setWho = (value: string) => setQuery((q) => value.startsWith("team:")
    ? { ...q, team: value.slice(5), chatter: undefined }
    : { ...q, chatter: value || undefined, team: undefined });
  const pick = (key: string) => { setSection(key); fresh.current = false; setData(analyticsApi.section.last(key, JSON.parse(full)) ?? null); };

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

  // Three filters stay in view: period, account, person or team. The rest open with "More filters".
  const filters = meta && (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Select aria-label="Period" className={cn(meta.own_numbers_only ? "" : "max-md:col-span-2")} value={period} onChange={(e) => setPeriod(Number(e.target.value))}>
          {PERIODS.map((p, i) => <option key={p.label} value={i}>{p.label}</option>)}
        </Select>
        <Select aria-label="Account" value={query.account_id ?? ""} onChange={(e) => set("account_id", e.target.value)}>
          <option value="">All accounts</option>
          {meta.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </Select>
        {!meta.own_numbers_only && (
          <Select aria-label="Person or team" value={who} onChange={(e) => setWho(e.target.value)}>
            <option value="">Everyone</option>
            {meta.teams.length > 0 && (
              <optgroup label="Teams">
                {meta.teams.map((t) => <option key={t} value={`team:${t}`}>Team: {t}</option>)}
              </optgroup>
            )}
            <optgroup label="People">
              {meta.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </optgroup>
          </Select>
        )}
        <Button variant="secondary" className="max-md:col-span-2" onClick={() => setShowFilters((v) => !v)} aria-expanded={showFilters || tucked > 0}>
          <SlidersHorizontal />More filters{tucked ? ` (${tucked})` : ""}
        </Button>
      </div>
      {!days && (
        <div className="grid grid-cols-2 gap-3 md:max-w-md">
          <Input type="date" aria-label="From" value={dates.start} onChange={(e) => setDates((d) => ({ ...d, start: e.target.value }))} />
          <Input type="date" aria-label="To" value={dates.end} onChange={(e) => setDates((d) => ({ ...d, end: e.target.value }))} />
        </div>
      )}
      {(showFilters || tucked > 0) && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
        </div>
      )}
    </div>
  );

  // Five tabs stay in view; the server marks the ones that sit behind "More". The tab that is open always shows.
  const tabs = meta?.sections ?? [];
  const extraTabs = tabs.filter((s) => s.more);
  const moreOpen = moreTabs || extraTabs.some((s) => s.key === section);
  const tab = (s: { key: string; title: string }) => (
    <button key={s.key} type="button" onClick={() => pick(s.key)} aria-current={section === s.key ? "page" : undefined}
      className={cn("min-h-10 shrink-0 whitespace-nowrap rounded-full border px-4 text-sm font-medium",
        section === s.key ? "border-primary bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:text-foreground")}>
      {s.title}
    </button>
  );

  // Overview opens with four numbers, one chart and two short lists; the server marks everything else for "More detail"
  const folded = !!data && section === "overview" && data.key === "overview" && data.cards.some((c) => c.more);
  const lead = data ? data.cards.filter((c) => !c.more) : [];
  const nothingSold = folded && lead.length > 0 && lead.every((c) => !c.value) && !(data?.top ?? []).some((t) => t.rows.length);

  return (
    <AppShell title="Analytics" description={meta?.own_numbers_only ? "Your own numbers, on the accounts you work." : "Every number comes from recorded sales and messages. Tap the (i) next to any number to see how it is counted."}>
      <div className="space-y-5">
        {meta && (
          <nav aria-label="Analytics sections" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0 print:hidden">
            {tabs.filter((s) => !s.more).map(tab)}
            {extraTabs.length > 0 && (
              <button type="button" onClick={() => setMoreTabs((v) => !v)} aria-expanded={moreOpen}
                className="inline-flex min-h-10 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border bg-card px-4 text-sm font-medium text-muted-foreground hover:text-foreground">
                More<ChevronDown className={cn("h-4 w-4 transition-transform", moreOpen && "rotate-180")} />
              </button>
            )}
            {moreOpen && extraTabs.map(tab)}
          </nav>
        )}
        <div className="print:hidden">{filters}</div>
        {error && <Notice onRetry={load}>{error}</Notice>}
        {(!data || !meta) && !error && <CardsSkeleton cards={3} />}
        {data && meta && (
          <div className={cn("space-y-5 transition-opacity", waiting && "opacity-60")} aria-busy={waiting}>
            <p className="text-sm text-muted-foreground">
              {spanLabel(data.scope.from, data.scope.to)},{" "}
              {meta.can_edit
                ? <Link href="/settings#numbers" title="Change the timezone in Settings" className="underline decoration-dotted underline-offset-2 print:no-underline">{placeLabel(data.scope.timezone)} time</Link>
                : `${placeLabel(data.scope.timezone)} time`}, $ are estimates.
              {` Changes compare with ${spanLabel(data.scope.previous.from, data.scope.previous.to)}${data.scope.previous.until ? `, up to ${data.scope.previous.until} on its last day (the same time of day as now)` : ""}.`}{" "}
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
            {folded && (nothingSold ? (
              <p className="rounded-xl border bg-card px-4 py-6 text-center text-muted-foreground">No sales in this period yet.</p>
            ) : (
              <>
                <Cards lead cards={lead} metrics={meta.metrics} compare onInfo={setInfo} />
                <Charts wide charts={data.charts.filter((c) => !c.more)} metrics={meta.metrics} onInfo={setInfo} />
                {data.top && <TopLists lists={meta.own_numbers_only ? data.top.filter((t) => t.key !== "chatters") : data.top} onAll={pick} />}
              </>
            ))}
            {folded && (
              <div className="print:hidden">
                <Button variant="secondary" className="max-md:w-full" onClick={() => setDetail((v) => !v)} aria-expanded={detail}>
                  {detail ? "Hide detail" : "More detail"}<ChevronDown className={cn("transition-transform", detail && "rotate-180")} />
                </Button>
              </div>
            )}
            {(!folded || detail) && (
              <>
                <Cards cards={folded ? data.cards.filter((c) => c.more) : data.cards} metrics={meta.metrics} compare onInfo={setInfo} />
                <Charts charts={folded ? data.charts.filter((c) => c.more) : data.charts} metrics={meta.metrics} onInfo={setInfo} />
                {(folded ? data.tables.filter((t) => t.more) : data.tables).map((t) => (
                  <TableBlock key={`${data.key}-${t.key}`} table={t} metrics={meta.metrics} onInfo={setInfo}
                    onCsv={() => analyticsApi.csv(section, t.key, JSON.parse(full)).catch((err) => setError(errorMessage(err, "Could not export")))} />
                ))}
              </>
            )}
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
