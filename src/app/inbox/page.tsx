"use client";

import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AlertsDialog } from "@/components/AlertsDialog";
import { setAppBadge } from "@/lib/push";
import { Ban, Bell, BellOff, CheckCircle2, ChevronLeft, RotateCcw, Search, UserRound, X } from "lucide-react";
import { FilterDialog, ManageDialog, OrganizeDialog, ViewBar } from "@/components/InboxViews";
import { AppShell } from "@/components/shell/AppShell";
import { Avatar, accountColor } from "@/components/ui/avatar";
import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState, Loading, Notice } from "@/components/ui/states";
import {
  AccountSwitcher,
  ConversationList,
  type Conversation,
  type AccountInfo,
} from "@/components/ConversationList";
import { MessageThread, PinnedTipBar, messageSummary, type Message } from "@/components/MessageThread";
import { ReplyBox } from "@/components/ReplyBox";
import { FanProfile } from "@/components/FanProfile";
import { SavedRepliesDialog } from "@/components/SavedRepliesDialog";
import { Input, Select } from "@/components/ui/input";
import { fanName } from "@/components/ConversationList";
import { SendLockedModal } from "@/components/SendLockedModal";
import { TipRequestModal } from "@/components/TipRequestModal";
import {
  getAuthData,
  conversationsApi,
  messagesApi,
  accountsApi,
  chattersApi,
  savedRepliesApi,
  errorMessage,
  inboxApi,
  type InboxCondition,
  type InboxFilter,
  type InboxSetup,
  type SavedReply,
} from "@/lib/api";
import { starflowWS } from "@/lib/ws";
import { cn } from "@/lib/utils";

// The server returns this many messages per page
const PAGE_SIZE = 200;

/** Add messages to a thread without repeating any, oldest first. */
function mergeMessages(current: Message[], incoming: Message[]): Message[] {
  const byId = new Map(current.map((m) => [m.id, m]));
  for (const msg of incoming) byId.set(msg.id, msg);
  return Array.from(byId.values()).sort(
    (a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp) || a.id - b.id
  );
}

// The quick views are plain conditions too, so the server does all the filtering
const OPEN: InboxCondition = { field: "status", op: "is", value: "open" };
const QUICK_VIEWS: Record<string, InboxCondition[]> = {
  open: [OPEN],
  unread: [OPEN, { field: "unread", op: "is", value: true }],
  unassigned: [OPEN, { field: "assigned", op: "is", value: "none" }],
  mine: [OPEN, { field: "assigned", op: "is", value: "me" }],
  closed: [{ field: "status", op: "is", value: "closed" }],
};
const ROWS_STEP = 100;

interface SearchResults {
  conversations: Conversation[];
  messages: { message: Message; conversation: Conversation }[];
}

interface ChatterOption {
  id: number;
  name: string;
  is_active?: boolean;
  assigned_accounts: { id: number }[];
}

const NOTIFY_KEY = "starflow_notify";

/** A short, soft two-tone chime. No sound file needed. */
function chime() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    [660, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.08, ctx.currentTime + i * 0.12 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.12 + 0.25);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + i * 0.12);
      osc.stop(ctx.currentTime + i * 0.12 + 0.3);
    });
    setTimeout(() => ctx.close().catch(() => {}), 1000);
  } catch {
    // No audio on this device
  }
}

export default function InboxPage() {
  const router = useRouter();
  const [auth, setAuth] = useState<ReturnType<typeof getAuthData>>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConv, setSelectedConv] = useState<Conversation | null>(null);
  const [alertsOpen, setAlertsOpen] = useState(false);
  // Phones: search takes the whole screen, and the filters open as a sheet
  const [searchMode, setSearchMode] = useState(false);
  // What the list shows: a quick view, "c:<category id>" or "f:<filter id>"
  const [view, setView] = useState("open");
  const [sort, setSort] = useState("");
  const [rows, setRows] = useState<Conversation[] | null>(null);
  const [rowsTotal, setRowsTotal] = useState<number | null>(null);
  const [rowsLimit, setRowsLimit] = useState(ROWS_STEP);
  const [setup, setSetup] = useState<InboxSetup | null>(null);
  const [listTick, setListTick] = useState(0);
  const [picked, setPicked] = useState<Set<number> | null>(null);
  const [organizing, setOrganizing] = useState<Conversation[] | null>(null);
  const [manageOpen, setManageOpen] = useState(false);
  const [filterEdit, setFilterEdit] = useState<InboxFilter | "new" | null>(null);
  const openWantedRef = useRef<number | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  // The tip request pinned in the open chat; it may be older than the loaded messages
  const [pinnedTip, setPinnedTip] = useState<Message | null>(null);
  const trackPinned = useCallback((msg: Message) => {
    setPinnedTip((prev) => (msg.pinned ? msg : prev?.id === msg.id ? null : prev));
  }, []);
  const [accounts, setAccounts] = useState<AccountInfo[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [threadLoading, setThreadLoading] = useState(false);
  const [threadError, setThreadError] = useState("");
  const [hasOlder, setHasOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [lockedModalOpen, setLockedModalOpen] = useState(false);
  const [tipModalOpen, setTipModalOpen] = useState(false);
  // The WS handler is registered once; a ref avoids it closing over a stale
  // selected conversation.
  const selectedConvIdRef = useRef<number | null>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResults | null>(null);
  const [searching, setSearching] = useState(false);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [savedReplies, setSavedReplies] = useState<SavedReply[]>([]);
  const [repliesDialogOpen, setRepliesDialogOpen] = useState(false);
  const [chatters, setChatters] = useState<ChatterOption[]>([]);
  const [notify, setNotify] = useState(false);
  const [actionError, setActionError] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const notifyRef = useRef(false);
  const conversationsRef = useRef<Conversation[]>([]);
  const accountsRef = useRef<AccountInfo[]>([]);

  useEffect(() => {
    const authData = getAuthData();
    if (!authData?.token) {
      router.replace("/login");
      return;
    }
    setAuth(authData);
  }, [router]);

  const loadConversations = useCallback(async () => {
    try {
      const data: Conversation[] = await conversationsApi.list();
      // The open chat is being read, so it never counts as unread
      setConversations(
        data.map((c) => (c.id === selectedConvIdRef.current ? { ...c, unread_count: 0 } : c))
      );
      // Keep the open chat's header in step (assignment, status, read receipts)
      setSelectedConv((prev) => {
        if (!prev) return prev;
        const fresh = data.find((c) => c.id === prev.id);
        return fresh ? { ...fresh, unread_count: 0 } : prev;
      });
      setListError("");
    } catch (err) {
      setListError(errorMessage(err, "Could not load conversations"));
    }
    setListTick((t) => t + 1);
  }, []);

  // The visible list: filtered, sorted and counted on the server
  useEffect(() => {
    if (!auth || !selectedAccountId) return;
    let stale = false;
    const timer = setTimeout(() => {
      const params: Record<string, string | number | boolean> = { account_id: selectedAccountId, limit: rowsLimit };
      if (sort) params.sort = sort;
      if (view === "archived") params.archived = true;
      else if (view.startsWith("c:")) params.category_id = Number(view.slice(2));
      else if (view.startsWith("f:")) params.filter_id = Number(view.slice(2));
      else params.conditions = JSON.stringify(QUICK_VIEWS[view] ?? QUICK_VIEWS.open);
      inboxApi.chats(params)
        .then((data: { rows: Conversation[]; total: number }) => { if (!stale) { setRows(data.rows ?? []); setRowsTotal(data.total ?? 0); setListError(""); } })
        .catch((err: unknown) => {
          if (stale) return;
          // A filter someone deleted: fall back to the open chats
          if (view.startsWith("f:") || view.startsWith("c:")) setView("open");
          else setListError(errorMessage(err, "Could not load conversations"));
        });
      inboxApi.setup(selectedAccountId).then((data) => { if (!stale) setSetup(data); }).catch(() => {});
    }, 150);
    return () => { stale = true; clearTimeout(timer); };
  }, [auth, selectedAccountId, view, sort, rowsLimit, listTick]);

  const changeView = (next: string) => { setView(next); setSort(""); setRows(null); setRowsLimit(ROWS_STEP); setPicked(null); };

  const loadAccounts = useCallback(async () => {
    try {
      const data = await accountsApi.list();
      const active = data.filter(
        (a: AccountInfo & { is_active?: boolean }) => a.is_active !== false
      );
      setAccounts(active);
      if (active.length > 0) {
        setSelectedAccountId((prev) => prev ?? active[0].id);
      }
    } catch (err) {
      setListError(errorMessage(err, "Could not load accounts"));
    }
  }, []);

  const loadThread = useCallback(async (convId: number, refresh = false) => {
    if (!refresh) {
      setMessages([]);
      setHasOlder(false);
      setThreadLoading(true);
    }
    setThreadError("");
    if (!refresh) setPinnedTip(null);
    messagesApi.pinnedTip(convId)
      .then((r: { message: Message | null }) => { if (selectedConvIdRef.current === convId) setPinnedTip(r.message); })
      .catch(() => {});
    try {
      const msgs: Message[] = await conversationsApi.getMessages(convId);
      // Another chat may have been opened while this one was loading
      if (selectedConvIdRef.current !== convId) return;
      setMessages((prev) => mergeMessages(prev, msgs));
      if (!refresh) setHasOlder(msgs.length === PAGE_SIZE);
      setConversations((prev) =>
        prev.map((c) => (c.id === convId ? { ...c, unread_count: 0 } : c))
      );
    } catch (err) {
      if (selectedConvIdRef.current !== convId) return;
      setThreadError(errorMessage(err, "Could not load messages"));
    } finally {
      if (selectedConvIdRef.current === convId) setThreadLoading(false);
    }
  }, []);

  const loadSavedReplies = useCallback(() => {
    savedRepliesApi.list().then(setSavedReplies).catch(() => {});
  }, []);

  useEffect(() => {
    if (!auth) return;
    Promise.all([loadConversations(), loadAccounts()]).finally(() =>
      setLoading(false)
    );
    loadSavedReplies();
    if (auth.role === "agency") chattersApi.list().then(setChatters).catch(() => {});
    const wanted = localStorage.getItem(NOTIFY_KEY) === "1";
    setNotify(wanted);
    notifyRef.current = wanted;
  }, [auth, loadConversations, loadAccounts, loadSavedReplies]);

  useEffect(() => { conversationsRef.current = conversations; }, [conversations]);
  useEffect(() => { accountsRef.current = accounts; }, [accounts]);

  // Unread count in the tab title
  const totalUnread = useMemo(() => conversations.reduce((sum, c) => sum + c.unread_count, 0), [conversations]);
  useEffect(() => {
    const base = document.title.replace(/^\(\d+\+?\)\s*/, "");
    document.title = totalUnread > 0 ? `(${totalUnread > 99 ? "99+" : totalUnread}) ${base}` : base;
    setAppBadge(totalUnread);
    return () => { document.title = document.title.replace(/^\(\d+\+?\)\s*/, ""); };
  }, [totalUnread]);

  // A tapped push notification names the conversation to open: /inbox?c=12
  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("c");
    if (fromUrl) {
      openWantedRef.current = Number(fromUrl) || null;
      window.history.replaceState(null, "", "/inbox");
    }
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type !== "open") return;
      const id = Number(new URL(String(event.data.url), window.location.origin).searchParams.get("c"));
      if (id) { openWantedRef.current = id; loadConversations(); }
    };
    navigator.serviceWorker?.addEventListener("message", onMessage);
    return () => navigator.serviceWorker?.removeEventListener("message", onMessage);
  }, [loadConversations]);

  const toggleNotify = async () => {
    if (notify) {
      setNotify(false);
      notifyRef.current = false;
      localStorage.setItem(NOTIFY_KEY, "0");
      return;
    }
    // Asked only after this tap, never on page load
    if (typeof Notification !== "undefined" && Notification.permission === "default") {
      try { await Notification.requestPermission(); } catch { /* sound still works */ }
    }
    setNotify(true);
    notifyRef.current = true;
    localStorage.setItem(NOTIFY_KEY, "1");
    chime();
  };

  // Search fan names, usernames and message text
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) { setResults(null); setSearching(false); return; }
    setSearching(true);
    let stale = false;
    const timer = setTimeout(() => {
      conversationsApi.search(q)
        .then((data: SearchResults) => { if (!stale) setResults(data); })
        .catch(() => { if (!stale) setResults({ conversations: [], messages: [] }); })
        .finally(() => { if (!stale) setSearching(false); });
    }, 300);
    return () => { stale = true; clearTimeout(timer); };
  }, [query]);

  // WebSocket
  useEffect(() => {
    if (!auth?.token) return;
    starflowWS.connect(auth.token);

    const unsubMsg = starflowWS.on(
      "new_message",
      (data: Record<string, unknown>) => {
        const msg = data.message as Message;
        const convId = data.conversation_id as number;

        if (selectedConvIdRef.current === convId) {
          setMessages((prev) => mergeMessages(prev, [msg]));
          if (!msg.is_outgoing) conversationsApi.markRead(convId).catch(() => {});
        }

        // Opt-in alert: sound, plus a browser notification when the tab is hidden.
        // It names the account and the fan, never the message text.
        if (!msg.is_outgoing && notifyRef.current && (document.hidden || selectedConvIdRef.current !== convId)) {
          chime();
          if (document.hidden && typeof Notification !== "undefined" && Notification.permission === "granted") {
            const conv = conversationsRef.current.find((c) => c.id === convId);
            const acc = conv && accountsRef.current.find((a) => a.id === conv.telegram_account_id);
            const who = conv ? fanName(conv) : msg.sender_name || "a fan";
            try {
              const note = new Notification(`New message from ${who}`, {
                body: acc ? `On ${acc.display_name || acc.phone}` : undefined,
                tag: `conv-${convId}`,
                icon: "/icons/icon-192.png",
              });
              note.onclick = () => { window.focus(); note.close(); };
            } catch { /* some phones only allow these from the installed app */ }
          }
        }

        loadConversations();
      }
    );

    const unsubConv = starflowWS.on("conversation_updated", () => {
      loadConversations();
    });

    const unsubUpdate = starflowWS.on("message_updated", (data: Record<string, unknown>) => {
      const msg = data.message as Message;
      const convId = data.conversation_id as number;
      setMessages((prev) => {
        if (selectedConvIdRef.current !== convId) return prev;
        return prev.map((m) => m.id === msg.id ? { ...m, ...msg } : m);
      });
      if (selectedConvIdRef.current === convId) trackPinned(msg);
    });

    const unsubAccount = starflowWS.on("account_status", () => loadAccounts());

    // Catch up on whatever arrived while the connection was down
    const unsubReconnect = starflowWS.on("reconnected", () => {
      loadConversations();
      loadAccounts();
      if (selectedConvIdRef.current) loadThread(selectedConvIdRef.current, true);
    });

    return () => {
      unsubAccount();
      unsubReconnect();
      unsubMsg();
      unsubConv();
      unsubUpdate();
      starflowWS.disconnect();
    };
  }, [auth, loadConversations, loadAccounts, loadThread, trackPinned]);

  const myChatterId = auth?.role === "chatter" ? auth.user_id : null;

  // Server rows, kept fresh with what the live connection already brought in
  const filteredConversations = useMemo(() => {
    const live = new Map(conversations.map((c) => [c.id, c]));
    return (rows ?? []).map((row) => ({ ...row, ...live.get(row.id) }));
  }, [rows, conversations]);

  const conversationCounts = useMemo(() => {
    const map = new Map<number, { total: number; unread: number }>();
    for (const c of conversations) {
      const existing = map.get(c.telegram_account_id) || { total: 0, unread: 0 };
      existing.total += 1;
      existing.unread += c.unread_count;
      map.set(c.telegram_account_id, existing);
    }
    return map;
  }, [conversations]);

  const selectedAccount = useMemo(() => {
    if (!selectedConv) return null;
    return accounts.find((a) => a.id === selectedConv.telegram_account_id) ?? null;
  }, [selectedConv, accounts]);

  const closeConversation = () => {
    setSelectedConv(null);
    setMessages([]);
    selectedConvIdRef.current = null;
    setThreadError("");
    setThreadLoading(false);
    setReplyTo(null);
    setProfileOpen(false);
    setActionError("");
  };

  const handleSelectAccount = (accountId: number) => {
    setSelectedAccountId(accountId);
    setRows(null);
    setPicked(null);
    if (selectedConv && selectedConv.telegram_account_id !== accountId) closeConversation();
  };

  const handleSelectConversation = (conv: Conversation) => {
    if (selectedConvIdRef.current === conv.id) return;
    setSelectedConv(conv);
    selectedConvIdRef.current = conv.id;
    setSelectedAccountId(conv.telegram_account_id);
    setLoadingOlder(false);
    setReplyTo(null);
    setActionError("");
    loadThread(conv.id);
    // A person opened this chat, so clear its badge here. Telegram is not told.
    if (conv.unread_count > 0) conversationsApi.markRead(conv.id).catch(() => {});
  };

  // Open the chat a push notification pointed at, once the list has it
  const openWanted = useRef<() => void>(() => {});
  openWanted.current = () => {
    const id = openWantedRef.current;
    if (!id) return;
    const conv = conversations.find((c) => c.id === id);
    if (!conv) return;
    openWantedRef.current = null;
    handleSelectConversation(conv);
  };
  useEffect(() => { openWanted.current(); }, [conversations]);

  // Desktop extra: Alt + arrows move between chats, Ctrl or Cmd + K jumps to search
  const moveRef = useRef<(step: number) => void>(() => {});
  moveRef.current = (step: number) => {
    if (filteredConversations.length === 0) return;
    const at = filteredConversations.findIndex((c) => c.id === selectedConvIdRef.current);
    const next = filteredConversations[Math.max(0, Math.min(filteredConversations.length - 1, at + step))];
    if (next) handleSelectConversation(next);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
        e.preventDefault();
        moveRef.current(e.key === "ArrowDown" ? 1 : -1);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const applyConversation = (conv: Conversation) => {
    setConversations((prev) => prev.map((c) => (c.id === conv.id ? { ...c, ...conv, unread_count: c.unread_count } : c)));
    setSelectedConv((prev) => (prev && prev.id === conv.id ? { ...prev, ...conv, unread_count: 0 } : prev));
  };

  const runAction = async (action: () => Promise<{ conversation?: Conversation } | undefined>, fallback: string) => {
    setActionError("");
    try {
      const res = await action();
      if (res?.conversation) applyConversation(res.conversation);
      else loadConversations();
    } catch (err) {
      setActionError(errorMessage(err, fallback));
    }
  };

  const handleAssign = (chatterId: number | null) => {
    if (!selectedConv) return;
    runAction(() => conversationsApi.assign(selectedConv.id, chatterId), "Could not change who has this chat");
  };

  const handleStatus = (status: "open" | "closed") => {
    if (!selectedConv) return;
    runAction(() => conversationsApi.update(selectedConv.id, { status }), "Could not change the status");
  };

  const handleLoadOlder = async () => {
    const convId = selectedConvIdRef.current;
    if (!convId || messages.length === 0) return;
    setLoadingOlder(true);
    try {
      const older: Message[] = await conversationsApi.getMessages(convId, messages[0].id);
      if (selectedConvIdRef.current !== convId) return;
      setMessages((prev) => mergeMessages(prev, older));
      setHasOlder(older.length === PAGE_SIZE);
    } catch (err) {
      if (selectedConvIdRef.current === convId) {
        setThreadError(errorMessage(err, "Could not load older messages"));
      }
    } finally {
      if (selectedConvIdRef.current === convId) setLoadingOlder(false);
    }
  };

  const addSentMessage = (msg: Message) => {
    if (selectedConvIdRef.current !== msg.conversation_id) return;
    setMessages((prev) => mergeMessages(prev, [msg]));
    trackPinned(msg);
  };

  // A tip request was pinned or unpinned in the thread or in the bar above it
  const handleMessageChanged = (msg: Message) => {
    if (selectedConvIdRef.current !== msg.conversation_id) return;
    setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, ...msg } : m)));
    trackPinned(msg);
  };

  const handleSend = async (text: string) => {
    if (!selectedConv) return;
    addSentMessage(await messagesApi.send(selectedConv.id, text, replyTo?.id));
    setReplyTo(null);
  };

  const handleSendMedia = async (file: File, caption: string) => {
    if (!selectedConv) return;
    addSentMessage(await messagesApi.sendMedia(selectedConv.id, file, caption));
    setReplyTo(null);
  };

  const accountChatters = useMemo(
    () => selectedConv
      ? chatters.filter((c) => c.is_active !== false && c.assigned_accounts.some((a) => a.id === selectedConv.telegram_account_id))
      : [],
    [chatters, selectedConv]
  );

  const assignControl = selectedConv ? (
    auth?.role === "agency" ? (
                      accountChatters.length > 0 && (
                        <Select
                          aria-label="Assigned chatter"
                          value={selectedConv.assigned_chatter_id ?? ""}
                          onChange={(e) => handleAssign(e.target.value ? Number(e.target.value) : null)}
                          className="h-10 w-40"
                        >
                          <option value="">Unassigned</option>
                          {accountChatters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </Select>
                      )
                    ) : selectedConv.assigned_chatter_id === null ? (
                      <Button variant="outline" size="sm" onClick={() => handleAssign(myChatterId)}>Take</Button>
                    ) : selectedConv.assigned_chatter_id === myChatterId ? (
                      <Button variant="outline" size="sm" onClick={() => handleAssign(null)}>Release</Button>
                    ) : null
  ) : null;

  const canManage = auth?.role === "agency";
  const chatterNames = useMemo(() => new Map(chatters.map((c) => [c.id, c.name])), [chatters]);
  const organized = () => { setPicked(null); loadConversations(); };
  const openDnm = selectedConv ? (filteredConversations.find((c) => c.id === selectedConv.id) ?? selectedConv).do_not_message : false;
  const showConnect = canManage && !loading && !listError && accounts.length === 0 && conversations.length === 0;

  return (
    <AppShell title="Inbox" live fill immersive={!!selectedConv || searchMode}>
      <h1 className="sr-only">Inbox</h1>
      {loading ? (
        <Loading className="flex-1">Loading inbox...</Loading>
      ) : showConnect ? (
        <div className="flex flex-1 items-center justify-center overflow-y-auto">
          <EmptyState
            art="empty-accounts"
            title="Connect your first Telegram account"
            action={<Link href="/accounts" className={buttonVariants()}>Connect account</Link>}
          >
            Your fan chats appear here once an account is connected.
          </EmptyState>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1">
          <section
            aria-label="Conversations"
            className={cn("flex w-full flex-col bg-card sm:w-1/2 sm:shrink-0 sm:border-r md:w-[calc(50vw-68px)] lg:w-[22rem]", selectedConv && "max-sm:hidden")}
          >
            <div className={cn("shrink-0 border-b", searchMode && "max-sm:hidden")}>
              <AccountSwitcher
                accounts={accounts}
                selectedAccountId={selectedAccountId}
                onSelect={handleSelectAccount}
                conversationCounts={conversationCounts}
                canManage={canManage}
              />
            </div>
            {listError && (
              <Notice className="m-3" onRetry={() => { setListError(""); loadConversations(); loadAccounts(); }}>
                {listError}
              </Notice>
            )}
            <div className={cn("shrink-0 space-y-2 border-b px-3 py-2", searchMode && "max-sm:pt-[calc(0.5rem+env(safe-area-inset-top,0px))]")}>
              <div className="flex items-center gap-1">
                <div className="relative min-w-0 flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    ref={searchRef}
                    type="search"
                    enterKeyHint="search"
                    aria-label="Search fans and messages"
                    placeholder="Search fans and messages"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onFocus={() => setSearchMode(true)}
                    onKeyDown={(e) => { if (e.key === "Escape") { setQuery(""); setSearchMode(false); e.currentTarget.blur(); } }}
                    className="pl-9"
                  />
                </div>
                {searchMode && (
                  <Button variant="ghost" className="px-2 sm:hidden" onClick={() => { setQuery(""); setSearchMode(false); }}>Cancel</Button>
                )}
                <span className={cn("contents", searchMode && "max-sm:hidden")}>
                {query ? (
                  <Button variant="ghost" size="icon" onClick={() => setQuery("")} aria-label="Clear search"><X /></Button>
                ) : (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setAlertsOpen(true)}
                    aria-label="New message alerts"
                    title="Sound and push notifications for new messages"
                    className={notify ? "text-info" : undefined}
                  >
                    {notify ? <Bell /> : <BellOff />}
                  </Button>
                )}
                </span>
              </div>
              {!results && !searching && !searchMode && (
                <ViewBar
                  setup={setup}
                  view={view}
                  onView={changeView}
                  sort={sort}
                  onSort={setSort}
                  isChatter={myChatterId !== null}
                  onNewFilter={() => setFilterEdit("new")}
                  onManage={() => setManageOpen(true)}
                  selecting={picked !== null}
                  onToggleSelect={() => setPicked((prev) => (prev ? null : new Set()))}
                  total={rowsTotal}
                />
              )}
              {picked && !results && !searching && !searchMode && (
                <div className="flex items-center gap-2 rounded-lg bg-info/15 px-3 py-1.5 text-sm text-info">
                  <span className="flex-1">{picked.size} picked</span>
                  <Button variant="ghost" size="sm" onClick={() => setPicked(new Set(filteredConversations.map((c) => c.id)))}>All shown</Button>
                  <Button size="sm" disabled={picked.size === 0} onClick={() => setOrganizing(filteredConversations.filter((c) => picked.has(c.id)))}>Organize</Button>
                </div>
              )}
            </div>
            {results || searching ? (
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                {!results ? (
                  <Loading>Searching...</Loading>
                ) : results.conversations.length === 0 && results.messages.length === 0 ? (
                  <EmptyState title="Nothing found" className="py-10">No fan or message matches that search.</EmptyState>
                ) : (
                  <>
                    {results.conversations.length > 0 && (
                      <>
                        <div className="px-4 pt-3 text-xs font-medium text-muted-foreground">Fans</div>
                        <ul className="p-2">
                          {results.conversations.map((conv) => (
                            <li key={conv.id}>
                              <button type="button" onClick={() => handleSelectConversation(conv)} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-accent/60">
                                <Avatar name={conv.peer_name} />
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate font-medium">{fanName(conv)}</span>
                                  <span className="block truncate text-xs text-muted-foreground">
                                    {conv.peer_username ? `@${conv.peer_username}` : conv.peer_name}
                                  </span>
                                </span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      </>
                    )}
                    {results.messages.length > 0 && (
                      <>
                        <div className="px-4 pt-3 text-xs font-medium text-muted-foreground">Messages</div>
                        <ul className="p-2">
                          {results.messages.map(({ message, conversation }) => (
                            <li key={message.id}>
                              <button type="button" onClick={() => handleSelectConversation(conversation)} className="block w-full rounded-lg px-3 py-2 text-left hover:bg-accent/60">
                                <span className="flex items-baseline justify-between gap-2">
                                  <span className="truncate font-medium">{fanName(conversation)}</span>
                                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                                    {new Date(message.timestamp).toLocaleDateString([], { month: "short", day: "numeric", year: "2-digit" })}
                                  </span>
                                </span>
                                <span className="line-clamp-2 text-sm text-muted-foreground">
                                  {message.is_outgoing ? "You: " : ""}{message.text}
                                </span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      </>
                    )}
                  </>
                )}
              </div>
            ) : rows === null && !listError ? (
              <Loading>Loading chats...</Loading>
            ) : (
              <ConversationList
                conversations={filteredConversations}
                selectedId={selectedConv?.id ?? null}
                onSelect={handleSelectConversation}
                myChatterId={myChatterId}
                categories={setup?.categories}
                chatterNames={chatterNames}
                picked={picked}
                onPick={(conv) => setPicked((prev) => {
                  const next = new Set(prev);
                  if (!next.delete(conv.id)) next.add(conv.id);
                  return next;
                })}
                onMore={setup ? (conv) => setOrganizing([conv]) : undefined}
                emptyTitle={view === "open" ? "No conversations yet" : "Nothing here"}
                emptyText={view === "open" ? "Chats show up here as soon as a fan writes to this account." : "No chats match this view right now."}
                footer={rowsTotal !== null && rows !== null && rowsTotal > rows.length ? (
                  <div className="px-3 pb-4 text-center">
                    {rowsLimit < 200
                      ? <Button variant="outline" size="sm" onClick={() => setRowsLimit(200)}>Show more ({rowsTotal - rows.length} more)</Button>
                      : <p className="text-xs text-muted-foreground">Showing the first {rows.length} of {rowsTotal}. Use a filter or search to narrow it down.</p>}
                  </div>
                ) : null}
              />
            )}
          </section>

          <section aria-label="Chat" className={cn("flex min-w-0 flex-1 flex-col", !selectedConv && "max-sm:hidden")}>
            {selectedConv ? (
              <>
                <header className="shrink-0 border-b bg-sidebar pt-safe">
                  <div className="flex h-16 items-center gap-3 px-2 md:px-6">
                    <Button variant="ghost" size="icon" className="-mr-2 sm:hidden" onClick={closeConversation} aria-label="Back to conversations">
                      <ChevronLeft className="!h-5 !w-5" />
                    </Button>
                    <Avatar name={selectedConv.peer_name} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-2">
                        <h2 className="truncate font-sans text-base font-semibold">{fanName(selectedConv)}</h2>
                        {selectedConv.peer_username && (
                          <span className="truncate text-muted-foreground max-md:hidden">@{selectedConv.peer_username}</span>
                        )}
                      </div>
                      {selectedAccount && (
                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: accountColor(selectedAccount.id) }}
                          />
                          <span className="truncate">via {selectedAccount.display_name || selectedAccount.phone}</span>
                        </div>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center max-md:hidden">{assignControl}</div>
                    {selectedConv.status === "closed" ? (
                      <Button variant="ghost" size="icon" onClick={() => handleStatus("open")} aria-label="Reopen this chat" title="Reopen this chat"><RotateCcw /></Button>
                    ) : (
                      <Button variant="ghost" size="icon" onClick={() => handleStatus("closed")} aria-label="Mark this chat closed" title="Mark this chat closed"><CheckCircle2 /></Button>
                    )}
                    <Button variant="ghost" size="icon" onClick={() => setProfileOpen(true)} aria-label="Fan profile" title="Fan profile"><UserRound /></Button>
                  </div>
                  <div className={cn("flex flex-wrap items-center gap-1.5 px-3 pb-2 md:px-6", !selectedConv.tags?.length && selectedConv.status !== "closed" && "md:hidden", !selectedConv.tags?.length && selectedConv.status !== "closed" && !assignControl && "hidden")}>
                    {assignControl && <div className="md:hidden">{assignControl}</div>}
                    {selectedConv.status === "closed" && <span className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground">Closed</span>}
                    {selectedConv.tags?.map((tag) => <span key={tag} className="rounded-full bg-info/15 px-2 py-0.5 text-xs text-info">{tag}</span>)}
                  </div>
                  {actionError && <Notice className="mx-3 mb-2">{actionError}</Notice>}
                  {openDnm && (
                    <div className="mx-3 mb-2 flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                      <Ban className="h-4 w-4 shrink-0" />
                      <span className="flex-1">Do not message is on. Starflow will not send anything to this fan.</span>
                      <Button variant="outline" size="sm" onClick={() => inboxApi.organize([selectedConv.id], { do_not_message: false }).then(loadConversations).catch((err) => setActionError(errorMessage(err, "Could not turn it off")))}>Turn off</Button>
                    </div>
                  )}
                </header>

                {pinnedTip && pinnedTip.conversation_id === selectedConv.id && (
                  <PinnedTipBar key={`pin-${pinnedTip.id}`} msg={pinnedTip} onChanged={handleMessageChanged} />
                )}

                <MessageThread
                  key={selectedConv.id}
                  messages={messages}
                  peerName={selectedConv.peer_name}
                  loading={threadLoading}
                  error={threadError}
                  onRetry={() => loadThread(selectedConv.id, messages.length > 0)}
                  hasOlder={hasOlder}
                  loadingOlder={loadingOlder}
                  onLoadOlder={handleLoadOlder}
                  readUpTo={selectedConv.read_outbox_max_id}
                  onReply={setReplyTo}
                  onMessageChanged={handleMessageChanged}
                />

                <ReplyBox
                  key={`reply-${selectedConv.id}`}
                  onSend={handleSend}
                  onSendMedia={handleSendMedia}
                  onSendLocked={() => setLockedModalOpen(true)}
                  onRequestTip={() => setTipModalOpen(true)}
                  fanName={selectedConv.nickname || selectedConv.peer_name}
                  savedReplies={savedReplies}
                  onManageReplies={canManage ? () => setRepliesDialogOpen(true) : undefined}
                  replyingTo={replyTo ? messageSummary(replyTo) : null}
                  onCancelReply={() => setReplyTo(null)}
                />

                <FanProfile
                  key={`profile-${selectedConv.id}`}
                  conversation={selectedConv}
                  open={profileOpen}
                  onOpenChange={setProfileOpen}
                  onSaved={applyConversation}
                />

                <SavedRepliesDialog
                  open={repliesDialogOpen}
                  onOpenChange={setRepliesDialogOpen}
                  replies={savedReplies}
                  onChanged={loadSavedReplies}
                />

                <SendLockedModal
                  key={lockedModalOpen ? "open" : "closed"}
                  open={lockedModalOpen}
                  onOpenChange={setLockedModalOpen}
                  conversationId={selectedConv.id}
                  conversationAccountId={selectedConv.telegram_account_id}
                  onSent={addSentMessage}
                />

                <TipRequestModal
                  key={tipModalOpen ? "tip-open" : "tip-closed"}
                  open={tipModalOpen}
                  onOpenChange={setTipModalOpen}
                  conversationId={selectedConv.id}
                  fanName={selectedConv.nickname || selectedConv.peer_name}
                  onSent={addSentMessage}
                />
              </>
            ) : (
              <div className="flex flex-1 items-center justify-center overflow-y-auto">
                <EmptyState art="empty-inbox" title="Pick a conversation">
                  Choose a chat on the left to read it and reply.
                </EmptyState>
              </div>
            )}
          </section>
        </div>
      )}
      {organizing && setup && (
        <OrganizeDialog chats={organizing} setup={setup} canManage={canManage} onClose={() => setOrganizing(null)} onDone={organized} />
      )}
      {manageOpen && setup && (
        <ManageDialog
          setup={setup}
          canManage={canManage}
          onClose={() => setManageOpen(false)}
          onEditFilter={(f) => { setManageOpen(false); setFilterEdit(f); }}
          onChanged={() => setListTick((t) => t + 1)}
        />
      )}
      {filterEdit && setup && (
        <FilterDialog
          setup={setup}
          initial={filterEdit === "new" ? null : filterEdit}
          canShare={canManage}
          isChatter={myChatterId !== null}
          chatters={chatters.map((c) => ({ id: c.id, name: c.name }))}
          accounts={accounts.map((a) => ({ id: a.id, name: a.display_name || a.phone }))}
          onClose={() => setFilterEdit(null)}
          onSaved={(f) => { setFilterEdit(null); changeView(`f:${f.id}`); setListTick((t) => t + 1); }}
        />
      )}
      <AlertsDialog open={alertsOpen} onClose={() => setAlertsOpen(false)} sound={notify} onToggleSound={toggleNotify} />
    </AppShell>
  );
}
