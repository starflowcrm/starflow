"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { newestOnly } from "@/lib/guard";
import { cn } from "@/lib/utils";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/shell/AppShell";
import { PeriodPicker, periodOf, type Period } from "@/components/PeriodPicker";
import { Button } from "@/components/ui/button";
import { CardsSkeleton, Notice } from "@/components/ui/states";
import { errorMessage, getAuthData, payApi, type MyPay } from "@/lib/api";

const money = (n: number) => `$${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const pct = (n: number) => `${Number(n.toFixed(2))}%`;
const shortDay = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" });
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

function Figure({ label, value, hint, strong }: { label: string; value: string; hint?: string; strong?: boolean }) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className={strong ? "mt-1 text-2xl font-semibold text-success" : "mt-1 text-2xl font-semibold"}>{value}</p>
      {hint && <p className="mt-0.5 text-sm text-muted-foreground">{hint}</p>}
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border bg-card p-4">
      <h2 className="mb-3 font-semibold">{title}</h2>
      {children}
    </section>
  );
}

/** How the commission above was reached, in one sentence. */
function howPaid(p: MyPay): string {
  if (p.rate_from === "group" && p.team) {
    const on = p.team.sharing ?? p.team.members;
    return `${p.team.name} is paid from one shared pot: the team sold ${(p.team.stars ?? 0).toLocaleString()} Stars (${money(p.team.usd ?? 0)}), `
      + `${pct(p.rate)} of that makes ${money(p.team.pot ?? 0)}, split equally among the ${on} ${on === 1 ? "member who is" : "members who are"} turned on. `
      + "Worked out with the rates as they are set now.";
  }
  if (p.rate_from === "none") return "No commission rate is set for you yet. Ask your agency.";
  return `${pct(p.rate)} of ${money(p.usd)}, ${p.rate_from === "team" && p.team ? `the rate of ${p.team.name}` : "your own rate"}.`;
}

function Days({ days }: { days: MyPay["days"] }) {
  const top = Math.max(1, ...days.map((d) => d.stars));
  return (
    <div>
      <div className="flex h-36 items-end gap-px" role="img" aria-label="Stars sold per day">
        {days.map((d) => (
          <div key={d.day} title={`${shortDay(d.day)}: ${d.stars.toLocaleString()} Stars, ${d.sales} ${d.sales === 1 ? "sale" : "sales"}`}
            className="min-w-0 flex-1 rounded-t bg-brand/80 transition-colors hover:bg-brand"
            style={{ height: d.stars ? `${Math.max(3, (d.stars / top) * 100)}%` : "1px" }} />
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-xs text-muted-foreground">
        <span>{shortDay(days[0].day)}</span>
        <span>{shortDay(days[days.length - 1].day)}</span>
      </div>
    </div>
  );
}

function Split({ rows }: { rows: { name: string; sales: number; stars: number }[] }) {
  const top = Math.max(1, ...rows.map((r) => r.stars));
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.name}>
          <div className="flex justify-between gap-3 text-sm">
            <span className="truncate">{r.name}</span>
            <span className="shrink-0 text-muted-foreground">{r.stars.toLocaleString()} Stars · {r.sales} {r.sales === 1 ? "sale" : "sales"}</span>
          </div>
          <div className="mt-1 h-1.5 rounded-full bg-secondary"><div className="h-full rounded-full bg-brand" style={{ width: `${(r.stars / top) * 100}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}

export default function MyPayPage() {
  const router = useRouter();
  const [period, setPeriod] = useState<Period>(() => periodOf("month"));
  // Money: last time's numbers show only while the fresh ones load. They are asked for again on
  // every visit, and dropped after anything is saved anywhere (lib/cache.ts).
  const [data, setData] = useState<MyPay | null>(() => payApi.mine.last(period.start, period.end) ?? null);
  const [error, setError] = useState("");
  // Chatters only: nothing on this page is asked for until the role is known.
  // A kept copy means this same sign-in was let in before.
  const [allowed, setAllowed] = useState(() => payApi.mine.last(period.start, period.end) !== undefined);
  // Only the newest question counts: a slow answer for an earlier pay period is dropped
  const turn = useRef(newestOnly()).current;
  // True while the numbers on screen still belong to the question before
  const [waiting, setWaiting] = useState(false);
  const [detail, setDetail] = useState(false);
  const load = useCallback(async () => {
    const mine = turn();
    setWaiting(true);
    try {
      const answer = await payApi.mine(period.start, period.end);
      if (!mine()) return;
      setData(answer); setError("");
    } catch (err) {
      if (!mine()) return;
      // No fresh numbers: do not leave old ones on screen
      setData(null); setError(errorMessage(err, "Could not load your pay"));
    }
    setWaiting(false);
  }, [period.start, period.end, turn]);
  useEffect(() => {
    const auth = getAuthData();
    if (!auth?.token) { router.replace("/login"); return; }
    if (auth.role !== "chatter") { router.replace("/teams"); return; }
    setAllowed(true);
    load();
  }, [router, load]);

  const change = data && data.previous_stars > 0 ? Math.round(((data.stars - data.previous_stars) / data.previous_stars) * 100) : null;
  return (
    <AppShell title="My pay" description="Your own sales and what you have earned from them." actions={allowed && <PeriodPicker value={period} onChange={setPeriod} />}>
      {error && <Notice onRetry={load} className="mb-4">{error}</Notice>}
      {!allowed || (!data && !error) ? <CardsSkeleton /> : data && (
        <div className={cn("space-y-4 transition-opacity", waiting && "opacity-60")} aria-busy={waiting}>
          <div className="rounded-xl border bg-card p-5 md:p-6">
            <p className="text-sm text-muted-foreground">Commission earned</p>
            <p className="mt-1 text-4xl font-semibold tabular-nums text-success md:text-5xl">{money(data.commission)}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {data.rate_from === "group" ? "your share of the team pot" : data.rate_from === "none" ? "no rate set yet" : `at ${pct(data.rate)}`}
              {`, from ${data.sales.toLocaleString()} ${data.sales === 1 ? "sale" : "sales"} worth ${money(data.usd)}`}
            </p>
          </div>
          <p className="text-sm text-muted-foreground">
            {howPaid(data)} A sale is yours when a fan pays for a message you sent. Refunded sales are left out. One Star is counted as ${data.range.usd_per_star}.
            This is a running figure for {data.range.from} to {data.range.to}; your agency settles the payment itself.
          </p>

          <Button variant="secondary" className="max-md:w-full" onClick={() => setDetail((v) => !v)} aria-expanded={detail}>
            {detail ? "Hide detail" : "More detail"}<ChevronDown className={cn("transition-transform", detail && "rotate-180")} />
          </Button>
          {detail && (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                <Figure label="You sold" value={`${data.stars.toLocaleString()} Stars`}
                  hint={`worth ${money(data.usd)}${change == null ? "" : ` · ${change >= 0 ? "up" : "down"} ${Math.abs(change)}% on the period before`}`} />
                <Figure label="Sales" value={data.sales.toLocaleString()} hint={`${data.buyers.toLocaleString()} ${data.buyers === 1 ? "fan" : "fans"} bought`} />
                <Figure label="Average sale" value={`${data.average_stars.toLocaleString()} Stars`} hint={data.team ? `Team: ${data.team.name}` : undefined} />
              </div>

              <Card title="Stars you sold each day"><Days days={data.days} /></Card>

              {data.sales > 0 && (
                <div className="grid gap-4 lg:grid-cols-2">
                  <Card title="By account"><Split rows={data.accounts} /></Card>
                  <Card title="By kind of sale"><Split rows={data.types.map((t) => ({ name: t.type, sales: t.sales, stars: t.stars }))} /></Card>
                </div>
              )}
            </>
          )}

          <Card title="Your latest sales">
            {data.recent.length === 0 ? <p className="text-muted-foreground">No sales in this period yet. They show up here as soon as a fan pays.</p> : (
              <ul className="divide-y">
                {data.recent.map((s, i) => (
                  <li key={i} className="flex items-center gap-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{s.fan}</p>
                      <p className="truncate text-xs text-muted-foreground">{[s.type, s.account, when(s.at)].filter(Boolean).join(" · ")}</p>
                    </div>
                    <span className="text-sm font-semibold text-success">{s.stars.toLocaleString()} Stars</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <p className="text-sm text-muted-foreground">
            For reply times, offers and more, see <Link href="/analytics" className="text-brand underline underline-offset-2">Analytics</Link>.
          </p>
        </div>
      )}
    </AppShell>
  );
}
