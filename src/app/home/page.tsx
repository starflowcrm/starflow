"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, ChevronRight } from "lucide-react";
import { AppShell } from "@/components/shell/AppShell";
import { buttonVariants } from "@/components/ui/button";
import { CardsSkeleton, Notice } from "@/components/ui/states";
import { channelsApi, errorMessage, getAuthData, homeApi, type HomePage, type HomePeriod } from "@/lib/api";
import { homeChange, starsSubtotal } from "@/lib/shown";
import { cn } from "@/lib/utils";

const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const PICK: { key: HomePeriod; label: string }[] = [{ key: "today", label: "Today" }, { key: "week", label: "7 days" }, { key: "month", label: "30 days" }];
const EARNED: Record<HomePeriod, string> = { today: "Earned today", week: "Earned, last 7 days", month: "Earned, last 30 days" };

function Change({ now, prev }: { now: number; prev: number }) {
  const change = homeChange(now, prev);
  if (!change) return <span className="text-xs text-muted-foreground">no earlier data</span>;
  const Icon = change.up ? ArrowUp : ArrowDown;
  return (
    <span className={cn("inline-flex items-center gap-0.5 text-xs", change.up ? "text-success" : "text-muted-foreground")}>
      <Icon className="h-3 w-3" />{change.text}
    </span>
  );
}

export default function HomePageView() {
  const router = useRouter();
  // Opens with last time's copy; the fresh one loads behind it. Money follows the money rule in lib/cache.ts.
  const [data, setData] = useState<HomePage | null>(() => homeApi.get.last() ?? null);
  const [error, setError] = useState("");
  const [period, setPeriod] = useState<HomePeriod>("today");

  useEffect(() => {
    const auth = getAuthData();
    if (!auth?.token) { router.replace("/login"); return; }
    // Agency money is the owner's: a chatter has no Home and lands on the inbox
    if (auth.role !== "agency") { router.replace("/inbox"); return; }
    homeApi.get().then((r) => { setData(r); setError(""); }).catch((err) => setError(errorMessage(err, "Could not load Home")));
  }, [router]);

  // The Stars line never asks Telegram from here: it shows what the Channels page read last, if it was opened
  const balances = channelsApi.balances.last();
  const stars = balances ? starsSubtotal([...balances.accounts, ...balances.bots, ...balances.channels]) : null;
  const attention = data?.attention;
  const calm = attention && !attention.unanswered && !attention.down.length && !attention.bots.length;

  return (
    <AppShell title="Home" description="Money, accounts and what needs you, on one page.">
      <div className="mx-auto max-w-3xl space-y-4">
        {error && <Notice>{error}</Notice>}
        {!data && !error && <CardsSkeleton cards={3} />}
        {data && data.accounts.length === 0 && (
          <div className="rounded-xl border bg-card p-5 text-center">
            <h2 className="font-semibold">Nothing connected yet</h2>
            <p className="mt-1 text-muted-foreground">Connect your first Telegram account and this page fills in.</p>
            <Link href="/welcome" className={buttonVariants({ className: "mt-4" })}>Get started</Link>
          </div>
        )}
        {data && (
          <section aria-label="Money">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
              {data.money.map((m) => (
                <div key={m.key} className={cn("min-w-0 rounded-xl border bg-card p-3 md:p-4", m.key === "today" && "max-md:col-span-2")}>
                  <div className="text-xs text-muted-foreground md:text-sm">{EARNED[m.key]}</div>
                  <div className={cn("mt-1 break-words font-semibold tabular-nums", m.key === "today" ? "text-3xl" : "text-2xl md:text-3xl")}>~{money.format(m.usd)}</div>
                  <div className="text-sm text-muted-foreground">{whole.format(m.stars)} Stars</div>
                  <Change now={m.stars} prev={m.prev} />
                </div>
              ))}
            </div>
            <p className="mt-2 text-sm text-muted-foreground">
              Refunds are out. $ are estimates. The same numbers as Analytics. <Link href="/analytics" className="font-medium text-brand underline-offset-2 hover:underline">Open Analytics for the detail</Link>
            </p>
          </section>
        )}
        {data && data.accounts.length > 0 && (
          <section aria-label="Needs attention" className="rounded-xl border bg-card">
            <h2 className="px-4 pt-4 font-semibold">Needs attention</h2>
            {calm && <p className="px-4 pb-4 pt-1 text-muted-foreground">Nothing needs you right now.</p>}
            {!calm && attention && (
              <ul className="mt-2 divide-y">
                {attention.unanswered > 0 && (
                  <li><Link href="/inbox" className="flex min-h-11 items-center gap-3 px-4 py-2">
                    <span className="min-w-0 flex-1">{whole.format(attention.unanswered)} {attention.unanswered === 1 ? "chat is" : "chats are"} waiting for an answer</span>
                    <span className="shrink-0 text-sm text-brand">Inbox</span><ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                  </Link></li>
                )}
                {attention.down.map((a) => (
                  <li key={`down-${a.id}`}><Link href="/accounts" className="flex min-h-11 items-center gap-3 px-4 py-2">
                    <span className="h-2 w-2 shrink-0 rounded-full bg-destructive" />
                    <span className="min-w-0 flex-1 truncate">{a.name} is not connected</span>
                    <span className="shrink-0 text-sm text-brand">Accounts</span><ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                  </Link></li>
                ))}
                {attention.bots.map((b) => (
                  <li key={`bot-${b.id}`}><Link href="/bots" className="flex min-h-11 items-center gap-3 px-4 py-2">
                    <span className="h-2 w-2 shrink-0 rounded-full bg-destructive" />
                    <span className="min-w-0 flex-1">{b.name}: {b.problem}</span>
                    <span className="shrink-0 text-sm text-brand">Bots</span><ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                  </Link></li>
                ))}
              </ul>
            )}
          </section>
        )}
        {data && data.accounts.length > 0 && (
          <section aria-label="Accounts" className="rounded-xl border bg-card">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4">
              <h2 className="font-semibold">Accounts <span className="font-normal text-muted-foreground">({data.accounts.length})</span></h2>
              <div role="group" aria-label="Earned in" className="flex rounded-lg border p-0.5">
                {PICK.map((p) => (
                  <button key={p.key} type="button" aria-pressed={period === p.key} onClick={() => setPeriod(p.key)}
                    className={cn("h-9 rounded-md px-3 text-sm font-medium", period === p.key ? "bg-accent text-foreground" : "text-muted-foreground")}>
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
            <ul className="mt-2 divide-y">
              {data.accounts.map((a) => {
                const down = !a.connected && !a.connecting;
                return (
                  <li key={a.id}>
                    <Link href={`/inbox?account=${a.id}`} className="flex min-h-11 items-center gap-3 px-4 py-1.5">
                      <span className={cn("h-2 w-2 shrink-0 rounded-full", down ? "bg-destructive" : "bg-success")} aria-hidden />
                      <span className="min-w-0 flex-1 truncate">
                        {a.name}
                        {down && <span className="ml-2 text-sm text-destructive">Not connected</span>}
                        {a.connecting && <span className="ml-2 text-sm text-muted-foreground">Connecting</span>}
                      </span>
                      {a.unread > 0 && <span className="shrink-0 rounded-full bg-brand px-2 py-0.5 text-xs font-semibold text-brand-foreground" aria-label={`${a.unread} unread`}>{a.unread > 99 ? "99+" : a.unread}</span>}
                      <span className="w-24 shrink-0 text-right text-sm tabular-nums text-muted-foreground">{whole.format(a.earned[period])} Stars</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        {data && data.accounts.length > 0 && (
          <Link href="/channels" className="flex min-h-11 items-center gap-3 rounded-xl border bg-card px-4 py-2">
            <span className="min-w-0 flex-1">
              {stars ? <>Stars held in Telegram: <span className="font-semibold text-success">{whole.format(stars.stars)} Stars</span>{stars.unread > 0 && <span className="text-muted-foreground"> ({stars.unread} not read)</span>}</> : "Where your Stars are"}
            </span>
            <span className="shrink-0 text-sm text-brand">Channels</span><ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
          </Link>
        )}
      </div>
    </AppShell>
  );
}
