"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Download, Info, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface Metric { label: string; what: string; how: string; why: string; since: string }
export type Metrics = Record<string, Metric>;
// more: the server marks what the page folds under "More detail". usd_first: dollars large, Stars small.
export interface Card { m: string; value: number | string | null; fmt: string; prev?: number | null; usd?: number | null; sub?: string; more?: boolean; usd_first?: boolean }
export interface Chart { type: "line" | "bars" | "heat"; title: string; m: string; fmt?: string; x?: string[]; values: number[] | number[][]; rows?: string[]; more?: boolean }
export interface Col { k: string; label: string; fmt: string; m: string }
export type Row = Record<string, number | string | null>;
export interface Table { key: string; title: string; m: string; empty: string; cols: Col[]; rows: Row[]; more?: boolean }
export interface TopList { key: string; title: string; link: string; rows: { name: string; stars: number; usd: number; sales: number; prev: number }[] }
export interface SectionData {
  key: string; title: string; cards: Card[]; charts: Chart[]; tables: Table[]; notes: string[]; top?: TopList[];
  scope: { from: string; to: string; timezone: string; usd_per_star: number; previous: { from: string; to: string; until?: string | null } };
}

const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const some = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });
const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

function span(seconds: number) {
  if (seconds < 90) return `${Math.round(seconds)}s`;
  if (seconds < 5400) return `${some.format(seconds / 60)} min`;
  return `${some.format(seconds / 3600)} h`;
}

export function show(value: number | string | null | undefined, fmt: string): string {
  if (value === null || value === undefined || value === "") return "-";
  if (typeof value === "string") return value;
  switch (fmt) {
    case "stars": return `${some.format(value)} Stars`;
    case "usd": return `~${money.format(value)}`;
    case "pct": return `${some.format(value * 100)}%`;
    case "secs": return span(value);
    case "mins": return span(value * 60);
    case "days": return `${some.format(value)} days`;
    case "num": return some.format(value);
    default: return whole.format(value);
  }
}

/** The (i) next to a number: opens what it is, how it is counted and why it matters. */
export function InfoButton({ id, metrics, onOpen }: { id: string; metrics: Metrics; onOpen: (id: string) => void }) {
  if (!id || !metrics[id]) return null;
  return (
    <button type="button" aria-label={`What is ${metrics[id].label}?`} onClick={(e) => { e.stopPropagation(); onOpen(id); }}
      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-info hover:bg-accent touch:h-9 touch:w-9 print:hidden">
      <Info className="h-4 w-4" />
    </button>
  );
}

export function InfoSheet({ metric, onClose }: { metric: Metric; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-overlay/60 p-0 md:items-center md:p-6" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={metric.label} onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md space-y-3 rounded-t-2xl border bg-card p-5 pb-8 md:rounded-2xl md:pb-5">
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-lg font-semibold">{metric.label}</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="inline-flex h-10 w-10 items-center justify-center rounded-full hover:bg-accent"><X className="h-5 w-5" /></button>
        </div>
        <p>{metric.what}</p>
        <p className="text-muted-foreground"><span className="font-medium text-foreground">How it is counted: </span>{metric.how}</p>
        <p className="text-muted-foreground"><span className="font-medium text-foreground">Why it matters: </span>{metric.why}</p>
        {metric.since && <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">{metric.since}</p>}
        <a href="/docs/glossary" className="inline-flex min-h-11 items-center font-medium text-brand underline-offset-2 hover:underline">Every number explained</a>
      </div>
    </div>
  );
}

function Change({ now, prev }: { now: number; prev: number }) {
  if (!prev) return <span className="text-xs text-muted-foreground">no earlier data</span>;
  const pct = ((now - prev) / prev) * 100;
  const Icon = pct >= 0 ? ArrowUp : ArrowDown;
  return (
    <span className={cn("inline-flex items-center gap-0.5 text-xs", pct >= 0 ? "text-success" : "text-muted-foreground")}>
      <Icon className="h-3 w-3" />{some.format(Math.abs(pct))}% vs before
    </span>
  );
}

/** lead: the headline row of a page, four across on a wide screen and two on a phone, with larger numbers. */
export function Cards({ cards, metrics, compare, onInfo, lead }: { cards: Card[]; metrics: Metrics; compare: boolean; onInfo: (id: string) => void; lead?: boolean }) {
  return (
    <div className={cn("grid grid-cols-2 gap-3", lead ? "lg:grid-cols-4" : "sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5")}>
      {cards.map((c) => {
        const dollars = c.usd_first && typeof c.usd === "number";
        return (
          <div key={c.m} className="min-w-0 rounded-xl border bg-card p-3 md:p-4">
            <div className="flex items-center justify-between gap-1">
              <span className="min-w-0 text-xs text-muted-foreground md:text-sm">{metrics[c.m]?.label ?? c.m}</span>
              <InfoButton id={c.m} metrics={metrics} onOpen={onInfo} />
            </div>
            <div className={cn("mt-1 break-words font-semibold tabular-nums", lead ? "text-2xl md:text-3xl" : "text-xl md:text-2xl")}>
              {dollars ? show(c.usd, "usd") : show(c.value, c.fmt)}
            </div>
            {dollars && <div className="text-sm text-muted-foreground">{show(c.value, c.fmt)}</div>}
            {!dollars && typeof c.usd === "number" && <div className="text-sm text-success">{show(c.usd, "usd")}</div>}
            {c.sub && <div className="text-xs text-muted-foreground">{c.sub}</div>}
            {compare && typeof c.value === "number" && typeof c.prev === "number" && <Change now={c.value} prev={c.prev} />}
          </div>
        );
      })}
    </div>
  );
}

/** Two short lists under the chart: who earned the most, with the change from the period before. */
export function TopLists({ lists, onAll }: { lists: TopList[]; onAll: (section: string) => void }) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {lists.map((l) => (
        <section key={l.key} className="min-w-0 rounded-xl border bg-card p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold">{l.title}</h2>
            <button type="button" onClick={() => onAll(l.link)} aria-label={`${l.title}: see all`}
              className="inline-flex min-h-11 items-center px-2 text-sm font-medium text-brand underline-offset-2 hover:underline print:hidden">All</button>
          </div>
          {l.rows.length === 0 ? <p className="text-sm text-muted-foreground">Nothing sold in this period yet.</p> : (
            <ol className="divide-y">
              {l.rows.map((r, i) => (
                <li key={`${r.name}-${i}`} className="flex items-center justify-between gap-3 py-2">
                  <span className="flex min-w-0 items-baseline gap-2">
                    <span className="w-4 shrink-0 text-sm tabular-nums text-muted-foreground">{i + 1}</span>
                    <span className="min-w-0 truncate">{r.name}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block font-medium tabular-nums">{show(r.usd, "usd")}</span>
                    <span className="block text-xs tabular-nums text-muted-foreground">{show(r.stars, "stars")}</span>
                    <Change now={r.stars} prev={r.prev} />
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
      ))}
    </div>
  );
}

function LineChart({ chart }: { chart: Chart }) {
  const values = chart.values as number[];
  const max = Math.max(1, ...values);
  const w = 300, h = 110;
  const step = values.length > 1 ? w / (values.length - 1) : w;
  const points = values.map((v, i) => `${(i * step).toFixed(1)},${(h - (v / max) * (h - 8) - 2).toFixed(1)}`).join(" ");
  return (
    <>
      <svg viewBox={`0 0 ${w} ${h}`} className="h-32 w-full" preserveAspectRatio="none" role="img" aria-label={chart.title}>
        <polyline points={`0,${h} ${points} ${w},${h}`} className="fill-primary/15" stroke="none" />
        <polyline points={points} fill="none" className="stroke-primary" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="mt-1 flex justify-between text-xs text-muted-foreground">
        <span>{chart.x?.[0]}</span><span>top {show(max === 1 && !values.some(Boolean) ? 0 : max, chart.fmt ?? "int")}</span><span>{chart.x?.[chart.x.length - 1]}</span>
      </div>
    </>
  );
}

function BarChart({ chart }: { chart: Chart }) {
  const values = chart.values as number[];
  const max = Math.max(...values, 0) || 1;
  return (
    <div className="flex h-36 items-end gap-0.5">
      {values.map((v, i) => (
        <div key={i} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1" title={`${chart.x?.[i]}: ${show(v, chart.fmt ?? "int")}`}>
          <div className="w-full rounded-t bg-primary" style={{ height: `${Math.max(2, (v / max) * 100)}%`, opacity: v ? 1 : 0.15 }} />
          <span className="w-full truncate text-center text-[10px] text-muted-foreground">{chart.x?.[i]}</span>
        </div>
      ))}
    </div>
  );
}

function HeatChart({ chart }: { chart: Chart }) {
  const grid = chart.values as number[][];
  const max = Math.max(1, ...grid.flat());
  return (
    <div className="space-y-0.5">
      {grid.map((row, r) => (
        <div key={r} className="flex items-center gap-0.5">
          <span className="w-14 shrink-0 truncate text-[10px] text-muted-foreground">{chart.rows?.[r]}</span>
          {row.map((v, hour) => (
            <div key={hour} title={`${chart.rows?.[r]} ${String(hour).padStart(2, "0")}:00: ${whole.format(v)}`}
              className="h-4 min-w-0 flex-1 rounded-sm bg-primary" style={{ opacity: v ? 0.2 + 0.8 * (v / max) : 0.06 }} />
          ))}
        </div>
      ))}
      <div className="flex justify-between pl-14 text-[10px] text-muted-foreground"><span>00</span><span>06</span><span>12</span><span>18</span><span>23</span></div>
    </div>
  );
}

/** Swipe sideways on phones, a grid on wider screens. wide: each chart takes the full width (the one chart on Overview). */
export function Charts({ charts, metrics, onInfo, wide }: { charts: Chart[]; metrics: Metrics; onInfo: (id: string) => void; wide?: boolean }) {
  if (!charts.length) return null;
  return (
    <div className={wide ? "grid gap-3" : "-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-2 md:overflow-visible md:px-0 xl:grid-cols-3 print:grid print:grid-cols-2"}>
      {charts.map((c) => (
        <figure key={c.title} className={cn("rounded-xl border bg-card p-4", wide ? "min-w-0" : "w-[86%] shrink-0 snap-center md:w-auto")}>
          <figcaption className="mb-3 flex items-center justify-between gap-2 text-sm font-medium">
            {c.title}<InfoButton id={c.m} metrics={metrics} onOpen={onInfo} />
          </figcaption>
          {c.type === "line" ? <LineChart chart={c} /> : c.type === "bars" ? <BarChart chart={c} /> : <HeatChart chart={c} />}
        </figure>
      ))}
    </div>
  );
}

const PAGE = 25;

export function TableBlock({ table, metrics, onInfo, onCsv }: { table: Table; metrics: Metrics; onInfo: (id: string) => void; onCsv?: () => void }) {
  const [sort, setSort] = useState<{ k: string; down: boolean } | null>(null);
  const [all, setAll] = useState(false);
  const rows = useMemo(() => {
    if (!sort) return table.rows;
    const side = sort.down ? -1 : 1;
    return [...table.rows].sort((a, b) => {
      const x = a[sort.k], y = b[sort.k];
      if (x === null || x === undefined) return 1;
      if (y === null || y === undefined) return -1;
      return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y))) * side;
    });
  }, [table.rows, sort]);
  const shown = all ? rows : rows.slice(0, PAGE);
  const [first, ...rest] = table.cols;
  const numeric = (c: Col) => !!c.fmt && c.fmt !== "text";
  const wide = table.cols.length > 10;   // many columns: smaller type and wrapping titles so it fits without sideways scroll

  return (
    <section className="break-inside-avoid">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="flex min-w-0 items-center gap-1 text-base font-semibold md:text-lg">{table.title}<InfoButton id={table.m} metrics={metrics} onOpen={onInfo} /></h2>
        {table.rows.length > 0 && onCsv && <Button variant="ghost" size="sm" className="print:hidden" onClick={onCsv}><Download />CSV</Button>}
      </div>
      {rows.length === 0 ? (
        <div className="rounded-xl border bg-card px-4 py-8 text-center text-muted-foreground">{table.empty}</div>
      ) : (
        <>
          {rows.length > 1 && (
            <label className="mb-2 flex items-center gap-2 text-sm text-muted-foreground md:hidden print:hidden">
              Sort by
              <select className="min-h-10 flex-1 rounded-lg border bg-background px-2 text-foreground" value={sort?.k ?? ""}
                onChange={(e) => setSort(e.target.value ? { k: e.target.value, down: true } : null)}>
                <option value="">Default</option>
                {table.cols.map((c) => <option key={c.k} value={c.k}>{c.label || "Name"}</option>)}
              </select>
            </label>
          )}
          <div className="hidden overflow-x-auto rounded-xl border bg-card md:block print:block">
            <table className={cn("w-full", wide ? "text-xs" : "text-sm")}>
              <thead>
                <tr className="border-b">
                  {table.cols.map((c) => (
                    <th key={c.k} scope="col" className={cn("py-2 text-xs font-medium text-muted-foreground", wide ? "px-1 align-bottom leading-tight" : "whitespace-nowrap px-3", numeric(c) ? "text-right" : "text-left")}>
                      <span className={cn("inline-flex gap-0.5", wide ? cn("flex-col", numeric(c) ? "items-end" : "items-start") : "items-center")}>
                        <button type="button" className={cn("hover:text-foreground", wide && (numeric(c) ? "text-right" : "text-left"))} onClick={() => setSort({ k: c.k, down: sort?.k === c.k ? !sort.down : true })}>
                          {c.label || "Name"}{sort?.k === c.k ? (sort.down ? " ↓" : " ↑") : ""}
                        </button>
                        <InfoButton id={c.m} metrics={metrics} onOpen={onInfo} />
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {shown.map((row, i) => (
                  <tr key={i}>
                    {table.cols.map((c) => (
                      <td key={c.k} className={cn("py-2", wide ? "px-1" : "px-3", numeric(c) ? cn("text-right tabular-nums", !wide && "whitespace-nowrap") : "max-w-[18rem] break-words")}>{show(row[c.k], c.fmt)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="grid gap-3 sm:grid-cols-2 md:hidden print:hidden">
            {shown.map((row, i) => (
              <li key={i} className="rounded-xl border bg-card p-3">
                <div className="break-words font-medium">{show(row[first.k], first.fmt)}</div>
                <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2">
                  {rest.map((c) => (
                    <div key={c.k} className="min-w-0">
                      <dt className="flex items-center gap-0.5 text-xs text-muted-foreground">{c.label}<InfoButton id={c.m} metrics={metrics} onOpen={onInfo} /></dt>
                      <dd className="break-words tabular-nums">{show(row[c.k], c.fmt)}</dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>
          {rows.length > PAGE && !all && (
            <Button variant="secondary" size="sm" className="mt-2 max-md:w-full print:hidden" onClick={() => setAll(true)}>Show all {rows.length} rows</Button>
          )}
        </>
      )}
    </section>
  );
}
