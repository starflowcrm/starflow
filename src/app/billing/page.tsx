"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useTheme } from "next-themes";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { getAuthData, clearAuth, billingApi, errorMessage } from "@/lib/api";
import { starflowWS } from "@/lib/ws";
import { loadStripe } from "@stripe/stripe-js";
import {
  Elements,
  PaymentElement,
  useStripe,
  useElements,
} from "@stripe/react-stripe-js";

// Stripe throws on an empty key, so only load it when one is configured
const stripeKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
const stripePromise = stripeKey ? loadStripe(stripeKey) : null;

const MIN_TOPUP = 10;
const MAX_TOPUP = 10000;
const CONFIRM_INTERVAL_MS = 2000;
const CONFIRM_ATTEMPTS = 15;

interface BillingStatus {
  billing_available: boolean;
  comped: boolean;
  cancel_at_period_end: boolean;
  has_billing_account: boolean;
  subscription_status: string | null;
  subscription_current_period_end: string | null;
  credit_balance: number;
  account_count: number;
  extra_accounts: number;
  base_price: number;
  extra_account_price: number;
  monthly_cost: number;
}

function PaymentForm({
  submitLabel,
  onSuccess,
}: {
  submitLabel: string;
  onSuccess: () => void;
}) {
  const stripe = useStripe();
  const elements = useElements();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stripe || !elements) return;
    setLoading(true);
    setError("");

    try {
      const { error: stripeError } = await stripe.confirmPayment({
        elements,
        confirmParams: { return_url: `${window.location.origin}/billing` },
        redirect: "if_required",
      });
      if (stripeError) setError(stripeError.message || "Payment failed");
      else onSuccess();
    } catch (err) {
      setError(errorMessage(err, "Payment failed"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <PaymentElement />
      {error && <p role="alert" className="text-red-500 dark:text-red-400 text-sm">{error}</p>}
      <Button
        type="submit"
        disabled={!stripe || loading}
        className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 shadow-lg shadow-blue-500/25"
      >
        {loading ? "Processing..." : submitLabel}
      </Button>
    </form>
  );
}

export default function BillingPage() {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [auth, setAuth] = useState<ReturnType<typeof getAuthData>>(null);
  const [status, setStatus] = useState<BillingStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [subClientSecret, setSubClientSecret] = useState<string | null>(null);
  const [topupClientSecret, setTopupClientSecret] = useState<string | null>(null);
  const [topupAmount, setTopupAmount] = useState("20");
  const [confirming, setConfirming] = useState(false);
  const [notice, setNotice] = useState("");
  const [loadError, setLoadError] = useState("");
  const [confirmCancel, setConfirmCancel] = useState(false);
  const aliveRef = useRef(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    aliveRef.current = true;
    setMounted(true);
    return () => { aliveRef.current = false; };
  }, []);

  useEffect(() => {
    const authData = getAuthData();
    if (!authData?.token) { router.replace("/login"); return; }
    if (authData.role !== "agency") { router.replace("/inbox"); return; }
    setAuth(authData);
  }, [router]);

  const loadStatus = useCallback(async () => {
    try {
      const data = await billingApi.status();
      setStatus(data);
      setLoadError("");
    } catch (e) {
      setLoadError(errorMessage(e, "Could not load billing"));
    } finally { setLoading(false); }
  }, []);

  // Stripe tells the server about a payment a few seconds after the browser knows
  const waitForPayment = useCallback(async (isDone: (s: BillingStatus) => boolean) => {
    setConfirming(true);
    setNotice("");
    for (let i = 0; i < CONFIRM_ATTEMPTS && aliveRef.current; i++) {
      try {
        const data: BillingStatus = await billingApi.status();
        if (!aliveRef.current) return;
        setStatus(data);
        if (isDone(data)) {
          setConfirming(false);
          setNotice("Payment confirmed");
          return;
        }
      } catch {
        // keep trying until the attempts run out
      }
      await new Promise((resolve) => setTimeout(resolve, CONFIRM_INTERVAL_MS));
    }
    if (!aliveRef.current) return;
    setConfirming(false);
    setNotice("Your payment is still being confirmed. Refresh this page in a few minutes, there is no need to pay again.");
  }, []);

  useEffect(() => {
    if (!auth) return;
    loadStatus();
    // Some payment methods leave the page and come back with the result in the URL
    const result = new URLSearchParams(window.location.search).get("redirect_status");
    if (!result) return;
    window.history.replaceState(null, "", "/billing");
    if (result === "failed") setError("The payment did not go through");
    else setNotice("Payment received. It can take a minute to show here, refresh if it does not.");
  }, [auth, loadStatus]);

  const handleActivate = async () => {
    setActionLoading(true); setError("");
    try {
      const { clientSecret } = await billingApi.createSubscription();
      setSubClientSecret(clientSecret);
    } catch (e: unknown) {
      setError(errorMessage(e, "Failed to create subscription"));
    } finally { setActionLoading(false); }
  };

  const topupValue = Number(topupAmount);

  const handleTopup = async () => {
    const amount = Math.round(topupValue * 100) / 100;
    if (!topupAmount.trim() || !(amount >= MIN_TOPUP && amount <= MAX_TOPUP)) {
      setError(`Enter an amount from $${MIN_TOPUP} to $${MAX_TOPUP.toLocaleString("en-US")}`);
      return;
    }
    setActionLoading(true); setError(""); setNotice("");
    try {
      const { clientSecret } = await billingApi.topup(amount);
      setTopupClientSecret(clientSecret);
    } catch (e: unknown) {
      setError(errorMessage(e, "Failed to create top-up"));
    } finally { setActionLoading(false); }
  };

  const handlePortal = async () => {
    setActionLoading(true); setError("");
    try {
      const { url } = await billingApi.portal();
      window.location.href = url;
    } catch (e) {
      setError(errorMessage(e, "Could not open the billing portal"));
      setActionLoading(false);
    }
  };

  const handleCancel = async () => {
    const result = await billingApi.cancel();
    setStatus((prev) => prev ? { ...prev, subscription_status: result.status, cancel_at_period_end: result.cancel_at_period_end } : prev);
  };

  const handleLogout = () => { clearAuth(); starflowWS.disconnect(); router.push("/login"); };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-100 via-indigo-50 to-slate-100 dark:from-slate-950 dark:via-indigo-950 dark:to-slate-950 relative overflow-hidden">
        <div className="blob blob-1 w-72 h-72 bg-blue-500 top-20 -left-20" />
        <div className="blob blob-2 w-96 h-96 bg-indigo-500 -top-10 right-10" />
        <div className="animate-pulse text-slate-400 dark:text-white/40">Loading billing...</div>
      </div>
    );
  }

  const isActive = status?.subscription_status === "active";
  const hasPlan = isActive || status?.subscription_status === "trialing";
  // These already have a subscription; a second one would double charge
  const needsPayment = status?.subscription_status === "past_due" || status?.subscription_status === "unpaid";
  const canPay = !!stripePromise && !!status?.billing_available;
  const periodEnd = status?.subscription_current_period_end
    ? new Date(status.subscription_current_period_end).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })
    : null;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-100 via-indigo-50 to-slate-100 dark:from-slate-950 dark:via-indigo-950 dark:to-slate-950 relative overflow-hidden">
      {/* Animated blobs */}
      <div className="blob blob-1 w-72 h-72 bg-blue-500 top-20 -left-20" />
      <div className="blob blob-2 w-96 h-96 bg-indigo-500 -top-10 right-10" />
      <div className="blob blob-3 w-64 h-64 bg-violet-500 bottom-10 left-1/3" />

      {/* Top bar */}
      <div className="flex items-center justify-between px-4 py-2.5 bg-white/70 dark:bg-white/5 backdrop-blur-xl border-b border-slate-200/70 dark:border-white/10 shadow-sm dark:shadow-none sticky top-0 z-50">
        <div className="flex items-center gap-4">
          <span className="text-lg font-bold bg-gradient-to-r from-blue-500 to-indigo-500 bg-clip-text text-transparent">Starflow</span>
          <nav className="flex items-center gap-1">
            <Link href="/inbox"><Button variant="ghost" size="sm" className="text-xs h-8 text-slate-600 dark:text-white/60 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10">Inbox</Button></Link>
            <Link href="/accounts"><Button variant="ghost" size="sm" className="text-xs h-8 text-slate-600 dark:text-white/60 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10">Accounts</Button></Link>
            <Link href="/chatters"><Button variant="ghost" size="sm" className="text-xs h-8 text-slate-600 dark:text-white/60 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10">Chatters</Button></Link>
            <Link href="/billing"><Button variant="ghost" size="sm" className="text-xs h-8 text-slate-900 dark:text-white bg-black/5 dark:bg-white/10">Billing</Button></Link>
          </nav>
        </div>
        <div className="flex items-center gap-2">
          {mounted && (
            <button onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              className="p-2 rounded-lg bg-black/5 hover:bg-black/10 dark:bg-white/5 dark:hover:bg-white/10 border border-slate-200/70 dark:border-white/10 transition-all text-slate-700 dark:text-white/70" aria-label="Toggle theme">
              {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          )}
          <span className="text-xs text-slate-500 dark:text-white/50">{auth?.name}</span>
          <span className="text-[10px] bg-blue-500/20 text-blue-600 dark:text-blue-400 px-2 py-0.5 rounded-full uppercase tracking-wider font-medium">{auth?.role}</span>
          <Button variant="ghost" size="sm" className="text-xs h-8 text-slate-600 dark:text-white/60" onClick={handleLogout}>Logout</Button>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-3xl mx-auto p-6 space-y-6 relative z-10">
        <h1 className="text-2xl font-bold bg-gradient-to-r from-blue-400 to-indigo-400 bg-clip-text text-transparent">Billing</h1>

        {error && (
          <div role="alert" className="bg-red-100 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 rounded-lg p-3 text-red-600 dark:text-red-400 text-sm">
            {error}
          </div>
        )}

        {(confirming || notice) && (
          <div role="status" className="bg-white/70 dark:bg-white/5 border border-slate-200/70 dark:border-white/10 rounded-lg p-3 text-slate-600 dark:text-white/70 text-sm">
            {confirming ? "Confirming payment..." : notice}
          </div>
        )}

        {loadError && (
          <div role="alert" className="bg-red-100 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 rounded-lg p-3 text-red-600 dark:text-red-400 text-sm">
            {loadError}{" "}
            <button onClick={loadStatus} className="underline">Try again</button>
          </div>
        )}

        {status && (<>
        {!status.comped && !canPay && (
          <div role="status" className="bg-white/70 dark:bg-white/5 border border-slate-200/70 dark:border-white/10 rounded-lg p-3 text-slate-600 dark:text-white/70 text-sm">
            Card payments are not available yet.
          </div>
        )}

        {/* Subscription Card */}
        <div className="bg-white/70 dark:bg-white/5 backdrop-blur-xl border border-white/30 dark:border-white/10 rounded-2xl p-6 space-y-4 shadow-lg dark:shadow-none">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Subscription</h2>
            {status.comped ? (
              <span className="text-xs px-2.5 py-1 rounded-full font-medium bg-green-100 dark:bg-green-500/10 text-green-700 dark:text-green-400">Covered</span>
            ) : status.subscription_status && (
              <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${
                isActive ? "bg-green-100 dark:bg-green-500/10 text-green-700 dark:text-green-400"
                  : status.subscription_status === "trialing" ? "bg-blue-100 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400"
                  : status.subscription_status === "past_due" ? "bg-yellow-100 dark:bg-yellow-500/10 text-yellow-700 dark:text-yellow-400"
                  : "bg-red-100 dark:bg-red-500/10 text-red-700 dark:text-red-400"
              }`}>
                {status.subscription_status.replace(/_/g, " ")}
              </span>
            )}
          </div>

          {status.comped && (
            <p className="text-sm text-slate-500 dark:text-white/50">Your plan is covered. There is nothing to pay for the subscription.</p>
          )}

          {!status.comped && hasPlan && periodEnd && (
            <p className="text-sm text-slate-500 dark:text-white/50">
              {status.cancel_at_period_end ? "Plan ends on" : "Next billing date"}: <span className="text-slate-900 dark:text-white">{periodEnd}</span>
            </p>
          )}

          {!status.comped && <div className="space-y-2 text-sm">
            <div className="flex justify-between text-slate-500 dark:text-white/50">
              <span>Base plan (1 account included)</span>
              <span className="text-slate-900 dark:text-white">${status?.base_price?.toFixed(2)}/mo</span>
            </div>
            {(status?.extra_accounts ?? 0) > 0 && (
              <div className="flex justify-between text-slate-500 dark:text-white/50">
                <span>{status!.extra_accounts} extra account{status!.extra_accounts > 1 ? "s" : ""} × ${status?.extra_account_price?.toFixed(2)}</span>
                <span className="text-slate-900 dark:text-white">${((status?.extra_accounts ?? 0) * (status?.extra_account_price ?? 0)).toFixed(2)}/mo</span>
              </div>
            )}
            <div className="flex justify-between font-medium border-t border-slate-200/50 dark:border-white/[0.06] pt-2">
              <span className="text-slate-900 dark:text-white">Total</span>
              <span className="text-slate-900 dark:text-white">${status?.monthly_cost?.toFixed(2)}/mo</span>
            </div>
          </div>}

          {!status.comped && canPay && !hasPlan && !needsPayment && !subClientSecret && !confirming && (
            <Button className="bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 shadow-lg shadow-blue-500/25"
              onClick={handleActivate} disabled={actionLoading}>
              {actionLoading ? "Setting up..." : `Activate Plan, $${status.monthly_cost.toFixed(2)}/mo`}
            </Button>
          )}

          {needsPayment && !status.comped && (
            <p className="text-sm text-red-500 dark:text-red-400">The last payment did not go through. Update your card under Manage billing.</p>
          )}

          {!status.comped && status.billing_available && (status.has_billing_account || hasPlan) && (
            <div className="flex gap-2">
              {status.has_billing_account && (
                <Button variant="outline" size="sm" onClick={handlePortal} disabled={actionLoading}>Manage billing</Button>
              )}
              {hasPlan && !status.cancel_at_period_end && (
                <Button variant="ghost" size="sm" className="text-red-500 dark:text-red-400" onClick={() => setConfirmCancel(true)}>Cancel plan</Button>
              )}
            </div>
          )}
          <ConfirmDialog
            open={confirmCancel}
            title="Cancel your plan?"
            description={periodEnd ? `You keep access until ${periodEnd}. After that sending and new accounts stop working.` : "You keep access until the end of the paid period."}
            confirmLabel="Cancel plan"
            onConfirm={handleCancel}
            onClose={() => setConfirmCancel(false)}
          />

          {subClientSecret && (
            <Elements stripe={stripePromise} options={{
              clientSecret: subClientSecret,
              appearance: {
                theme: theme === "dark" ? "night" : "stripe",
                variables: { colorPrimary: "#2563eb", colorBackground: theme === "dark" ? "#111118" : "#ffffff", colorText: theme === "dark" ? "#ffffff" : "#1e293b" },
              },
            }}>
              <PaymentForm submitLabel="Confirm Payment" onSuccess={() => { setSubClientSecret(null); waitForPayment((s) => s.subscription_status === "active"); }} />
            </Elements>
          )}
        </div>

        {/* Credit Balance Card */}
        <div className="bg-white/70 dark:bg-white/5 backdrop-blur-xl border border-white/30 dark:border-white/10 rounded-2xl p-6 space-y-4 shadow-lg dark:shadow-none">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Credit Balance</h2>
            <span className="text-2xl font-bold text-slate-900 dark:text-white">${(status?.credit_balance ?? 0).toFixed(2)}</span>
          </div>
          <p className="text-sm text-slate-500 dark:text-white/50">
            Credits are used for the 5% commission on paid media sales. A small fee is deducted from your balance each time a fan is charged.
          </p>

          {!topupClientSecret ? (
            <div className="space-y-3">
              <div className="flex gap-2">
                {[20, 50, 100].map((amt) => (
                  <Button key={amt} variant={topupValue === amt ? "default" : "outline"} size="sm"
                    className={topupValue === amt
                      ? "bg-gradient-to-r from-blue-600 to-indigo-600"
                      : "border-slate-200/70 dark:border-white/10 hover:bg-black/5 dark:hover:bg-white/5 text-slate-700 dark:text-white/70"
                    }
                    onClick={() => setTopupAmount(String(amt))}>
                    ${amt}
                  </Button>
                ))}
                <div className="flex items-center gap-1">
                  <span className="text-slate-400 dark:text-white/40 text-sm">$</span>
                  <input type="text" inputMode="decimal" aria-label="Top-up amount in dollars" value={topupAmount}
                    onChange={(e) => setTopupAmount(e.target.value)}
                    className="w-20 bg-white/50 dark:bg-white/5 border border-slate-200/70 dark:border-white/10 rounded px-2 py-1 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-500" />
                </div>
              </div>
              <Button className="bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 shadow-lg shadow-blue-500/25"
                onClick={handleTopup} disabled={actionLoading || !canPay || confirming}>
                {actionLoading ? "Setting up..." : topupValue > 0 ? `Top Up $${topupValue.toFixed(2)}` : "Top Up"}
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-sm text-slate-500 dark:text-white/50 mb-2">
                <span>Topping up:</span>
                <span className="text-slate-900 dark:text-white font-medium">${topupValue.toFixed(2)}</span>
              </div>
              <Elements stripe={stripePromise} options={{
                clientSecret: topupClientSecret,
                appearance: {
                  theme: theme === "dark" ? "night" : "stripe",
                  variables: { colorPrimary: "#2563eb", colorBackground: theme === "dark" ? "#111118" : "#ffffff", colorText: theme === "dark" ? "#ffffff" : "#1e293b" },
                },
              }}>
                <PaymentForm submitLabel="Top Up Credits" onSuccess={() => {
                  const before = status.credit_balance;
                  setTopupClientSecret(null);
                  waitForPayment((s) => s.credit_balance > before);
                }} />
              </Elements>
              <Button variant="ghost" size="sm" className="text-slate-400 dark:text-white/40 text-xs" onClick={() => setTopupClientSecret(null)}>Cancel</Button>
            </div>
          )}
        </div>

        {/* Info */}
        <div className="bg-white/70 dark:bg-white/5 backdrop-blur-xl border border-white/30 dark:border-white/10 rounded-2xl p-6 shadow-lg dark:shadow-none">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white mb-3">How Billing Works</h2>
          <ul className="space-y-2 text-sm text-slate-500 dark:text-white/50">
            <li><span className="text-slate-900 dark:text-white font-medium">${status.base_price.toFixed(2)}/mo</span>: Base subscription includes 1 Telegram account</li>
            <li><span className="text-slate-900 dark:text-white font-medium">${status.extra_account_price.toFixed(2)}/mo</span>: Each additional Telegram account</li>
            <li><span className="text-slate-900 dark:text-white font-medium">5% commission</span>: Deducted from credit balance on each paid media sale (Stars valued at ~$0.013 each)</li>
            <li>Credits are prepaid, so top up your balance before sending paid media</li>
          </ul>
        </div>
        </>)}
      </div>
    </div>
  );
}
