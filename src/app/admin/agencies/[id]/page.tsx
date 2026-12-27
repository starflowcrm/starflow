"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { adminApi } from "@/lib/adminApi";
import { requestKey } from "@/lib/guard";
import { useBusy } from "@/lib/useBusy";
import { AdminPage, shortDate, Stats, usd } from "@/components/admin/AdminPage";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loading, Notice } from "@/components/ui/states";
import { errorMessage, openImpersonation } from "@/lib/api";
import { cn } from "@/lib/utils";
import { AgencyInsights } from "@/components/admin/AgencyInsights";

interface AgencyDetail {
  id: number;
  name: string;
  email: string;
  subscription_status: string | null;
  comped?: boolean;
  subscription_current_period_end: string | null;
  credit_balance: number;
  stripe_customer_id: string | null;
  account_count: number;
  team_member_count: number;
  total_sales_usd: number;
  total_commission_usd: number;
  created_at: string | null;
  accounts: { id: number; phone: string; display_name: string | null; username: string | null; is_active: boolean; created_at: string | null }[];
  chatters: { id: number; name: string; email: string; created_at: string | null }[];
  sales: { id: number; star_count: number; usd_value: number; commission_amount: number; created_at: string | null }[];
  topups: { id: number; amount_usd: number; stripe_payment_intent_id: string; created_at: string | null }[];
}

type Tab = "accounts" | "team" | "sales" | "topups";

export default function AgencyDetailPage() {
  const params = useParams();
  const agencyId = Number(params.id);
  const [agency, setAgency] = useState<AgencyDetail | null>(null);
  const [tab, setTab] = useState<Tab>("accounts");

  // Modals
  const [showCredits, setShowCredits] = useState(false);
  const [creditAmount, setCreditAmount] = useState("");
  const [creditNote, setCreditNote] = useState("");
  const [showStatus, setShowStatus] = useState(false);
  const [newStatus, setNewStatus] = useState("active");

  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");

  const load = useCallback(() => {
    setLoadError("");
    adminApi.getAgency(agencyId).then(setAgency)
      .catch((err) => setLoadError(errorMessage(err, "Could not load this agency")));
  }, [agencyId]);

  useEffect(() => { load(); }, [load]);

  const [adjusting, adjustOnce] = useBusy();
  // One key per adjustment, kept until it went through. The server applies a key once, so the
  // same request arriving twice (a double tap, a second try after a lost answer) moves the credits once.
  const creditKey = useRef("");
  const handleAdjustCredits = () => adjustOnce(async () => {
    const amount = parseFloat(creditAmount);
    if (isNaN(amount) || !creditNote) return;
    setActionError("");
    if (!creditKey.current) creditKey.current = requestKey();
    try {
      const res = await adminApi.adjustCredits(agencyId, amount, creditNote, creditKey.current);
      creditKey.current = "";
      setAgency((prev) => prev ? { ...prev, credit_balance: res.credit_balance } : prev);
      setShowCredits(false);
      setCreditAmount("");
      setCreditNote("");
    } catch (err) {
      setActionError(errorMessage(err, "That did not work"));
    }
  });

  const handleSetStatus = async () => {
    setActionError("");
    try {
      const res = await adminApi.setSubscriptionStatus(agencyId, newStatus);
      setAgency((prev) => prev ? { ...prev, subscription_status: res.subscription_status } : prev);
      setShowStatus(false);
    } catch (err) {
      setActionError(errorMessage(err, "That did not work"));
    }
  };

  const handleImpersonate = async () => {
    setActionError("");
    try {
      const res = await adminApi.impersonate(agencyId);
      const opened = openImpersonation({
        token: res.token, role: "agency", name: res.agency_name, agency_id: agencyId, user_id: agencyId,
      });
      if (!opened) setActionError("The browser blocked the new tab. Allow pop-ups for this site and try again.");
    } catch (err) {
      setActionError(errorMessage(err, "That did not work"));
    }
  };

  if (loadError) return <Notice onRetry={load}>{loadError}</Notice>;
  if (!agency) return <Loading />;

  const tabs: { key: Tab; label: string }[] = [
    { key: "accounts", label: `Accounts (${agency.accounts.length})` },
    { key: "team", label: `Team (${agency.chatters.length})` },
    { key: "sales", label: `Sales (${agency.sales.length})` },
    { key: "topups", label: `Top-ups (${agency.topups.length})` },
  ];

  return (
    <>
      <Link href="/admin/agencies" className="mb-2 inline-flex min-h-11 items-center gap-1 text-muted-foreground hover:text-foreground">
        <ChevronLeft className="h-4 w-4" />
        Agencies
      </Link>
      <AdminPage
        title={
          <span className="flex flex-wrap items-center gap-3">
            {agency.name}
            <StatusBadge status={agency.comped ? "comped" : agency.subscription_status} />
          </span>
        }
        actions={<Button onClick={handleImpersonate}>Open as this agency</Button>}
      >
        <p className="!mt-1 break-all text-muted-foreground">{agency.email}</p>
        {actionError && !showCredits && !showStatus && <Notice>{actionError}</Notice>}

        <Stats
          items={[
            { label: "Credit balance", value: usd(agency.credit_balance) },
            { label: "Total sales", value: usd(agency.total_sales_usd) },
            { label: "Starflow fees in total", value: usd(agency.total_commission_usd) },
            { label: "Accounts", value: agency.account_count },
          ]}
        />

        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => { setActionError(""); setShowCredits(true); }}>Adjust credits</Button>
          <Button
            variant="secondary"
            onClick={() => { setActionError(""); setNewStatus(agency.subscription_status || "active"); setShowStatus(true); }}
          >
            Set subscription status
          </Button>
        </div>

        <div className="space-y-4">
          <div className="flex gap-1 overflow-x-auto border-b">
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                aria-pressed={tab === t.key}
                onClick={() => setTab(t.key)}
                className={cn(
                  "-mb-px min-h-11 whitespace-nowrap border-b-2 px-3 font-medium focus-visible:ring-inset focus-visible:ring-offset-0",
                  tab === t.key ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
                )}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tab === "accounts" && (
            <DataTable
              rows={agency.accounts}
              rowKey={(a) => a.id}
              empty="No accounts"
              columns={[
                { label: "Phone", primary: true, render: (a) => a.phone },
                { label: "Name", render: (a) => a.display_name || "-" },
                { label: "Username", render: (a) => (a.username ? `@${a.username}` : "-") },
                { label: "Active", render: (a) => <Badge variant={a.is_active ? "success" : "destructive"}>{a.is_active ? "Yes" : "No"}</Badge> },
                { label: "ID", align: "right", render: (a) => a.id },
                { label: "Created", align: "right", render: (a) => shortDate(a.created_at) },
              ]}
            />
          )}
          {tab === "team" && (
            <DataTable
              rows={agency.chatters}
              rowKey={(c) => c.id}
              empty="No team members"
              columns={[
                { label: "Name", primary: true, render: (c) => c.name },
                { label: "Email", render: (c) => c.email },
                { label: "ID", align: "right", render: (c) => c.id },
                { label: "Created", align: "right", render: (c) => shortDate(c.created_at) },
              ]}
            />
          )}
          {tab === "sales" && (
            <DataTable
              rows={agency.sales}
              rowKey={(s) => s.id}
              empty="No sales"
              columns={[
                { label: "Sale", primary: true, render: (s) => `#${s.id}` },
                { label: "Stars", align: "right", render: (s) => s.star_count },
                { label: "USD value", align: "right", render: (s) => usd(s.usd_value) },
                { label: "Starflow fee", align: "right", render: (s) => usd(s.commission_amount) },
                { label: "Date", align: "right", render: (s) => shortDate(s.created_at) },
              ]}
            />
          )}
          {tab === "topups" && (
            <DataTable
              rows={agency.topups}
              rowKey={(t) => t.id}
              empty="No top-ups"
              columns={[
                { label: "Top-up", primary: true, render: (t) => `#${t.id}` },
                { label: "Amount", align: "right", render: (t) => usd(t.amount_usd) },
                { label: "Payment ID", render: (t) => <span className="break-all font-mono text-xs">{t.stripe_payment_intent_id}</span> },
                { label: "Date", align: "right", render: (t) => shortDate(t.created_at) },
              ]}
            />
          )}
        </div>
        <AgencyInsights agencyId={agencyId} />
      </AdminPage>

      <Dialog open={showCredits} onOpenChange={setShowCredits}>
        <DialogContent className="md:max-w-sm">
          <DialogHeader><DialogTitle>Adjust credits</DialogTitle></DialogHeader>
          <div className="space-y-4">
            {actionError && <Notice>{actionError}</Notice>}
            <div className="space-y-1.5">
              <Label htmlFor="credit-amount">Amount in dollars</Label>
              <Input id="credit-amount" type="number" step="0.01" value={creditAmount} onChange={(e) => { creditKey.current = ""; setCreditAmount(e.target.value); }} placeholder="50.00 or -10.00" />
              <p className="text-xs text-muted-foreground">Positive adds, negative deducts.</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="credit-note">Note</Label>
              <Input id="credit-note" value={creditNote} onChange={(e) => setCreditNote(e.target.value)} placeholder="Reason for the change" />
            </div>
            <Button className="w-full" onClick={handleAdjustCredits} disabled={!creditAmount || !creditNote || adjusting}>{adjusting ? "Applying..." : "Apply"}</Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={showStatus} onOpenChange={setShowStatus}>
        <DialogContent className="md:max-w-sm">
          <DialogHeader><DialogTitle>Set subscription status</DialogTitle></DialogHeader>
          <div className="space-y-4">
            {actionError && <Notice>{actionError}</Notice>}
            <Select aria-label="Subscription status" value={newStatus} onChange={(e) => setNewStatus(e.target.value)}>
              <option value="active">Active</option>
              <option value="trialing">Trialing</option>
              <option value="past_due">Past due</option>
              <option value="canceled">Canceled</option>
            </Select>
            <Button className="w-full" onClick={handleSetStatus}>Update status</Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
