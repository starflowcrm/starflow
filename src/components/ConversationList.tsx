"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AlarmClock, BellOff, Ban, Check, ChevronDown, Layers, MoreHorizontal, Pin, Settings } from "lucide-react";
import type { InboxCategory } from "@/lib/api";
import { CHIP_COLORS, LookIcon } from "@/components/InboxViews";
import { Avatar, accountColor } from "@/components/ui/avatar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { EmptyState } from "@/components/ui/states";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PICKER_FROM, allLineShown, pickerList } from "@/lib/shown";
import { cn, starsText } from "@/lib/utils";

export interface Conversation {
  id: number;
  telegram_account_id: number;
  peer_id: number;
  peer_name: string;
  peer_username: string | null;
  last_message_at: string | null;
  last_message_text?: string | null;
  assigned_chatter_id: number | null;
  status: string;
  unread_count: number;
  nickname?: string | null;
  tags?: string[];
  read_outbox_max_id?: number | null;
  // Inbox extras (present on rows from the inbox list)
  category_id?: number | null;
  last_fan_message_at?: string | null;
  last_out_message_at?: string | null;
  first_seen_at?: string | null;
  muted?: boolean;
  archived?: boolean;
  do_not_message?: boolean;
  spent_stars?: number;
  spent_usd?: number;
  purchases?: number;
  last_purchase_at?: string | null;
  unpaid_offers?: number;
  pinned?: "me" | "team" | null;
  /** "online" only while Telegram itself says so; fans who hide it never show */
  presence?: "online" | null;
  snoozed_until?: string | null;
  snooze_due?: boolean;
  custom_fields?: Record<string, string>;
}

/** "5m", "3h", "2d": how long ago, short. */
export function ago(dateStr: string | null | undefined, now = Date.now()): string {
  if (!dateStr) return "";
  const mins = Math.max(0, Math.floor((now - new Date(dateStr).getTime()) / 60000));
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  if (mins < 1440) return `${Math.floor(mins / 60)}h`;
  if (mins < 43200) return `${Math.floor(mins / 1440)}d`;
  return new Date(dateStr).toLocaleDateString([], { month: "short", day: "numeric" });
}

const DAY = 86400000;

/** The small facts under a row: category, spend, offer, waiting, bot window, tags. */
function RowFacts({ conv, category, now, chatterName }: { conv: Conversation; category?: InboxCategory; now: number; chatterName?: string }) {
  const fan = conv.last_fan_message_at ? new Date(conv.last_fan_message_at).getTime() : null;
  const out = conv.last_out_message_at ? new Date(conv.last_out_message_at).getTime() : null;
  const waiting = fan !== null && (out === null || fan > out) && now - fan < 3 * DAY && conv.status !== "closed";
  const windowLeft = fan !== null ? fan + DAY - now : 0;
  const tags = conv.tags ?? [];
  const chip = "inline-flex items-center gap-1 rounded-full border px-1.5 py-px text-xs";
  const facts = [
    conv.snooze_due && <span key="due" title="You snoozed this chat and the time is up. Open it to clear the reminder." className={cn(chip, CHIP_COLORS.orange)}><AlarmClock className="h-3 w-3" />Snooze ended</span>,
    !conv.snooze_due && conv.snoozed_until && <span key="snz" title="Hidden from your list until this time. Only a reminder for you; nothing is sent." className={cn(chip, CHIP_COLORS.gray)}><AlarmClock className="h-3 w-3" />Until {new Date(conv.snoozed_until).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</span>,
    conv.do_not_message && <span key="dnm" title="Starflow refuses to send anything to this fan until the flag is turned off" className={cn(chip, CHIP_COLORS.red)}><Ban className="h-3 w-3" />Do not message</span>,
    category && <span key="cat" title="Category" className={cn(chip, CHIP_COLORS[category.color])}><LookIcon icon={category.icon} className="h-3 w-3" />{category.name}</span>,
    !!conv.spent_stars && (
      <span key="spend" title={`Total paid through Starflow: ${conv.spent_stars} Stars in ${conv.purchases} purchase${conv.purchases === 1 ? "" : "s"}, about $${(conv.spent_usd ?? 0).toFixed(2)}${conv.last_purchase_at ? `. Last purchase ${ago(conv.last_purchase_at, now)} ago` : ""}`} className={cn(chip, CHIP_COLORS.olive, "tabular-nums")}>
        ★ {conv.spent_stars.toLocaleString()} · ${Math.round(conv.spent_usd ?? 0).toLocaleString()}
        {conv.last_purchase_at && <span className="opacity-70">· {ago(conv.last_purchase_at, now)}</span>}
      </span>
    ),
    !!conv.unpaid_offers && <span key="offer" title="Locked media or a tip request from the last 7 days that the fan has not paid yet" className={cn(chip, CHIP_COLORS.orange)}>Offer unpaid</span>,
    waiting && <span key="wait" title="The fan wrote last and nobody has answered yet" className={cn(chip, CHIP_COLORS.gray, "tabular-nums")}>Waiting {ago(conv.last_fan_message_at, now)}</span>,
    windowLeft > 0 && windowLeft < DAY / 4 && (
      <span key="window" title="The bot may write to this fan for 24 hours after their last message" className={cn(chip, CHIP_COLORS.blue, "tabular-nums")}>
        Bot window {windowLeft < 3600000 ? `${Math.max(1, Math.floor(windowLeft / 60000))}m` : `${Math.floor(windowLeft / 3600000)}h`} left
      </span>
    ),
    ...tags.slice(0, 2).map((t) => <span key={`t-${t}`} className={cn(chip, "max-w-24 truncate border-transparent bg-info/15 text-info")}>{t}</span>),
    tags.length > 2 && <span key="more" className="text-xs text-muted-foreground">+{tags.length - 2}</span>,
    chatterName && <span key="who" title={`Assigned to ${chatterName}`} className={cn(chip, "border-transparent bg-secondary text-secondary-foreground")}>{chatterName.split(" ")[0]}</span>,
  ].filter(Boolean);
  if (facts.length === 0) return null;
  return <span className="mt-1 flex flex-wrap items-center gap-1">{facts}</span>;
}

/** The team's nickname for a fan when there is one, else the Telegram name. */
export const fanName = (conv: Conversation) => conv.nickname || conv.peer_name || "Unknown";

export interface AccountInfo {
  id: number;
  phone: string;
  display_name: string | null;
  username: string | null;
  session_status?: string | null;
}

function formatTime(dateStr: string | null) {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  const now = new Date();
  const diff = now.getTime() - d.getTime();
  if (diff < 86400000) {
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  if (diff < 604800000) {
    return d.toLocaleDateString([], { weekday: "short" });
  }
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

/** One-line preview; locked media is stored as "[Locked Media - 100 ...] caption". */
function preview(conv: Conversation): string {
  const text = conv.last_message_text?.trim();
  if (!text) return conv.peer_username ? `@${conv.peer_username}` : "No messages yet";
  const tip = text.match(/^\[Tip (Request|Paid)\s*[–-]\s*(\d+)[^\]]*\]\s*/i);
  if (tip) return `Tip request, ${starsText(tip[2])}${tip[1].toLowerCase() === "paid" ? ", paid" : ""}`;
  const media = text.match(/^\[(Paid|Locked) Media[^\]]*\]\s*/i);
  if (!media) return text;
  const label = media[1].toLowerCase() === "paid" ? "Unlocked media" : "Locked media";
  const caption = text.slice(media[0].length);
  return caption ? `${label}: ${caption}` : label;
}

function UnreadBadge({ count, className }: { count: number; className?: string }) {
  if (count <= 0) return null;
  return (
    <span
      aria-label={`${count} unread`}
      className={cn("flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-semibold tabular-nums text-primary-foreground", className)}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}

const isDown = (acc: AccountInfo) => !!acc.session_status && acc.session_status !== "connected";
const accountName = (acc: AccountInfo) => acc.display_name || acc.phone;

/* Account Switcher */
export function AccountSwitcher({
  accounts,
  selectedAccountId,
  onSelect,
  conversationCounts,
  canManage,
  failed = false,
  unreadBy = null,
  all = false,
  onSelectAll,
}: {
  accounts: AccountInfo[];
  selectedAccountId: number | null;
  onSelect: (id: number) => void;
  /** The list shows every account at once. */
  all?: boolean;
  /** Set when there is more than one account: adds the "All accounts" choice. */
  onSelectAll?: () => void;
  conversationCounts: Map<number, { total: number; unread: number }>;
  canManage: boolean;
  failed?: boolean;
  /** Unread chats per account from the one call that covers them all; used by the compact picker. */
  unreadBy?: Record<string, number> | null;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  if (accounts.length === 0) {
    return (
      <div className="px-4 py-4 text-muted-foreground">
        {failed ? "Could not load your accounts" : canManage ? "No accounts connected" : "No accounts assigned to you yet"}
      </div>
    );
  }

  const selected = accounts.find((a) => a.id === selectedAccountId);
  // A handful of accounts keeps the row of avatars; more than that gets the compact picker
  const compact = accounts.length >= PICKER_FROM;
  const unreadOf = (id: number) => unreadBy?.[String(id)] ?? conversationCounts.get(id)?.unread ?? 0;
  const unreadAll = accounts.reduce((n, a) => n + unreadOf(a.id), 0);
  const elsewhere = compact && !all ? unreadAll - (selectedAccountId ? unreadOf(selectedAccountId) : 0) : 0;
  const downCount = compact ? accounts.filter(isDown).length : 0;

  if (compact) {
    const list = open ? pickerList(accounts, unreadOf, search) : [];
    const close = () => { setOpen(false); setSearch(""); };
    return (
      <div>
        <div className="flex min-h-14 items-center gap-1 py-1 pl-2 pr-2">
          <button
            type="button"
            onClick={() => (open ? close() : setOpen(true))}
            aria-expanded={open}
            aria-controls="account-picker"
            title="Switch account"
            className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-lg px-2 text-left hover:bg-accent/60"
          >
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{all ? "All accounts" : selected ? accountName(selected) : "Pick an account"}</span>
              <span className={cn("block truncate text-xs", selected && isDown(selected) ? "text-destructive" : "text-muted-foreground")}>
                {selected && isDown(selected)
                  ? canManage ? "Disconnected, reconnect it in Accounts" : "Disconnected"
                  : `${accounts.length} accounts${downCount ? `, ${downCount} not connected` : ""}`}
              </span>
            </span>
            {elsewhere > 0 && <span title="Unread chats in your other accounts" className="flex shrink-0"><UnreadBadge count={elsewhere} /></span>}
            <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
          </button>
          {canManage && selected && (
            <Link
              href={`/accounts/${selected.id}`}
              title="Account settings"
              aria-label={`Settings for ${accountName(selected)}`}
              className={buttonVariants({ variant: "ghost", size: "icon" })}
            >
              <Settings />
            </Link>
          )}
        </div>
        {open && (
          <div id="account-picker" className="mx-2 mb-2 rounded-lg border">
            <div className="border-b p-2">
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Escape") close(); }}
                placeholder="Search accounts"
                aria-label="Search accounts"
              />
            </div>
            <ul className="max-h-72 overflow-y-auto overscroll-contain p-1">
              {onSelectAll && allLineShown(search) && (
                <li>
                  <button
                    type="button"
                    onClick={() => { onSelectAll(); close(); }}
                    aria-pressed={all}
                    className={cn(
                      "flex min-h-10 w-full items-center gap-2 rounded-md px-2 text-left",
                      all ? "bg-accent font-medium text-accent-foreground" : "hover:bg-accent/60"
                    )}
                  >
                    <Layers aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1 truncate">All accounts</span>
                    <UnreadBadge count={unreadAll} />
                  </button>
                </li>
              )}
              {list.map((acc) => (
                <li key={acc.id}>
                  <button
                    type="button"
                    onClick={() => { onSelect(acc.id); close(); }}
                    aria-pressed={acc.id === selectedAccountId}
                    className={cn(
                      "flex min-h-10 w-full items-center gap-2 rounded-md px-2 text-left",
                      acc.id === selectedAccountId ? "bg-accent font-medium text-accent-foreground" : "hover:bg-accent/60"
                    )}
                  >
                    <span aria-hidden className={cn("h-2 w-2 shrink-0 rounded-full", isDown(acc) ? "bg-destructive" : "bg-success")} />
                    <span className="min-w-0 flex-1 truncate">{accountName(acc)}</span>
                    {isDown(acc) && <span className="shrink-0 text-xs text-destructive">Not connected</span>}
                    <UnreadBadge count={unreadOf(acc.id)} />
                  </button>
                </li>
              ))}
              {list.length === 0 && !(onSelectAll && allLineShown(search)) && <li className="px-2 py-3 text-muted-foreground">No account matches</li>}
            </ul>
          </div>
        )}
      </div>
    );
  }

  return (
    <div>
      {accounts.length > 1 && (
        <div className="flex gap-1 overflow-x-auto overscroll-x-contain px-2 pt-2">
          {onSelectAll && (
            <button
              type="button"
              onClick={onSelectAll}
              aria-pressed={all}
              title="Every account in one list"
              className={cn(
                "flex w-[76px] shrink-0 flex-col items-center gap-1.5 rounded-lg px-1 py-2 text-xs transition-colors",
                all ? "bg-accent font-medium text-accent-foreground" : "text-muted-foreground hover:bg-accent/60"
              )}
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-secondary text-secondary-foreground"><Layers aria-hidden className="h-5 w-5" /></span>
              <span className="w-full truncate text-center">All</span>
            </button>
          )}
          {accounts.map((acc) => {
            const active = acc.id === selectedAccountId;
            return (
              <button
                key={acc.id}
                type="button"
                onClick={() => onSelect(acc.id)}
                aria-pressed={active}
                className={cn(
                  "flex w-[76px] shrink-0 flex-col items-center gap-1.5 rounded-lg px-1 py-2 text-xs transition-colors",
                  active ? "bg-accent font-medium text-accent-foreground" : "text-muted-foreground hover:bg-accent/60"
                )}
              >
                <span className="relative">
                  <Avatar name={acc.display_name} fallback={acc.phone} accountId={acc.id} />
                  <UnreadBadge count={conversationCounts.get(acc.id)?.unread ?? 0} className="absolute -right-3.5 -top-1.5 ring-2 ring-card" />
                  {isDown(acc) && <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-destructive ring-2 ring-card" />}
                </span>
                <span className="w-full truncate text-center">{accountName(acc)}</span>
              </button>
            );
          })}
        </div>
      )}
      {all && (
        <div className="flex min-h-14 items-center py-1 pl-4 pr-2">
          <div className="min-w-0 flex-1">
            <div className="truncate font-medium">All accounts</div>
            <div className="truncate text-xs text-muted-foreground">{accounts.length} accounts in one list</div>
          </div>
        </div>
      )}
      {selected && !all && (
        <div className="flex min-h-14 items-center gap-2 py-1 pl-4 pr-2">
          <div className="min-w-0 flex-1">
            <div className="truncate font-medium">{accountName(selected)}</div>
            <div className={cn("truncate text-xs", isDown(selected) ? "text-destructive" : "text-muted-foreground")}>
              {isDown(selected)
                ? canManage ? "Disconnected, reconnect it in Accounts" : "Disconnected"
                : selected.username ? `@${selected.username}` : selected.phone}
            </div>
          </div>
          {canManage && (
            <Link
              href={`/accounts/${selected.id}`}
              title="Account settings"
              aria-label={`Settings for ${accountName(selected)}`}
              className={buttonVariants({ variant: "ghost", size: "icon" })}
            >
              <Settings />
            </Link>
          )}
        </div>
      )}
    </div>
  );
}

/** A row that can be dragged sideways on a touch screen: left to archive, right to mark unread. */
function SwipeRow({
  enabled, leftLabel, rightLabel, onLeft, onRight, children,
}: {
  enabled: boolean;
  leftLabel: string;
  rightLabel: string;
  onLeft: () => void;
  onRight: () => void;
  children: React.ReactNode;
}) {
  const inner = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; dx: number; live: boolean } | null>(null);
  const swipedAt = useRef(0);
  // Rows far off screen are not laid out or painted until they scroll near
  const lazy = { contentVisibility: "auto", containIntrinsicSize: "auto 84px" } as React.CSSProperties;
  if (!enabled) return <li className="flex items-stretch" style={lazy}>{children}</li>;
  const move = (dx: number) => { if (inner.current) inner.current.style.transform = dx ? `translateX(${dx}px)` : ""; };
  return (
    <li className="relative overflow-hidden rounded-lg" style={lazy}>
      <div aria-hidden className="absolute inset-0 flex items-center justify-between rounded-lg bg-muted px-4 text-xs font-medium">
        <span className="text-info">{rightLabel}</span>
        <span className="text-muted-foreground">{leftLabel}</span>
      </div>
      <div
        ref={inner}
        className="relative flex items-stretch bg-card"
        onTouchStart={(e) => { const t = e.touches[0]; drag.current = { x: t.clientX, y: t.clientY, dx: 0, live: false }; }}
        onTouchMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const dx = e.touches[0].clientX - d.x;
          const dy = e.touches[0].clientY - d.y;
          if (!d.live) {
            if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { drag.current = null; return; }
            if (Math.abs(dx) < 14) return;
            d.live = true;
          }
          d.dx = Math.max(-128, Math.min(128, dx));
          move(d.dx);
        }}
        onTouchEnd={() => {
          const d = drag.current;
          drag.current = null;
          move(0);
          if (!d?.live) return;
          swipedAt.current = Date.now();
          if (d.dx <= -88) onLeft();
          else if (d.dx >= 88) onRight();
        }}
        onTouchCancel={() => { drag.current = null; move(0); }}
        onClickCapture={(e) => { if (Date.now() - swipedAt.current < 400) { e.preventDefault(); e.stopPropagation(); } }}
      >
        {children}
      </div>
    </li>
  );
}

/* Conversation List */
export function ConversationList({
  conversations,
  selectedId,
  onSelect,
  emptyTitle = "No conversations yet",
  emptyText = "Chats show up here as soon as a fan writes to this account.",
  myChatterId = null,
  categories = [],
  chatterNames,
  picked,
  onPick,
  onMore,
  onSwipe,
  footer,
  dimmed = false,
  accountNames,
}: {
  /** The All accounts view: each row says which account the chat belongs to. */
  accountNames?: Map<number, string>;
  /** These rows belong to the view that was on screen a moment ago; the new ones are on their way. */
  dimmed?: boolean;
  /** Phones: swipe a row left to archive it, right to mark it unread. */
  onSwipe?: (conv: Conversation, action: "archive" | "unread") => void;
  categories?: InboxCategory[];
  chatterNames?: Map<number, string>;
  /** When set, rows are being picked for a bulk change instead of opened. */
  picked?: Set<number> | null;
  onPick?: (conv: Conversation) => void;
  onMore?: (conv: Conversation) => void;
  footer?: React.ReactNode;
  conversations: Conversation[];
  selectedId: number | null;
  onSelect: (conv: Conversation) => void;
  emptyTitle?: string;
  emptyText?: string;
  myChatterId?: number | null;
}) {
  // Timers ("Waiting 12m") move on once a minute
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);

  if (conversations.length === 0) {
    return (
      <EmptyState title={emptyTitle} className="py-10">
        {emptyText}
      </EmptyState>
    );
  }

  return (
    <ScrollArea aria-busy={dimmed || undefined} className={cn("min-h-0 flex-1 overscroll-contain transition-opacity", dimmed && "pointer-events-none opacity-50")}>
      <ul className="p-2">
        {conversations.map((conv) => {
          const selected = selectedId === conv.id;
          const unread = conv.unread_count > 0;

          return (
            <SwipeRow
              key={conv.id}
              enabled={!!onSwipe && !picked}
              leftLabel={conv.archived ? "Back to inbox" : "Archive"}
              rightLabel={unread ? "Mark read" : "Mark unread"}
              onLeft={() => onSwipe?.(conv, "archive")}
              onRight={() => onSwipe?.(conv, "unread")}
            >
              <button
                type="button"
                onClick={() => (picked ? onPick?.(conv) : onSelect(conv))}
                aria-current={selected ? "true" : undefined}
                aria-pressed={picked ? picked.has(conv.id) : undefined}
                className={cn(
                  "flex min-w-0 flex-1 items-start gap-3 rounded-lg px-3 py-2.5 text-left transition-colors",
                  selected ? "bg-accent text-accent-foreground" : "hover:bg-accent/60",
                  conv.muted && !unread && "opacity-60"
                )}
              >
                {picked ? (
                  <span className={cn("mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2", picked.has(conv.id) ? "border-info bg-info/15 text-info" : "border-border")}>
                    {picked.has(conv.id) && <Check className="h-4 w-4" />}
                  </span>
                ) : (
                  <span className="relative shrink-0">
                    <Avatar name={conv.peer_name} className="h-11 w-11" />
                    {conv.presence === "online" && <span role="img" aria-label="Online now" title="Online on Telegram right now. Shown only for fans who let Telegram share it." className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-success ring-2 ring-card" />}
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-1.5">
                      {conv.pinned && <Pin aria-label={conv.pinned === "team" ? "Pinned for the team" : "Pinned by you"} className={cn("h-3.5 w-3.5 shrink-0", conv.pinned === "team" ? "text-brand" : "text-info")} />}
                      <span className={cn("truncate", unread ? "font-semibold" : "font-medium")}>{fanName(conv)}</span>
                      {conv.muted && <BellOff aria-label="Muted" className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />}
                    </span>
                    <span title="When the fan last wrote" className={cn("shrink-0 text-xs tabular-nums", unread ? "text-brand" : "text-muted-foreground")}>
                      {conv.last_fan_message_at ? ago(conv.last_fan_message_at, now) : formatTime(conv.last_message_at)}
                    </span>
                  </span>
                  <span className="mt-0.5 flex items-center justify-between gap-2">
                    <span className={cn("truncate", unread ? "text-foreground" : "text-muted-foreground")}>{preview(conv)}</span>
                    {conv.status === "closed" && <span className="shrink-0 text-xs text-muted-foreground">Closed</span>}
                    {myChatterId !== null && conv.assigned_chatter_id === myChatterId && <span className="shrink-0 text-xs text-info">Mine</span>}
                    <UnreadBadge count={conv.unread_count} />
                  </span>
                  {accountNames && (
                    <span data-row-account className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                      <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: accountColor(conv.telegram_account_id) }} />
                      <span className="truncate">via {accountNames.get(conv.telegram_account_id) ?? "another account"}</span>
                    </span>
                  )}
                  <RowFacts
                    conv={conv}
                    now={now}
                    category={categories.find((c) => c.id === conv.category_id)}
                    chatterName={conv.assigned_chatter_id ? chatterNames?.get(conv.assigned_chatter_id) : undefined}
                  />
                </span>
              </button>
              {onMore && !picked && (
                <button type="button" onClick={() => onMore(conv)} aria-label={`Organize ${fanName(conv)}`} title="Pin, category, tags, mute, archive" className="flex w-9 shrink-0 items-start justify-center rounded-lg pt-3.5 text-muted-foreground hover:bg-accent/60">
                  <MoreHorizontal className="h-4 w-4" />
                </button>
              )}
            </SwipeRow>
          );
        })}
      </ul>
      {footer}
    </ScrollArea>
  );
}
