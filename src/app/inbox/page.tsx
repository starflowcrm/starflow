"use client";

import { PICKER_FROM, startScope } from "@/lib/shown";
import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AlertsDialog } from "@/components/AlertsDialog";
import { setAppBadge } from "@/lib/push";
import { Ban, Bell, BellOff, CheckCircle2, ChevronLeft, NotebookPen, RotateCcw, Search, UserRound, UsersRound, X } from "lucide-react";
import { FilterDialog, ManageDialog, OrganizeDialog, ViewBar } from "@/components/InboxViews";
import { AppShell, ConnectionStatus } from "@/components/shell/AppShell";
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
import { FanProfile, type PanelTab } from "@/components/FanProfile";
import { ScriptBar, type FaqHint } from "@/components/ScriptBar";
import { Input, Select } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { fanName } from "@/components/ConversationList";
import { SendLockedModal } from "@/components/SendLockedModal";
import { TipRequestModal } from "@/components/TipRequestModal";
import {
  getAuthData,
  conversationsApi,
  messagesApi,
  accountsApi,
  chattersApi,
  scriptsApi,
  type ScriptLibrary,
  type ScriptRender,
  type ScriptRun,
  errorMessage,
  inboxApi,
  type InboxCondition,
  type InboxFilter,
  type InboxSetup,
  type SavedReply,
} from "@/lib/api";
import { starflowWS } from "@/lib/ws";
import { cn } from "@/lib/utils";

// How many messages each page of a thread asks the server for
const PAGE_SIZE = 50;
// Chats opened a moment ago stay in memory, so tapping one again shows it at once
const KEPT_THREADS = 20;

/** One chat's thread as it was last on screen. loaded is false until the server has answered once. */
interface KeptThread {
  messages: Message[];
  hasOlder: boolean;
  pinnedTip: Message | null;
  loaded: boolean;
}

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
// A burst of live changes asks the server for the list once, this long after the first one
const RELOAD_LIVE_MS = 1500;
// The counts on the view chips: asked for a moment after something changes, and no more
// often than the server recounts them
const SETUP_SOON_MS = 2000;
const SETUP_EVERY_MS = 20000;
const DRAFTS_KEY = "starflow_drafts";

/** The list's usual order, as the server sorts it: pinned first, then snoozes that came due, then newest. */
function byNewest(a: Conversation, b: Conversation): number {
  return (
    Number(!!b.pinned) - Number(!!a.pinned) ||
    Number(!!b.snooze_due) - Number(!!a.snooze_due) ||
    (Date.parse(b.last_message_at ?? "") || 0) - (Date.parse(a.last_message_at ?? "") || 0) ||
    b.id - a.id
  );
}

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
// What the list showed last in this tab: one account's id, or "all"
const SCOPE_KEY = "starflow_inbox_scope";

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
  // Bumped by live changes: the list alone is asked for again, and the chips less often
  const [rowsTick, setRowsTick] = useState(0);
  const [setupTick, setSetupTick] = useState(0);
  // The account, view and sort the rows on screen were loaded for
  const [rowsKey, setRowsKey] = useState("");
  // A short message when a swipe had to be undone
  const [listNote, setListNote] = useState("");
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
  // Every account in one list. The default with more than one account; a reply still leaves from the chat's own account
  const [allAccounts, setAllAccounts] = useState(false);
  // Set once the address or the person has chosen what the list shows, so loading the accounts again leaves it alone
  const scopeChosenRef = useRef(false);
  const rememberScope = (scope: "all" | number) => {
    scopeChosenRef.current = true;
    try { sessionStorage.setItem(SCOPE_KEY, String(scope)); } catch { /* no storage here */ }
  };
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
  // The threads of the chats opened most recently, newest last. It lives with this
  // page, so another login never sees it.
  const threadsRef = useRef(new Map<number, KeptThread>());
  /** Change one chat's kept messages, and the screen too when that chat is the open one. */
  const changeThread = useCallback((convId: number, change: (prev: Message[]) => Message[]) => {
    const kept = threadsRef.current.get(convId);
    if (!kept) return;
    kept.messages = change(kept.messages);
    if (selectedConvIdRef.current === convId) setMessages(kept.messages);
  }, []);
  // The account the list is about; none in the All accounts view
  const scopeAccount = allAccounts ? null : selectedAccountId;
  const listKey = `${allAccounts ? "all" : selectedAccountId}|${view}|${sort}`;
  const lastAskRef = useRef("");
  const rowsBusyRef = useRef(false);
  // What the live handlers need to know about the list, without subscribing again
  const listRef = useRef<{ rows: Conversation[] | null; view: string; sort: string; account: number | null; all: boolean }>({ rows: null, view: "open", sort: "", account: null, all: false });
  listRef.current = { rows, view, sort, account: scopeAccount, all: allAccounts };
  // Chats that changed live while a full reload was on its way
  const liveLogsRef = useRef(new Set<Map<number, Conversation>>());
  // Live message ids already counted on a row, so a repeated event never counts twice
  const countedRef = useRef(new Set<number>());
  const reloadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const setupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const setupAtRef = useRef(0);
  const helpTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [helpTick, setHelpTick] = useState(0);
  /** One list request for a burst of live changes, however many arrive. */
  const reloadSoon = useCallback(() => {
    if (reloadTimerRef.current) return;
    reloadTimerRef.current = setTimeout(() => { reloadTimerRef.current = null; setRowsTick((t) => t + 1); }, RELOAD_LIVE_MS);
  }, []);
  /** The counts on the view chips, a moment after something changed. */
  const setupSoon = useCallback(() => {
    if (setupTimerRef.current) return;
    const wait = Math.max(SETUP_SOON_MS, setupAtRef.current + SETUP_EVERY_MS - Date.now());
    setupTimerRef.current = setTimeout(() => { setupTimerRef.current = null; setSetupTick((t) => t + 1); }, wait);
  }, []);
  /** The script bar's suggestions, once the open chat has been quiet for a moment. */
  const helpSoon = useCallback(() => {
    if (helpTimerRef.current) clearTimeout(helpTimerRef.current);
    helpTimerRef.current = setTimeout(() => { helpTimerRef.current = null; setHelpTick((t) => t + 1); }, 500);
  }, []);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResults | null>(null);
  const [searching, setSearching] = useState(false);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  // Save a sent answer as an FAQ script: the message, the fan's question, and how it went
  const [faqSave, setFaqSave] = useState<{ msg: Message; question: string; busy: boolean; error: string; done: boolean } | null>(null);
  const draftRef = useRef("");
  // One half-typed message per chat, kept until this tab closes. Each login has its own.
  const draftsRef = useRef(new Map<number, string>());
  const draftsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draftsKey = auth ? `${DRAFTS_KEY}:${auth.role}:${auth.user_id}` : "";
  useEffect(() => {
    if (!draftsKey) return;
    try {
      draftsRef.current = new Map(JSON.parse(sessionStorage.getItem(draftsKey) || "[]") as [number, string][]);
    } catch {
      draftsRef.current = new Map();
    }
  }, [draftsKey]);
  const keepDraft = (convId: number, text: string) => {
    const drafts = draftsRef.current;
    if (text.trim()) drafts.set(convId, text);
    else if (!drafts.delete(convId)) return;
    if (draftsTimerRef.current) clearTimeout(draftsTimerRef.current);
    draftsTimerRef.current = setTimeout(() => {
      if (!draftsKey) return;
      try { sessionStorage.setItem(draftsKey, JSON.stringify(Array.from(drafts))); } catch { /* no storage here: the drafts still live in memory */ }
    }, 300);
  };
  // Written at once, without the short wait, when the page is about to go away (the sign-in
  // ran out, the tab closes): a half-typed message is still there after signing in again.
  const saveDraftsNow = useCallback(() => {
    if (draftsTimerRef.current) { clearTimeout(draftsTimerRef.current); draftsTimerRef.current = null; }
    if (!draftsKey) return;
    try { sessionStorage.setItem(draftsKey, JSON.stringify(Array.from(draftsRef.current))); } catch { /* no storage here */ }
  }, [draftsKey]);
  useEffect(() => {
    const offRefused = starflowWS.on("auth_failed", saveDraftsNow);
    window.addEventListener("pagehide", saveDraftsNow);
    return () => { offRefused(); window.removeEventListener("pagehide", saveDraftsNow); };
  }, [saveDraftsNow]);
  // The words in the box at the moment the locked media or tip window was opened
  const [presetWords, setPresetWords] = useState("");
  const openLocked = () => { setPresetWords(draftRef.current); setLockedModalOpen(true); };
  const openTip = () => { setPresetWords(draftRef.current); setTipModalOpen(true); };
  // A script shown with this fan's details filled in, before it goes anywhere
  const [preview, setPreview] = useState<{ reply: SavedReply; r: ScriptRender; conv: number; sequence: boolean } | null>(null);
  const [mediaBusy, setMediaBusy] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileTab, setProfileTab] = useState<PanelTab>("fan");
  // Things that fade on their own: the fan typing, a teammate typing in the open chat, a mention
  const [fanTyping, setFanTyping] = useState<{ account: number; peer: number; at: number } | null>(null);
  const [teammate, setTeammate] = useState<{ conv: number; name: string; at: number } | null>(null);
  const [mention, setMention] = useState<{ conv: number; text: string } | null>(null);
  const typedAtRef = useRef(0);
  const meRef = useRef<{ role: string; id: number } | null>(null);
  const [scriptLib, setScriptLib] = useState<ScriptLibrary | null>(null);
  const [scriptRun, setScriptRun] = useState<ScriptRun | null>(null);
  const [scriptLoaded, setScriptLoaded] = useState<(ScriptRender & { conv: number; run: number | null }) | null>(null);
  const [faqHint, setFaqHint] = useState<FaqHint | null>(null);
  const [faqDismissed, setFaqDismissed] = useState(0);
  const [inject, setInject] = useState<{ text: string; n: number } | null>(null);
  const scriptLoadedRef = useRef<typeof scriptLoaded>(null);
  scriptLoadedRef.current = scriptLoaded;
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
    // Chats that change while the answer is on its way keep the newer version
    const changed = new Map<number, Conversation>();
    liveLogsRef.current.add(changed);
    try {
      const loaded: Conversation[] = await conversationsApi.list();
      const data: Conversation[] = [
        ...Array.from(changed.values()).filter((c) => !loaded.some((l) => l.id === c.id)),
        ...loaded.map((c) => ({ ...c, ...changed.get(c.id) })),
      ];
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
    } finally {
      liveLogsRef.current.delete(changed);
    }
    setListTick((t) => t + 1);
  }, []);

  // The visible list: filtered, sorted and counted on the server
  useEffect(() => {
    if (!auth || (!allAccounts && !scopeAccount)) return;
    let stale = false;
    // A tap on a view, an account or a sort is answered at once; quiet reloads wait a beat
    const ask = `${listKey}|${rowsLimit}`;
    const wait = lastAskRef.current && lastAskRef.current !== ask ? 0 : 150;
    lastAskRef.current = ask;
    rowsBusyRef.current = true;
    const timer = setTimeout(() => {
      // This request also covers whatever a live change was waiting to ask for
      if (reloadTimerRef.current) { clearTimeout(reloadTimerRef.current); reloadTimerRef.current = null; }
      // Without an account the server lists every account this person may see
      const params: Record<string, string | number | boolean> = { limit: rowsLimit };
      if (scopeAccount) params.account_id = scopeAccount;
      if (sort) params.sort = sort;
      if (view === "archived") params.archived = true;
      else if (view === "snoozed") params.snoozed = true;
      else if (view.startsWith("c:")) params.category_id = Number(view.slice(2));
      else if (view.startsWith("f:")) params.filter_id = Number(view.slice(2));
      else params.conditions = JSON.stringify(QUICK_VIEWS[view] ?? QUICK_VIEWS.open);
      inboxApi.chats(params)
        .then((data: { rows: Conversation[]; total: number }) => {
          if (stale) return;
          rowsBusyRef.current = false;
          setRows(data.rows ?? []);
          setRowsTotal(data.total ?? 0);
          setRowsKey(listKey);
          setListError("");
        })
        .catch((err: unknown) => {
          if (stale) return;
          rowsBusyRef.current = false;
          // A filter someone deleted: fall back to the open chats
          if (view.startsWith("f:") || view.startsWith("c:")) setView("open");
          else setListError(errorMessage(err, "Could not load conversations"));
        });
    }, wait);
    return () => { stale = true; clearTimeout(timer); };
  }, [auth, allAccounts, scopeAccount, listKey, view, sort, rowsLimit, listTick, rowsTick]);

  // Many accounts: the compact picker's unread counts, all accounts in one call
  const [unreadBy, setUnreadBy] = useState<Record<string, number> | null>(null);
  const manyAccounts = accounts.length >= PICKER_FROM;
  useEffect(() => {
    if (!auth || !manyAccounts) return;
    let stale = false;
    const timer = setTimeout(() => {
      inboxApi.unreadByAccount().then((data) => { if (!stale) setUnreadBy(data.accounts); }).catch(() => {});
    }, 200);
    return () => { stale = true; clearTimeout(timer); };
  }, [auth, manyAccounts, listTick, setupTick]);

  // The view chips and their counts
  useEffect(() => {
    if (!auth || (!allAccounts && !scopeAccount)) return;
    let stale = false;
    const timer = setTimeout(() => {
      setupAtRef.current = Date.now();
      inboxApi.setup(scopeAccount).then((data) => { if (!stale) setSetup(data); }).catch(() => {});
    }, 150);
    return () => { stale = true; clearTimeout(timer); };
  }, [auth, allAccounts, scopeAccount, listTick, setupTick]);

  // The rows on screen stay until the new view's rows arrive
  const changeView = (next: string) => { setView(next); setSort(""); setRowsLimit(ROWS_STEP); setPicked(null); };

  const loadAccounts = useCallback(async () => {
    try {
      const data = await accountsApi.list();
      const active = data.filter(
        (a: AccountInfo & { is_active?: boolean }) => a.is_active !== false
      );
      setAccounts(active);
      if (active.length > 0) {
        setSelectedAccountId((prev) => (prev != null && active.some((x: AccountInfo) => x.id === prev) ? prev : active[0].id));
      }
      // First load: the account chosen last time in this tab, else every account in one list when there are several
      if (!scopeChosenRef.current) {
        scopeChosenRef.current = true;
        let remembered: string | null = null;
        try { remembered = sessionStorage.getItem(SCOPE_KEY); } catch { /* no storage here */ }
        const start = startScope(active, remembered);
        if (start === "all") setAllAccounts(true);
        else if (start) setSelectedAccountId(start);
      }
    } catch (err) {
      setListError(errorMessage(err, "Could not load accounts"));
    }
  }, []);

  // refresh: keep what is on screen and bring it up to date quietly.
  // wasUnread: the list showed this chat as unread, so its row needs clearing once the server has it.
  const loadThread = useCallback(async (convId: number, refresh = false, wasUnread = false) => {
    if (!refresh) {
      threadsRef.current.set(convId, { messages: [], hasOlder: false, pinnedTip: null, loaded: false });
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
      // Opening a chat also marks it read for this person; the server does that after it has answered
      const msgs: Message[] = await conversationsApi.getMessages(convId, undefined, PAGE_SIZE);
      const kept = threadsRef.current.get(convId);
      if (kept) {
        // A kept copy that shares nothing with a full newest page has a gap: start again from the page
        const known = new Set(kept.messages.map((m) => m.id));
        const gap = kept.loaded && kept.messages.length > 0 && msgs.length === PAGE_SIZE && !msgs.some((m) => known.has(m.id));
        kept.messages = gap ? msgs : mergeMessages(kept.messages, msgs);
        if (!kept.loaded || gap) kept.hasOlder = msgs.length === PAGE_SIZE;
        kept.loaded = true;
      }
      // Another chat may have been opened while this one was loading
      if (selectedConvIdRef.current !== convId) return;
      if (kept) {
        setMessages(kept.messages);
        setHasOlder(kept.hasOlder);
      } else {
        setMessages((prev) => mergeMessages(prev, msgs));
        if (!refresh) setHasOlder(msgs.length === PAGE_SIZE);
      }
      setConversations((prev) =>
        prev.map((c) => (c.id === convId ? { ...c, unread_count: 0 } : c))
      );
      if (wasUnread) {
        setRows((prev) => prev && prev.map((r) => (r.id === convId ? { ...r, unread_count: 0 } : r)));
        setTimeout(() => setListTick((t) => t + 1), 500);
      }
    } catch (err) {
      if (selectedConvIdRef.current !== convId) return;
      setThreadError(errorMessage(err, "Could not load messages"));
    } finally {
      if (selectedConvIdRef.current === convId) setThreadLoading(false);
    }
  }, []);

  // The pinned tip request belongs to the kept copy too
  useEffect(() => {
    const kept = selectedConvIdRef.current ? threadsRef.current.get(selectedConvIdRef.current) : undefined;
    if (kept) kept.pinnedTip = pinnedTip && pinnedTip.conversation_id === selectedConvIdRef.current ? pinnedTip : null;
  }, [pinnedTip]);

  const loadSavedReplies = useCallback(() => {
    scriptsApi.library().then(setScriptLib).catch(() => {});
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
    const asked = new URLSearchParams(window.location.search);
    const fromUrl = asked.get("c");
    // Home links to one account's chats: /inbox?account=7
    const account = Number(asked.get("account")) || null;
    if (account) { scopeChosenRef.current = true; setAllAccounts(false); setSelectedAccountId(account); }
    if (fromUrl) openWantedRef.current = Number(fromUrl) || null;
    if (fromUrl || account) window.history.replaceState(null, "", "/inbox");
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

        // The open chat and the kept copies of recent ones both stay up to date
        changeThread(convId, (prev) => mergeMessages(prev, [msg]));
        const open = selectedConvIdRef.current === convId;
        if (open && !msg.is_outgoing) conversationsApi.markRead(convId).catch(() => {});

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

        // The row counts it at once. Its preview, time and place follow with the chat update below.
        if (!msg.is_outgoing && !open && !countedRef.current.has(msg.id)) {
          if (countedRef.current.size > 500) countedRef.current.clear();
          countedRef.current.add(msg.id);
          setRows((prev) => prev && prev.map((r) => (r.id === convId ? { ...r, unread_count: r.unread_count + 1 } : r)));
          // A list request already on its way may have been counted before this message
          if (rowsBusyRef.current) reloadSoon();
        }
        if (open) helpSoon();
      }
    );

    // The server sends the chat itself, so only that chat changes on screen. The list is asked
    // for again, once per burst, only when a chat may have entered or left what is shown.
    const unsubConv = starflowWS.on("conversation_updated", (data: Record<string, unknown>) => {
      const conv = data.conversation as Conversation | undefined;
      if (!conv?.id) { loadConversations(); return; }
      const open = selectedConvIdRef.current === conv.id;
      const before = conversationsRef.current.find((c) => c.id === conv.id);
      // The open chat is being read, so it never counts as unread
      const next = { ...conv, unread_count: open ? 0 : conv.unread_count };
      liveLogsRef.current.forEach((log) => log.set(conv.id, next));
      setConversations((prev) => (prev.some((c) => c.id === conv.id)
        ? prev.map((c) => (c.id === conv.id ? { ...c, ...next } : c))
        : [next, ...prev]));
      setSelectedConv((prev) => (prev && prev.id === conv.id ? { ...prev, ...conv, unread_count: 0 } : prev));
      setupSoon();
      const list = listRef.current;
      const listed = list.rows?.some((r) => r.id === conv.id) ?? false;
      const missing = !listed && (list.all || conv.telegram_account_id === list.account);
      const moved = !!before && (
        before.status !== conv.status || before.assigned_chatter_id !== conv.assigned_chatter_id
        || !!before.archived !== !!conv.archived || (before.category_id ?? null) !== (conv.category_id ?? null));
      const readElsewhere = !open && !!before && conv.unread_count < before.unread_count;
      // A saved filter or a chosen sort: only the server knows the right rows and order
      const serverOrder = list.view.startsWith("f:") || (!!list.sort && list.sort !== "newest");
      if (missing || moved || readElsewhere || (listed && serverOrder)) reloadSoon();
    });

    const unsubUpdate = starflowWS.on("message_updated", (data: Record<string, unknown>) => {
      const msg = data.message as Message;
      const convId = data.conversation_id as number;
      changeThread(convId, (prev) => prev.map((m) => m.id === msg.id ? { ...m, ...msg } : m));
      if (selectedConvIdRef.current === convId) trackPinned(msg);
    });

    const unsubAccount = starflowWS.on("account_status", () => loadAccounts());

    // Telegram told the account that a fan came online or went away. We only listen.
    const unsubPresence = starflowWS.on("presence", (data) => {
      setRows((prev) => prev && prev.map((r) => (
        r.telegram_account_id === data.account_id && r.peer_id === data.peer_id
          ? { ...r, presence: (data.presence as "online" | null) ?? null } : r)));
    });
    const unsubFanTyping = starflowWS.on("fan_typing", (data) => {
      setFanTyping({ account: data.account_id as number, peer: data.peer_id as number, at: Date.now() });
    });
    const unsubTeammate = starflowWS.on("teammate_typing", (data) => {
      const me = meRef.current;
      if (me && data.role === me.role && data.id === me.id) return;
      setTeammate({ conv: data.conversation_id as number, name: String(data.name || "A teammate"), at: Date.now() });
    });
    const unsubNote = starflowWS.on("thread_note", (data) => {
      const me = meRef.current;
      const note = data.note as { kind: string; author_name: string; author_role: string; author_id: number; mentions: { role: string; id: number }[] };
      if (!me || (note.author_role === me.role && note.author_id === me.id)) return;
      if (!note.mentions.some((m) => m.role === me.role && m.id === me.id)) return;
      setMention({
        conv: data.conversation_id as number,
        text: note.kind === "handoff"
          ? `${note.author_name} handed you the chat with ${data.peer_name || "a fan"}`
          : `${note.author_name} mentioned you in a note on ${data.peer_name || "a fan"}`,
      });
      if (notifyRef.current) chime();
    });

    // Catch up on whatever arrived while the connection was down
    const unsubReconnect = starflowWS.on("reconnected", () => {
      loadConversations();
      loadAccounts();
      // Kept copies of other chats may have missed messages: drop them, they load fresh when opened
      threadsRef.current.forEach((_, id) => { if (id !== selectedConvIdRef.current) threadsRef.current.delete(id); });
      if (selectedConvIdRef.current) loadThread(selectedConvIdRef.current, true);
    });

    return () => {
      unsubAccount();
      unsubPresence();
      unsubFanTyping();
      unsubTeammate();
      unsubNote();
      unsubReconnect();
      unsubMsg();
      unsubConv();
      unsubUpdate();
      [reloadTimerRef, setupTimerRef, helpTimerRef].forEach((t) => { if (t.current) { clearTimeout(t.current); t.current = null; } });
      starflowWS.disconnect();
    };
  }, [auth, loadConversations, loadAccounts, loadThread, trackPinned, changeThread, reloadSoon, setupSoon, helpSoon]);

  const myChatterId = auth?.role === "chatter" ? auth.user_id : null;
  const me = useMemo(() => (auth ? { role: auth.role, id: auth.user_id } : null), [auth]);
  useEffect(() => { meRef.current = me; }, [me]);

  // "Typing" and "someone else is here" go away a few seconds after the last signal
  useEffect(() => {
    if (!fanTyping && !teammate) return;
    const timer = setTimeout(() => {
      setFanTyping((t) => (t && Date.now() - t.at >= 6000 ? null : t));
      setTeammate((t) => (t && Date.now() - t.at >= 7000 ? null : t));
    }, 7100);
    return () => clearTimeout(timer);
  }, [fanTyping, teammate]);

  const tellTyping = () => {
    const id = selectedConvIdRef.current;
    if (!id || Date.now() - typedAtRef.current < 3000) return;
    typedAtRef.current = Date.now();
    starflowWS.send({ type: "typing", conversation_id: id });
  };

  useEffect(() => {
    if (!listNote) return;
    const timer = setTimeout(() => setListNote(""), 6000);
    return () => clearTimeout(timer);
  }, [listNote]);

  // A swipe shows at once, and goes back with a short message if the server says no
  const handleSwipe = (conv: Conversation, action: "archive" | "unread") => {
    const unread = !(conv.unread_count > 0);
    const change = action === "archive" ? { archived: !conv.archived } : { unread };
    const at = (rows ?? []).findIndex((r) => r.id === conv.id);
    const was = at < 0 ? null : (rows ?? [])[at];
    setListNote("");
    if (action === "archive") {
      setRows((prev) => prev && prev.filter((r) => r.id !== conv.id));
      setRowsTotal((n) => (n === null ? n : Math.max(0, n - 1)));
    } else {
      setRows((prev) => prev && prev.map((r) => (r.id === conv.id ? { ...r, unread_count: unread ? Math.max(1, r.unread_count) : 0 } : r)));
    }
    inboxApi.organize([conv.id], change).then(loadConversations).catch((err) => {
      if (was) {
        setRows((prev) => {
          if (!prev) return prev;
          const rest = prev.filter((r) => r.id !== conv.id);
          return [...rest.slice(0, at), was, ...rest.slice(at)];
        });
        if (action === "archive") setRowsTotal((n) => (n === null ? n : n + 1));
      }
      setListNote(`${errorMessage(err, "That did not work").replace(/[.\s]+$/, "")}. The chat is back as it was.`);
    });
  };

  // A saved filter or a chosen sort keeps the server's order
  const liveOrder = (sort === "" || sort === "newest") && !view.startsWith("f:");
  // Server rows, kept fresh with what the live connection already brought in
  const filteredConversations = useMemo(() => {
    const live = new Map(conversations.map((c) => [c.id, c]));
    // Unread is per person and comes with the row; the open chat is being read
    const merged = (rows ?? []).map((row) => ({
      ...row, ...live.get(row.id), unread_count: row.id === selectedConv?.id ? 0 : row.unread_count,
    }));
    // In the usual order a chat moves up the moment its message arrives
    return liveOrder ? merged.sort(byNewest) : merged;
  }, [rows, conversations, selectedConv?.id, liveOrder]);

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

  const closeNow = () => {
    setSelectedConv(null);
    setMessages([]);
    selectedConvIdRef.current = null;
    setThreadError("");
    setThreadLoading(false);
    setReplyTo(null);
    setProfileOpen(false);
    setActionError("");
  };

  // Phones: opening a chat adds one step to the browser's history, so the back gesture
  // closes the chat instead of leaving the inbox
  const chatStepRef = useRef(false);
  const closeNowRef = useRef(closeNow);
  closeNowRef.current = closeNow;
  useEffect(() => {
    const onPop = () => {
      if (!chatStepRef.current) return;
      chatStepRef.current = false;
      closeNowRef.current();
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const closeConversation = () => {
    closeNow();
    if (chatStepRef.current) {
      chatStepRef.current = false;
      window.history.back();
    }
  };

  const handleSelectAll = () => {
    rememberScope("all");
    setAllAccounts(true);
    setPicked(null);
  };

  // Which account each row belongs to, shown on the rows of the All accounts view
  const accountNames = useMemo(() => new Map(accounts.map((a) => [a.id, a.display_name || a.phone])), [accounts]);

  const handleSelectAccount = (accountId: number) => {
    rememberScope(accountId);
    setAllAccounts(false);
    setSelectedAccountId(accountId);
    setPicked(null);
    if (selectedConv && selectedConv.telegram_account_id !== accountId) closeConversation();
  };

  const handleSelectConversation = (conv: Conversation) => {
    if (selectedConvIdRef.current === conv.id) return;
    setSelectedConv(conv);
    selectedConvIdRef.current = conv.id;
    setSelectedAccountId(conv.telegram_account_id);
    if (!chatStepRef.current && window.matchMedia("(max-width: 639px)").matches) {
      window.history.pushState({ ...window.history.state, sfChat: true }, "");
      chatStepRef.current = true;
    }
    setLoadingOlder(false);
    setReplyTo(null);
    setActionError("");
    // A person opened this chat, so its badge clears. The server does it with the
    // messages call, once. Telegram is not told.
    const wasUnread = conv.unread_count > 0 || !!conv.snooze_due;
    const threads = threadsRef.current;
    const kept = threads.get(conv.id);
    if (kept?.loaded) {
      // Opened a moment ago: show the kept copy at once, then bring it up to date quietly
      threads.delete(conv.id);
      threads.set(conv.id, kept);
      setMessages(kept.messages);
      setHasOlder(kept.hasOlder);
      setPinnedTip(kept.pinnedTip);
      setThreadError("");
      setThreadLoading(false);
      loadThread(conv.id, true, wasUnread);
    } else {
      threads.delete(conv.id);
      loadThread(conv.id, false, wasUnread);
    }
    // Only the most recent chats are kept
    threads.forEach((_, id) => { if (threads.size > KEPT_THREADS && id !== conv.id) threads.delete(id); });
    setTeammate(null);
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

  // Close, Reopen, Take and Release show at once, and go back with a short message if the server says no
  const actionBusyRef = useRef(false);
  const changeNow = async (
    change: { status?: string; assigned_chatter_id?: number | null },
    action: () => Promise<{ conversation?: Conversation } | undefined>,
    fallback: string,
  ) => {
    const conv = selectedConv;
    if (!conv || actionBusyRef.current) return;
    const undo = { status: conv.status, assigned_chatter_id: conv.assigned_chatter_id };
    const put = (fields: { status?: string; assigned_chatter_id?: number | null }) => {
      setSelectedConv((prev) => (prev && prev.id === conv.id ? { ...prev, ...fields } : prev));
      setConversations((prev) => prev.map((c) => (c.id === conv.id ? { ...c, ...fields } : c)));
    };
    actionBusyRef.current = true;
    setActionError("");
    put(change);
    try {
      const res = await action();
      if (res?.conversation) {
        applyConversation(res.conversation);
        // The chat may belong in another view now
        setListTick((t) => t + 1);
      } else loadConversations();
    } catch (err) {
      put(undo);
      setActionError(`${errorMessage(err, fallback).replace(/[.\s]+$/, "")}. Nothing was changed.`);
    } finally {
      actionBusyRef.current = false;
    }
  };

  const handleAssign = (chatterId: number | null) => {
    if (!selectedConv) return;
    const id = selectedConv.id;
    changeNow({ assigned_chatter_id: chatterId }, () => conversationsApi.assign(id, chatterId), "Could not change who has this chat");
  };

  const handleStatus = (status: "open" | "closed") => {
    if (!selectedConv) return;
    const id = selectedConv.id;
    changeNow({ status }, () => conversationsApi.update(id, { status }), "Could not change the status");
  };

  const handleLoadOlder = async () => {
    const convId = selectedConvIdRef.current;
    if (!convId || messages.length === 0) return;
    setLoadingOlder(true);
    try {
      const older: Message[] = await conversationsApi.getMessages(convId, messages[0].id, PAGE_SIZE);
      const kept = threadsRef.current.get(convId);
      if (kept) kept.hasOlder = older.length === PAGE_SIZE;
      changeThread(convId, (prev) => mergeMessages(prev, older));
      if (selectedConvIdRef.current !== convId) return;
      if (!kept) setMessages((prev) => mergeMessages(prev, older));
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
    changeThread(msg.conversation_id, (prev) => mergeMessages(prev, [msg]));
    if (selectedConvIdRef.current !== msg.conversation_id) return;
    trackPinned(msg);
    helpSoon();
    // The message came from a script: note it for the numbers and move the fan's sequence on
    const from = scriptLoadedRef.current;
    if (from && from.conv === msg.conversation_id) {
      setScriptLoaded(null);
      // The words went out inside locked media, a tip request or with a photo: do not leave them in the box
      if (from.attach) setInject({ text: "", n: Date.now() });
      scriptsApi.recordSend({ conversation_id: msg.conversation_id, script_id: from.script_id, step_id: from.step_id, variant_id: from.variant_id, run_id: from.run, message_id: msg.id })
        .then((r) => { if (from.run) setScriptRun(r.run); })
        .catch(() => {});
    }
  };

  // A tip request was pinned or unpinned in the thread or in the bar above it
  const handleMessageChanged = (msg: Message) => {
    changeThread(msg.conversation_id, (prev) => prev.map((m) => (m.id === msg.id ? { ...m, ...msg } : m)));
    if (selectedConvIdRef.current !== msg.conversation_id) return;
    trackPinned(msg);
  };

  // Scripts offered in this chat: the agency-wide ones and this creator's own
  const savedReplies = useMemo<SavedReply[]>(() => (scriptLib?.scripts ?? [])
    .filter((s) => !s.archived && (s.account_id === null || s.account_id === selectedConv?.telegram_account_id))
    .map((s) => ({
      id: s.id, shortcut: s.shortcut, folder: s.folder || (s.kind === "sequence" ? "Sequences" : s.kind === "faq" ? "FAQ" : "Messages"),
      text: s.kind === "sequence" ? `Sequence, ${s.steps.length} steps. Starts with: ${s.steps[0]?.variants[0]?.text ?? ""}` : s.kind === "faq" ? `${s.question} ${s.steps[0]?.variants[0]?.text ?? ""}` : s.steps[0]?.variants[0]?.text ?? "",
    }))
    .sort((a, b) => a.folder.localeCompare(b.folder)), [scriptLib, selectedConv?.telegram_account_id]);

  // Fill a script in for this fan and put it in the message box. Sends nothing.
  const loadScript = async (scriptId: number, stepId: number | null, runId: number | null) => {
    if (!selectedConv) return;
    try {
      const r = await scriptsApi.render(selectedConv.id, scriptId, stepId);
      setScriptLoaded({ ...r, conv: selectedConv.id, run: runId });
      setInject({ text: r.text, n: Date.now() });
    } catch { /* the script was removed meanwhile */ }
  };

  const previewScript = async (reply: SavedReply) => {
    if (!selectedConv) return;
    try {
      const r = await scriptsApi.render(selectedConv.id, reply.id, null);
      setPreview({ reply, r, conv: selectedConv.id, sequence: scriptLib?.scripts.find((s) => s.id === reply.id)?.kind === "sequence" });
    } catch { /* the script was removed meanwhile */ }
  };
  const applyPreview = () => {
    if (!preview || !selectedConv || preview.conv !== selectedConv.id) { setPreview(null); return; }
    if (preview.sequence) pickScript(preview.reply);
    else { setScriptLoaded({ ...preview.r, conv: preview.conv, run: null }); setInject({ text: preview.r.text, n: Date.now() }); }
    setPreview(null);
  };

  const pickScript = async (reply: SavedReply) => {
    if (!selectedConv) return;
    const script = scriptLib?.scripts.find((s) => s.id === reply.id);
    if (script?.kind !== "sequence") { loadScript(reply.id, null, null); return; }
    try {
      const { run } = await scriptsApi.start(selectedConv.id, reply.id);
      setScriptRun(run);
      if (run?.next) loadScript(run.script_id, run.next.step_id, run.id);
    } catch { /* nothing to start */ }
  };

  // The fan's place in a sequence and a suggested FAQ answer: asked for the moment a chat
  // opens, and again once the chat has been quiet for a moment after new messages
  const selectedId = selectedConv?.id;
  // Another chat's bar never shows in this one while its own is on the way
  useEffect(() => { setScriptRun(null); setFaqHint(null); }, [selectedId]);
  useEffect(() => {
    if (!selectedId) return;
    let live = true;
    scriptsApi.run(selectedId).then((r) => { if (live) setScriptRun(r.run); }).catch(() => {});
    scriptsApi.faqMatch(selectedId).then((r) => { if (live) setFaqHint(r.match); }).catch(() => {});
    return () => { live = false; };
  }, [selectedId, helpTick]);

  const handleSend = async (text: string) => {
    if (!selectedConv) return;
    addSentMessage(await messagesApi.send(selectedConv.id, text, replyTo?.id));
    setReplyTo(null);
  };

  // The free photo or video a script goes with, sent with the words in the box on one tap
  const sendScriptMedia = async () => {
    const from = scriptLoadedRef.current;
    if (!selectedConv || !from?.attach?.vault_item_id || from.conv !== selectedConv.id || mediaBusy) return;
    setMediaBusy(true);
    try {
      addSentMessage(await messagesApi.sendVaultMedia(selectedConv.id, from.attach.vault_item_id, draftRef.current.trim()));
      setReplyTo(null);
    } catch (err) {
      setThreadError(errorMessage(err, "Could not send the photo or video"));
    } finally { setMediaBusy(false); }
  };

  const openFaqSave = (msg: Message) => {
    const at = messages.findIndex((m) => m.id === msg.id);
    const asked = [...messages.slice(0, at < 0 ? 0 : at)].reverse().find((m) => !m.is_outgoing && m.text);
    setFaqSave({ msg, question: asked?.text.slice(0, 300) ?? "", busy: false, error: "", done: false });
  };
  const saveFaq = async () => {
    if (!faqSave || !faqSave.question.trim()) return;
    setFaqSave({ ...faqSave, busy: true, error: "" });
    try {
      await scriptsApi.faqFromMessage(faqSave.msg.id, faqSave.question.trim());
      setFaqSave((f) => f && { ...f, busy: false, done: true });
      scriptsApi.library().then(setScriptLib).catch(() => {});
    } catch (err) {
      setFaqSave((f) => f && { ...f, busy: false, error: errorMessage(err, "Could not save the answer") });
    }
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
  const openRow = selectedConv ? filteredConversations.find((c) => c.id === selectedConv.id) : undefined;
  const openOnline = openRow?.presence === "online";
  const openTyping = !!selectedConv && !!fanTyping && fanTyping.account === selectedConv.telegram_account_id && fanTyping.peer === selectedConv.peer_id;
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
                selectedAccountId={scopeAccount}
                onSelect={handleSelectAccount}
                all={allAccounts}
                onSelectAll={accounts.length > 1 ? handleSelectAll : undefined}
                conversationCounts={conversationCounts}
                unreadBy={unreadBy}
                canManage={canManage}
                failed={!!listError}
              />
            </div>
            {mention && (
              <div className="m-3 flex items-center gap-2 rounded-lg border border-info/40 bg-info/15 px-3 py-2 text-sm text-info">
                <span className="min-w-0 flex-1">{mention.text}</span>
                <Button variant="outline" size="sm" onClick={() => {
                  const conv = conversations.find((c) => c.id === mention.conv);
                  setMention(null);
                  if (conv) { handleSelectConversation(conv); setProfileTab("team"); setProfileOpen(true); }
                }}>Open</Button>
                <Button variant="ghost" size="icon" aria-label="Dismiss" onClick={() => setMention(null)}><X /></Button>
              </div>
            )}
            {listError && (
              <Notice className="m-3" onRetry={() => { setListError(""); loadConversations(); loadAccounts(); }}>
                {listError}
              </Notice>
            )}
            {listNote && <Notice className="m-3">{listNote}</Notice>}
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
                    title="Search fans and messages (Ctrl or Cmd + K)"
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
                dimmed={rows !== null && rowsKey !== listKey}
                selectedId={selectedConv?.id ?? null}
                onSelect={handleSelectConversation}
                accountNames={allAccounts ? accountNames : undefined}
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
                onSwipe={handleSwipe}
                emptyTitle={listError ? "Could not load your chats" : view === "open" ? "No conversations yet" : "Nothing here"}
                emptyText={listError ? "Your chats are safe. Check your connection, then press Try again above." : view === "open" ? (allAccounts ? "Chats show up here as soon as a fan writes to one of your accounts." : "Chats show up here as soon as a fan writes to this account.") : "No chats match this view right now."}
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
                    <span className="relative shrink-0">
                      <Avatar name={selectedConv.peer_name} />
                      {openOnline && <span role="img" aria-label="Online now" title="Online on Telegram right now" className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-success ring-2 ring-sidebar" />}
                    </span>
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
                          <span className="truncate">
                            {openTyping ? <span className="text-info">typing...</span> : openOnline ? <span className="text-success">online</span> : null}
                            {(openTyping || openOnline) && " · "}via {selectedAccount.display_name || selectedAccount.phone}
                          </span>
                          <ConnectionStatus compact className="ml-1 shrink-0 sm:hidden" />
                        </div>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center max-md:hidden">{assignControl}</div>
                    {selectedConv.status === "closed" ? (
                      <Button variant="ghost" size="icon" onClick={() => handleStatus("open")} aria-label="Reopen this chat" title="Reopen this chat"><RotateCcw /></Button>
                    ) : (
                      <Button variant="ghost" size="icon" onClick={() => handleStatus("closed")} aria-label="Mark this chat closed" title="Mark this chat closed"><CheckCircle2 /></Button>
                    )}
                    <Button variant="ghost" size="icon" onClick={() => { setProfileTab("team"); setProfileOpen(true); }} aria-label="Team notes and handover" title="Team notes: private notes, mentions and handing this chat to a teammate"><NotebookPen /></Button>
                    <Button variant="ghost" size="icon" onClick={() => { setProfileTab("fan"); setProfileOpen(true); }} aria-label="Fan profile" title="Fan profile"><UserRound /></Button>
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
                  onSaveFaq={scriptLib?.can_edit ? openFaqSave : undefined}
                  onMessageChanged={handleMessageChanged}
                />

                {teammate && teammate.conv === selectedConv.id && (
                  <div role="status" className="flex shrink-0 items-center gap-2 border-t border-primary/40 bg-primary/15 px-4 py-1.5 text-sm text-brand">
                    <UsersRound className="h-4 w-4 shrink-0" />
                    <span>{teammate.name} is typing in this chat too. Check with them before you send, so the fan does not get two answers.</span>
                  </div>
                )}

                <ScriptBar
                  run={scriptRun}
                  loaded={scriptLoaded && scriptLoaded.conv === selectedConv.id ? scriptLoaded : null}
                  faq={faqHint && faqHint.message_id !== faqDismissed ? faqHint : null}
                  persona={scriptLib?.personas.find((p) => p.account_id === selectedConv.telegram_account_id) ?? null}
                  onLoadNext={() => scriptRun?.next && loadScript(scriptRun.script_id, scriptRun.next.step_id, scriptRun.id)}
                  onAction={(action, branch) => scriptRun && scriptsApi.runAction(scriptRun.id, action, branch).then((r) => setScriptRun(r.run)).catch(() => {})}
                  onUseFaq={() => { if (faqHint) { loadScript(faqHint.script_id, faqHint.step_id, null); setFaqDismissed(faqHint.message_id); } }}
                  onDismissFaq={() => faqHint && setFaqDismissed(faqHint.message_id)}
                  onLocked={openLocked}
                  onTip={openTip}
                  onMedia={sendScriptMedia}
                  mediaBusy={mediaBusy}
                />

                <ReplyBox
                  key={`reply-${selectedConv.id}`}
                  onTyping={tellTyping}
                  onSend={handleSend}
                  onSendMedia={handleSendMedia}
                  onSendLocked={openLocked}
                  onRequestTip={openTip}
                  onPreviewReply={previewScript}
                  fanName={selectedConv.nickname || selectedConv.peer_name}
                  savedReplies={savedReplies}
                  onManageReplies={() => router.push("/scripts")}
                  onPickReply={pickScript}
                  inject={inject}
                  draftRef={draftRef}
                  initialText={draftsRef.current.get(selectedConv.id) ?? ""}
                  onDraft={(text) => keepDraft(selectedConv.id, text)}
                  onEmptied={() => setScriptLoaded(null)}
                  replyingTo={replyTo ? messageSummary(replyTo) : null}
                  onCancelReply={() => setReplyTo(null)}
                />

                <FanProfile
                  key={`profile-${selectedConv.id}`}
                  conversation={selectedConv}
                  open={profileOpen}
                  onOpenChange={setProfileOpen}
                  onSaved={applyConversation}
                  tab={profileTab}
                  onTab={setProfileTab}
                  me={me ?? { role: "chatter", id: 0 }}
                  canManage={canManage}
                  onHanded={loadConversations}
                />


                <SendLockedModal
                  key={lockedModalOpen ? "open" : "closed"}
                  open={lockedModalOpen}
                  onOpenChange={setLockedModalOpen}
                  conversationId={selectedConv.id}
                  conversationAccountId={selectedConv.telegram_account_id}
                  onSent={addSentMessage}
                  preset={scriptLoaded && scriptLoaded.conv === selectedConv.id && scriptLoaded.attach?.type === "locked"
                    ? { vaultItemId: scriptLoaded.attach.vault_item_id, stars: scriptLoaded.attach.stars, caption: presetWords || scriptLoaded.text } : null}
                />

                <TipRequestModal
                  key={tipModalOpen ? "tip-open" : "tip-closed"}
                  open={tipModalOpen}
                  onOpenChange={setTipModalOpen}
                  conversationId={selectedConv.id}
                  fanName={selectedConv.nickname || selectedConv.peer_name}
                  onSent={addSentMessage}
                  preset={scriptLoaded && scriptLoaded.conv === selectedConv.id && scriptLoaded.attach?.type === "tip"
                    ? { stars: scriptLoaded.attach.stars, note: presetWords || scriptLoaded.text, template: scriptLoaded.attach.template } : null}
                />

                {preview && (
                  <Dialog open onOpenChange={() => setPreview(null)}>
                    <DialogContent>
                      <DialogHeader><DialogTitle>Preview for {selectedConv.nickname || selectedConv.peer_name}</DialogTitle></DialogHeader>
                      <div className="space-y-3">
                        {preview.r.warnings.map((w) => <Notice key={w.kind}>{w.text}. Check before you send.</Notice>)}
                        <p className="max-h-60 overflow-y-auto whitespace-pre-wrap break-words rounded-lg border bg-muted/40 p-3">{preview.r.text}</p>
                        {preview.r.attach && (
                          <p className="text-sm text-muted-foreground">
                            Goes with {preview.r.attach.type === "locked" ? "locked media" : preview.r.attach.type === "tip" ? "a tip request" : "a free photo or video"}
                            {preview.r.attach.name ? ` (${preview.r.attach.name})` : ""}
                            {preview.r.attach.type === "media" ? "" : preview.r.attach.ask ? ", you set the amount" : ` for ${preview.r.attach.stars} Stars`}.
                          </p>
                        )}
                        {preview.sequence && <p className="text-sm text-muted-foreground">This is the first step of a sequence. Starflow lines up each next step and you send every one yourself.</p>}
                        <p className="text-xs text-muted-foreground">Nothing has been sent. Where a script has several wordings, the pick can differ each time.</p>
                        <div className="flex gap-2">
                          <Button variant="outline" size="lg" className="flex-1" onClick={() => setPreview(null)}>Close</Button>
                          <Button size="lg" className="flex-1" onClick={applyPreview}>{preview.sequence ? "Start the sequence" : "Put in message box"}</Button>
                        </div>
                      </div>
                    </DialogContent>
                  </Dialog>
                )}

                {faqSave && (
                  <Dialog open onOpenChange={() => setFaqSave(null)}>
                    <DialogContent>
                      <DialogHeader><DialogTitle>Save as FAQ answer</DialogTitle></DialogHeader>
                      {faqSave.done ? (
                        <div className="space-y-3">
                          <p className="text-success">Saved. Starflow will suggest this answer when a fan asks something like it. It never sends by itself.</p>
                          <Button size="lg" className="w-full" onClick={() => setFaqSave(null)}>Done</Button>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {faqSave.error && <Notice>{faqSave.error}</Notice>}
                          <div className="space-y-1.5">
                            <label htmlFor="faq-question" className="font-medium">What did the fan ask?</label>
                            <Input id="faq-question" value={faqSave.question} maxLength={300} placeholder="Do you do customs?"
                              onChange={(e) => setFaqSave({ ...faqSave, question: e.target.value })} />
                          </div>
                          <div className="space-y-1.5">
                            <p className="font-medium">The answer</p>
                            <p className="max-h-40 overflow-y-auto whitespace-pre-wrap break-words rounded-lg border bg-muted/40 p-2 text-sm">{faqSave.msg.text}</p>
                            <p className="text-xs text-muted-foreground">You can edit it later in Scripts, under FAQ answers.</p>
                          </div>
                          <Button size="lg" className="w-full" disabled={faqSave.busy || !faqSave.question.trim()} onClick={saveFaq}>{faqSave.busy ? "Saving..." : "Save answer"}</Button>
                        </div>
                      )}
                    </DialogContent>
                  </Dialog>
                )}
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
