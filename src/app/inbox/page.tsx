"use client";

import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useTheme } from "next-themes";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AccountSwitcher,
  ConversationList,
  type Conversation,
  type AccountInfo,
} from "@/components/ConversationList";
import { MessageThread, type Message } from "@/components/MessageThread";
import { ReplyBox } from "@/components/ReplyBox";
import { SendLockedModal } from "@/components/SendLockedModal";
import {
  getAuthData,
  clearAuth,
  conversationsApi,
  messagesApi,
  accountsApi,
  errorMessage,
} from "@/lib/api";
import { starflowWS, type WSStatus } from "@/lib/ws";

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

export default function InboxPage() {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [auth, setAuth] = useState<ReturnType<typeof getAuthData>>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConv, setSelectedConv] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [accounts, setAccounts] = useState<AccountInfo[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [threadLoading, setThreadLoading] = useState(false);
  const [threadError, setThreadError] = useState("");
  const [hasOlder, setHasOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [wsStatus, setWsStatus] = useState<WSStatus>("connecting");
  const [lockedModalOpen, setLockedModalOpen] = useState(false);
  // The WS handler is registered once; a ref avoids it closing over a stale
  // selected conversation.
  const selectedConvIdRef = useRef<number | null>(null);

  useEffect(() => setMounted(true), []);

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
      setListError("");
    } catch (err) {
      setListError(errorMessage(err, "Could not load conversations"));
    }
  }, []);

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

  useEffect(() => {
    if (!auth) return;
    Promise.all([loadConversations(), loadAccounts()]).finally(() =>
      setLoading(false)
    );
  }, [auth, loadConversations, loadAccounts]);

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
        return prev.map((m) => m.id === msg.id ? { ...m, text: msg.text } : m);
      });
    });

    const unsubStatus = starflowWS.on("status", (data) => setWsStatus(data.status as WSStatus));
    setWsStatus(starflowWS.status);

    const unsubAccount = starflowWS.on("account_status", () => loadAccounts());

    // Catch up on whatever arrived while the connection was down
    const unsubReconnect = starflowWS.on("reconnected", () => {
      loadConversations();
      loadAccounts();
      if (selectedConvIdRef.current) loadThread(selectedConvIdRef.current, true);
    });

    return () => {
      unsubStatus();
      unsubAccount();
      unsubReconnect();
      unsubMsg();
      unsubConv();
      unsubUpdate();
      starflowWS.disconnect();
    };
  }, [auth, loadConversations, loadAccounts, loadThread]);

  const filteredConversations = useMemo(() => {
    if (!selectedAccountId) return conversations;
    return conversations.filter(
      (c) => c.telegram_account_id === selectedAccountId
    );
  }, [conversations, selectedAccountId]);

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

  const handleSelectAccount = (accountId: number) => {
    setSelectedAccountId(accountId);
    if (selectedConv && selectedConv.telegram_account_id !== accountId) {
      setSelectedConv(null);
      setMessages([]);
      selectedConvIdRef.current = null;
      setThreadError("");
      setThreadLoading(false);
    }
  };

  const handleSelectConversation = (conv: Conversation) => {
    if (selectedConvIdRef.current === conv.id) return;
    setSelectedConv(conv);
    selectedConvIdRef.current = conv.id;
    setLoadingOlder(false);
    loadThread(conv.id);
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
  };

  const handleSend = async (text: string) => {
    if (!selectedConv) return;
    addSentMessage(await messagesApi.send(selectedConv.id, text));
  };

  const handleLogout = () => {
    clearAuth();
    starflowWS.disconnect();
    router.push("/login");
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-100 via-indigo-50 to-slate-100 dark:from-slate-950 dark:via-indigo-950 dark:to-slate-950">
        <div className="animate-pulse text-slate-400 dark:text-white/40">
          Loading inbox...
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-gradient-to-br from-slate-100 via-indigo-50 to-slate-100 dark:from-slate-950 dark:via-indigo-950 dark:to-slate-950">
      {/* Top bar - glass */}
      <div className="flex items-center justify-between px-4 py-2.5 bg-white/70 dark:bg-white/5 backdrop-blur-xl border-b border-slate-200/70 dark:border-white/10 shadow-sm dark:shadow-none">
        <div className="flex items-center gap-4">
          <span className="text-lg font-bold bg-gradient-to-r from-blue-500 to-indigo-500 bg-clip-text text-transparent">
            Starflow
          </span>
          <nav className="flex items-center gap-1">
            <Link href="/inbox">
              <Button variant="ghost" size="sm" className="text-slate-900 dark:text-white text-xs h-8 bg-black/5 dark:bg-white/10">
                Inbox
              </Button>
            </Link>
            {auth?.role === "agency" && (
              <>
                <Link href="/accounts">
                  <Button variant="ghost" size="sm" className="text-xs h-8 text-slate-600 dark:text-white/60 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10">
                    Accounts
                  </Button>
                </Link>
                <Link href="/chatters">
                  <Button variant="ghost" size="sm" className="text-xs h-8 text-slate-600 dark:text-white/60 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10">
                    Chatters
                  </Button>
                </Link>
                <Link href="/billing">
                  <Button variant="ghost" size="sm" className="text-xs h-8 text-slate-600 dark:text-white/60 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10">
                    Billing
                  </Button>
                </Link>
              </>
            )}
          </nav>
        </div>
        <div className="flex items-center gap-2">
          {mounted && (
            <button
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              className="p-2 rounded-lg bg-black/5 hover:bg-black/10 dark:bg-white/5 dark:hover:bg-white/10 border border-slate-200/70 dark:border-white/10 transition-all text-slate-700 dark:text-white/70 hover:text-slate-900 dark:hover:text-white"
              aria-label="Toggle theme"
            >
              {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          )}
          {wsStatus !== "online" && (
            <span role="status" className="flex items-center gap-1.5 text-xs text-[#c2622b] dark:text-[#f68c50]">
              <span className="h-2 w-2 rounded-full bg-[#f68c50]" />
              {wsStatus === "connecting" ? "Connecting..." : "Offline, reconnecting..."}
            </span>
          )}
          <span className="text-xs text-slate-500 dark:text-white/50">{auth?.name}</span>
          <span className="text-[10px] bg-blue-500/20 text-blue-600 dark:text-blue-400 px-2 py-0.5 rounded-full uppercase tracking-wider font-medium">
            {auth?.role}
          </span>
          <Button variant="ghost" size="sm" className="text-xs h-8 text-slate-600 dark:text-white/60 hover:text-slate-900 dark:hover:text-white" onClick={handleLogout}>
            Logout
          </Button>
        </div>
      </div>

      {/* Main content */}
      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar - glass */}
        <div className="w-80 bg-white/60 dark:bg-white/[0.03] backdrop-blur-2xl border-r border-slate-200/70 dark:border-white/[0.07] flex flex-col">
          {/* Account switcher */}
          <div className="border-b border-slate-200/50 dark:border-white/[0.06]">
            <div className="px-4 pt-3 pb-1.5">
              <h3 className="text-[10px] font-semibold text-slate-400 dark:text-white/40 uppercase tracking-widest">
                Accounts
              </h3>
            </div>
            <AccountSwitcher
              accounts={accounts}
              selectedAccountId={selectedAccountId}
              onSelect={handleSelectAccount}
              conversationCounts={conversationCounts}
              canManage={auth?.role === "agency"}
            />
          </div>

          {/* Conversation list */}
          <div className="flex-1 flex flex-col min-h-0">
            <div className="px-4 pt-3 pb-1.5">
              <h3 className="text-[10px] font-semibold text-slate-400 dark:text-white/40 uppercase tracking-widest">
                Conversations
                {filteredConversations.length > 0 && (
                  <span className="ml-1.5 text-slate-300 dark:text-white/30">
                    {filteredConversations.length}
                  </span>
                )}
              </h3>
            </div>
            {listError && (
              <div role="alert" className="px-4 py-2 text-xs text-red-500 dark:text-red-400">
                {listError}{" "}
                <button
                  onClick={() => { setListError(""); loadConversations(); loadAccounts(); }}
                  className="underline"
                >
                  Try again
                </button>
              </div>
            )}
            <ConversationList
              conversations={filteredConversations}
              selectedId={selectedConv?.id ?? null}
              onSelect={handleSelectConversation}
            />
          </div>
        </div>

        {/* Chat panel - glass */}
        <div className="flex-1 flex flex-col bg-white/30 dark:bg-white/[0.02]">
          {selectedConv ? (
            <>
              {/* Chat header */}
              <div className="px-5 py-3 border-b border-slate-200/50 dark:border-white/[0.06] bg-white/50 dark:bg-white/[0.03] backdrop-blur-xl flex items-center gap-4">
                <div className="w-9 h-9 rounded-full bg-slate-200 dark:bg-white/10 flex items-center justify-center text-slate-500 dark:text-white/60 text-sm font-medium flex-shrink-0">
                  {(selectedConv.peer_name || "?")
                    .split(/\s+/)
                    .map((w) => w[0])
                    .join("")
                    .toUpperCase()
                    .slice(0, 2)}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-slate-900 dark:text-white">
                      {selectedConv.peer_name}
                    </span>
                    {selectedConv.peer_username && (
                      <span className="text-xs text-slate-400 dark:text-white/40">
                        @{selectedConv.peer_username}
                      </span>
                    )}
                  </div>
                  {selectedAccount && (
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className="text-[11px] text-slate-400 dark:text-white/40">
                        via
                      </span>
                      <div
                        className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                        style={{
                          backgroundColor:
                            ["#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6",
                              "#ec4899", "#14b8a6", "#f97316", "#6366f1", "#84cc16"][
                              selectedAccount.id % 10
                            ],
                        }}
                      />
                      <span className="text-[11px] text-slate-400 dark:text-white/40">
                        {selectedAccount.display_name || selectedAccount.phone}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Messages */}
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
              />

              {/* Reply area */}
              <div className="flex items-center gap-0 bg-white/50 dark:bg-white/[0.03] backdrop-blur-xl border-t border-slate-200/50 dark:border-white/[0.06]">
                <div className="flex-1">
                  <ReplyBox key={selectedConv.id} onSend={handleSend} />
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="mr-3 text-yellow-600 dark:text-yellow-400 hover:text-yellow-500 dark:hover:text-yellow-300 hover:bg-yellow-100 dark:hover:bg-yellow-400/10 whitespace-nowrap text-xs h-8"
                  onClick={() => setLockedModalOpen(true)}
                >
                  Send Locked
                </Button>
              </div>

              <SendLockedModal
                key={lockedModalOpen ? "open" : "closed"}
                open={lockedModalOpen}
                onOpenChange={setLockedModalOpen}
                conversationId={selectedConv.id}
                conversationAccountId={selectedConv.telegram_account_id}
                onSent={addSentMessage}
              />
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-400 dark:text-white/40 gap-2">
              <div className="text-4xl opacity-20">💬</div>
              <div className="text-sm">Select a conversation to start messaging</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
