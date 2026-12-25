"use client";

import { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import { AppShell } from "@/components/shell/AppShell";
import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState, Loading, Notice } from "@/components/ui/states";
import { PasswordInput } from "@/components/ui/password-input";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { getAuthData, accountsApi, botTokenApi, errorMessage } from "@/lib/api";

interface Account {
  id: number;
  phone: string;
  display_name: string | null;
  username: string | null;
  is_active: boolean;
  proxy_host: string | null;
  proxy_port: number | null;
  proxy_username: string | null;
  has_proxy_password?: boolean;
}

interface BotConnection {
  status: "no_bot" | "not_connected" | "problem" | "disabled" | "no_reply" | "ready" | "unknown";
  message: string;
  can_reply: boolean | null;
  fix_steps: string[];
  checked_at: string | null;
}

export default function AccountSettingsPage() {
  const router = useRouter();
  const params = useParams();
  const accountId = Number(params.id);
  const [account, setAccount] = useState<Account | null>(null);
  const [loading, setLoading] = useState(true);

  const [proxyHost, setProxyHost] = useState("");
  const [proxyPort, setProxyPort] = useState("");
  const [proxyUsername, setProxyUsername] = useState("");
  const [proxyPassword, setProxyPassword] = useState("");
  const [proxySaving, setProxySaving] = useState(false);
  const [proxySuccess, setProxySuccess] = useState("");
  const [proxyError, setProxyError] = useState("");
  const [hasProxyPassword, setHasProxyPassword] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [loadError, setLoadError] = useState("");

  const [hasBotToken, setHasBotToken] = useState(false);
  const [botTokenPreview, setBotTokenPreview] = useState<string | null>(null);
  const [botToken, setBotToken] = useState("");
  const [connection, setConnection] = useState<BotConnection | null>(null);
  const [checking, setChecking] = useState(false);
  const [businessConnectionId, setBusinessConnectionId] = useState("");
  const [botSaving, setBotSaving] = useState(false);
  const [botError, setBotError] = useState("");
  const [botSuccess, setBotSuccess] = useState("");

  useEffect(() => {
    const auth = getAuthData();
    if (!auth?.token) { router.replace("/login"); return; }
    if (auth.role !== "agency") { router.replace("/inbox"); return; }

    Promise.all([
      accountsApi.list().then((accounts: Account[]) => {
        const found = accounts.find((a: Account) => a.id === accountId);
        if (found) {
          setAccount(found);
          setProxyHost(found.proxy_host || "");
          setProxyPort(found.proxy_port ? String(found.proxy_port) : "");
          setProxyUsername(found.proxy_username || "");
          setHasProxyPassword(!!found.has_proxy_password);
        }
      }),
      botTokenApi.get(accountId).then((data: { has_bot_token: boolean; bot_token_preview: string | null; business_connection_id: string | null; connection?: BotConnection }) => {
        setConnection(data.connection ?? null);
        setHasBotToken(data.has_bot_token);
        setBotTokenPreview(data.bot_token_preview);
        setBusinessConnectionId(data.business_connection_id || "");
      }).catch((err) => setBotError(errorMessage(err, "Could not load bot settings"))),
    ]).catch((err) => setLoadError(errorMessage(err, "Could not load this account"))).finally(() => setLoading(false));
  }, [router, accountId]);

  const handleSaveProxy = async () => {
    setProxySuccess(""); setProxyError("");
    const host = proxyHost.trim();
    const port = Number(proxyPort);
    if (!host) { setProxyError("Enter the proxy host, or use Clear to remove the proxy"); return; }
    if (!Number.isInteger(port) || port < 1 || port > 65535) { setProxyError("Port must be a number from 1 to 65535"); return; }
    setProxySaving(true);
    try {
      // A blank password keeps the saved one
      await accountsApi.updateProxy(accountId, {
        proxy_host: host, proxy_port: port,
        proxy_username: proxyUsername.trim() || null, proxy_password: proxyPassword || null,
      });
      if (proxyPassword) setHasProxyPassword(true);
      setProxyPassword("");
      setProxySuccess("Proxy saved");
      setTimeout(() => setProxySuccess(""), 3000);
    } catch (err) {
      setProxyError(errorMessage(err, "Could not save the proxy"));
    } finally { setProxySaving(false); }
  };

  const handleClearProxy = async () => {
    setProxyError("");
    await accountsApi.updateProxy(accountId, { proxy_host: null, proxy_port: null, proxy_username: null, proxy_password: null });
    setProxyHost(""); setProxyPort(""); setProxyUsername(""); setProxyPassword("");
    setHasProxyPassword(false);
    setProxySuccess("Proxy cleared");
    setTimeout(() => setProxySuccess(""), 3000);
  };

  const handleSaveBotToken = async () => {
    setBotSaving(true); setBotError(""); setBotSuccess("");
    try {
      const payload: Record<string, string> = {};
      if (botToken) payload.bot_token = botToken;
      payload.business_connection_id = businessConnectionId;
      const result = await botTokenApi.update(payload, accountId);
      setHasBotToken(!!result.bot_token);
      setBotTokenPreview(result.bot_token);
      setBusinessConnectionId(result.business_connection_id || "");
      setConnection(result.connection ?? null);
      setBotToken("");
      setBotSuccess("Bot settings saved");
      setTimeout(() => setBotSuccess(""), 3000);
    } catch (err) {
      setBotError(err instanceof Error ? err.message : "Failed to save");
    } finally { setBotSaving(false); }
  };

  const handleCheckBot = async () => {
    setChecking(true); setBotError("");
    try {
      const data = await botTokenApi.get(accountId);
      setConnection(data.connection ?? null);
      setBusinessConnectionId(data.business_connection_id || "");
    } catch (err) {
      setBotError(errorMessage(err, "Could not check the bot. Try again."));
    } finally { setChecking(false); }
  };

  const back = { href: `/accounts/${accountId}`, label: "Account" };
  if (loading) return <AppShell title="Settings" back={back}><Loading /></AppShell>;

  if (!account) {
    return (
      <AppShell title="Settings" back={back}>
        <EmptyState title={loadError || "Account not found"} action={<Link href="/accounts" className={buttonVariants()}>Back to accounts</Link>} />
      </AppShell>
    );
  }

  return (
    <AppShell title="Settings" description={account.display_name || account.phone} back={back}>
      <div className="max-w-2xl space-y-6">
        <section className="space-y-5 rounded-xl border bg-card p-4 md:p-6">
          <div>
            <h2 className="text-lg font-semibold">Bot for locked media</h2>
            <p className="mt-1 text-muted-foreground">
              Your bot sends locked photos and videos and collects the Stars.{" "}
              <Link href="/docs/bot-setup" className="font-medium text-brand underline underline-offset-2">Setup guide</Link>
            </p>
          </div>

          {hasBotToken && botTokenPreview && <Notice tone="success">Bot connected: {botTokenPreview}</Notice>}
          {hasBotToken && connection && connection.status !== "no_bot" && (
            <div data-bot-state={connection.status} className="space-y-3">
              <Notice tone={connection.status === "ready" ? "success" : connection.status === "unknown" ? "info" : "error"}>
                {connection.message}
              </Notice>
              {connection.fix_steps.length > 0 && (
                <ol className="list-decimal space-y-1.5 pl-5">
                  {connection.fix_steps.map((step) => <li key={step}>{step}</li>)}
                </ol>
              )}
              <Button variant="secondary" className="max-md:w-full" onClick={handleCheckBot} disabled={checking}>
                {checking ? "Checking..." : "Check again"}
              </Button>
            </div>
          )}
          {botError && <Notice>{botError}</Notice>}
          {botSuccess && <Notice tone="success">{botSuccess}</Notice>}

          <div className="space-y-1.5">
            <Label htmlFor="bot-token">Bot token</Label>
            <PasswordInput id="bot-token" autoComplete="off"
              placeholder={hasBotToken ? "Enter new token to replace existing" : "e.g. 8123456789:AAFxxx..."}
              value={botToken} onChange={e => setBotToken(e.target.value)} />
            <p className="text-xs text-muted-foreground">You get this from @BotFather in Telegram.</p>
          </div>

          <div data-bot-name-note>
            <Notice tone="info">
              <span className="font-semibold">Fans can see this bot&apos;s name when they pay with Stars.</span>{" "}
              Its picture and @username can show next to it. Give the bot a name and profile picture that suit
              the creator, for example the creator&apos;s name. Do not use a test name, your agency&apos;s name or
              anything you would not want a fan to read. To change them, message @BotFather and
              send /setname for the name or /setuserpic for the picture.
            </Notice>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="business-id">Business connection ID</Label>
            <Input id="business-id" placeholder="Fills in automatically"
              value={businessConnectionId} onChange={e => setBusinessConnectionId(e.target.value)} />
            <p className="text-xs text-muted-foreground">Your bot sends it when you add it as a Business Bot.</p>
          </div>

          <p className="text-muted-foreground">
            Stars go to this bot&apos;s wallet. Withdraw them in BotFather, under Monetization.
          </p>

          <Button onClick={handleSaveBotToken} className="max-md:w-full"
            disabled={botSaving || (!botToken && !businessConnectionId)}>
            {botSaving ? "Saving..." : "Save bot settings"}
          </Button>
        </section>

        <section className="space-y-5 rounded-xl border bg-card p-4 md:p-6">
          <div>
            <h2 className="text-lg font-semibold">Proxy</h2>
            <p className="mt-1 text-muted-foreground">Optional. Connects this account to Telegram through your own SOCKS5 proxy.</p>
          </div>
          {proxySuccess && <Notice tone="success">{proxySuccess}</Notice>}
          {proxyError && <Notice>{proxyError}</Notice>}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="proxy-host">Host</Label>
              <Input id="proxy-host" placeholder="127.0.0.1" value={proxyHost} onChange={e => setProxyHost(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="proxy-port">Port</Label>
              <Input id="proxy-port" type="number" inputMode="numeric" placeholder="1080" value={proxyPort} onChange={e => setProxyPort(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="proxy-user">Username (optional)</Label>
              <Input id="proxy-user" autoComplete="off" placeholder="user" value={proxyUsername} onChange={e => setProxyUsername(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="proxy-pass">Password (optional)</Label>
              <PasswordInput id="proxy-pass" autoComplete="new-password" placeholder={hasProxyPassword ? "Saved. Leave blank to keep it" : "pass"} value={proxyPassword} onChange={e => setProxyPassword(e.target.value)} />
            </div>
          </div>

          <div className="flex gap-2">
            <Button onClick={handleSaveProxy} disabled={proxySaving} className="max-md:flex-1">
              {proxySaving ? "Saving..." : "Save proxy"}
            </Button>
            <Button variant="ghost" onClick={() => setConfirmClear(true)} disabled={proxySaving}>Clear</Button>
          </div>
          <ConfirmDialog
            open={confirmClear}
            title="Remove the proxy?"
            description="This account will connect to Telegram directly, and the saved proxy login is deleted."
            confirmLabel="Remove proxy"
            onConfirm={handleClearProxy}
            onClose={() => setConfirmClear(false)}
          />
        </section>
      </div>
    </AppShell>
  );
}
