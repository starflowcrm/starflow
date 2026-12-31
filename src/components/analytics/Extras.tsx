"use client";

import { useCallback, useEffect, useState } from "react";
import { Copy, Link2 } from "lucide-react";
import { show, type Table } from "@/components/analytics/Sections";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { analyticsApi, errorMessage } from "@/lib/api";

/** Two people from the leaderboard, every number side by side. */
export function CompareChatters({ table }: { table: Table }) {
  const [a, setA] = useState(0);
  const [b, setB] = useState(1);
  if (table.rows.length < 2) return null;
  const left = table.rows[Math.min(a, table.rows.length - 1)], right = table.rows[Math.min(b, table.rows.length - 1)];
  const cols = table.cols.filter((c) => !["rank", "name"].includes(c.k));
  const pick = (value: number, set: (n: number) => void, label: string) => (
    <Select aria-label={label} value={value} onChange={(e) => set(Number(e.target.value))}>
      {table.rows.map((r, i) => <option key={i} value={i}>{String(r.name)}</option>)}
    </Select>
  );
  return (
    <section className="break-inside-avoid">
      <h2 className="mb-2 text-base font-semibold md:text-lg">Compare two people</h2>
      <div className="overflow-hidden rounded-xl border bg-card">
        <div className="grid grid-cols-2 gap-3 border-b p-3 print:hidden">{pick(a, setA, "First person")}{pick(b, setB, "Second person")}</div>
        <table className="w-full table-fixed text-sm">
          <thead>
            <tr className="border-b text-xs text-muted-foreground">
              <th scope="col" className="px-3 py-2 text-left font-medium">Number</th>
              <th scope="col" className="break-words px-3 py-2 text-right font-medium">{String(left.name)}</th>
              <th scope="col" className="break-words px-3 py-2 text-right font-medium">{String(right.name)}</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {cols.map((c) => (
              <tr key={c.k}>
                <th scope="row" className="px-3 py-2 text-left font-normal text-muted-foreground">{c.label}</th>
                <td className="break-words px-3 py-2 text-right tabular-nums">{show(left[c.k], c.fmt)}</td>
                <td className="break-words px-3 py-2 text-right tabular-nums">{show(right[c.k], c.fmt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** Owner only: put a chatter on a team. */
export function TeamEditor({ people, onSaved, onError }: { people: { id: number | string; name: string; team?: string }[]; onSaved: () => void; onError: (m: string) => void }) {
  const chatters = people.filter((p) => String(p.id).startsWith("chatter:"));
  const [who, setWho] = useState("");
  const [team, setTeam] = useState("");
  if (chatters.length === 0) return null;
  const save = async () => {
    if (!who) return;
    try {
      await analyticsApi.saveSettings({ chatter_id: Number(who.split(":")[1]), team });
      onSaved();
    } catch (err) { onError(errorMessage(err, "Could not save the team")); }
  };
  return (
    <section className="rounded-xl border bg-card p-4 print:hidden">
      <h2 className="font-semibold">Teams</h2>
      <p className="mt-1 text-sm text-muted-foreground">Give a chatter a team name to add their numbers up as a group. Leave the name empty to take them off a team. Accounts and commission for a team are set under Chatters & Teams, on the Teams & pay tab.</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <Select aria-label="Chatter" value={who} onChange={(e) => { setWho(e.target.value); setTeam(chatters.find((p) => p.id === e.target.value)?.team ?? ""); }}>
          <option value="">Pick a chatter</option>
          {chatters.map((p) => <option key={p.id} value={p.id}>{p.name}{p.team ? ` (${p.team})` : ""}</option>)}
        </Select>
        <Input aria-label="Team name" placeholder="Team name" maxLength={40} value={team} onChange={(e) => setTeam(e.target.value)} />
        <Button variant="secondary" disabled={!who} onClick={save}>Save team</Button>
      </div>
    </section>
  );
}

interface Share { id: number; token: string; account: string; from: string; to: string; created_at: string }

/** Owner only: links that show this payout report without a login. */
export function ShareLinks({ start, end, accountId, onError }: { start: string; end: string; accountId?: number; onError: (m: string) => void }) {
  const [shares, setShares] = useState<Share[]>([]);
  const [copied, setCopied] = useState(0);
  const load = useCallback(() => analyticsApi.shares().then(setShares).catch(() => {}), []);
  useEffect(() => { load(); }, [load]);
  const url = (token: string) => `${window.location.origin}/shared-report?t=${token}`;
  const make = async () => {
    try {
      await analyticsApi.makeShare({ start, end, account_id: accountId });
      await load();
    } catch (err) { onError(errorMessage(err, "Could not make the link")); }
  };
  const off = async (id: number) => {
    try {
      await analyticsApi.revokeShare(id);
      await load();
    } catch (err) { onError(errorMessage(err, "Could not turn the link off")); }
  };
  const copy = async (s: Share) => {
    try { await navigator.clipboard.writeText(url(s.token)); setCopied(s.id); } catch { window.prompt("Copy this link", url(s.token)); }
  };
  return (
    <section className="rounded-xl border bg-card p-4 print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-semibold">Share links</h2>
          <p className="mt-1 text-sm text-muted-foreground">A link shows this report ({start} to {end}{accountId ? ", this account" : ", all accounts"}) to anyone who has it, without a login. Totals only: no fan names, no messages.</p>
        </div>
        <Button variant="secondary" onClick={make}><Link2 />Make a link for this report</Button>
      </div>
      {shares.length > 0 && (
        <ul className="mt-3 divide-y">
          {shares.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <span className="min-w-0 break-words">{s.account}, {s.from} to {s.to}</span>
              <span className="flex gap-2">
                <Button variant="secondary" size="sm" onClick={() => copy(s)}><Copy />{copied === s.id ? "Copied" : "Copy link"}</Button>
                <Button variant="ghost" size="sm" onClick={() => off(s.id)}>Turn off</Button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
