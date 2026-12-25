"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { DataTable } from "@/components/ui/data-table";

export interface Numbers {
  revenue: number;
  sales: number;
  tips?: number;
  tip_revenue?: number;
  media_sales?: number;
  media_revenue?: number;
  messages_in: number;
  messages_out: number;
  new_fans: number;
  median_response_seconds?: number | null;
}
export interface Summary {
  totals: Numbers;
  series: (Numbers & { bucket: string })[];
  accounts: (Numbers & { id: number; name: string; is_active: boolean })[];
  top_fans: { conversation_id: number; name: string; account_id: number; sales: number; revenue: number }[];
}
export interface ChatterStats {
  chatters: {
    role: string; id: number | null; name: string; messages_sent: number; active_hours: number; sales: number;
    tips?: number; tip_revenue?: number; media_sales?: number; media_revenue?: number;
    revenue: number; median_response_seconds: number | null; account_ids: number[]; is_active: boolean;
  }[];
  accounts: { id: number; name: string }[];
}

export const money = (v: number) => `$${(v ?? 0).toFixed(2)}`;
export const duration = (s: number | null | undefined) => {
  if (s == null) return "-";
  if (s < 90) return `${Math.round(s)} sec`;
  if (s < 5400) return `${Math.round(s / 60)} min`;
  return `${(s / 3600).toFixed(1)} h`;
};

const METRICS = [
  { key: "revenue", label: "Revenue", format: money },
  { key: "sales", label: "Sales", format: String },
  { key: "messages_in", label: "Messages in", format: String },
  { key: "messages_out", label: "Messages out", format: String },
  { key: "new_fans", label: "New fans", format: String },
] as const;

type MetricKey = (typeof METRICS)[number]["key"];

/** Headline cards that double as the metric picker, then a bar chart you tap to read. */
export function Overview({ summary }: { summary: Summary }) {
  const [metric, setMetric] = useState<MetricKey>("revenue");
  const [picked, setPicked] = useState<number | null>(null);
  const active = METRICS.find((m) => m.key === metric)!;
  const series = summary.series;
  const max = Math.max(1, ...series.map((p) => p[metric] as number));
  const shown = picked != null && series[picked] ? series[picked] : null;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {METRICS.map((m) => (
          <button
            key={m.key}
            type="button"
            aria-pressed={metric === m.key}
            onClick={() => { setMetric(m.key); setPicked(null); }}
            className={cn("rounded-xl border bg-card p-4 text-left transition-colors", metric === m.key && "border-brand ring-1 ring-brand")}
          >
            <div className="text-muted-foreground">{m.label}</div>
            <div className="mt-1 font-display text-xl font-semibold tabular-nums">{m.format(summary.totals[m.key] as never)}</div>
          </button>
        ))}
        <div className="rounded-xl border bg-card p-4">
          <div className="text-muted-foreground">Typical reply time</div>
          <div className="mt-1 font-display text-xl font-semibold tabular-nums">{duration(summary.totals.median_response_seconds)}</div>
        </div>
      </div>

      <section className="rounded-xl border bg-card p-4" aria-label={`${active.label} over time`}>
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-semibold">{active.label}</h2>
          <p className="text-right text-muted-foreground" role="status">
            {shown ? <><span className="font-medium text-foreground">{active.format(shown[metric] as never)}</span> on {shown.bucket}</> : "Tap a bar to see its value"}
          </p>
        </div>
        {series.length === 0 ? (
          <p className="py-10 text-center text-muted-foreground">Nothing in this period yet.</p>
        ) : (
          <div className="mt-4 flex h-40 items-end gap-px overflow-hidden">
            {series.map((p, i) => (
              <button
                key={p.bucket}
                type="button"
                aria-label={`${p.bucket}: ${active.format(p[metric] as never)}`}
                onClick={() => setPicked(i)}
                className="flex h-full min-w-0 flex-1 items-end"
              >
                <span
                  className={cn("block w-full rounded-t-sm", picked === i ? "bg-primary" : "bg-brand/70")}
                  style={{ height: `${Math.max(2, ((p[metric] as number) / max) * 100)}%` }}
                />
              </button>
            ))}
          </div>
        )}
        {series.length > 0 && (
          <div className="mt-2 flex justify-between text-xs text-muted-foreground">
            <span>{series[0].bucket}</span>
            <span>{series[series.length - 1].bucket}</span>
          </div>
        )}
      </section>
    </div>
  );
}

export function AccountsCompare({ summary }: { summary: Summary }) {
  return (
    <DataTable
      rows={[...summary.accounts].sort((a, b) => b.revenue - a.revenue)}
      rowKey={(a) => a.id}
      empty="No accounts yet"
      columns={[
        { label: "Account", primary: true, render: (a) => a.name },
        { label: "Revenue", align: "right", render: (a) => money(a.revenue) },
        { label: "Sales", align: "right", render: (a) => a.sales },
        { label: "Locked media", align: "right", render: (a) => money(a.media_revenue ?? a.revenue) },
        { label: "Tips", align: "right", render: (a) => `${money(a.tip_revenue ?? 0)} (${a.tips ?? 0})` },
        { label: "Messages in", align: "right", render: (a) => a.messages_in },
        { label: "Messages out", align: "right", render: (a) => a.messages_out },
        { label: "New fans", align: "right", render: (a) => a.new_fans },
        { label: "Typical reply time", align: "right", render: (a) => duration(a.median_response_seconds) },
      ]}
    />
  );
}

const ROLE_LABEL: Record<string, string> = { chatter: "Chatter", agency: "Owner login", telegram: "Sent from Telegram itself" };

/** Chatters side by side, grouped by the accounts they are assigned to. */
export function ChattersCompare({ stats }: { stats: ChatterStats }) {
  const groups = new Map<string, ChatterStats["chatters"]>();
  const accountName = (id: number) => stats.accounts.find((a) => a.id === id)?.name ?? `Account ${id}`;
  for (const c of stats.chatters) {
    const key = c.role !== "chatter" ? "Not a chatter login" : c.account_ids.length ? c.account_ids.map(accountName).sort().join(", ") : "No accounts assigned";
    groups.set(key, [...(groups.get(key) ?? []), c]);
  }
  if (groups.size === 0) return <div className="rounded-xl border bg-card px-6 py-12 text-center text-muted-foreground">No activity in this period</div>;

  return (
    <div className="space-y-5">
      {Array.from(groups.entries()).map(([group, rows]) => (
        <section key={group}>
          <h3 className="mb-2 text-muted-foreground">{group}</h3>
          <DataTable
            rows={rows}
            rowKey={(c) => `${c.role}-${c.id}`}
            empty="No chatters"
            columns={[
              { label: "Who", primary: true, render: (c) => <>{c.name} <span className="text-xs font-normal text-muted-foreground">{ROLE_LABEL[c.role] ?? c.role}</span></> },
              { label: "Messages sent", align: "right", render: (c) => c.messages_sent },
              { label: "Active hours", align: "right", render: (c) => c.active_hours },
              { label: "Sales", align: "right", render: (c) => c.sales },
              { label: "Revenue", align: "right", render: (c) => money(c.revenue) },
              { label: "Locked media", align: "right", render: (c) => money(c.media_revenue ?? c.revenue) },
              { label: "Tips", align: "right", render: (c) => `${money(c.tip_revenue ?? 0)} (${c.tips ?? 0})` },
              { label: "Typical reply time", align: "right", render: (c) => duration(c.median_response_seconds) },
            ]}
          />
        </section>
      ))}
    </div>
  );
}

export function TopFans({ summary }: { summary: Summary }) {
  return (
    <DataTable
      rows={summary.top_fans}
      rowKey={(f) => f.conversation_id}
      empty="No paid unlocks in this period"
      columns={[
        { label: "Fan", primary: true, render: (f) => f.name },
        { label: "Unlocks", align: "right", render: (f) => f.sales },
        { label: "Spent", align: "right", render: (f) => money(f.revenue) },
      ]}
    />
  );
}

export const PERIODS = [
  { label: "7 days, by day", days: 7, bucket: "day" },
  { label: "30 days, by day", days: 30, bucket: "day" },
  { label: "90 days, by week", days: 90, bucket: "week" },
  { label: "12 months, by month", days: 365, bucket: "month" },
];
