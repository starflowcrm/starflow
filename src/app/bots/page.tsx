"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDownLeft, ArrowUpRight, RefreshCw } from "lucide-react";
import { AppShell } from "@/components/shell/AppShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CardsSkeleton, EmptyState, Notice } from "@/components/ui/states";
import { channelsApi, errorMessage, getAuthData, type BotStars, type BotsPage } from "@/lib/api";
import { cn } from "@/lib/utils";

const stars = (n: number | null | undefined) => (n == null ? "?" : n.toLocaleString());
const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "";

function Figure({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg bg-secondary/50 px-3 py-2.5">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="font-semibold">{value}</p>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function BotCard({ bot, rate }: { bot: BotStars; rate: number }) {
  const usd = (n: number | null | undefined) => (n == null ? "" : `about $${(n * rate).toFixed(2)}`);
  const recent = bot.recent ?? [];
  return (
    <section className="rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-semibold">{bot.username ? `@${bot.username}` : "Bot"}</h2>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <span className="text-sm text-muted-foreground">Takes payments for</span>
            {bot.used_by.map((name) => <Badge key={name} variant="secondary">{name}</Badge>)}
          </div>
        </div>
        {bot.balance != null && (
          <div className="text-right">
            <p className="text-2xl font-semibold text-success">{stars(bot.balance)} Stars</p>
            <p className="text-sm text-muted-foreground">{usd(bot.balance)} held now</p>
          </div>
        )}
      </div>
      {bot.error && <Notice className="mt-3">{bot.error}</Notice>}
      {bot.earned != null && (
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Figure label="Earned" value={`${stars(bot.earned)} Stars`} hint={usd(bot.earned)} />
          <Figure label="Withdrawn" value={`${stars(bot.withdrawn)} Stars`} hint={usd(bot.withdrawn)} />
          <Figure label="Refunded or spent" value={`${stars(bot.refunded_or_spent)} Stars`} hint={usd(bot.refunded_or_spent)} />
          <Figure label="Payments" value={stars(bot.payments)} />
        </div>
      )}
      {bot.complete === false && (
        <p className="mt-3 text-sm text-muted-foreground">
          This bot has more than 1,000 payments. The balance is exact; the totals and the list cover the 1,000 Telegram gave first.
        </p>
      )}
      {bot.earned != null && (
        <div className="mt-4">
          <h3 className="text-sm font-medium">Latest payments</h3>
          {recent.length === 0 ? <p className="mt-1 text-sm text-muted-foreground">Nothing has been paid to this bot yet.</p> : (
            <ul className="mt-1 divide-y">
              {recent.map((p, i) => (
                <li key={i} className="flex items-center gap-3 py-2">
                  {p.direction === "in"
                    ? <ArrowDownLeft className="h-4 w-4 shrink-0 text-success" aria-label="In" />
                    : <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-label="Out" />}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm">{p.what}{p.who ? ` · ${p.who}` : ""}</p>
                    <p className="text-xs text-muted-foreground">{when(p.at)}</p>
                  </div>
                  <span className={cn("text-sm font-medium", p.direction === "in" ? "text-success" : "text-muted-foreground")}>
                    {p.direction === "in" ? "+" : "-"}{stars(p.stars)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

export default function BotsPageView() {
  const router = useRouter();
  // Money: last time's numbers show only while the fresh ones load. They are asked for again on
  // every visit, and dropped after anything is saved anywhere (lib/cache.ts).
  const [data, setData] = useState<BotsPage | null>(() => channelsApi.bots.last() ?? null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // Owners only: nothing on this page is asked for until the role is known.
  // A kept copy means this same sign-in was let in before.
  const [allowed, setAllowed] = useState(() => channelsApi.bots.last() !== undefined);
  const load = useCallback(async (fresh = false) => {
    setBusy(true); setError("");
    try { setData(await channelsApi.bots(fresh)); } catch (err) {
      // No fresh numbers: do not leave old ones on screen
      setData(null); setError(errorMessage(err, "Could not read the bots"));
    }
    setBusy(false);
  }, []);
  useEffect(() => {
    const auth = getAuthData();
    if (!auth?.token) { router.replace("/login"); return; }
    if (auth.role !== "agency") { router.replace("/inbox"); return; }
    setAllowed(true);
    load();
  }, [router, load]);

  const total = data?.bots.reduce((sum, b) => sum + (b.balance ?? 0), 0) ?? 0;
  return (
    <AppShell
      title="Bots"
      description="The Stars each of your bots is holding, what it has earned, and its latest payments."
      actions={allowed && <Button variant="secondary" disabled={busy} onClick={() => load(true)}><RefreshCw className={cn(busy && "animate-spin")} />Read again</Button>}
    >
      {error && <Notice onRetry={() => load(true)} className="mb-4">{error}</Notice>}
      {!allowed || (!data && !error) ? <CardsSkeleton /> : data && (
        data.bots.length === 0 ? (
          <EmptyState title="No bot set up yet">
            A bot delivers locked media, tips and invoices, and holds the Stars fans pay for them.{" "}
            <Link href="/docs/bot-setup" className="text-brand underline underline-offset-2">Set one up</Link>
          </EmptyState>
        ) : (
          <div className="space-y-4">
            {data.bots.length > 1 && (
              <p className="text-muted-foreground">
                Held across {data.bots.length} bots: <span className="font-semibold text-foreground">{stars(total)} Stars</span> (about ${(total * data.usd_per_star).toFixed(2)})
              </p>
            )}
            {data.bots.map((b, i) => <BotCard key={b.username ?? i} bot={b} rate={data.usd_per_star} />)}
            <p className="text-sm text-muted-foreground">
              Starflow has recorded {data.recorded.sales.toLocaleString()} sales paid to a bot ({stars(data.recorded.stars)} Stars).
              Each bot keeps its own balance, apart from your channels and creator accounts, which are on the{" "}
              <Link href="/channels" className="text-brand underline underline-offset-2">Channels</Link> page.
              Withdrawing happens in Telegram, by the owner of the bot.
            </p>
          </div>
        )
      )}
    </AppShell>
  );
}
