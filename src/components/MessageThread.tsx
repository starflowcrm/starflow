"use client";

import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowDown, BookmarkPlus, Check, CheckCheck, Copy, HandCoins, ImageIcon, Lock, Pin, PinOff, Reply, Star } from "lucide-react";
import { MessageMedia, mediaLabel, type MediaInfo } from "@/components/MessageMedia";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Loading, Notice } from "@/components/ui/states";
import { messagesApi, errorMessage } from "@/lib/api";
import { cn, starsText } from "@/lib/utils";

export interface Message {
  id: number;
  conversation_id: number;
  telegram_message_id: number | null;
  text: string;
  is_outgoing: boolean;
  sender_name: string;
  timestamp: string;
  media?: MediaInfo | null;
  sent_by?: { role: string; id: number; name: string } | null;
  reply_to_tg_id?: number | null;
  edited?: boolean;
  deleted?: boolean;
  /** A tip request pinned at the top of the chat, for the fan too */
  pinned?: boolean;
  paid_count?: number;
}

/** One line that stands for a message, for reply quotes and previews. */
export function messageSummary(msg: Message): string {
  return msg.text || (msg.media ? mediaLabel(msg.media.type) : "Message");
}

function formatTimestamp(dateStr: string) {
  const d = new Date(dateStr);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function parseLockedMedia(text: string): { stars: number; caption: string; unlocked: boolean } | null {
  // Matches "[Locked Media - 100 ⭐]", "[Paid Media - 100 ★]" and the legacy
  // "[Locked Media - 100 Stars]" wording.
  const unlockedMatch = text.match(/^\[Paid Media\s*[–-]\s*(\d+)\s*(?:[⭐★]|Stars?)\]/i);
  if (unlockedMatch) {
    return { stars: parseInt(unlockedMatch[1]), caption: text.replace(/^\[Paid Media\s*[–-]\s*\d+\s*(?:[⭐★]|Stars?)\]\s*/i, "").trim(), unlocked: true };
  }
  const lockedMatch = text.match(/^\[Locked Media\s*[–-]\s*(\d+)\s*(?:[⭐★]|Stars?)\]/i);
  if (lockedMatch) {
    return { stars: parseInt(lockedMatch[1]), caption: text.replace(/^\[Locked Media\s*[–-]\s*\d+\s*(?:[⭐★]|Stars?)\]\s*/i, "").trim(), unlocked: false };
  }
  return null;
}

/** A tip request is stored as "[Tip Request - 500 ⭐] note" and becomes "[Tip Paid - 500 ⭐] note". */
function parseTip(text: string): { stars: number; note: string; paid: boolean } | null {
  const match = text.match(/^\[Tip (Request|Paid)\s*[–-]\s*(\d+)\s*(?:[⭐★]|Stars?)\]\s*/i);
  if (!match) return null;
  return { stars: parseInt(match[2]), note: text.slice(match[0].length).trim(), paid: match[1].toLowerCase() === "paid" };
}

function formatDay(dateStr: string) {
  const d = new Date(dateStr);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString([], {
    weekday: "long",
    month: "long",
    day: "numeric",
    ...(d.getFullYear() !== today.getFullYear() && { year: "numeric" }),
  });
}

/** What the tick under a sent message means, in plain words. Telegram tells us when it was read and nothing in between, so there are two states. */
export const TICK_WORDS = { read: "Read by the fan", sent: "Sent, not read yet" } as const;

/** One tick = sent, two blue ticks = read. Hover, keyboard focus or a tap shows the words. */
function Tick({ read }: { read: boolean }) {
  const [open, setOpen] = useState(false);
  const words = read ? TICK_WORDS.read : TICK_WORDS.sent;
  const Icon = read ? CheckCheck : Check;
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => setOpen(false), 2500);
    return () => clearTimeout(t);
  }, [open]);
  return (
    <button type="button" data-tick={read ? "read" : "sent"} aria-label={words}
      onClick={(e) => { e.stopPropagation(); setOpen((v) => !v); }} onBlur={() => setOpen(false)}
      className={cn("group/tick relative -my-1 flex h-6 w-6 shrink-0 cursor-default items-center justify-center rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60", read && "text-info")}>
      {/* The sent tick stays muted; the dimming is on the icon so the words above it stay solid */}
      <Icon aria-hidden className={cn("h-4 w-4", !read && "opacity-60")} strokeWidth={read ? 2.5 : 2} />
      <span role="tooltip" className={cn("pointer-events-none absolute bottom-full right-0 z-10 mb-1 whitespace-nowrap rounded-md border bg-popover px-2 py-1 text-xs font-medium text-popover-foreground shadow-float group-hover/tick:block group-focus-visible/tick:block", open ? "block" : "hidden")}>{words}</span>
    </button>
  );
}

function Meta({ msg, read }: { msg: Message; read?: boolean }) {
  return (
    <div className="mt-1 flex items-center justify-end gap-1 text-xs tabular-nums">
      {msg.is_outgoing && msg.sent_by && <span className="mr-auto truncate pr-2 opacity-75">{msg.sent_by.name}</span>}
      {msg.edited && !msg.deleted && <span className="opacity-75">edited</span>}
      <span className="opacity-75">{formatTimestamp(msg.timestamp)}</span>
      {msg.is_outgoing && <Tick read={!!read} />}
    </div>
  );
}

const LONG_PRESS_MS = 450;

const bubbleClass = (outgoing: boolean) =>
  outgoing ? "rounded-br-md bg-bubble text-bubble-foreground" : "rounded-bl-md border bg-card text-card-foreground";

function tipStatus(tip: { paid: boolean }, msg: Message) {
  const times = msg.paid_count || (tip.paid ? 1 : 0);
  if (msg.pinned) return times ? `Pinned, tip any time. Paid ${times} ${times === 1 ? "time" : "times"}` : "Pinned, tip any time";
  if (tip.paid) return times > 1 ? `Paid ${times} times` : "Paid";
  return "Waiting for the fan to pay";
}

/** Pin or unpin one tip request. Problems come back as plain steps, shown under the button. */
function usePinTip(msg: Message, onChanged?: (msg: Message) => void) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const toggle = async () => {
    setBusy(true); setProblem("");
    try {
      onChanged?.(await (msg.pinned ? messagesApi.unpinTip(msg.id) : messagesApi.pinTip(msg.id)));
    } catch (err) {
      setProblem(errorMessage(err, msg.pinned ? "It was not unpinned. Try again." : "It was not pinned. Try again."));
    } finally { setBusy(false); }
  };
  return { busy, problem, toggle };
}

function TipBubble({ tip, msg, read, onChanged }: { tip: NonNullable<ReturnType<typeof parseTip>>; msg: Message; read?: boolean; onChanged?: (msg: Message) => void }) {
  const { busy, problem, toggle } = usePinTip(msg, onChanged);
  const canPin = msg.is_outgoing && !msg.deleted && !!msg.telegram_message_id;
  return (
    <div data-tip={tip.paid ? "paid" : "open"} data-pinned={msg.pinned ? "yes" : "no"} className={cn("w-64 max-w-[85%] overflow-hidden rounded-xl", bubbleClass(msg.is_outgoing))}>
      <div className="flex items-center gap-3 bg-indigo px-3.5 py-3 text-paper">
        <HandCoins className="h-6 w-6 shrink-0 text-olive" />
        <div className="min-w-0">
          <div className="font-semibold">Tip request, {starsText(tip.stars)}</div>
          <div className={cn("flex items-center gap-1 text-xs", tip.paid ? "font-semibold text-olive" : "text-paper/75")}>
            {msg.pinned ? <Pin className="h-3.5 w-3.5 shrink-0" /> : tip.paid ? <Star className="h-3.5 w-3.5 shrink-0 fill-current" /> : null}
            {tipStatus(tip, msg)}
          </div>
        </div>
      </div>
      <div className="px-3.5 py-2.5">
        {tip.note && <div className="whitespace-pre-wrap break-words">{tip.note}</div>}
        {canPin && (
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={toggle}
            className="mt-2 h-10 w-full border-current/30 bg-transparent text-current hover:bg-black/10 hover:text-current">
            {msg.pinned ? <PinOff /> : <Pin />}
            {busy ? (msg.pinned ? "Unpinning..." : "Pinning...") : msg.pinned ? "Unpin" : "Pin at the top of the chat"}
          </Button>
        )}
        {problem && <p role="alert" className="mt-2 rounded-lg bg-black/15 p-2 text-xs">{problem}</p>}
        <Meta msg={msg} read={read} />
      </div>
    </div>
  );
}

/** The bar at the top of the thread that shows which tip request is pinned in the chat. */
export function PinnedTipBar({ msg, onChanged }: { msg: Message; onChanged?: (msg: Message) => void }) {
  const tip = parseTip(msg.text);
  const { busy, problem, toggle } = usePinTip(msg, onChanged);
  if (!tip) return null;
  return (
    <div data-pinned-bar className="border-b bg-info/10 px-3 py-2 md:px-6">
      <div className="mx-auto flex max-w-3xl items-center gap-3">
        <Pin className="h-4 w-4 shrink-0 text-info" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">Pinned for the fan: tip request, {starsText(tip.stars)}</div>
          <div className="truncate text-xs text-muted-foreground">{tip.note ? `${tip.note}. ` : ""}{tipStatus(tip, msg).replace(/^Pinned, t/, "T")}</div>
        </div>
        <Button type="button" variant="outline" size="sm" className="h-10 shrink-0" disabled={busy} onClick={toggle}>
          <PinOff />{busy ? "Unpinning..." : "Unpin"}
        </Button>
      </div>
      {problem && <p role="alert" className="mx-auto mt-2 max-w-3xl text-xs text-destructive">{problem}</p>}
    </div>
  );
}

function LockedMediaBubble({ locked, msg, read }: { locked: NonNullable<ReturnType<typeof parseLockedMedia>>; msg: Message; read?: boolean }) {
  const Icon = locked.unlocked ? ImageIcon : Lock;
  return (
    <div className={cn("w-64 max-w-[85%] overflow-hidden rounded-xl", bubbleClass(msg.is_outgoing))}>
      <div className="flex h-32 flex-col items-center justify-center gap-2 bg-indigo text-paper">
        <Icon className="h-6 w-6 text-apricot" />
        <span className="text-xs">{locked.unlocked ? "Media unlocked in Telegram" : "Locked media"}</span>
      </div>
      <div className="px-3.5 py-2.5">
        <div className={cn("flex items-center gap-1.5 font-semibold", locked.unlocked && "text-success")}>
          <Star className="h-4 w-4 fill-current" />
          {locked.unlocked ? `Unlocked for ${starsText(locked.stars)}` : `${starsText(locked.stars)} to unlock`}
        </div>
        {locked.caption && <div className="mt-1 whitespace-pre-wrap break-words">{locked.caption}</div>}
        <Meta msg={msg} read={read} />
      </div>
    </div>
  );
}

// Closer to the bottom than this counts as following the conversation
const NEAR_BOTTOM_PX = 120;

export function MessageThread({
  messages,
  peerName,
  loading,
  error,
  onRetry,
  hasOlder,
  loadingOlder,
  onLoadOlder,
  readUpTo,
  onReply,
  onSaveFaq,
  onMessageChanged,
}: {
  messages: Message[];
  peerName: string;
  loading: boolean;
  error: string;
  onRetry: () => void;
  hasOlder: boolean;
  loadingOlder: boolean;
  onLoadOlder: () => void;
  /** The fan has read our messages up to this Telegram message id */
  readUpTo?: number | null;
  onReply?: (msg: Message) => void;
  /** Keep a sent answer as an FAQ script. Only passed for people who may edit scripts. */
  onSaveFaq?: (msg: Message) => void;
  /** A message changed from inside the thread (a tip request was pinned or unpinned) */
  onMessageChanged?: (msg: Message) => void;
}) {
  const [actionsFor, setActionsFor] = useState<Message | null>(null);
  const pressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelPress = () => { if (pressTimer.current) clearTimeout(pressTimer.current); pressTimer.current = null; };
  const byTgId = new Map(messages.filter((m) => m.telegram_message_id).map((m) => [m.telegram_message_id, m]));
  const scrollRef = useRef<HTMLDivElement>(null);
  const nearBottom = useRef(true);
  const previous = useRef<{ firstId?: number; lastId?: number; height: number }>({ height: 0 });
  // Fan messages that came in below while the reader was scrolled up in the history
  const [unseen, setUnseen] = useState(0);

  const toNewest = () => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    nearBottom.current = true;
    setUnseen(0);
  };

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    nearBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
    if (nearBottom.current) setUnseen(0);
    // Reaching the top brings in older messages without a tap
    if (el.scrollTop < 80 && hasOlder && !loadingOlder && !loading) onLoadOlder();
  };

  // Follow new messages only when the reader is already at the bottom or sent
  // the message, and hold the position when older ones are added on top.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const before = previous.current;
    const first = messages[0];
    const last = messages[messages.length - 1];

    if (before.lastId === undefined) {
      el.scrollTop = el.scrollHeight;
    } else if (last?.id !== before.lastId) {
      if (nearBottom.current || last?.is_outgoing) {
        el.scrollTop = el.scrollHeight;
      } else {
        // Reading further up: stay put and say that something new is below
        const at = messages.findIndex((m) => m.id === before.lastId);
        const fresh = at < 0 ? 0 : messages.slice(at + 1).filter((m) => !m.is_outgoing).length;
        if (fresh) setUnseen((n) => n + fresh);
      }
    } else if (first?.id !== before.firstId) {
      el.scrollTop += el.scrollHeight - before.height;
    }
    previous.current = { firstId: first?.id, lastId: last?.id, height: el.scrollHeight };
  }, [messages]);

  useEffect(() => {
    if (loading) nearBottom.current = true;
  }, [loading]);

  // The room for the thread changes when the reply box grows or the phone keyboard
  // opens. A reader who is at the newest message stays there.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (nearBottom.current) el.scrollTop = el.scrollHeight;
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
    <ScrollArea ref={scrollRef} onScroll={handleScroll} className="min-h-0 flex-1 overflow-x-hidden overscroll-contain px-3 py-4 md:px-6">
      <div className="mx-auto max-w-3xl">
        {loading && <Loading>Loading messages...</Loading>}
        {error && <Notice onRetry={onRetry} className="mb-4">{error}</Notice>}
        {!loading && !error && messages.length === 0 && (
          <div className="py-12 text-center text-muted-foreground">
            No messages in this conversation
          </div>
        )}
        {hasOlder && (
          <div className="pb-2 text-center">
            <Button variant="outline" size="sm" onClick={onLoadOlder} disabled={loadingOlder}>
              {loadingOlder ? "Loading..." : "Load older messages"}
            </Button>
          </div>
        )}
        {messages.map((msg, i) => {
          const locked = parseLockedMedia(msg.text);
          const tip = locked ? null : parseTip(msg.text);
          const prev = messages[i - 1];
          const newDay = !prev || new Date(prev.timestamp).toDateString() !== new Date(msg.timestamp).toDateString();
          const grouped = !newDay && prev.is_outgoing === msg.is_outgoing;
          const read = !!readUpTo && !!msg.telegram_message_id && msg.telegram_message_id <= readUpTo;
          return (
            <Fragment key={msg.id}>
              {newDay && (
                <div className="my-5 text-center text-xs font-medium text-muted-foreground">{formatDay(msg.timestamp)}</div>
              )}
              <div className={cn("flex", grouped ? "mt-1" : "mt-3", msg.is_outgoing ? "justify-end" : "justify-start")}>
                {locked ? (
                  <LockedMediaBubble locked={locked} msg={msg} read={read} />
                ) : tip ? (
                  <TipBubble tip={tip} msg={msg} read={read} onChanged={onMessageChanged} />
                ) : (
                  <div
                    className={cn("group/msg relative max-w-[85%] select-text rounded-xl px-3.5 py-2.5 md:max-w-[70%]", bubbleClass(msg.is_outgoing), msg.deleted && "opacity-60")}
                    onContextMenu={(e) => { e.preventDefault(); setActionsFor(msg); }}
                    onTouchStart={() => { cancelPress(); pressTimer.current = setTimeout(() => setActionsFor(msg), LONG_PRESS_MS); }}
                    onTouchMove={cancelPress}
                    onTouchEnd={cancelPress}
                  >
                    {!msg.is_outgoing && !grouped && (
                      <div className="mb-0.5 text-xs font-medium text-info">{msg.sender_name || peerName}</div>
                    )}
                    {msg.reply_to_tg_id && (
                      <div className="mb-1.5 border-l-2 border-info pl-2 text-xs text-muted-foreground">
                        <span className="line-clamp-2">{byTgId.has(msg.reply_to_tg_id) ? messageSummary(byTgId.get(msg.reply_to_tg_id)!) : "Earlier message"}</span>
                      </div>
                    )}
                    {msg.media && <div className={cn(msg.text && "mb-1.5")}><MessageMedia messageId={msg.id} media={msg.media} /></div>}
                    {msg.text && <div className="whitespace-pre-wrap break-words text-[0.9375rem] leading-relaxed">{msg.text}</div>}
                    {msg.deleted && <div className="text-xs italic text-muted-foreground">Deleted in Telegram</div>}
                    <Meta msg={msg} read={read} />
                    {onReply && !msg.deleted && msg.telegram_message_id && (
                      <button
                        type="button"
                        onClick={() => onReply(msg)}
                        aria-label="Reply to this message"
                        className={cn("absolute top-1 hidden h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground md:group-hover/msg:flex", msg.is_outgoing ? "-left-9" : "-right-9")}
                      >
                        <Reply className="h-4 w-4" />
                      </button>
                    )}
                    {onSaveFaq && msg.is_outgoing && msg.text && !msg.deleted && (
                      <button
                        type="button"
                        onClick={() => onSaveFaq(msg)}
                        aria-label="Save as FAQ answer"
                        title="Save as FAQ answer"
                        className="absolute -left-9 top-9 hidden h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground md:group-hover/msg:flex"
                      >
                        <BookmarkPlus className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            </Fragment>
          );
        })}
      </div>
      {actionsFor && (
        <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center" role="dialog" aria-modal="true" aria-label="Message actions">
          <div className="fixed inset-0 bg-overlay/60 animate-in fade-in duration-150" onClick={() => setActionsFor(null)} />
          <div className="relative z-50 w-full rounded-t-xl border bg-popover p-2 pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))] text-popover-foreground shadow-float animate-in slide-in-from-bottom-4 duration-200 md:max-w-xs md:rounded-xl">
            <div className="line-clamp-2 px-3 py-2 text-sm text-muted-foreground">{messageSummary(actionsFor)}</div>
            {onReply && !actionsFor.deleted && actionsFor.telegram_message_id && (
              <button type="button" className="flex h-12 w-full items-center gap-3 rounded-lg px-3 text-left hover:bg-accent" onClick={() => { onReply(actionsFor); setActionsFor(null); }}>
                <Reply className="h-4 w-4" />Reply
              </button>
            )}
            {actionsFor.text && (
              <button type="button" className="flex h-12 w-full items-center gap-3 rounded-lg px-3 text-left hover:bg-accent" onClick={() => { navigator.clipboard?.writeText(actionsFor.text).catch(() => {}); setActionsFor(null); }}>
                <Copy className="h-4 w-4" />Copy text
              </button>
            )}
            {onSaveFaq && actionsFor.is_outgoing && actionsFor.text && !actionsFor.deleted && (
              <button type="button" className="flex h-12 w-full items-center gap-3 rounded-lg px-3 text-left hover:bg-accent" onClick={() => { onSaveFaq(actionsFor); setActionsFor(null); }}>
                <BookmarkPlus className="h-4 w-4" />Save as FAQ answer
              </button>
            )}
            <button type="button" className="flex h-12 w-full items-center gap-3 rounded-lg px-3 text-left text-muted-foreground hover:bg-accent" onClick={() => setActionsFor(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </ScrollArea>
    {unseen > 0 && (
      <Button type="button" variant="outline" size="sm" onClick={toNewest} data-new-messages
        className="absolute bottom-3 left-1/2 h-10 -translate-x-1/2 rounded-full bg-popover px-4 shadow-float">
        <ArrowDown />{unseen === 1 ? "1 new message" : `${unseen} new messages`}
      </Button>
    )}
    </div>
  );
}
