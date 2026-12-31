"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { newestOnly } from "@/lib/guard";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Pencil, Plus } from "lucide-react";
import { AppShell } from "@/components/shell/AppShell";
import { SectionTabs, chattersAndTeamsTabs } from "@/components/shell/SectionTabs";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { PeriodPicker, periodOf, type Period } from "@/components/PeriodPicker";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CardsSkeleton, EmptyState, ListSkeleton, Notice } from "@/components/ui/states";
import {
  errorMessage, getAuthData, payApi, teamsApi,
  type PayRow, type PaySummary, type Team, type TeamChatter, type TeamsPage,
} from "@/lib/api";
import { cn } from "@/lib/utils";

const money = (n: number) => `$${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const pct = (n: number | null | undefined) => (n == null ? "" : `${Number(n.toFixed(2))}%`);
const toPct = (text: string): number | null => (text.trim() === "" ? null : Number(text));
const badPct = (text: string) => { const n = toPct(text); return n != null && !(n >= 0 && n <= 100); };

const MODES = [
  { key: "individual", title: "Each on their own sales", text: "Everyone earns the rate on what they sold themselves. A chatter's own rate, if set, replaces the team's." },
  { key: "group", title: "One shared pot", text: "The team's sales are added up, the team rate makes one pot, and the pot is split equally among the members who are turned on." },
] as const;

function Pick({ selected, onClick, title, hint }: { selected: boolean; onClick: () => void; title: string; hint?: string }) {
  return (
    <button type="button" aria-pressed={selected} onClick={onClick}
      className={cn("flex w-full items-center gap-3 rounded-lg border p-3 text-left transition-colors", selected ? "border-info bg-info/10" : "hover:bg-accent/60")}>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{title}</span>
        {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
      </span>
      {selected && <Check className="h-5 w-5 shrink-0 text-info" />}
    </button>
  );
}

function TeamDialog({ team, data, onClose, onSaved }: { team: Team | "new" | null; data: TeamsPage; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState("");
  const [mode, setMode] = useState<Team["commission_mode"]>("individual");
  const [rate, setRate] = useState("");
  const [members, setMembers] = useState<number[]>([]);
  const [accounts, setAccounts] = useState<number[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!team) return;
    const t = team === "new" ? null : team;
    setName(t?.name ?? ""); setMode(t?.commission_mode ?? "individual"); setRate(t?.commission_pct == null ? "" : String(t.commission_pct));
    setMembers(t?.member_ids ?? []); setAccounts(t?.account_ids ?? []); setError("");
  }, [team]);
  const flip = (list: number[], id: number) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  const teamName = (id: number | null) => data.teams.find((t) => t.id === id)?.name;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (badPct(rate)) { setError("A commission rate is a percentage from 0 to 100"); return; }
    setBusy(true); setError("");
    const body = { name: name.trim(), commission_mode: mode, commission_pct: toPct(rate), member_ids: members, account_ids: accounts };
    try {
      if (team === "new") await teamsApi.create(body); else if (team) await teamsApi.update(team.id, body);
      onSaved(); onClose();
    } catch (err) { setError(errorMessage(err, "Could not save the team")); }
    setBusy(false);
  };

  return (
    <Dialog open={!!team} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="md:max-w-lg">
        <DialogHeader><DialogTitle>{team === "new" ? "New team" : `Edit ${team?.name ?? "team"}`}</DialogTitle></DialogHeader>
        <form onSubmit={save} className="space-y-5">
          {error && <Notice>{error}</Notice>}
          <div className="space-y-1.5">
            <Label htmlFor="team-name">Name</Label>
            <Input id="team-name" autoComplete="off" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div className="space-y-2">
            <Label>How the team is paid</Label>
            {MODES.map((m) => <Pick key={m.key} selected={mode === m.key} onClick={() => setMode(m.key)} title={m.title} hint={m.text} />)}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="team-rate">Team commission rate (%)</Label>
            <Input id="team-rate" inputMode="decimal" placeholder="For example 10" value={rate} onChange={(e) => setRate(e.target.value)} />
            <p className="text-xs text-muted-foreground">
              {mode === "group" ? "The share of the team's sales that goes into the pot." : "Used for every member who has no rate of their own. Leave empty if each member has their own."}
            </p>
          </div>
          <div className="space-y-2">
            <Label>Members</Label>
            {data.chatters.length === 0 ? <p className="text-sm text-muted-foreground">No chatters yet. Add them on the Chatters page.</p> : data.chatters.map((c) => {
              const elsewhere = c.team_id != null && (team === "new" || c.team_id !== (team as Team | null)?.id) ? teamName(c.team_id) : undefined;
              return <Pick key={c.id} selected={members.includes(c.id)} onClick={() => setMembers(flip(members, c.id))} title={c.name}
                hint={elsewhere ? `Now on ${elsewhere}. A chatter is on one team, so this moves them.` : undefined} />;
            })}
          </div>
          <div className="space-y-2">
            <Label>Accounts the team works</Label>
            {data.accounts.map((a) => <Pick key={a.id} selected={accounts.includes(a.id)} onClick={() => setAccounts(flip(accounts, a.id))} title={a.name} />)}
            <p className="text-xs text-muted-foreground">Every member can open these accounts. Accounts given to one chatter by hand on the Chatters page are kept as well.</p>
          </div>
          <Button type="submit" className="w-full" disabled={busy}>{busy ? "Saving..." : "Save team"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function RateDialog({ chatter, team, onClose, onSaved }: { chatter: TeamChatter | null; team?: Team; onClose: () => void; onSaved: () => void }) {
  const [rate, setRate] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (chatter) { setRate(chatter.commission_pct == null ? "" : String(chatter.commission_pct)); setError(""); } }, [chatter]);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatter) return;
    if (badPct(rate)) { setError("A commission rate is a percentage from 0 to 100"); return; }
    setBusy(true); setError("");
    try { await teamsApi.setRate(chatter.id, toPct(rate)); onSaved(); onClose(); } catch (err) { setError(errorMessage(err, "Could not save the rate")); }
    setBusy(false);
  };
  return (
    <Dialog open={!!chatter} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="md:max-w-md">
        <DialogHeader><DialogTitle>Commission for {chatter?.name}</DialogTitle></DialogHeader>
        <form onSubmit={save} className="space-y-4">
          {error && <Notice>{error}</Notice>}
          <div className="space-y-1.5">
            <Label htmlFor="own-rate">Own rate (%)</Label>
            <Input id="own-rate" inputMode="decimal" placeholder={team?.commission_pct != null ? `Empty uses the team's ${pct(team.commission_pct)}` : "For example 10"}
              value={rate} onChange={(e) => setRate(e.target.value)} />
            <p className="text-xs text-muted-foreground">
              {team?.commission_mode === "group"
                ? `${team.name} is paid from one shared pot, so this rate waits until they leave the team or the team is paid individually.`
                : team ? `Their share of their own sales. Leave empty to use the rate of ${team.name}.` : "Their share of their own sales. Empty means no commission."}
            </p>
          </div>
          <Button type="submit" className="w-full" disabled={busy}>{busy ? "Saving..." : "Save rate"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const RATE_FROM: Record<PayRow["rate_from"], string> = { own: "own rate", team: "team rate", group: "shared pot", none: "no rate set" };

function PayTable({ pay, onRate }: { pay: PaySummary; onRate: (id: number) => void }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[40rem] text-sm">
        <thead>
          <tr className="border-b text-left text-muted-foreground">
            <th className="py-2 pr-3 font-medium">Chatter</th>
            <th className="px-3 py-2 font-medium">Team</th>
            <th className="px-3 py-2 text-right font-medium">Sales</th>
            <th className="px-3 py-2 text-right font-medium">Stars sold</th>
            <th className="px-3 py-2 text-right font-medium">Worth</th>
            <th className="px-3 py-2 text-right font-medium">Rate</th>
            <th className="py-2 pl-3 text-right font-medium">Commission</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {pay.chatters.map((r) => (
            <tr key={r.id} className={cn(!r.is_active && "text-muted-foreground")}>
              <td className="py-2.5 pr-3 font-medium">{r.name}{!r.is_active && <Badge variant="outline" className="ml-2">Turned off</Badge>}</td>
              <td className="px-3 py-2.5">{r.team ?? ""}</td>
              <td className="px-3 py-2.5 text-right">{r.sales.toLocaleString()}</td>
              <td className="px-3 py-2.5 text-right">{r.stars.toLocaleString()}</td>
              <td className="px-3 py-2.5 text-right">{money(r.usd)}</td>
              <td className="px-3 py-2.5 text-right">
                <button type="button" onClick={() => onRate(r.id)} className="inline-flex items-center gap-1.5 rounded underline-offset-2 hover:underline"
                  aria-label={`Change the rate of ${r.name}`}>
                  <span>{r.rate_from === "none" ? "Set a rate" : pct(r.rate)}<span className="block text-xs text-muted-foreground">{r.rate_from === "none" ? "" : RATE_FROM[r.rate_from]}</span></span>
                  <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
                </button>
              </td>
              <td className="py-2.5 pl-3 text-right font-semibold text-success">{money(r.commission)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t font-semibold">
            <td className="py-2.5 pr-3" colSpan={2}>Total</td>
            <td className="px-3 py-2.5 text-right">{pay.total.sales.toLocaleString()}</td>
            <td className="px-3 py-2.5 text-right">{pay.total.stars.toLocaleString()}</td>
            <td className="px-3 py-2.5 text-right">{money(pay.total.usd)}</td>
            <td />
            <td className="py-2.5 pl-3 text-right text-success">{money(pay.total.commission)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

export default function TeamsPageView() {
  const router = useRouter();
  const [period, setPeriod] = useState<Period>(() => periodOf("month"));
  // Money: last time's numbers show only while the fresh ones load. They are asked for again on
  // every visit, and dropped after anything is saved anywhere (lib/cache.ts).
  const [data, setData] = useState<TeamsPage | null>(() => teamsApi.list.last() ?? null);
  const [pay, setPay] = useState<PaySummary | null>(() => payApi.summary.last(period.start, period.end) ?? null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Team | "new" | null>(null);
  const [removing, setRemoving] = useState<Team | null>(null);
  const [rateFor, setRateFor] = useState<TeamChatter | null>(null);
  // Owners only: nothing on this page is asked for until the role is known.
  // A kept copy means this same sign-in was let in before.
  const [allowed, setAllowed] = useState(() => teamsApi.list.last() !== undefined);

  // Only the newest question counts: a slow answer for an earlier pay period is dropped
  const turn = useRef(newestOnly()).current;
  // True while the numbers on screen still belong to the question before
  const [waiting, setWaiting] = useState(false);
  const load = useCallback(async () => {
    const mine = turn();
    setWaiting(true);
    try {
      const [teams, summary] = await Promise.all([teamsApi.list(), payApi.summary(period.start, period.end)]);
      if (!mine()) return;
      setData(teams); setPay(summary); setError("");
    } catch (err) {
      if (!mine()) return;
      // No fresh numbers: do not leave old ones on screen
      setData(null); setPay(null); setError(errorMessage(err, "Could not load teams and pay"));
    }
    setWaiting(false);
  }, [period.start, period.end, turn]);
  useEffect(() => {
    const auth = getAuthData();
    if (!auth?.token) { router.replace("/login"); return; }
    if (auth.role !== "agency") { router.replace("/inbox"); return; }
    setAllowed(true);
    load();
  }, [router, load]);

  const names = (ids: number[], from: { id: number; name: string }[]) => ids.map((id) => from.find((x) => x.id === id)).filter(Boolean) as { id: number; name: string }[];
  const addButton = <Button onClick={() => setEditing("new")}><Plus />New team</Button>;

  return (
    <AppShell title="Chatters & Teams" description="Group your chatters into teams, set their commission, and see what each one is owed." actions={allowed && data && addButton}>
      <SectionTabs label="Chatters & Teams" tabs={chattersAndTeamsTabs("teams")} />
      {error && <Notice onRetry={load} className="mb-4">{error}</Notice>}
      {!allowed || (!data && !error) ? <CardsSkeleton /> : data && (
        <div className={cn("space-y-6 transition-opacity", waiting && "opacity-60")} aria-busy={waiting}>
          <section className="rounded-xl border bg-card p-4">
            <div className="mb-3 flex flex-wrap items-start gap-3">
              <div className="min-w-0 flex-1 basis-60">
                <h2 className="font-semibold">Pay for the period</h2>
                <p className="text-sm text-muted-foreground">
                  A sale counts for the chatter who sent the message that was paid. Refunded sales are left out. One Star is counted as ${pay?.range.usd_per_star ?? 0.013}.
                </p>
              </div>
              <PeriodPicker value={period} onChange={setPeriod} />
            </div>
            {!pay ? <ListSkeleton /> : pay.chatters.length === 0 ? (
              <p className="py-4 text-muted-foreground">No chatters yet. <Link href="/chatters" className="text-brand underline underline-offset-2">Add your first chatter</Link></p>
            ) : (
              <>
                <div className="mb-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <div className="col-span-2 rounded-xl border bg-background p-3 sm:col-span-1 md:p-4">
                    <p className="text-sm text-muted-foreground">Commission owed</p>
                    <p className="mt-1 text-2xl font-semibold tabular-nums text-success md:text-3xl">{money(pay.total.commission)}</p>
                    <p className="text-sm text-muted-foreground">to {pay.chatters.filter((c) => c.commission > 0).length} of {pay.chatters.length} chatters</p>
                  </div>
                  <div className="min-w-0 rounded-xl border bg-background p-3 md:p-4">
                    <p className="text-sm text-muted-foreground">Sold by chatters</p>
                    <p className="mt-1 break-words text-2xl font-semibold tabular-nums md:text-3xl">{money(pay.total.usd)}</p>
                    <p className="text-sm text-muted-foreground">{pay.total.stars.toLocaleString()} Stars, {pay.total.sales.toLocaleString()} {pay.total.sales === 1 ? "sale" : "sales"}</p>
                  </div>
                  {pay.earned && (
                    <div className="min-w-0 rounded-xl border bg-background p-3 md:p-4">
                      <p className="text-sm text-muted-foreground">Agency earned in total</p>
                      <p className="mt-1 break-words text-2xl font-semibold tabular-nums md:text-3xl">{money(pay.earned.usd)}</p>
                      <p className="text-sm text-muted-foreground">{pay.earned.stars.toLocaleString()} Stars, {pay.earned.sales.toLocaleString()} {pay.earned.sales === 1 ? "sale" : "sales"}</p>
                    </div>
                  )}
                </div>
                <p className="mb-3 text-sm text-muted-foreground">
                  Commission is worked out with the rates as they are set now. Starflow keeps no history of rates, so changing a rate also changes what past dates show.
                </p>
                <PayTable pay={pay} onRate={(id) => setRateFor(data.chatters.find((c) => c.id === id) ?? null)} />
                {pay.teams.some((t) => t.commission_mode === "group") && (
                  <ul className="mt-3 space-y-1 text-sm text-muted-foreground">
                    {pay.teams.filter((t) => t.commission_mode === "group").map((t) => {
                      const on = t.sharing ?? t.members, off = t.members - on;
                      return (
                        <li key={t.id}>
                          {t.name}: {t.stars.toLocaleString()} Stars sold ({money(t.usd)}) at {pct(t.commission_pct ?? 0)} makes a pot of {money(t.pot ?? 0)},
                          {" "}{on === 0 ? "and nobody on the team is turned on, so nobody is owed a share" : `${money(t.share ?? 0)} each for the ${on} ${on === 1 ? "member who is" : "members who are"} turned on`}
                          {off > 0 && on > 0 ? ` (${off} turned off, no share)` : ""}.
                        </li>
                      );
                    })}
                  </ul>
                )}
                <p className="mt-3 text-xs text-muted-foreground">
                  A shared pot is split only among the team members who are turned on. Shown for {pay.range.from} to {pay.range.to} ({pay.range.timezone} time). Sales from menus, games and channels have no sender and earn no commission{pay.earned ? "; they are part of Agency earned in total, the same number as Earned on Analytics" : ""}.
                </p>
              </>
            )}
          </section>

          <section>
            <h2 className="mb-3 font-semibold">Teams</h2>
            {data.teams.length === 0 ? (
              <div className="rounded-xl border bg-card">
                <EmptyState art="empty-team" title="No teams yet" action={addButton}>
                  A team shares a commission rate and a set of accounts. Chatters without a team are paid at their own rate.
                </EmptyState>
              </div>
            ) : (
              <ul className="grid gap-4 lg:grid-cols-2">
                {data.teams.map((t) => {
                  const members = names(t.member_ids, data.chatters), accounts = names(t.account_ids, data.accounts);
                  return (
                    <li key={t.id} className="rounded-xl border bg-card p-4">
                      <div className="flex flex-wrap items-start gap-2">
                        <div className="min-w-0 flex-1">
                          <h3 className="truncate font-sans text-base font-semibold">{t.name}</h3>
                          <p className="text-sm text-muted-foreground">
                            {t.commission_mode === "group" ? "One shared pot" : "Each on their own sales"}
                            {t.commission_pct != null ? ` · ${pct(t.commission_pct)}` : t.commission_mode === "group" ? " · no rate set, so the pot is empty" : " · no team rate"}
                          </p>
                        </div>
                        <Button variant="secondary" size="sm" onClick={() => setEditing(t)}>Edit</Button>
                        <Button variant="danger" size="sm" onClick={() => setRemoving(t)}>Remove</Button>
                      </div>
                      <p className="mt-3 text-xs font-medium text-muted-foreground">Members</p>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {members.length === 0 ? <Badge variant="outline">Nobody yet</Badge> : members.map((m) => <Badge key={m.id} variant="secondary">{m.name}</Badge>)}
                      </div>
                      <p className="mt-3 text-xs font-medium text-muted-foreground">Accounts</p>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {accounts.length === 0 ? <Badge variant="outline">No accounts assigned</Badge> : accounts.map((a) => <Badge key={a.id} variant="info">{a.name}</Badge>)}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <TeamDialog team={editing} data={data} onClose={() => setEditing(null)} onSaved={load} />
          <RateDialog chatter={rateFor} team={data.teams.find((t) => t.id === rateFor?.team_id)} onClose={() => setRateFor(null)} onSaved={load} />
          <ConfirmDialog
            open={!!removing}
            title={`Remove ${removing?.name ?? "team"}?`}
            description="The chatters stay, with their own rates. They lose the accounts they only had through this team."
            confirmLabel="Remove"
            onConfirm={async () => { if (removing) { await teamsApi.remove(removing.id); await load(); } }}
            onClose={() => setRemoving(null)}
          />
        </div>
      )}
    </AppShell>
  );
}
