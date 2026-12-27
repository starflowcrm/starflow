"use client";

import { CreditLedger } from "@/components/CreditLedger";
import { askUntil } from "@/lib/guard";
import { ledgerApi } from "@/lib/api";
import { useEffect, useRef, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { AppShell } from "@/components/shell/AppShell";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CardsSkeleton, Notice } from "@/components/ui/states";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { getAuthData, billingApi, errorMessage } from "@/lib/api";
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

/** Stripe draws its form in its own frame, so it needs the token values themselves. */
function stripeAppearance(dark: boolean) {
  const css = getComputedStyle(document.documentElement);
  const token = (name: string) => `hsl(${css.getPropertyValue(name).trim().split(/\s+/).join(", ")})`;
  return {
    theme: dark ? ("night" as const) : ("stripe" as const),
    variables: {
      colorPrimary: token("--primary"),
      colorBackground: token("--card"),
      colorText: token("--foreground"),
      colorDanger: token("--destructive"),
      fontSizeBase: "16px",
    },
  };
}

const STATUS_VARIANT: Record<string, BadgeProps["variant"]> = {
  active: "success",
  trialing: "info",
  past_due: "warning",
};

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
  commission_rate?: number;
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
      {error && <Notice>{error}</Notice>}
      <Button type="submit" disabled={!stripe || loading} className="w-full">
        {loading ? "Processing..." : submitLabel}
      </Button>
    </form>
  );
}

export default function BillingPage() {
  const router = useRouter();
  const { resolvedTheme } = useTheme();
  const [auth, setAuth] = useState<ReturnType<typeof getAuthData>>(null);
  // Money: last time's numbers show only while the fresh ones load. They are asked for again on
  // every visit, and dropped after anything is saved anywhere (lib/cache.ts).
  const [status, setStatus] = useState<BillingStatus | null>(() => billingApi.status.last() ?? null);
  const [loading, setLoading] = useState(() => billingApi.status.last() === undefined);
  const [subClientSecret, setSubClientSecret] = useState<string | null>(null);
  const [topupClientSecret, setTopupClientSecret] = useState<string | null>(null);
  const [topupAmount, setTopupAmount] = useState("20");
  const [confirming, setConfirming] = useState(false);
  // Goes up when a payment is confirmed, so the credit history below reloads
  const [ledgerKey, setLedgerKey] = useState(0);
  const [notice, setNotice] = useState("");
  const [loadError, setLoadError] = useState("");
  const [confirmCancel, setConfirmCancel] = useState(false);
  const aliveRef = useRef(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    aliveRef.current = true;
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
      // No fresh numbers: do not leave old ones on screen
      setStatus(null);
      setLoadError(errorMessage(e, "Could not load billing"));
    } finally { setLoading(false); }
  }, []);

  // Stripe tells the server about a payment a few seconds after the browser knows
  const waitForPayment = useCallback(async (isDone: (s: BillingStatus) => boolean) => {
    setConfirming(true);
    setNotice("");
    const paid = await askUntil<BillingStatus>(() => billingApi.status(), isDone, {
      tries: CONFIRM_ATTEMPTS,
      waitMs: CONFIRM_INTERVAL_MS,
      alive: () => aliveRef.current,
      each: setStatus,
      done: () => {
        setConfirming(false);
        setNotice("Payment confirmed");
        // The low balance warning and the credit history are read again by themselves
        setLedgerKey((key) => key + 1);
      },
    });
    if (paid || !aliveRef.current) return;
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

  if (loading) return <AppShell title="Billing"><CardsSkeleton className="max-w-2xl" /></AppShell>;

  const isActive = status?.subscription_status === "active";
  const hasPlan = isActive || status?.subscription_status === "trialing";
  // These already have a subscription; a second one would double charge
  const needsPayment = status?.subscription_status === "past_due" || status?.subscription_status === "unpaid";
  const canPay = !!stripePromise && !!status?.billing_available;
  const periodEnd = status?.subscription_current_period_end
    ? new Date(status.subscription_current_period_end).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })
    : null;

  const appearance = stripeAppearance(resolvedTheme === "dark");

  return (
    <AppShell title="Billing">
      <div className="max-w-2xl space-y-6">
        {error && <Notice>{error}</Notice>}
        {(confirming || notice) && <Notice tone="info">{confirming ? "Confirming payment..." : notice}</Notice>}
        {loadError && <Notice onRetry={loadStatus}>{loadError}</Notice>}

        {status && (<>
        {!status.comped && !canPay && <Notice tone="info">Card payments are not available yet.</Notice>}

        <section className="space-y-4 rounded-xl border bg-card p-4 md:p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Subscription</h2>
            {status.comped ? (
              <Badge variant="success">Covered</Badge>
            ) : status.subscription_status && (
              <Badge variant={STATUS_VARIANT[status.subscription_status] ?? "destructive"} className="capitalize">
                {status.subscription_status.replace(/_/g, " ")}
              </Badge>
            )}
          </div>

          {status.comped && (
            <p className="text-muted-foreground">Your plan is covered. There is nothing to pay for the subscription.</p>
          )}

          {!status.comped && hasPlan && periodEnd && (
            <p className="text-muted-foreground">
              {status.cancel_at_period_end ? "Plan ends on" : "Next billing date"}: <span className="text-foreground">{periodEnd}</span>
            </p>
          )}

          {!status.comped && (
            <dl className="space-y-2">
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Base plan (1 account included)</dt>
                <dd>${status.base_price?.toFixed(2)}/mo</dd>
              </div>
              {(status.extra_accounts ?? 0) > 0 && (
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">
                    {status.extra_accounts} extra account{status.extra_accounts > 1 ? "s" : ""} at ${status.extra_account_price?.toFixed(2)}
                  </dt>
                  <dd>${((status.extra_accounts ?? 0) * (status.extra_account_price ?? 0)).toFixed(2)}/mo</dd>
                </div>
              )}
              <div className="flex justify-between gap-4 border-t pt-2 font-semibold">
                <dt>Total</dt>
                <dd>${status.monthly_cost?.toFixed(2)}/mo</dd>
              </div>
            </dl>
          )}

          {!status.comped && canPay && !hasPlan && !needsPayment && !subClientSecret && !confirming && (
            <Button onClick={handleActivate} disabled={actionLoading} className="max-md:w-full">
              {actionLoading ? "Setting up..." : `Activate plan, $${status.monthly_cost.toFixed(2)}/mo`}
            </Button>
          )}

          {needsPayment && !status.comped && (
            <Notice>The last payment did not go through. Update your card under Manage billing.</Notice>
          )}

          {!status.comped && status.billing_available && (status.has_billing_account || hasPlan) && (
            <div className="flex flex-wrap gap-2">
              {status.has_billing_account && (
                <Button variant="secondary" size="sm" onClick={handlePortal} disabled={actionLoading}>Manage billing</Button>
              )}
              {hasPlan && !status.cancel_at_period_end && (
                <Button variant="danger" size="sm" onClick={() => setConfirmCancel(true)}>Cancel plan</Button>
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
            <Elements stripe={stripePromise} options={{ clientSecret: subClientSecret, appearance }}>
              <PaymentForm submitLabel="Confirm payment" onSuccess={() => { setSubClientSecret(null); waitForPayment((s) => s.subscription_status === "active"); }} />
            </Elements>
          )}
        </section>

        <section className="space-y-4 rounded-xl border bg-card p-4 md:p-6">
          <div>
            <h2 className="text-lg font-semibold">Credit balance</h2>
            <p className="mt-1 font-display text-2xl font-semibold tabular-nums">${(status.credit_balance ?? 0).toFixed(2)}</p>
          </div>
          <p className="text-muted-foreground">
            Credits pay the Starflow commission on paid media. A small fee comes off your balance each time a fan is charged.
          </p>

          {!topupClientSecret ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                {[20, 50, 100].map((amt) => (
                  <Button key={amt} variant={topupValue === amt ? "secondary" : "outline"} aria-pressed={topupValue === amt}
                    onClick={() => setTopupAmount(String(amt))}>
                    ${amt}
                  </Button>
                ))}
                <div className="relative">
                  <span aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
                  <Input type="text" inputMode="decimal" aria-label="Top-up amount in dollars" value={topupAmount}
                    onChange={(e) => setTopupAmount(e.target.value)} className="w-28 pl-7" />
                </div>
              </div>
              <Button variant={hasPlan || status.comped ? "default" : "secondary"} className="max-md:w-full"
                onClick={handleTopup} disabled={actionLoading || !canPay || confirming}>
                {actionLoading ? "Setting up..." : topupValue > 0 ? `Top up $${topupValue.toFixed(2)}` : "Top up"}
              </Button>
            </>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Topping up</span>
                <span className="font-medium">${topupValue.toFixed(2)}</span>
              </div>
              <Elements stripe={stripePromise} options={{ clientSecret: topupClientSecret, appearance }}>
                <PaymentForm submitLabel="Top up credits" onSuccess={() => {
                  const before = status.credit_balance;
                  setTopupClientSecret(null);
                  waitForPayment((s) => s.credit_balance > before);
                }} />
              </Elements>
              <Button variant="ghost" size="sm" onClick={() => setTopupClientSecret(null)}>Cancel</Button>
            </div>
          )}
          <CreditLedger load={ledgerApi.get} refreshKey={ledgerKey} />
        </section>

        <section>
          <h2 className="mb-3 text-lg font-semibold">How billing works</h2>
          <ul className="space-y-2 text-muted-foreground">
            <li><span className="font-medium text-foreground">${status.base_price.toFixed(2)}/mo</span> covers the plan and 1 Telegram account.</li>
            <li><span className="font-medium text-foreground">${status.extra_account_price.toFixed(2)}/mo</span> for each extra Telegram account.</li>
            <li><span className="font-medium text-foreground">{Number(((status.commission_rate ?? 0.05) * 100).toFixed(2))}% commission</span> comes off your credit balance on each paid media sale (Stars valued at about $0.013 each).</li>
            <li>Credits are prepaid, so top up your balance before sending paid media.</li>
          </ul>
        </section>
        </>)}
      </div>
    </AppShell>
  );
}
