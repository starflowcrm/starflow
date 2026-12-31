"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Check, Copy, Gavel, Pencil, Plus, Send, Trash2, Undo2 } from "lucide-react";
import { AppShell } from "@/components/shell/AppShell";
import { SectionTabs, scriptsAndGamesTabs } from "@/components/shell/SectionTabs";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { orSay } from "@/lib/guard";
import { useBusy } from "@/lib/useBusy";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CardsSkeleton, EmptyState, ListSkeleton, Notice } from "@/components/ui/states";
import {
  accountsApi, channelsApi, conversationsApi, errorMessage, getAuthData, sellApi, vaultApi,
  type AuctionBody, type GameBody, type GoalBody, type ManagedChat, type MenuBody, type MenuItemRow, type PrizeRow, type SellEverything, type SellGame, type SellMenu,
} from "@/lib/api";

type Account = { id: number; display_name: string | null; phone: string };
type VaultRow = { id: number; name: string; media_type: string; default_star_price: number };
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const digits = (v: string) => v.replace(/\D/g, "");
/** An ISO time as the value of a date and time field, in the viewer's own time zone, and back. */
const toField = (iso: string | null | undefined) => {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const fromField = (v: string) => (v ? new Date(v).toISOString() : null);

function Card({ title, hint, children, action }: { title: string; hint?: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="rounded-xl border bg-card p-4">
      <div className="mb-3 flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">{title}</h2>
          {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function useVault(accountId: number | null) {
  const [items, setItems] = useState<VaultRow[]>([]);
  useEffect(() => {
    if (accountId == null) return;
    vaultApi.list(accountId).then((r) => setItems((Array.isArray(r) ? r : r.items || []).filter((i: VaultRow) => i.media_type))).catch(() => setItems([]));
  }, [accountId]);
  return items;
}

function AccountPick({ accounts, value, onChange, locked }: { accounts: Account[]; value: number | null; onChange: (id: number) => void; locked: boolean }) {
  return (
    <div>
      <Label htmlFor="sell-account">Creator account</Label>
      <Select id="sell-account" value={value ?? ""} disabled={locked} onChange={(e) => onChange(Number(e.target.value))}>
        {accounts.map((a) => <option key={a.id} value={a.id}>{a.display_name || a.phone}</option>)}
      </Select>
    </div>
  );
}

function MenuDialog({ menu, accounts, sections, onClose, onSaved }: { menu: SellMenu | "new"; accounts: Account[]; sections: string[]; onClose: () => void; onSaved: () => void }) {
  const old = menu === "new" ? null : menu;
  const [accountId, setAccountId] = useState<number | null>(old?.account_id ?? accounts[0]?.id ?? null);
  const [name, setName] = useState(old?.name ?? "");
  const [intro, setIntro] = useState(old?.intro ?? "");
  const [items, setItems] = useState<MenuItemRow[]>(old?.items ?? [{ section: "Photos", name: "", teaser: "", price: 100, vault_ids: [], is_custom: false }]);
  const [endsAt, setEndsAt] = useState(toField(old?.ends_at));
  const [error, setError] = useState("");
  const vault = useVault(accountId);
  const [busy, run] = useBusy();
  const edit = (n: number, change: Partial<MenuItemRow>) => setItems((rows) => rows.map((r, i) => (i === n ? { ...r, ...change } : r)));
  const save = async () => {
    if (accountId == null) return;
    const body: MenuBody = { account_id: accountId, name: name.trim(), intro: intro.trim() || null, is_active: true, ends_at: fromField(endsAt),
      items: items.map((i) => ({ ...i, name: i.name.trim(), teaser: i.teaser?.trim() || null, is_custom: i.section === "Customs" && i.vault_ids.length === 0 })) };
    try { await sellApi.saveMenu(old?.id ?? null, body); onSaved(); onClose(); } catch (err) { setError(errorMessage(err, "Could not save the menu")); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] space-y-4 overflow-y-auto md:max-w-xl">
        <DialogHeader><DialogTitle>{old ? "Edit menu" : "New menu"}</DialogTitle></DialogHeader>
        <AccountPick accounts={accounts} value={accountId} onChange={setAccountId} locked={!!old} />
        <div><Label htmlFor="menu-name">Menu name</Label><Input id="menu-name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="December menu" /></div>
        <div><Label htmlFor="menu-intro">A line under the name (optional)</Label><Textarea id="menu-intro" rows={2} maxLength={500} value={intro} onChange={(e) => setIntro(e.target.value)} /></div>
        <div>
          <Label htmlFor="menu-ends">Offer ends (optional)</Label>
          <Input id="menu-ends" type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
          <p className="mt-1 text-sm text-muted-foreground">For a limited time offer. The fan sees the end time on the menu, and after it the menu stops selling by itself. Leave empty for a menu with no end.</p>
        </div>
        {items.map((item, n) => {
          const custom = item.section === "Customs";
          return (
            <div key={n} className="space-y-2 rounded-lg border p-3">
              <div className="flex gap-2">
                <Select aria-label="Section" className="w-32 shrink-0" value={item.section} onChange={(e) => edit(n, { section: e.target.value })}>
                  {sections.map((s) => <option key={s}>{s}</option>)}
                </Select>
                <Input aria-label="Name" maxLength={40} placeholder="Name the fan sees" value={item.name} onChange={(e) => edit(n, { name: e.target.value })} />
                <Button variant="ghost" size="icon" aria-label="Remove line" disabled={items.length === 1} onClick={() => setItems((rows) => rows.filter((_, i) => i !== n))}><Trash2 className="h-4 w-4" /></Button>
              </div>
              <Input aria-label="Teaser" maxLength={120} placeholder="One line teaser (optional)" value={item.teaser ?? ""} onChange={(e) => edit(n, { teaser: e.target.value })} />
              {custom ? <p className="text-sm text-muted-foreground">A customs line has no price. When a fan taps it, a request lands in To do for the chatter to agree the details in the chat.</p> : (
                <>
                  <div className="flex items-center gap-2">
                    <Label htmlFor={`price-${n}`} className="shrink-0">Price in Stars</Label>
                    <Input id={`price-${n}`} className="w-28" inputMode="numeric" value={item.price ?? ""} onChange={(e) => edit(n, { price: Number(digits(e.target.value)) || null })} />
                  </div>
                  <p className="text-sm text-muted-foreground">What the fan gets (tick one, or several for a bundle):</p>
                  <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto">
                    {vault.length === 0 && <p className="text-sm text-muted-foreground">The vault is empty for this account.</p>}
                    {vault.map((v) => {
                      const on = item.vault_ids.includes(v.id);
                      return (
                        <button key={v.id} type="button" aria-pressed={on}
                          onClick={() => edit(n, { vault_ids: on ? item.vault_ids.filter((x) => x !== v.id) : [...item.vault_ids, v.id] })}
                          className={`min-h-9 rounded-full border px-3 text-sm ${on ? "border-brand bg-brand/15 font-medium" : "text-muted-foreground"}`}>
                          {v.media_type === "video" ? "🎬" : "📷"} {v.name}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          );
        })}
        <Button variant="outline" size="sm" onClick={() => setItems((rows) => [...rows, { section: "Photos", name: "", teaser: "", price: 100, vault_ids: [], is_custom: false }])}><Plus className="mr-1 h-4 w-4" />Add a line</Button>
        {error && <Notice>{error}</Notice>}
        <Button className="w-full" disabled={busy} onClick={() => run(save)}>{busy ? "Saving..." : "Save menu"}</Button>
      </DialogContent>
    </Dialog>
  );
}

function GameDialog({ game, accounts, kinds, onClose, onSaved }: { game: SellGame | "new"; accounts: Account[]; kinds: Record<string, string>; onClose: () => void; onSaved: () => void }) {
  const old = game === "new" ? null : game;
  const [accountId, setAccountId] = useState<number | null>(old?.account_id ?? accounts[0]?.id ?? null);
  const [kind, setKind] = useState(old?.kind ?? "wheel");
  const [name, setName] = useState(old?.name ?? "");
  const [intro, setIntro] = useState(old?.intro ?? "");
  const [price, setPrice] = useState(String(old?.price ?? 50));
  const [prizes, setPrizes] = useState<PrizeRow[]>(old?.prizes.length ? old.prizes : [{ label: "", weight: 3, vault_item_id: null }, { label: "", weight: 1, vault_item_id: null }]);
  const [error, setError] = useState("");
  const vault = useVault(accountId);
  const total = prizes.reduce((sum, p) => sum + (p.weight || 0), 0) || 1;
  const [busy, run] = useBusy();
  const edit = (n: number, change: Partial<PrizeRow>) => setPrizes((rows) => rows.map((r, i) => (i === n ? { ...r, ...change } : r)));
  const save = async () => {
    if (accountId == null) return;
    const body: GameBody = { account_id: accountId, kind, name: name.trim(), intro: intro.trim() || null, price: Number(price) || 0, is_active: true,
      prizes: prizes.map((p) => ({ label: p.label.trim(), weight: p.weight || 1, vault_item_id: p.vault_item_id })) };
    try { await sellApi.saveGame(old?.id ?? null, body); onSaved(); onClose(); } catch (err) { setError(errorMessage(err, "Could not save the game")); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] space-y-4 overflow-y-auto md:max-w-xl">
        <DialogHeader><DialogTitle>{old ? "Edit game" : "New game"}</DialogTitle></DialogHeader>
        <AccountPick accounts={accounts} value={accountId} onChange={setAccountId} locked={!!old} />
        <div className="flex gap-2">
          <div className="flex-1"><Label htmlFor="game-kind">Game</Label>
            <Select id="game-kind" value={kind} onChange={(e) => setKind(e.target.value)}>{Object.entries(kinds).map(([k, label]) => <option key={k} value={k}>{label}</option>)}</Select></div>
          <div className="w-32"><Label htmlFor="game-price">Stars per play</Label><Input id="game-price" inputMode="numeric" value={price} onChange={(e) => setPrice(digits(e.target.value))} /></div>
        </div>
        <div><Label htmlFor="game-name">Name</Label><Input id="game-name" maxLength={32} value={name} onChange={(e) => setName(e.target.value)} placeholder="Friday wheel" /></div>
        <div><Label htmlFor="game-intro">A line under the name (optional)</Label><Textarea id="game-intro" rows={2} maxLength={500} value={intro} onChange={(e) => setIntro(e.target.value)} /></div>
        <Notice tone="info">
          Every play wins one prize. A prize is content from the vault or a perk a chatter hands over (a voice note, a name on a list). Never Stars or money.
          The fan sees the chances below before paying.{kind === "mystery_box" ? " In a mystery box every prize must be a vault item priced at the play price or more." : ""}
        </Notice>
        {prizes.map((p, n) => (
          <div key={n} className="space-y-2 rounded-lg border p-3">
            <div className="flex gap-2">
              <Input aria-label="Prize" maxLength={60} placeholder="Prize the fan sees" value={p.label} onChange={(e) => edit(n, { label: e.target.value })} />
              <Button variant="ghost" size="icon" aria-label="Remove prize" disabled={prizes.length <= 2} onClick={() => setPrizes((rows) => rows.filter((_, i) => i !== n))}><Trash2 className="h-4 w-4" /></Button>
            </div>
            <div className="flex items-center gap-2">
              <Select aria-label="What is handed over" value={p.vault_item_id ?? ""} onChange={(e) => edit(n, { vault_item_id: Number(e.target.value) || null })}>
                <option value="">A perk, handed over by a chatter</option>
                {vault.map((v) => <option key={v.id} value={v.id}>{v.name} ({v.default_star_price} Stars)</option>)}
              </Select>
              <Input aria-label="Share" className="w-16 shrink-0" inputMode="numeric" value={p.weight || ""} onChange={(e) => edit(n, { weight: Number(digits(e.target.value)) || 0 })} />
              <span className="w-14 shrink-0 text-right text-sm text-muted-foreground">{Math.round((1000 * (p.weight || 0)) / total) / 10}%</span>
            </div>
          </div>
        ))}
        <p className="text-sm text-muted-foreground">The number next to each prize is its share. A prize with 3 comes up three times as often as a prize with 1.</p>
        <Button variant="outline" size="sm" disabled={prizes.length >= 12} onClick={() => setPrizes((rows) => [...rows, { label: "", weight: 1, vault_item_id: null }])}><Plus className="mr-1 h-4 w-4" />Add a prize</Button>
        {error && <Notice>{error}</Notice>}
        <Button className="w-full" disabled={busy} onClick={() => run(save)}>{busy ? "Saving..." : "Save game"}</Button>
      </DialogContent>
    </Dialog>
  );
}

function AuctionDialog({ accounts, onClose, onSaved }: { accounts: Account[]; onClose: () => void; onSaved: () => void }) {
  const [accountId, setAccountId] = useState<number | null>(accounts[0]?.id ?? null);
  const [name, setName] = useState("");
  const [intro, setIntro] = useState("");
  const [start, setStart] = useState("100");
  const [raise, setRaise] = useState("10");
  const [endsAt, setEndsAt] = useState(toField(new Date(Date.now() + 24 * 3600 * 1000).toISOString()));
  const [vaultId, setVaultId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const vault = useVault(accountId);
  const [busy, run] = useBusy();
  const save = async () => {
    const ends = fromField(endsAt);
    if (accountId == null || !ends) { setError("Pick an end time."); return; }
    const body: AuctionBody = { account_id: accountId, name: name.trim(), intro: intro.trim() || null, start_price: Number(start) || 0, min_raise: Number(raise) || 1, ends_at: ends, vault_item_id: vaultId };
    try { await sellApi.createAuction(body); onSaved(); onClose(); } catch (err) { setError(errorMessage(err, "Could not save the auction")); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] space-y-4 overflow-y-auto md:max-w-xl">
        <DialogHeader><DialogTitle>New auction</DialogTitle></DialogHeader>
        <AccountPick accounts={accounts} value={accountId} onChange={setAccountId} locked={false} />
        <div><Label htmlFor="auction-name">What is for sale</Label><Input id="auction-name" maxLength={32} value={name} onChange={(e) => setName(e.target.value)} placeholder="Signed print" /></div>
        <div><Label htmlFor="auction-intro">A line under the name (optional)</Label><Textarea id="auction-intro" rows={2} maxLength={500} value={intro} onChange={(e) => setIntro(e.target.value)} /></div>
        <div className="flex gap-2">
          <div className="flex-1"><Label htmlFor="auction-start">Starting bid, Stars</Label><Input id="auction-start" inputMode="numeric" value={start} onChange={(e) => setStart(digits(e.target.value))} /></div>
          <div className="flex-1"><Label htmlFor="auction-raise">Smallest raise, Stars</Label><Input id="auction-raise" inputMode="numeric" value={raise} onChange={(e) => setRaise(digits(e.target.value))} /></div>
        </div>
        <div><Label htmlFor="auction-ends">Bidding ends</Label><Input id="auction-ends" type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} /></div>
        <div><Label htmlFor="auction-item">What the winner gets</Label>
          <Select id="auction-item" value={vaultId ?? ""} onChange={(e) => setVaultId(Number(e.target.value) || null)}>
            <option value="">Something a chatter hands over</option>
            {vault.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
          </Select></div>
        <Notice tone="info">Bidding is free: nobody pays to bid. After the end time you press Send pay link and the top bidder gets an invoice for their bid. If they do not pay, press it again to offer it to the next bidder. Starflow sends nothing by itself. An auction cannot be edited once made, so bidders always bid on the same thing.</Notice>
        {error && <Notice>{error}</Notice>}
        <Button className="w-full" disabled={busy} onClick={() => run(save)}>{busy ? "Starting..." : "Start auction"}</Button>
      </DialogContent>
    </Dialog>
  );
}

function GoalDialog({ accounts, onClose, onSaved }: { accounts: Account[]; onClose: () => void; onSaved: () => void }) {
  const [accountId, setAccountId] = useState<number | null>(accounts[0]?.id ?? null);
  const [name, setName] = useState("");
  const [intro, setIntro] = useState("");
  const [target, setTarget] = useState("1000");
  const [amounts, setAmounts] = useState("50, 100, 250");
  const [reward, setReward] = useState("");
  const [vaultId, setVaultId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const vault = useVault(accountId);
  const [busy, run] = useBusy();
  const save = async () => {
    if (accountId == null) return;
    const sizes = amounts.split(/[^0-9]+/).map(Number).filter((n) => n > 0);
    const body: GoalBody = { account_id: accountId, name: name.trim(), intro: intro.trim() || null, target: Number(target) || 0, amounts: sizes, reward_label: reward.trim(), vault_item_id: vaultId };
    try { await sellApi.createGoal(body); onSaved(); onClose(); } catch (err) { setError(errorMessage(err, "Could not save the goal")); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] space-y-4 overflow-y-auto md:max-w-xl">
        <DialogHeader><DialogTitle>New tip goal</DialogTitle></DialogHeader>
        <AccountPick accounts={accounts} value={accountId} onChange={setAccountId} locked={false} />
        <div><Label htmlFor="goal-name">Name</Label><Input id="goal-name" maxLength={32} value={name} onChange={(e) => setName(e.target.value)} placeholder="Beach set unlock" /></div>
        <div><Label htmlFor="goal-intro">A line under the name (optional)</Label><Textarea id="goal-intro" rows={2} maxLength={500} value={intro} onChange={(e) => setIntro(e.target.value)} /></div>
        <div className="flex gap-2">
          <div className="flex-1"><Label htmlFor="goal-target">Goal, Stars</Label><Input id="goal-target" inputMode="numeric" value={target} onChange={(e) => setTarget(digits(e.target.value))} /></div>
          <div className="flex-1"><Label htmlFor="goal-sizes">Tip buttons (up to 4)</Label><Input id="goal-sizes" value={amounts} onChange={(e) => setAmounts(e.target.value)} /></div>
        </div>
        <div><Label htmlFor="goal-reward">Reward, as the fan reads it</Label><Input id="goal-reward" maxLength={80} value={reward} onChange={(e) => setReward(e.target.value)} placeholder="the full beach set" /></div>
        <div><Label htmlFor="goal-item">What every tipper gets</Label>
          <Select id="goal-item" value={vaultId ?? ""} onChange={(e) => setVaultId(Number(e.target.value) || null)}>
            <option value="">Something a chatter hands over</option>
            {vault.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
          </Select></div>
        <Notice tone="info">The fan is told before paying: a tip is a gift, and there is no reward if the goal is not reached. When it is reached, the fan whose tip got there receives the reward at once and every earlier tipper collects theirs with a button in the bot. Nobody is messaged by Starflow. If you end a goal early, refund the tips one by one under Recent sales.</Notice>
        {error && <Notice>{error}</Notice>}
        <Button className="w-full" disabled={busy} onClick={() => run(save)}>{busy ? "Starting..." : "Start goal"}</Button>
      </DialogContent>
    </Dialog>
  );
}

type Sendable = { what: "menus" | "games" | "auctions" | "goals"; id: number; name: string; account_id: number; link: string | null };

/** One chat or one channel post, now. Never many, never later. */
function SendDialog({ item, isAgency, onClose }: { item: Sendable; isAgency: boolean; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [fans, setFans] = useState<{ id: number; peer_name: string; telegram_account_id: number }[]>([]);
  const [channels, setChannels] = useState<ManagedChat[]>([]);
  const [text, setText] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirm, setConfirm] = useState<{ label: string; target: { conversation_id: number } | { channel_id: number } } | null>(null);
  useEffect(() => { if (isAgency) channelsApi.list().then((r) => setChannels(r.channels.filter((c) => c.account_id === item.account_id))).catch(() => setChannels([])); }, [isAgency, item.account_id]);
  useEffect(() => {
    if (q.trim().length < 2) { setFans([]); return; }
    const t = setTimeout(() => conversationsApi.search(q).then((r) => setFans((r.conversations || []).filter((c: { telegram_account_id: number }) => c.telegram_account_id === item.account_id))).catch(() => setFans([])), 250);
    return () => clearTimeout(t);
  }, [q, item.account_id]);
  const send = async () => {
    if (!confirm) return;
    try { await sellApi.send(item.what, item.id, { ...confirm.target, text: text.trim() || undefined }); setMsg({ ok: true, text: `Sent to ${confirm.label}.` }); }
    catch (err) { setMsg({ ok: false, text: errorMessage(err, "Could not send it") }); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="space-y-4 md:max-w-md">
        <DialogHeader><DialogTitle>Send &quot;{item.name}&quot;</DialogTitle></DialogHeader>
        <p className="text-sm text-muted-foreground">The fan gets a short message with a link. The link opens the creator&apos;s bot, where they pick, pay in Stars and get it right away. It goes to one chat or one channel post at a time, now.</p>
        <div><Label htmlFor="send-text">Your message above the link (optional)</Label><Textarea id="send-text" rows={2} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} /></div>
        <div>
          <Label htmlFor="send-fan">Send in one chat</Label>
          <Input id="send-fan" placeholder="Type a fan's name" value={q} onChange={(e) => setQ(e.target.value)} />
          <ul className="mt-1 max-h-40 divide-y overflow-y-auto">
            {fans.map((f) => (
              <li key={f.id} className="flex items-center gap-2 py-1.5"><span className="min-w-0 flex-1 truncate">{f.peer_name}</span>
                <Button size="sm" variant="outline" onClick={() => { setMsg(null); setConfirm({ label: f.peer_name, target: { conversation_id: f.id } }); }}>Send</Button></li>
            ))}
          </ul>
        </div>
        {isAgency && (
          <div>
            <p className="text-sm font-medium">Or post it once on a channel</p>
            {channels.length === 0 ? <p className="text-sm text-muted-foreground">No channel of this account is added yet. Add one on the Channels page.</p> : (
              <ul className="divide-y">
                {channels.map((c) => (
                  <li key={c.id} className="flex items-center gap-2 py-1.5"><span className="min-w-0 flex-1 truncate">{c.title}</span>
                    <Button size="sm" variant="outline" onClick={() => { setMsg(null); setConfirm({ label: c.title, target: { channel_id: c.id } }); }}>Post</Button></li>
                ))}
              </ul>
            )}
          </div>
        )}
        {msg && <Notice tone={msg.ok ? "success" : "error"}>{msg.text}</Notice>}
        <ConfirmDialog open={!!confirm} title={`Send to ${confirm?.label}?`} description="It goes out right away." confirmLabel="Send now" onConfirm={send} onClose={() => setConfirm(null)} />
      </DialogContent>
    </Dialog>
  );
}

function LinkRow({ link }: { link: string | null }) {
  const [copied, setCopied] = useState(false);
  if (!link) return <p className="text-sm text-warning">This account has no bot yet, so there is no link. Set the bot up on the account first.</p>;
  return (
    <button type="button" className="flex min-h-9 max-w-full items-center gap-1.5 text-left text-sm text-brand"
      onClick={() => navigator.clipboard.writeText(link).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); })}>
      {copied ? <Check className="h-4 w-4 shrink-0" /> : <Copy className="h-4 w-4 shrink-0" />}<span className="truncate">{copied ? "Copied" : link}</span>
    </button>
  );
}

/** Top spenders, for the agency's eyes. A shoutout is written by hand, with the fan's OK. */
function TopFans() {
  const [days, setDays] = useState(7);
  // Last time's list shows while the fresh one loads (lib/cache.ts)
  const [top, setTop] = useState<{ conversation_id: number; fan_name: string | null; stars: number; sales: number }[] | null>(() => sellApi.leaderboard.last(7)?.top ?? null);
  useEffect(() => { setTop(sellApi.leaderboard.last(days)?.top ?? null); sellApi.leaderboard(days).then((r) => setTop(r.top)).catch(() => setTop([])); }, [days]);
  return (
    <Card title="Top fans" hint="Who spent the most, from recorded sales. Only you see this. Starflow posts nothing: ask a fan before you name them in a shoutout."
      action={<Select aria-label="Period" className="w-32" value={days} onChange={(e) => setDays(Number(e.target.value))}><option value={7}>7 days</option><option value={30}>30 days</option></Select>}>
      {!top ? <ListSkeleton rows={2} className="border-0" /> : top.length === 0 ? <p className="text-sm text-muted-foreground">No sales in this period.</p> : (
        <ol className="divide-y">
          {top.map((f, n) => (
            <li key={f.conversation_id} className="flex items-center gap-3 py-2">
              <span className="w-5 text-sm text-muted-foreground">{n + 1}</span>
              <Link className="min-w-0 flex-1 truncate underline" href={`/inbox?c=${f.conversation_id}`}>{f.fan_name || "A fan"}</Link>
              <span className="font-semibold text-success">{f.stars.toLocaleString()} Stars</span>
              <span className="text-sm text-muted-foreground">{f.sales} sales</span>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

const ABOUT = "Price lists, tip games, auctions and tip goals your fans open in the creator's bot, pay for in Stars and get right away.";

function Sell() {
  // Two tabs of Scripts & Games live here: Menus (/sell, /sell?tab=menus) and Games (/sell?tab=games).
  // To do, recent sales and top fans belong to both, so they show on both.
  const tab = useSearchParams().get("tab") === "games" ? "games" : "menus";
  const isAgency = getAuthData()?.role === "agency";
  // Sales are money: last time's copy shows only while the fresh one loads, it is asked for again on
  // every visit, and dropped after anything is saved anywhere (lib/cache.ts)
  const [data, setData] = useState<SellEverything | null>(() => sellApi.all.last() ?? null);
  const [accounts, setAccounts] = useState<Account[]>(() => {
    const r = isAgency ? accountsApi.list.last() : undefined;
    return Array.isArray(r) ? r : r?.accounts || [];
  });
  const [error, setError] = useState("");
  const [menu, setMenu] = useState<SellMenu | "new" | null>(null);
  const [game, setGame] = useState<SellGame | "new" | null>(null);
  const [auction, setAuction] = useState(false);
  const [goal, setGoal] = useState(false);
  const [offering, setOffering] = useState<{ id: number; label: string } | null>(null);
  const [sending, setSending] = useState<Sendable | null>(null);
  const [removing, setRemoving] = useState<{ title: string; run: () => Promise<unknown> } | null>(null);
  const [refunding, setRefunding] = useState<number | null>(null);
  // True once this visit has its own fresh copy
  const fresh = useRef(false);
  const load = useCallback(() => sellApi.all().then((r) => { fresh.current = true; setData(r); setError(""); }).catch((err) => {
    // A copy from an earlier visit is not left on screen once the fresh one failed
    if (!fresh.current) setData(null);
    setError(errorMessage(err, "Could not load"));
  }), []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (isAgency) accountsApi.list().then((r) => setAccounts(Array.isArray(r) ? r : r.accounts || [])).catch(() => setAccounts([])); }, [isAgency]);
  // For a small button on the page. The confirm boxes below do not use it: a failure there must
  // stay in the box (orSay), not close it as if it had worked.
  const act = (job: Promise<unknown>) => job.then(load).catch((err) => setError(errorMessage(err, "That did not work")));

  return (
    <AppShell title="Scripts & Games" description={ABOUT}>
      <SectionTabs label="Scripts & Games" tabs={scriptsAndGamesTabs(tab)} />
      <div className="space-y-4">
        {error && <Notice onRetry={load}>{error}</Notice>}
        {!data && !error && <CardsSkeleton />}
        {data && (
          <>
            {data.todos.length > 0 && (
              <Card title={`To do (${data.todos.length})`} hint="Things a person has to hand over: custom requests from a menu, perks won in a game, and anything the bot could not send.">
                <ul className="divide-y">
                  {data.todos.map((t) => (
                    <li key={t.id} className="flex items-center gap-3 py-2.5">
                      <div className="min-w-0 flex-1">
                        <p className="font-medium">{t.fan_name || "A fan"} <Badge variant="secondary">{t.kind === "custom" ? "Custom request" : "Hand over"}</Badge></p>
                        <p className="text-sm text-muted-foreground">{t.text} · {when(t.created_at)}</p>
                        {t.conversation_id
                          ? <Link className="text-sm text-brand underline" href={`/inbox?c=${t.conversation_id}`}>Open the chat</Link>
                          : <p className="text-sm text-muted-foreground">This fan has no chat with the creator account yet. Find them in Telegram by name.</p>}
                      </div>
                      <Button size="sm" variant="outline" onClick={() => act(sellApi.todoDone(t.id))}><Check className="mr-1 h-4 w-4" />Done</Button>
                    </li>
                  ))}
                </ul>
              </Card>
            )}

            {tab === "menus" && <Card title="Content menus" hint="A price list of vault items and bundles. The fan taps a line, pays, and the bot sends it. A fan who already bought a line gets it again free and is never charged twice."
              action={isAgency ? <Button size="sm" onClick={() => setMenu("new")}><Plus className="mr-1 h-4 w-4" />New</Button> : undefined}>
              {data.menus.length === 0 ? <EmptyState title="No menu yet">{isAgency ? "Make one from the vault. It takes a minute." : "Your agency has not made a menu yet."}</EmptyState> : (
                <ul className="divide-y">
                  {data.menus.map((m) => (
                    <li key={m.id} className="space-y-1.5 py-3">
                      <p className="font-medium">{m.name} <span className="text-sm font-normal text-muted-foreground">· {m.account_name || "account"}</span>
                        {m.ends_at && <> <Badge variant="secondary">{m.ended ? "Offer ended" : `Ends ${when(m.ends_at)}`}</Badge></>}</p>
                      <p className="text-sm text-muted-foreground">{m.items.map((i) => `${i.name}${i.is_custom ? "" : ` ${i.price} Stars`}${i.sold ? `, sold ${i.sold}` : ""}`).join(" · ")}</p>
                      <LinkRow link={m.link} />
                      <div className="flex flex-wrap gap-1">
                        <Button size="sm" variant="outline" disabled={!m.link || m.ended} onClick={() => setSending({ what: "menus", id: m.id, name: m.name, account_id: m.account_id, link: m.link })}><Send className="mr-1 h-4 w-4" />Send</Button>
                        {isAgency && <Button size="sm" variant="ghost" onClick={() => setMenu(m)}><Pencil className="mr-1 h-4 w-4" />Edit</Button>}
                        {isAgency && <Button size="sm" variant="danger" onClick={() => setRemoving({ title: `Delete the menu "${m.name}"?`, run: () => sellApi.deleteMenu(m.id) })}><Trash2 className="mr-1 h-4 w-4" />Delete</Button>}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>}

            {tab === "games" && <>
            <Card title="Tip games" hint="Spin the wheel, mystery box, scratch card and dice. Every play wins content or a perk, the chances are shown before the fan pays, and the draw is made on Starflow's server and kept below."
              action={isAgency ? <Button size="sm" onClick={() => setGame("new")}><Plus className="mr-1 h-4 w-4" />New</Button> : undefined}>
              {data.games.filter((g) => g.is_active).length === 0 ? <EmptyState title="No game yet">{isAgency ? "Pick a game, a price per play and the prizes." : "Your agency has not made a game yet."}</EmptyState> : (
                <ul className="divide-y">
                  {data.games.filter((g) => g.is_active).map((g) => (
                    <li key={g.id} className="space-y-1.5 py-3">
                      <p className="font-medium">{g.name} <span className="text-sm font-normal text-muted-foreground">· {data.game_kinds[g.kind]} · {g.account_name || "account"}</span></p>
                      <p className="text-sm text-muted-foreground"><span className="text-success">{g.price} Stars a play</span> · played {g.plays} times · {g.prizes.map((p) => `${p.label} ${p.percent}%`).join(", ")}</p>
                      <LinkRow link={g.link} />
                      <div className="flex flex-wrap gap-1">
                        <Button size="sm" variant="outline" disabled={!g.link} onClick={() => setSending({ what: "games", id: g.id, name: g.name, account_id: g.account_id, link: g.link })}><Send className="mr-1 h-4 w-4" />Send</Button>
                        {isAgency && <Button size="sm" variant="ghost" onClick={() => setGame(g)}><Pencil className="mr-1 h-4 w-4" />Edit</Button>}
                        {isAgency && <Button size="sm" variant="danger" onClick={() => setRemoving({ title: `End the game "${g.name}"?`, run: () => sellApi.deleteGame(g.id) })}><Trash2 className="mr-1 h-4 w-4" />End</Button>}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card title="Auctions" hint="Fans bid for free in the bot until the end time. Then you send the pay link to the top bidder. Only the winner pays."
              action={isAgency ? <Button size="sm" onClick={() => setAuction(true)}><Plus className="mr-1 h-4 w-4" />New</Button> : undefined}>
              {data.auctions.length === 0 ? <EmptyState title="No auction yet">{isAgency ? "Put one special thing up for bids." : "Your agency has not made an auction yet."}</EmptyState> : (
                <ul className="divide-y">
                  {data.auctions.map((a) => {
                    const top = a.bids[0];
                    const asked = a.bids.filter((b) => b.offered_at).length;
                    const next = a.bids.filter((b) => !b.offered_at)[0];
                    return (
                      <li key={a.id} className="space-y-1.5 py-3">
                        <p className="font-medium">{a.name} <span className="text-sm font-normal text-muted-foreground">· {a.account_name || "account"}</span>{" "}
                          <Badge variant="secondary">{a.status === "paid" ? "Paid" : a.ended ? "Bidding closed" : `Ends ${when(a.ends_at)}`}</Badge></p>
                        <p className="text-sm text-muted-foreground">Starts at {a.start_price} Stars, raises of {a.min_raise} or more · {top ? <span className="text-success">top bid {top.amount} Stars by {top.fan_name || "a fan"}</span> : "no bids yet"}</p>
                        {a.bids.length > 0 && (
                          <ul className="text-sm text-muted-foreground">
                            {a.bids.slice(0, 5).map((b) => <li key={b.id}>{b.amount} Stars · {b.fan_name || "A fan"} · {when(b.created_at)}{b.offered_at ? ` · pay link sent ${when(b.offered_at)}` : ""}</li>)}
                          </ul>
                        )}
                        {a.status === "open" && !a.ended && <LinkRow link={a.link} />}
                        <div className="flex flex-wrap gap-1">
                          {a.status === "open" && !a.ended && <Button size="sm" variant="outline" disabled={!a.link} onClick={() => setSending({ what: "auctions", id: a.id, name: a.name, account_id: a.account_id, link: a.link })}><Send className="mr-1 h-4 w-4" />Send</Button>}
                          {isAgency && a.status === "open" && a.ended && next && (
                            <Button size="sm" variant="outline" onClick={() => setOffering({ id: a.id, label: `${next.fan_name || "the next bidder"} for ${next.amount} Stars` })}>
                              <Gavel className="mr-1 h-4 w-4" />{asked ? "Offer to the next bidder" : "Send pay link to the winner"}</Button>
                          )}
                          {isAgency && a.status === "open" && <Button size="sm" variant="danger" onClick={() => setRemoving({ title: `Cancel the auction "${a.name}"?`, run: () => sellApi.cancelAuction(a.id) })}><Trash2 className="mr-1 h-4 w-4" />Cancel</Button>}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>

            <Card title="Tip goals" hint="Fans tip toward a target. When it is reached, everyone who tipped gets the reward. The fan is told up front that a tip is a gift if the goal is not reached."
              action={isAgency ? <Button size="sm" onClick={() => setGoal(true)}><Plus className="mr-1 h-4 w-4" />New</Button> : undefined}>
              {data.goals.length === 0 ? <EmptyState title="No tip goal yet">{isAgency ? "Set a target and a reward everyone who tips will get." : "Your agency has not made a tip goal yet."}</EmptyState> : (
                <ul className="divide-y">
                  {data.goals.map((g) => (
                    <li key={g.id} className="space-y-1.5 py-3">
                      <p className="font-medium">{g.name} <span className="text-sm font-normal text-muted-foreground">· {g.account_name || "account"}</span>{g.raised >= g.target && <> <Badge variant="secondary">Reached</Badge></>}</p>
                      <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={g.target} aria-valuenow={Math.min(g.raised, g.target)}>
                        <div className="h-full bg-success" style={{ width: `${Math.min(100, (100 * g.raised) / Math.max(g.target, 1))}%` }} />
                      </div>
                      <p className="text-sm text-muted-foreground"><span className="text-success">{g.raised.toLocaleString()} of {g.target.toLocaleString()} Stars</span> · {g.tippers} {g.tippers === 1 ? "fan" : "fans"} tipped · reward: {g.reward_label}</p>
                      <LinkRow link={g.link} />
                      <div className="flex flex-wrap gap-1">
                        <Button size="sm" variant="outline" disabled={!g.link} onClick={() => setSending({ what: "goals", id: g.id, name: g.name, account_id: g.account_id, link: g.link })}><Send className="mr-1 h-4 w-4" />Send</Button>
                        {isAgency && <Button size="sm" variant="danger" onClick={() => setRemoving({ title: `End the goal "${g.name}"?`, run: () => sellApi.endGoal(g.id) })}><Trash2 className="mr-1 h-4 w-4" />End</Button>}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            </>}

            {tab === "games" && data.plays && (
              <Card title="Every play, on record" hint="The random number is drawn on the server when the fan pays. It and the chances at that moment are kept, so any result can be checked.">
                {data.plays.length === 0 ? <p className="text-sm text-muted-foreground">No plays yet.</p> : (
                  <ul className="divide-y">
                    {data.plays.map((p) => (
                      <li key={p.id} className="py-2">
                        <p><span className="font-medium">{p.fan_name || "A fan"}</span> won {p.prize} <span className="text-sm text-muted-foreground">in {p.game} · {when(p.created_at)}</span></p>
                        <p className="break-words text-sm text-muted-foreground">Draw {p.roll} · chances {p.odds.map((o) => `${o.label} ${o.percent}%`).join(", ")}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            )}

            {data.sales && (
              <Card title="Recent sales and refunds" hint="A refund gives the fan their Stars back through the bot that took them. It works for tips, menu items, game plays, auction payments and goal tips. Locked media and channel payments cannot be refunded from here.">
                {data.sales.length === 0 ? <p className="text-sm text-muted-foreground">No sales yet.</p> : (
                  <ul className="divide-y">
                    {data.sales.map((s) => (
                      <li key={s.id} className="flex items-center gap-3 py-2">
                        <div className="min-w-0 flex-1">
                          <p><span className="font-semibold text-success">{s.stars} Stars</span> · {data.game_kinds[s.kind] || s.kind.replace("_", " ")}{s.fan_name ? ` · ${s.fan_name}` : ""}</p>
                          <p className="text-sm text-muted-foreground">{when(s.created_at)} · paid to the {s.paid_to}{s.refunded_at ? ` · refunded ${when(s.refunded_at)}` : ""}</p>
                        </div>
                        {s.can_refund && <Button size="sm" variant="outline" onClick={() => setRefunding(s.id)}><Undo2 className="mr-1 h-4 w-4" />Refund</Button>}
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            )}
            {isAgency && <TopFans />}
            <p className="text-sm text-muted-foreground"><Link className="text-brand underline" href="/docs/menus-and-games">How menus and games work, and what is not built</Link></p>
          </>
        )}
      </div>
      {menu && data && <MenuDialog menu={menu} accounts={accounts} sections={data.sections} onClose={() => setMenu(null)} onSaved={load} />}
      {game && data && <GameDialog game={game} accounts={accounts} kinds={data.game_kinds} onClose={() => setGame(null)} onSaved={load} />}
      {auction && <AuctionDialog accounts={accounts} onClose={() => setAuction(false)} onSaved={load} />}
      {goal && <GoalDialog accounts={accounts} onClose={() => setGoal(false)} onSaved={load} />}
      <ConfirmDialog open={!!offering} title={`Send the pay link to ${offering?.label}?`} description="The bot sends this one fan an invoice for their bid, right away. An earlier pay link for this auction stops working." confirmLabel="Send pay link"
        onConfirm={async () => { if (offering) { await orSay(sellApi.offerAuction(offering.id), "The pay link was not sent."); load(); } }} onClose={() => setOffering(null)} />
      {sending && <SendDialog item={sending} isAgency={isAgency} onClose={() => setSending(null)} />}
      <ConfirmDialog open={!!removing} title={removing?.title || ""} description="Fans can no longer open it. Sales and plays already made stay on record." confirmLabel="Yes"
        onConfirm={async () => { if (removing) { await orSay(removing.run(), "That did not work."); load(); } }} onClose={() => setRemoving(null)} />
      <ConfirmDialog open={refunding != null} title="Refund this sale?" description="The fan gets their Stars back from the bot's balance. This cannot be undone." confirmLabel="Refund"
        onConfirm={async () => { if (refunding != null) { await orSay(sellApi.refund(refunding), "The refund failed."); load(); } }} onClose={() => setRefunding(null)} />
    </AppShell>
  );
}

export default function SellPage() {
  // The address is read in the browser (which tab is open), so the page waits for it in a shell-shaped outline
  return <Suspense fallback={<AppShell title="Scripts & Games" description={ABOUT}><CardsSkeleton /></AppShell>}><Sell /></Suspense>;
}
