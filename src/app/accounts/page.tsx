"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, LayoutGrid, Loader2, Pencil, Plus, RefreshCw, Unplug } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { AppShell } from "@/components/shell/AppShell";
import { Avatar } from "@/components/ui/avatar";
import { EmptyState, ListSkeleton, Notice } from "@/components/ui/states";
import { PasswordInput } from "@/components/ui/password-input";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { getAuthData, accountsApi, errorMessage } from "@/lib/api";
import { starflowWS } from "@/lib/ws";
import { cn } from "@/lib/utils";

interface Account {
  id: number;
  phone: string;
  display_name: string | null;
  username: string | null;
  is_active: boolean;
  created_at: string | null;
  proxy_host: string | null;
  proxy_port: number | null;
  proxy_username: string | null;
  session_status?: string | null;
}

const STATUS_LABELS: Record<string, string> = {
  connected: "Connected",
  connecting: "Connecting",
  expired: "Login expired",
  banned: "Banned by Telegram",
};

const firstTab = (): "qr" | "phone" =>
  typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches ? "phone" : "qr";

export default function AccountsPage() {
  const router = useRouter();
  const [auth, setAuth] = useState<ReturnType<typeof getAuthData>>(null);
  // Opens with what this page showed last time, then refreshes behind it
  const [accounts, setAccounts] = useState<Account[]>(() => accountsApi.list.last() ?? []);
  const [loading, setLoading] = useState(() => accountsApi.list.last() === undefined);
  const [dialogOpen, setDialogOpen] = useState(false);

  const [activeTab, setActiveTab] = useState<"qr" | "phone">("qr");
  // On a phone the Telegram app is on this same device, so a QR code cannot be scanned: offer the phone number first
  useEffect(() => { setActiveTab(firstTab()); }, []);

  const [qrUrl, setQrUrl] = useState("");
  const [qrAuthToken, setQrAuthToken] = useState("");
  const [qrStatus, setQrStatus] = useState<"idle" | "loading" | "pending" | "success" | "expired" | "needs_password">("idle");
  const [twoFaPassword, setTwoFaPassword] = useState("");
  const [twoFaSubmitting, setTwoFaSubmitting] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [syncingId, setSyncingId] = useState<number | null>(null);
  const [syncResults, setSyncResults] = useState<Record<number, { ok: boolean; text: string }>>({});
  const [accountErrors, setAccountErrors] = useState<Record<number, string>>({});
  const [loadError, setLoadError] = useState("");
  const [removing, setRemoving] = useState<Account | null>(null);
  const qrRefreshTimer = useRef<NodeJS.Timeout | null>(null);
  const qrPollTimer = useRef<NodeJS.Timeout | null>(null);

  const [step, setStep] = useState<"phone" | "code" | "password">("phone");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [authToken, setAuthToken] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const authData = getAuthData();
    if (!authData?.token) { router.replace("/login"); return; }
    if (authData.role !== "agency") { router.replace("/inbox"); return; }
    setAuth(authData);
  }, [router]);

  useEffect(() => {
    if (!auth) return;
    loadAccounts();
  }, [auth]);

  useEffect(() => {
    if (!auth?.token) return;
    starflowWS.connect(auth.token);
    const unsub = starflowWS.on("qr_auth_success", (raw) => {
      const data = raw as unknown as { auth_token: string; account: Account };
      if (data.auth_token === qrAuthToken) {
        setQrStatus("success");
        setAccounts((prev) => upsertAccount(prev, data.account));
        clearQrTimers();
        setTimeout(() => { setDialogOpen(false); resetDialog(); }, 1000);
      }
    });
    return unsub;
  }, [auth, qrAuthToken]);

  useEffect(() => {
    return starflowWS.on("account_status", (data) => {
      setAccounts((prev) =>
        prev.map((a) => (a.id === data.account_id ? { ...a, session_status: data.status as string } : a))
      );
    });
  }, []);

  useEffect(() => () => clearQrTimers(), []);

  const upsertAccount = (list: Account[], account: Account) =>
    list.some((a) => a.id === account.id)
      ? list.map((a) => (a.id === account.id ? { ...a, ...account } : a))
      : [...list, account];

  const loadAccounts = async () => {
    try {
      const data = await accountsApi.list();
      setAccounts(data);
      setLoadError("");
    } catch (err) {
      setLoadError(errorMessage(err, "Could not load accounts"));
    } finally { setLoading(false); }
  };

  const startQrAuth = useCallback(async () => {
    setQrStatus("loading");
    setError("");
    clearQrTimers();
    try {
      const result = await accountsApi.startQrAuth();
      setQrUrl(result.qr_url);
      setQrAuthToken(result.auth_token);
      setQrStatus("pending");

      const pollId = setInterval(async () => {
        try {
          const status = await accountsApi.qrStatus(result.auth_token);
          if (status.status === "success" && status.account) {
            setQrStatus("success");
            setAccounts((prev) => upsertAccount(prev, status.account));
            clearQrTimers();
            setTimeout(() => { setDialogOpen(false); resetDialog(); }, 1000);
          } else if (status.status === "needs_password") {
            setQrStatus("needs_password");
            clearQrTimers();
          } else if (status.status === "error") {
            setError(status.error || "QR auth failed");
            setQrStatus("expired");
            clearQrTimers();
          } else if (status.status === "expired") {
            setQrStatus("expired");
            clearQrTimers();
          }
        } catch {}
      }, 2000);
      qrPollTimer.current = pollId;

      const refreshId = setTimeout(() => {
        setQrStatus("expired");
        clearInterval(pollId);
      }, 30000);
      qrRefreshTimer.current = refreshId;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start QR auth");
      setQrStatus("idle");
    }
  }, []);

  const clearQrTimers = () => {
    if (qrRefreshTimer.current) { clearTimeout(qrRefreshTimer.current); qrRefreshTimer.current = null; }
    if (qrPollTimer.current) { clearInterval(qrPollTimer.current); qrPollTimer.current = null; }
  };

  useEffect(() => {
    if (dialogOpen && activeTab === "qr" && qrStatus === "idle") { startQrAuth(); }
    if (!dialogOpen) { clearQrTimers(); }
  }, [dialogOpen, activeTab, qrStatus, startQrAuth]);

  const handleStartAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(""); setSubmitting(true);
    try {
      const result = await accountsApi.startAuth(phone);
      setAuthToken(result.auth_token);
      setStep("code");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send code");
    } finally { setSubmitting(false); }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(""); setSubmitting(true);
    try {
      const result = await accountsApi.verifyCode(authToken, phone, code);
      if (result.needs_password) {
        setStep("password");
        return;
      }
      setDialogOpen(false);
      resetDialog();
      await loadAccounts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification failed");
    } finally { setSubmitting(false); }
  };

  const handleVerifyPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(""); setSubmitting(true);
    try {
      await accountsApi.verifyPassword(authToken, twoFaPassword);
      setDialogOpen(false);
      resetDialog();
      await loadAccounts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid 2FA password");
    } finally { setSubmitting(false); }
  };

  const handleDisconnect = async (id: number) => {
    await accountsApi.delete(id);
    await loadAccounts();
  };

  const handleRename = async (id: number) => {
    const name = editName.trim();
    if (!name) return;
    setAccountErrors((prev) => ({ ...prev, [id]: "" }));
    try {
      await accountsApi.rename(id, name);
      setAccounts((prev) => prev.map((a) => (a.id === id ? { ...a, display_name: name } : a)));
      setEditingId(null);
    } catch (err) {
      setAccountErrors((prev) => ({ ...prev, [id]: errorMessage(err, "Could not rename the account") }));
    }
  };

  const handleSync = async (id: number) => {
    setSyncingId(id);
    setSyncResults((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    try {
      const result = await accountsApi.syncHistory(id);
      const text = `Synced ${result.conversations_synced} conversations, ${result.messages_synced} messages`;
      setSyncResults((prev) => ({ ...prev, [id]: { ok: true, text } }));
    } catch (err) {
      const text = errorMessage(err, "Sync failed");
      setSyncResults((prev) => ({ ...prev, [id]: { ok: false, text } }));
    } finally { setSyncingId(null); }
  };

  const statusLabel = (account: Account) => {
    if (!account.is_active) return "Disconnected";
    return STATUS_LABELS[account.session_status ?? "connected"] ?? "Not connected";
  };
  const isConnected = (account: Account) =>
    account.is_active && (account.session_status ?? "connected") === "connected";

  const resetDialog = () => {
    setActiveTab(firstTab()); setStep("phone"); setPhone(""); setCode("");
    setAuthToken(""); setError(""); setQrUrl(""); setQrAuthToken("");
    setQrStatus("idle"); setTwoFaPassword(""); setTwoFaSubmitting(false);
    clearQrTimers();
  };

  const connectButton = (
    <Button onClick={() => setDialogOpen(true)}><Plus />Connect account</Button>
  );

  return (
    <AppShell
      title="Accounts"
      description="The Telegram accounts your team answers from."
      actions={accounts.length > 0 && connectButton}
      live
    >
      <Dialog open={dialogOpen} onOpenChange={(open) => { setDialogOpen(open); if (!open) resetDialog(); }}>
        <DialogContent className="space-y-5 md:max-w-md">
          <DialogHeader>
            <DialogTitle>Connect a Telegram account</DialogTitle>
          </DialogHeader>

          <div className="flex gap-1 rounded-lg bg-muted p-1">
            {(firstTab() === "phone" ? (["phone", "qr"] as const) : (["qr", "phone"] as const)).map((tab) => (
              <button
                key={tab}
                type="button"
                aria-pressed={activeTab === tab}
                className={cn(
                  "min-h-10 flex-1 rounded-md font-medium transition-colors max-md:min-h-11",
                  activeTab === tab ? "bg-card text-foreground" : "text-muted-foreground hover:text-foreground"
                )}
                onClick={() => { setActiveTab(tab); setError(""); }}
              >
                {tab === "qr" ? "QR code" : "Phone number"}
              </button>
            ))}
          </div>

          {error && <Notice>{error}</Notice>}

          {activeTab === "qr" && (
            <div className="flex flex-col items-center gap-4">
              {(qrStatus === "loading" || qrStatus === "idle") && (
                <div role="status" aria-label="Loading QR code" className="flex h-[216px] w-[216px] items-center justify-center rounded-xl border">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              )}
              {qrStatus === "pending" && qrUrl && (
                <>
                  {/* Scanners need dark on white, in both themes */}
                  <div className="rounded-xl border bg-paper p-3">
                    <QRCodeSVG value={qrUrl} size={192} />
                  </div>
                  <ol className="list-inside list-decimal space-y-1 text-muted-foreground">
                    <li>Open Telegram on the phone with this account</li>
                    <li>Go to Settings, then Devices</li>
                    <li>Tap Link Desktop Device and scan this code</li>
                  </ol>
                </>
              )}
              {qrStatus === "success" && (
                <div role="status" className="flex h-[216px] flex-col items-center justify-center gap-3 font-medium text-success">
                  <CheckCircle2 className="h-10 w-10" />
                  Connected
                </div>
              )}
              {qrStatus === "needs_password" && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setTwoFaSubmitting(true); setError("");
                    try {
                      const result = await accountsApi.submitQrPassword(qrAuthToken, twoFaPassword);
                      if (result.status === "success" && result.account) {
                        setQrStatus("success");
                        setAccounts((prev) => upsertAccount(prev, result.account));
                        setTimeout(() => { setDialogOpen(false); resetDialog(); }, 1000);
                      } else { setError(result.error || "Invalid password"); }
                    } catch (err) { setError(err instanceof Error ? err.message : "Failed to submit password"); }
                    finally { setTwoFaSubmitting(false); }
                  }}
                  className="w-full space-y-4"
                >
                  <div className="space-y-1.5">
                    <Label htmlFor="qr-2fa">Two-step verification password</Label>
                    <PasswordInput id="qr-2fa" value={twoFaPassword} onChange={(e) => setTwoFaPassword(e.target.value)} required />
                    <p className="text-xs text-muted-foreground">
                      This account has two-step verification on. Enter its Telegram password.
                    </p>
                  </div>
                  <Button type="submit" className="w-full" disabled={twoFaSubmitting}>
                    {twoFaSubmitting ? "Verifying..." : "Submit password"}
                  </Button>
                </form>
              )}
              {qrStatus === "expired" && (
                <div className="flex h-[216px] flex-col items-center justify-center gap-4 text-muted-foreground">
                  QR code expired
                  <Button onClick={() => { setQrStatus("idle"); startQrAuth(); }}><RefreshCw />New code</Button>
                </div>
              )}
            </div>
          )}

          {activeTab === "phone" && step === "phone" && (
            <form onSubmit={handleStartAuth} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="tg-phone">Phone number with country code</Label>
                <Input id="tg-phone" type="tel" autoComplete="tel" placeholder="+1234567890" value={phone}
                  onChange={(e) => setPhone(e.target.value)} required />
              </div>
              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting ? "Sending..." : "Send code"}
              </Button>
            </form>
          )}
          {activeTab === "phone" && step === "code" && (
            <form onSubmit={handleVerifyCode} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="tg-code">Login code</Label>
                <Input id="tg-code" autoComplete="one-time-code" inputMode="numeric" placeholder="12345" value={code}
                  onChange={(e) => setCode(e.target.value)} required />
                <p className="text-xs text-muted-foreground">Telegram sent the code to your Telegram app.</p>
              </div>
              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting ? "Verifying..." : "Verify"}
              </Button>
            </form>
          )}
          {activeTab === "phone" && step === "password" && (
            <form onSubmit={handleVerifyPassword} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="tg-2fa">Two-step verification password</Label>
                <PasswordInput id="tg-2fa" value={twoFaPassword}
                  onChange={(e) => setTwoFaPassword(e.target.value)} required autoFocus />
                <p className="text-xs text-muted-foreground">
                  This account has two-step verification on. Enter its Telegram password.
                </p>
              </div>
              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting ? "Verifying..." : "Submit password"}
              </Button>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!removing}
        title={`Disconnect ${removing?.display_name || removing?.phone || "account"}?`}
        description="This logs Starflow out of the Telegram account. New messages stop arriving here, and you need to log in again to reconnect it."
        confirmLabel="Disconnect"
        onConfirm={async () => { if (removing) await handleDisconnect(removing.id); }}
        onClose={() => setRemoving(null)}
      />

      {loadError && <Notice onRetry={loadAccounts} className="mb-4">{loadError}</Notice>}

      {loading ? (
        <ListSkeleton />
      ) : accounts.length === 0 ? (
        !loadError && (
          <EmptyState art="empty-accounts" title="Connect your first account" action={connectButton}>
            Link a Telegram account with a QR code and its chats appear in your inbox.
          </EmptyState>
        )
      ) : (
        <ul className="grid gap-3 sm:max-md:grid-cols-2 sm:max-md:items-start">
          {accounts.map((account) => {
            const name = account.display_name || account.phone;
            const down = account.is_active && !isConnected(account) && account.session_status !== "connecting";
            return (
              <li key={account.id} className="rounded-xl border bg-card p-4 md:p-5">
                <div className="flex items-start gap-3">
                  <Avatar name={account.display_name} fallback={account.phone} accountId={account.id} className="h-11 w-11" />
                  <div className="min-w-0 flex-1">
                    {editingId === account.id ? (
                      <form className="flex flex-wrap items-center gap-2"
                        onSubmit={(e) => { e.preventDefault(); handleRename(account.id); }}>
                        <Input aria-label="Account name" value={editName} onChange={(e) => setEditName(e.target.value)}
                          className="h-10 w-full md:w-56" autoFocus
                          onKeyDown={(e) => { if (e.key === "Escape") setEditingId(null); }} />
                        <Button type="submit" size="sm">Save</Button>
                        <Button type="button" variant="ghost" size="sm" onClick={() => setEditingId(null)}>Cancel</Button>
                      </form>
                    ) : (
                      <h2 className="font-sans text-base font-semibold">
                        <button type="button" title="Rename"
                          className="-my-2 flex min-h-11 max-w-full items-center gap-2 rounded-md text-left hover:text-brand"
                          onClick={() => { setEditingId(account.id); setEditName(name); }}>
                          <span className="truncate">{name}</span>
                          <Pencil aria-label="Rename" className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                        </button>
                      </h2>
                    )}
                    <div className="flex flex-wrap gap-x-3 text-muted-foreground">
                      <span>{account.phone}</span>
                      {account.username && <span>@{account.username}</span>}
                    </div>
                    {account.proxy_host && (
                      <div className="break-all text-xs text-muted-foreground">
                        Proxy {account.proxy_host}:{account.proxy_port}{account.proxy_username && ` (${account.proxy_username})`}
                      </div>
                    )}
                  </div>
                  <Badge variant={isConnected(account) ? "success" : down ? "destructive" : "secondary"}>{statusLabel(account)}</Badge>
                </div>

                {down && (
                  <Notice className="mt-3">This account is not receiving messages. Use Connect account to log in to it again.</Notice>
                )}
                {accountErrors[account.id] && <Notice className="mt-3">{accountErrors[account.id]}</Notice>}
                {syncResults[account.id] && (
                  <Notice tone={syncResults[account.id].ok ? "success" : "error"} className="mt-3">{syncResults[account.id].text}</Notice>
                )}

                <div className="mt-4 flex flex-wrap gap-2 border-t pt-3">
                  <Link href={`/accounts/${account.id}`} className={buttonVariants({ variant: "secondary", size: "sm" })}>
                    <LayoutGrid />Open dashboard
                  </Link>
                  {account.is_active && (
                    <>
                      <Button variant="ghost" size="sm"
                        disabled={syncingId !== null || !isConnected(account)}
                        onClick={() => handleSync(account.id)}>
                        <RefreshCw className={cn(syncingId === account.id && "animate-spin")} />
                        {syncingId === account.id ? "Syncing..." : "Sync chat history"}
                      </Button>
                      <Button variant="danger" size="sm" className="md:ml-auto" onClick={() => setRemoving(account)}>
                        <Unplug />Disconnect
                      </Button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </AppShell>
  );
}
