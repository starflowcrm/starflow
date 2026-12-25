"use client";

import Link from "next/link";
import { Settings } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { EmptyState } from "@/components/ui/states";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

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
  if (tip) return `Tip request, ${tip[2]} Stars${tip[1].toLowerCase() === "paid" ? ", paid" : ""}`;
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
}: {
  accounts: AccountInfo[];
  selectedAccountId: number | null;
  onSelect: (id: number) => void;
  conversationCounts: Map<number, { total: number; unread: number }>;
  canManage: boolean;
}) {
  if (accounts.length === 0) {
    return (
      <div className="px-4 py-4 text-muted-foreground">
        {canManage ? "No accounts connected" : "No accounts assigned to you yet"}
      </div>
    );
  }

  const selected = accounts.find((a) => a.id === selectedAccountId);

  return (
    <div>
      {accounts.length > 1 && (
        <div className="flex gap-1 overflow-x-auto overscroll-x-contain px-2 pt-2">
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
      {selected && (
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

/* Conversation List */
export function ConversationList({
  conversations,
  selectedId,
  onSelect,
  emptyTitle = "No conversations yet",
  emptyText = "Chats show up here as soon as a fan writes to this account.",
  myChatterId = null,
}: {
  conversations: Conversation[];
  selectedId: number | null;
  onSelect: (conv: Conversation) => void;
  emptyTitle?: string;
  emptyText?: string;
  myChatterId?: number | null;
}) {
  if (conversations.length === 0) {
    return (
      <EmptyState title={emptyTitle} className="py-10">
        {emptyText}
      </EmptyState>
    );
  }

  return (
    <ScrollArea className="min-h-0 flex-1 overscroll-contain">
      <ul className="p-2">
        {conversations.map((conv) => {
          const selected = selectedId === conv.id;
          const unread = conv.unread_count > 0;

          return (
            <li key={conv.id}>
              <button
                type="button"
                onClick={() => onSelect(conv)}
                aria-current={selected ? "true" : undefined}
                className={cn(
                  "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors",
                  selected ? "bg-accent text-accent-foreground" : "hover:bg-accent/60"
                )}
              >
                <Avatar name={conv.peer_name} className="h-11 w-11" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className={cn("truncate", unread ? "font-semibold" : "font-medium")}>{fanName(conv)}</span>
                    <span className={cn("shrink-0 text-xs tabular-nums", unread ? "text-brand" : "text-muted-foreground")}>
                      {formatTime(conv.last_message_at)}
                    </span>
                  </span>
                  <span className="mt-0.5 flex items-center justify-between gap-2">
                    <span className={cn("truncate", unread ? "text-foreground" : "text-muted-foreground")}>{preview(conv)}</span>
                    {conv.status === "closed" && <span className="shrink-0 text-xs text-muted-foreground">Closed</span>}
                    {myChatterId !== null && conv.assigned_chatter_id === myChatterId && <span className="shrink-0 text-xs text-info">Mine</span>}
                    <UnreadBadge count={conv.unread_count} />
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </ScrollArea>
  );
}
