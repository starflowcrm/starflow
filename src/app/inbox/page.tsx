"use client";

import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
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
import { MessageThread, type Message } from "@/components/MessageThread";
import { ReplyBox } from "@/components/ReplyBox";
import { SendLockedModal } from "@/components/SendLockedModal";
import {
  getAuthData,
  conversationsApi,
  messagesApi,
  accountsApi,
  errorMessage,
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

export default function InboxPage() {
  const router = useRouter();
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
  const [lockedModalOpen, setLockedModalOpen] = useState(false);
  // The WS handler is registered once; a ref avoids it closing over a stale
  // selected conversation.
  const selectedConvIdRef = useRef<number | null>(null);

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

  const closeConversation = () => {
    setSelectedConv(null);
    setMessages([]);
    selectedConvIdRef.current = null;
    setThreadError("");
    setThreadLoading(false);
  };

  const handleSelectAccount = (accountId: number) => {
    setSelectedAccountId(accountId);
    if (selectedConv && selectedConv.telegram_account_id !== accountId) closeConversation();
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

  const canManage = auth?.role === "agency";
  const showConnect = canManage && !loading && !listError && accounts.length === 0 && conversations.length === 0;

  return (
    <AppShell title="Inbox" live fill immersive={!!selectedConv}>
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
            className={cn("flex w-full flex-col bg-card md:w-80 md:shrink-0 md:border-r lg:w-[22rem]", selectedConv && "max-md:hidden")}
          >
            <div className="shrink-0 border-b">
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
            <ConversationList
              conversations={filteredConversations}
              selectedId={selectedConv?.id ?? null}
              onSelect={handleSelectConversation}
            />
          </section>

          <section aria-label="Chat" className={cn("flex min-w-0 flex-1 flex-col", !selectedConv && "max-md:hidden")}>
            {selectedConv ? (
              <>
                <header className="shrink-0 border-b bg-sidebar pt-safe">
                  <div className="flex h-16 items-center gap-3 px-2 md:px-6">
                    <Button variant="ghost" size="icon" className="-mr-2 md:hidden" onClick={closeConversation} aria-label="Back to conversations">
                      <ChevronLeft className="!h-5 !w-5" />
                    </Button>
                    <Avatar name={selectedConv.peer_name} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-2">
                        <h2 className="truncate font-sans text-base font-semibold">{selectedConv.peer_name}</h2>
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
                  </div>
                </header>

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

                <ReplyBox key={`reply-${selectedConv.id}`} onSend={handleSend} onSendLocked={() => setLockedModalOpen(true)} />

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
              <div className="flex flex-1 items-center justify-center overflow-y-auto">
                <EmptyState art="empty-inbox" title="Pick a conversation">
                  Choose a chat on the left to read it and reply.
                </EmptyState>
              </div>
            )}
          </section>
        </div>
      )}
    </AppShell>
  );
}
