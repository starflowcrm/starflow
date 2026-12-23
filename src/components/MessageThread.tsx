"use client";

import { Fragment, useEffect, useLayoutEffect, useRef } from "react";
import { Check, ImageIcon, Lock, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Loading, Notice } from "@/components/ui/states";
import { cn } from "@/lib/utils";

export interface Message {
  id: number;
  conversation_id: number;
  telegram_message_id: number | null;
  text: string;
  is_outgoing: boolean;
  sender_name: string;
  timestamp: string;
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

function Meta({ msg }: { msg: Message }) {
  return (
    <div className="mt-1 flex items-center justify-end gap-1 text-xs tabular-nums opacity-75">
      {formatTimestamp(msg.timestamp)}
      {msg.is_outgoing && <Check role="img" aria-label="Sent" className="h-3.5 w-3.5" />}
    </div>
  );
}

const bubbleClass = (outgoing: boolean) =>
  outgoing ? "rounded-br-md bg-bubble text-bubble-foreground" : "rounded-bl-md border bg-card text-card-foreground";

function LockedMediaBubble({ locked, msg }: { locked: NonNullable<ReturnType<typeof parseLockedMedia>>; msg: Message }) {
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
          {locked.unlocked ? `Unlocked for ${locked.stars} Stars` : `${locked.stars} Stars to unlock`}
        </div>
        {locked.caption && <div className="mt-1 whitespace-pre-wrap break-words">{locked.caption}</div>}
        <Meta msg={msg} />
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
}: {
  messages: Message[];
  peerName: string;
  loading: boolean;
  error: string;
  onRetry: () => void;
  hasOlder: boolean;
  loadingOlder: boolean;
  onLoadOlder: () => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const nearBottom = useRef(true);
  const previous = useRef<{ firstId?: number; lastId?: number; height: number }>({ height: 0 });

  const handleScroll = () => {
    const el = scrollRef.current;
    if (el) nearBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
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
      if (nearBottom.current || last?.is_outgoing) el.scrollTop = el.scrollHeight;
    } else if (first?.id !== before.firstId) {
      el.scrollTop += el.scrollHeight - before.height;
    }
    previous.current = { firstId: first?.id, lastId: last?.id, height: el.scrollHeight };
  }, [messages]);

  useEffect(() => {
    if (loading) nearBottom.current = true;
  }, [loading]);

  return (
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
          <div className="text-center">
            <Button variant="outline" size="sm" onClick={onLoadOlder} disabled={loadingOlder}>
              {loadingOlder ? "Loading..." : "Load older messages"}
            </Button>
          </div>
        )}
        {messages.map((msg, i) => {
          const locked = parseLockedMedia(msg.text);
          const prev = messages[i - 1];
          const newDay = !prev || new Date(prev.timestamp).toDateString() !== new Date(msg.timestamp).toDateString();
          const grouped = !newDay && prev.is_outgoing === msg.is_outgoing;
          return (
            <Fragment key={msg.id}>
              {newDay && (
                <div className="my-5 text-center text-xs font-medium text-muted-foreground">{formatDay(msg.timestamp)}</div>
              )}
              <div className={cn("flex", grouped ? "mt-1" : "mt-3", msg.is_outgoing ? "justify-end" : "justify-start")}>
                {locked ? (
                  <LockedMediaBubble locked={locked} msg={msg} />
                ) : (
                  <div className={cn("max-w-[85%] rounded-xl px-3.5 py-2.5 md:max-w-[70%]", bubbleClass(msg.is_outgoing))}>
                    {!msg.is_outgoing && !grouped && (
                      <div className="mb-0.5 text-xs font-medium text-info">{msg.sender_name || peerName}</div>
                    )}
                    <div className="whitespace-pre-wrap break-words text-[0.9375rem] leading-relaxed">{msg.text}</div>
                    <Meta msg={msg} />
                  </div>
                )}
              </div>
            </Fragment>
          );
        })}
      </div>
    </ScrollArea>
  );
}
