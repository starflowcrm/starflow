"use client";

import { Suspense, createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, Megaphone, MessageSquare, Pin, Plus, RefreshCw, Star, Trash2, Users } from "lucide-react";
import { AppShell } from "@/components/shell/AppShell";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { saveThenClose } from "@/lib/guard";
import { aboutUsd, starRate, starsSubtotal } from "@/lib/shown";
import { useBusy } from "@/lib/useBusy";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CardsSkeleton, EmptyState, ListSkeleton, Loading, Notice } from "@/components/ui/states";
import {
  accountsApi, channelsApi, errorMessage, getAuthData, vaultApi,
  type ChannelOverview, type ChannelPerson, type ChannelPost, type ChatCandidate, type ManagedChat, type StarBalances,
  type StarsOf, type SubscriptionLink,
} from "@/lib/api";

// Dollars per Star as the server counts them: it comes with the list of channels
const Rate = createContext(starRate(undefined));
const stars = (n: number | null | undefined) => (n == null ? "?" : n.toLocaleString());
const day = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "");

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

function BalanceRow({ name, where, s, extra }: { name: string; where: string; s: StarsOf; extra?: string }) {
  const rate = useContext(Rate);
  return (
    <li className="flex items-center gap-3 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{name}</p>
        <p className="text-sm text-muted-foreground">{s.error ? s.error : [where, extra].filter(Boolean).join(" · ")}</p>
      </div>
      {!s.error && (
        <div className="text-right">
          <p className="font-semibold text-success">{stars(s.balance)} Stars</p>
          <p className="text-sm text-muted-foreground">{aboutUsd(s.balance, rate)}</p>
        </div>
      )}
    </li>
  );
}

/** One kind of place Stars can sit (accounts, bots or channels): a heading with its subtotal, then its rows. */
function BalanceGroup({ title, rows, empty, children }: { title: string; rows: StarsOf[]; empty: string; children: React.ReactNode }) {
  const rate = useContext(Rate);
  const sum = starsSubtotal(rows);
  return (
    <section aria-label={title} className="border-t pt-3 first:border-t-0 first:pt-0">
      <div className="flex items-baseline gap-3">
        <h3 className="min-w-0 flex-1 text-sm font-semibold uppercase tracking-wide text-muted-foreground">{title} <span className="font-normal">({rows.length})</span></h3>
        {rows.length > 0 && (
          <p className="text-right text-sm">
            <span className="font-semibold text-success">{stars(sum.stars)} Stars</span>{" "}
            <span className="text-muted-foreground">{aboutUsd(sum.stars, rate)}{sum.unread > 0 ? `, ${sum.unread} not read` : ""}</span>
          </p>
        )}
      </div>
      {rows.length === 0 ? <p className="py-2 text-sm text-muted-foreground">{empty}</p> : <ul className="divide-y">{children}</ul>}
    </section>
  );
}

/** Every place Stars can sit, in three groups: creator accounts, bots, channels. */
function Balances() {
  // Money: last time's numbers show only while the fresh ones load. They are asked for again on
  // every visit, and dropped after anything is saved anywhere (lib/cache.ts).
  const [data, setData] = useState<StarBalances | null>(() => channelsApi.balances.last() ?? null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async (fresh = false) => {
    setBusy(true); setError("");
    try { setData(await channelsApi.balances(fresh)); } catch (err) {
      // No fresh numbers: do not leave old ones on screen
      setData(null); setError(errorMessage(err, "Could not read the balances"));
    }
    setBusy(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  return (
    <Card
      title="Where your Stars are"
      hint="Telegram keeps a separate balance for each creator account, each bot and each channel. Money from one never shows in another."
      action={<Button variant="ghost" size="icon" aria-label="Read again" disabled={busy} onClick={() => load(true)}><RefreshCw className="h-4 w-4" /></Button>}
    >
      {error && <Notice>{error}</Notice>}
      {!data && !error && <ListSkeleton rows={2} className="border-0" />}
      {data && (
        <>
          <div className="space-y-3">
            <BalanceGroup title="Accounts" rows={data.accounts} empty="No creator account connected yet.">
              {data.accounts.map((a) => (
                <BalanceRow key={a.account_id} name={a.name} where="Creator account: paid messages and gifts" s={a} />
              ))}
            </BalanceGroup>
            <BalanceGroup title="Bots" rows={data.bots} empty="No bot connected yet.">
              {data.bots.map((b) => (
                <BalanceRow key={b.username} name={`@${b.username}`} where="Bot: locked media, tips and invoices"
                  extra={b.error ? undefined : `earned ${stars(b.earned)}, withdrawn ${stars(b.withdrawn)}`} s={b} />
              ))}
            </BalanceGroup>
            <BalanceGroup title="Channels" rows={data.channels} empty="No channel or group added yet.">
              {data.channels.map((c) => (
                <BalanceRow key={c.id} name={c.title} where={c.kind === "channel" ? "Channel: paid posts, subscriptions, Star reactions" : "Group"}
                  extra={c.earned != null ? `earned ${stars(c.earned)}, ready to withdraw ${stars(c.available)}` : undefined} s={c} />
              ))}
            </BalanceGroup>
          </div>
          <p className="mt-3 text-sm text-muted-foreground">
            Recorded in Starflow so far: {Object.entries(data.recorded).map(([k, v]) => `${v.sales} sales paid to a ${k} (${stars(v.stars)} Stars)`).join(", ") || "no sales yet"}.
            Withdrawing happens in Telegram, by the owner of the bot or channel. <Link className="text-brand underline" href="/docs/how-fans-pay">How fans can pay you</Link>
          </p>
        </>
      )}
    </Card>
  );
}

function AddDialog({ open, onClose, onAdded }: { open: boolean; onClose: () => void; onAdded: () => void }) {
  const [accounts, setAccounts] = useState<{ id: number; display_name: string | null; phone: string }[]>([]);
  const [accountId, setAccountId] = useState<number | null>(null);
  const [chats, setChats] = useState<ChatCandidate[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!open) return;
    accountsApi.list().then((r) => { const rows = Array.isArray(r) ? r : r.accounts || []; setAccounts(rows); setAccountId((id) => id ?? rows[0]?.id ?? null); })
      .catch((err) => setError(errorMessage(err, "Could not load accounts")));
  }, [open]);
  useEffect(() => {
    if (!open || accountId == null) return;
    setChats(null); setError("");
    channelsApi.candidates(accountId).then((r) => setChats(r.chats)).catch((err) => { setChats([]); setError(errorMessage(err, "Could not look")); });
  }, [open, accountId]);
  const [busy, once] = useBusy();
  const add = (c: ChatCandidate) => once(async () => {
    if (accountId == null) return;
    try { await channelsApi.add(accountId, c.tg_id); onAdded(); onClose(); } catch (err) { setError(errorMessage(err, "Could not add it")); }
  });
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="space-y-4 md:max-w-md">
        <DialogHeader><DialogTitle>Add a channel or group</DialogTitle></DialogHeader>
        <p className="text-sm text-muted-foreground">Only channels and groups this account owns or is an admin of can be added. Starflow reads their numbers and recent posts. It never imports the message history.</p>
        <Select aria-label="Account" value={accountId ?? ""} onChange={(e) => setAccountId(Number(e.target.value))}>
          {accounts.map((a) => <option key={a.id} value={a.id}>{a.display_name || a.phone}</option>)}
        </Select>
        {error && <Notice>{error}</Notice>}
        {!chats && !error && <Loading className="py-6">Looking through this account...</Loading>}
        {chats && chats.length === 0 && !error && <p className="text-sm text-muted-foreground">This account does not own or admin any channel or group.</p>}
        <ul className="max-h-80 divide-y overflow-y-auto">
          {(chats || []).map((c) => (
            <li key={c.tg_id} className="flex items-center gap-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{c.title}</p>
                <p className="text-sm text-muted-foreground">{c.kind === "channel" ? "Channel" : "Group"} · {c.role} · {stars(c.members)} members</p>
              </div>
              {c.added ? <Badge variant="secondary">Added</Badge> : <Button size="sm" variant="outline" disabled={busy} onClick={() => add(c)}>Add</Button>}
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}

function People({ rows, empty }: { rows: ChannelPerson[]; empty: string }) {
  if (!rows.length) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="divide-y">
      {rows.map((p, i) => (
        <li key={i} className="flex items-center gap-3 py-2">
          <div className="min-w-0 flex-1">
            <p className="truncate"><span className="font-medium">{p.name}</span>{p.what ? ` ${p.what}` : ""}{p.expired ? " (ended)" : ""}</p>
            <p className="truncate text-sm text-muted-foreground">{p.text || day(p.date || p.since)}</p>
          </div>
          {p.conversation_id && <Link className="shrink-0 text-sm text-brand underline" href={`/inbox?c=${p.conversation_id}`}>Open chat</Link>}
        </li>
      ))}
    </ul>
  );
}

function Composer({ chat, paidAllowed, onSent }: { chat: ManagedChat; paidAllowed: boolean; onSent: () => void }) {
  const rate = useContext(Rate);
  const [text, setText] = useState("");
  const [kind, setKind] = useState<"post" | "paid" | "poll">("post");
  const [picked, setPicked] = useState<number[]>([]);
  const [items, setItems] = useState<{ id: number; name: string; media_type: string }[]>([]);
  const [price, setPrice] = useState("100");
  const [options, setOptions] = useState("");
  const [pin, setPin] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    vaultApi.list(chat.account_id).then((r) => setItems((Array.isArray(r) ? r : r.items || []).filter((i: { media_type?: string }) => i.media_type)))
      .catch(() => setItems([]));
  }, [chat.account_id]);
  const send = async () => {
    try {
      await channelsApi.post(chat.id, {
        text, pin, vault_item_ids: kind === "poll" ? [] : picked, stars: kind === "paid" ? Number(price) : null,
        poll: kind === "poll" ? { question: text, options: options.split("\n").map((o) => o.trim()).filter(Boolean), multiple: false } : null,
      });
      setText(""); setPicked([]); setOptions(""); setPin(false);
      setMsg({ ok: true, text: "Posted." }); onSent();
    } catch (err) {
      setMsg({ ok: false, text: errorMessage(err, "Could not post") });
    }
  };
  return (
    <Card title="New post" hint={`Goes out now, once, to ${chat.title}. Starflow does not schedule or repeat posts.`}>
      <div className="space-y-3">
        <div className="grid grid-cols-3 gap-2">
          {(["post", "paid", "poll"] as const).map((k) => (
            <Button key={k} size="sm" variant="outline" aria-pressed={kind === k} className={kind === k ? "border-brand bg-brand/10" : ""} disabled={k === "paid" && chat.kind !== "channel"} onClick={() => setKind(k)}>
              {k === "post" ? "Post" : k === "paid" ? "Paid post" : "Poll"}
            </Button>
          ))}
        </div>
        {kind === "paid" && (
          <p className="text-sm text-muted-foreground">
            Fans see the media blurred with the price and pay Stars to open it. Telegram delivers it and the Stars go to the channel balance.
            {!paidAllowed && " Telegram says paid posts are not switched on for this channel, so it may refuse."}
          </p>
        )}
        <Textarea aria-label={kind === "poll" ? "Question" : "Text"} rows={3} placeholder={kind === "poll" ? "Question" : "Write the post"} value={text} onChange={(e) => setText(e.target.value)} />
        {kind === "poll" ? (
          <Textarea aria-label="Answers" rows={3} placeholder="Answers, one per line (2 to 10)" value={options} onChange={(e) => setOptions(e.target.value)} />
        ) : (
          <div>
            <Label>Media from the vault ({picked.length} picked)</Label>
            {items.length === 0 ? <p className="text-sm text-muted-foreground">Nothing in the vault for this account yet.</p> : (
              <div className="mt-1 flex max-h-40 flex-wrap gap-2 overflow-y-auto">
                {items.map((i) => {
                  const on = picked.includes(i.id);
                  return (
                    <button key={i.id} type="button" aria-pressed={on} onClick={() => setPicked(on ? picked.filter((p) => p !== i.id) : [...picked, i.id])}
                      className={`min-h-10 rounded-lg border px-3 text-sm ${on ? "border-brand bg-brand/10" : "bg-card"}`}>
                      {i.name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
        {kind === "paid" && (
          <div>
            <Label htmlFor="price">Price in Stars</Label>
            <Input id="price" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/\D/g, ""))} />
            <p className="mt-1 text-sm text-muted-foreground">{aboutUsd(Number(price) || 0, rate)}</p>
          </div>
        )}
        <label className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" checked={pin} onChange={(e) => setPin(e.target.checked)} /> Pin it to the top</label>
        {msg && <Notice tone={msg.ok ? "success" : "error"}>{msg.text}</Notice>}
        <Button className="w-full" onClick={() => { setMsg(null); setConfirm(true); }}>Post now</Button>
      </div>
      <ConfirmDialog open={confirm} title={`Post to ${chat.title}?`} description="Everyone in it will see this right away." confirmLabel="Post now"
        onConfirm={send} onClose={() => setConfirm(false)} />
    </Card>
  );
}

function PostRow({ chat, p, reload }: { chat: ManagedChat; p: ChannelPost; reload: () => void }) {
  const [comments, setComments] = useState<ChannelPerson[] | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState("");
  const [busy, once] = useBusy();
  const run = (job: () => Promise<unknown>) => once(() => job().then(() => { setError(""); reload(); }).catch((err) => setError(errorMessage(err, "Telegram refused"))));
  // A refused change keeps the editor open with the text still in it
  const saveEdit = () => once(() => saveThenClose(
    () => channelsApi.editPost(chat.id, p.id, editing ?? ""),
    () => { setEditing(null); setError(""); reload(); },
    (err) => setError(`The post was not changed. ${errorMessage(err, "Telegram refused")}`),
  ));
  return (
    <li className="space-y-2 py-3">
      <p className="text-sm text-muted-foreground">
        {day(p.date)}{p.pinned ? " · pinned" : ""}{p.paid_stars ? ` · paid post, ${stars(p.paid_stars)} Stars` : ""}{p.media && !p.paid_stars ? " · media" : ""}
      </p>
      {editing == null ? <p className="whitespace-pre-wrap break-words">{p.text || "(no text)"}</p> : (
        <div className="space-y-2">
          <Textarea aria-label="Post text" rows={3} value={editing} onChange={(e) => setEditing(e.target.value)} />
          <div className="flex gap-2">
            <Button size="sm" disabled={busy} onClick={saveEdit}>{busy ? "Saving..." : "Save"}</Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => { setEditing(null); setError(""); }}>Cancel</Button>
          </div>
        </div>
      )}
      <p className="text-sm text-muted-foreground">
        {stars(p.views)} views · {stars(p.reactions)} reactions · <span className="text-success">{stars(p.star_reactions)} Star reactions</span>
        {p.comments != null ? ` · ${p.comments} comments` : ""}
      </p>
      {error && <Notice>{error}</Notice>}
      <div className="flex flex-wrap gap-1">
        <Button size="sm" variant="ghost" onClick={() => setEditing(p.text)}>Edit</Button>
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => run(() => channelsApi.pinPost(chat.id, p.id, !p.pinned))}><Pin className="mr-1 h-4 w-4" />{p.pinned ? "Unpin" : "Pin"}</Button>
        {p.comments != null && (
          <Button size="sm" variant="ghost" onClick={() => channelsApi.comments(chat.id, p.id).then((r) => setComments(r.comments)).catch((err) => setError(errorMessage(err, "Could not read comments")))}>
            <MessageSquare className="mr-1 h-4 w-4" />Comments
          </Button>
        )}
        <Button size="sm" variant="danger" onClick={() => setRemoving(true)}><Trash2 className="mr-1 h-4 w-4" />Delete</Button>
      </div>
      {comments && <People rows={comments} empty="No comments yet." />}
      <ConfirmDialog open={removing} title="Delete this post?" description="It disappears from the channel for everyone. This cannot be undone." confirmLabel="Delete"
        onConfirm={async () => { await channelsApi.deletePost(chat.id, p.id); reload(); }} onClose={() => setRemoving(false)} />
    </li>
  );
}

function Links({ chat }: { chat: ManagedChat }) {
  const rate = useContext(Rate);
  const [links, setLinks] = useState<SubscriptionLink[] | null>(() => channelsApi.links.last(chat.id)?.links ?? null);
  const [price, setPrice] = useState("500");
  const [title, setTitle] = useState("");
  const [subs, setSubs] = useState<Record<string, ChannelPerson[]>>({});
  const [error, setError] = useState("");
  const load = useCallback(() => channelsApi.links(chat.id).then((r) => setLinks(r.links)).catch((err) => { setLinks([]); setError(errorMessage(err, "Could not read the links")); }), [chat.id]);
  useEffect(() => { load(); }, [load]);
  const [busy, once] = useBusy();
  const [revoking, setRevoking] = useState<SubscriptionLink | null>(null);
  const create = () => once(async () => {
    setError("");
    try { await channelsApi.createLink(chat.id, Number(price), title); setTitle(""); await load(); } catch (err) { setError(errorMessage(err, "Telegram refused")); }
  });
  return (
    <Card title="Paid subscription links" hint="A fan who joins through one of these links pays the price in Stars every 30 days. Telegram renews it and removes the fan when they stop paying. The price of a link cannot be changed later: make a new link instead.">
      {error && <Notice className="mb-3">{error}</Notice>}
      {!links ? <ListSkeleton rows={1} className="border-0" /> : (
        <ul className="divide-y">
          {links.length === 0 && <li className="py-2 text-sm text-muted-foreground">No subscription links yet.</li>}
          {links.map((l) => (
            <li key={l.link} className="space-y-1 py-3">
              <p className="font-medium">{l.title || "Subscription"} · <span className="text-success">{stars(l.stars)} Stars / 30 days</span>{l.revoked ? " · switched off" : ""}</p>
              <p className="break-all text-sm text-muted-foreground">{l.link}</p>
              <p className="text-sm text-muted-foreground">{l.joined} joined · {l.expired} ended</p>
              <div className="flex flex-wrap gap-1">
                <Button size="sm" variant="ghost" onClick={() => navigator.clipboard?.writeText(l.link)}>Copy</Button>
                <Button size="sm" variant="ghost" onClick={() => channelsApi.subscribers(chat.id, l.link).then((r) => setSubs((s) => ({ ...s, [l.link]: r.subscribers }))).catch((err) => setError(errorMessage(err, "Could not read subscribers")))}>Subscribers</Button>
                {!l.revoked && <Button size="sm" variant="danger" onClick={() => setRevoking(l)}>Switch off</Button>}
              </div>
              {subs[l.link] && <People rows={subs[l.link]} empty="Nobody has subscribed through this link yet." />}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_8rem_auto]">
        <Input aria-label="Link name" placeholder="Name, only you see it" maxLength={32} value={title} onChange={(e) => setTitle(e.target.value)} />
        <Input aria-label="Stars every 30 days" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/\D/g, ""))} />
        <Button variant="outline" disabled={busy} onClick={create}>{busy ? "Creating..." : "Create link"}</Button>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">{stars(Number(price) || 0)} Stars every 30 days, {aboutUsd(Number(price) || 0, rate)}. Between 1 and 10,000.</p>
      <ConfirmDialog open={!!revoking} title={`Switch off "${revoking?.title || "Subscription"}"?`} description="Nobody new can join through this link after that. Starflow cannot switch it back on: you would make a new link." confirmLabel="Switch off"
        onConfirm={async () => { if (revoking) { await channelsApi.revokeLink(chat.id, revoking.link); setError(""); load(); } }} onClose={() => setRevoking(null)} />
    </Card>
  );
}

function Stat({ label, value, money }: { label: string; value: string; money?: boolean }) {
  return (
    <div className="rounded-lg border p-3">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className={`text-lg font-semibold ${money ? "text-success" : ""}`}>{value}</p>
    </div>
  );
}

function Detail({ chat, onBack, onRemoved }: { chat: ManagedChat; onBack: () => void; onRemoved: () => void }) {
  // Holds a Star balance, so the money rule applies: last time's numbers only while the fresh
  // ones load, and none left on screen when that fails (lib/cache.ts)
  const [data, setData] = useState<ChannelOverview | null>(() => channelsApi.overview.last(chat.id) ?? null);
  const [events, setEvents] = useState<ChannelPerson[] | null>(() => channelsApi.members.last(chat.id)?.events ?? null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [removing, setRemoving] = useState(false);
  // True once this visit has its own fresh copy
  const fresh = useRef(false);
  const load = useCallback(() => {
    channelsApi.overview(chat.id).then((r) => { fresh.current = true; setData(r); setError(""); }).catch((err) => {
      // A copy from an earlier visit is not left on screen once the fresh one failed
      if (!fresh.current) setData(null);
      setError(errorMessage(err, "Could not read this chat"));
    });
    channelsApi.members(chat.id).then((r) => setEvents(r.events)).catch(() => setEvents([]));
  }, [chat.id]);
  useEffect(() => { load(); }, [load]);
  const o = data?.overview;
  const first = data?.growth[0], last = data?.growth[data.growth.length - 1];
  const grew = first && last && first !== last ? last.members - first.members : null;
  const isChannel = chat.kind === "channel";
  return (
    <div className="space-y-4">
      <Button variant="ghost" size="sm" onClick={onBack}><ChevronLeft className="mr-1 h-4 w-4" />All channels and groups</Button>
      {error && <Notice onRetry={load}>{error}</Notice>}
      {!data && !error && <CardsSkeleton />}
      {data && (
        <>
          {data.stale && <Notice tone="info">Telegram did not answer just now{data.error ? ` (${data.error})` : ""}. These are the last numbers Starflow read.</Notice>}
          <Card title={chat.title} hint={`${isChannel ? "Channel" : "Group"} · ${chat.account_name || "creator account"} is ${chat.role}`}>
            <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
              <Stat label="Members" value={stars(o?.members ?? chat.members)} />
              <Stat label={grew == null ? "Growth" : `Since ${day(first?.day)}`} value={grew == null ? "Counting from today" : `${grew >= 0 ? "+" : ""}${grew}`} />
              <Stat label="Views per post" value={stars(o?.avg_views)} />
              <Stat label="Balance" value={o?.stars?.error ? "?" : `${stars(o?.stars?.balance)} Stars`} money />
              {o?.income && (
                <>
                  <Stat label="Paid posts sold" value={`${o.income.paid_posts} · ${stars(o.income.paid_post_stars)} Stars`} money />
                  <Stat label="Subscription income" value={`${stars(o.income.subscription_stars)} Stars`} money />
                  <Stat label="Star reactions" value={`${stars(o.income.reaction_stars)} Stars`} money />
                  <Stat label="Earned all time" value={`${stars(o.stars?.earned)} Stars`} money />
                </>
              )}
            </div>
            <p className="mt-3 text-sm text-muted-foreground">
              {o?.stars?.error ? `${o.stars.error} ` : ""}
              {o?.income ? `Paid posts, subscriptions and reactions are counted from the last ${o.income.counted} payments Telegram lists. ` : isChannel ? "Telegram only shows a channel's income to its owner. " : "Groups have no Star balance of their own: sell in a group through the bot. "}
              Recorded in Starflow as sales: {data.recorded_sales.count} ({stars(data.recorded_sales.stars)} Stars).
            </p>
            {isChannel && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button size="sm" variant="outline" onClick={() => channelsApi.syncSales(chat.id).then((r) => { setNote(r.added ? `${r.added} new payments recorded as sales.` : "No new payments since last time."); load(); }).catch((err) => setNote(errorMessage(err, "Could not read payments")))}>
                  <Star className="mr-1 h-4 w-4" />Record new payments as sales
                </Button>
                {note && <span className="text-sm text-muted-foreground">{note}</span>}
              </div>
            )}
          </Card>
          {o?.can_post !== false && <Composer chat={chat} paidAllowed={!!o?.paid_media_allowed} onSent={load} />}
          <Card title="Latest posts" hint="The 20 newest. Starflow reads them when you open this page and does not store them.">
            {!o?.posts.length ? <p className="text-sm text-muted-foreground">No posts yet.</p> : (
              <ul className="divide-y">{o.posts.map((p) => <PostRow key={p.id} chat={chat} p={p} reload={load} />)}</ul>
            )}
          </Card>
          {isChannel && <Links chat={chat} />}
          <Card title="Joined and left" hint="Telegram keeps this list for the last 48 hours only. Open chat appears when the person already has a private chat with the creator.">
            {!events ? <ListSkeleton rows={2} className="border-0" /> : <People rows={events} empty="Nobody joined or left in the last 48 hours." />}
          </Card>
          <Button variant="danger" onClick={() => setRemoving(true)}>Remove from Starflow</Button>
          <ConfirmDialog open={removing} title={`Remove ${chat.title} from Starflow?`} description="Nothing changes on Telegram. Starflow just stops showing it. Sales already recorded stay."
            confirmLabel="Remove" onConfirm={async () => { await channelsApi.remove(chat.id); onRemoved(); }} onClose={() => setRemoving(false)} />
        </>
      )}
    </div>
  );
}

const ABOUT = "Your channels and groups, what they earn, and where your Stars are.";

function Channels() {
  const router = useRouter();
  // The open channel is in the address (/channels?chat=12), so Back returns to the list
  const openId = Number(useSearchParams().get("chat")) || null;
  const fromList = useRef(false);
  // Member counts sit next to Star balances here, so the list follows the money rule too (lib/cache.ts)
  const [chats, setChats] = useState<ManagedChat[] | null>(() => channelsApi.list.last()?.channels ?? null);
  const [rate, setRate] = useState(() => starRate(channelsApi.list.last()?.usd_per_star));
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");
  // Owners only: nothing on this page is asked for until the role is known.
  // A kept copy means this same sign-in was let in before.
  const [allowed, setAllowed] = useState(() => channelsApi.list.last() !== undefined);
  // Runs again when a channel is opened or closed, so the list is fresh on the way back
  const load = useCallback(() => {
    setError("");
    channelsApi.list().then((r) => { setChats(r.channels); setRate((known) => starRate(r.usd_per_star, known)); }).catch((err) => {
      // No fresh list: old rows are not left on screen (an open channel stays open)
      if (!openId) setChats(null);
      setError(errorMessage(err, "Could not load channels"));
    });
  }, [openId]);
  useEffect(() => {
    const auth = getAuthData();
    if (!auth?.token) { router.replace("/login"); return; }
    if (auth.role !== "agency") { router.replace("/inbox"); return; }
    setAllowed(true);
    load();
  }, [router, load]);

  const open = openId ? chats?.find((c) => c.id === openId) ?? null : null;
  // An address for a channel that is no longer in the list falls back to the list
  useEffect(() => { if (openId && chats && !chats.some((c) => c.id === openId)) router.replace("/channels"); }, [openId, chats, router]);
  const toList = () => { if (fromList.current) router.back(); else router.replace("/channels"); fromList.current = false; };

  return (
    <AppShell title="Channels" description={ABOUT}>
      <Rate.Provider value={rate}>
      {!allowed || (openId && !chats && !error) ? <CardsSkeleton /> : open ? <Detail key={open.id} chat={open} onBack={toList} onRemoved={() => { fromList.current = false; router.replace("/channels"); }} /> : (
        <div className="space-y-4">
          <Balances />
          <Card title="Channels and groups" hint="Only the ones you add here. Starflow shows their numbers and lets you post. It does not import their messages."
            action={<Button size="sm" onClick={() => setAdding(true)}><Plus className="mr-1 h-4 w-4" />Add</Button>}>
            {error && <Notice onRetry={load}>{error}</Notice>}
            {!chats && !error && <ListSkeleton rows={2} className="border-0" />}
            {chats && chats.length === 0 && (
              <EmptyState title="No channel or group added yet">Add one the creator account owns or is an admin of. <Link className="text-brand underline" href="/docs/channels">How channels work in Starflow</Link></EmptyState>
            )}
            <ul className="divide-y">
              {(chats || []).map((c) => (
                <li key={c.id}>
                  <Link href={`/channels?chat=${c.id}`} className="flex min-h-14 w-full items-center gap-3 py-2.5 text-left" onClick={() => { fromList.current = true; }}>
                    {c.kind === "channel" ? <Megaphone className="h-5 w-5 shrink-0 text-muted-foreground" /> : <Users className="h-5 w-5 shrink-0 text-muted-foreground" />}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{c.title}</span>
                      <span className="block text-sm text-muted-foreground">{c.kind === "channel" ? "Channel" : "Group"} · {c.account_name || "account"} · {stars(c.members)} members</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
          <AddDialog open={adding} onClose={() => setAdding(false)} onAdded={load} />
        </div>
      )}
      </Rate.Provider>
    </AppShell>
  );
}

export default function ChannelsPage() {
  // The address is read in the browser (which channel is open), so the page waits for it in a shell-shaped outline
  return <Suspense fallback={<AppShell title="Channels" description={ABOUT}><CardsSkeleton /></AppShell>}><Channels /></Suspense>;
}
