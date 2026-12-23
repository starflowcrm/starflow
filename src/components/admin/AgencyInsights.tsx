"use client";

import { useCallback, useEffect, useState } from "react";
import { adminApi } from "@/lib/adminApi";
import { AccountsCompare, ChattersCompare, Overview, type ChatterStats, type Summary } from "@/components/AnalyticsView";
import { CreditLedger } from "@/components/CreditLedger";
import { Button } from "@/components/ui/button";

interface AuditRow { id: number; actor_role: string; actor_name: string | null; action: string; detail: string; created_at: string | null }

/** Numbers only: analytics, credit ledger and activity log for one agency. No message text. */
export function AgencyInsights({ agencyId }: { agencyId: number }) {
  const [data, setData] = useState<{ summary: Summary; chatters: ChatterStats } | null>(null);
  const [audit, setAudit] = useState<AuditRow[] | null>(null);
  const [open, setOpen] = useState(false);
  const ledger = useCallback(() => adminApi.agencyLedger(agencyId), [agencyId]);

  useEffect(() => {
    if (!open) return;
    adminApi.agencyAnalytics(agencyId).then(setData).catch(() => {});
    adminApi.agencyAudit(agencyId).then(setAudit).catch(() => {});
  }, [open, agencyId]);

  if (!open) return <Button variant="secondary" className="max-md:w-full" onClick={() => setOpen(true)}>Show analytics, ledger and activity log</Button>;

  return (
    <div className="space-y-6">
      <h2 className="text-lg font-semibold">Last 30 days</h2>
      {data && (
        <>
          <Overview summary={data.summary} />
          <h2 className="text-lg font-semibold">Accounts</h2>
          <AccountsCompare summary={data.summary} />
          <h2 className="text-lg font-semibold">Chatters</h2>
          <ChattersCompare stats={data.chatters} />
        </>
      )}
      <div className="rounded-xl border bg-card p-4"><CreditLedger load={ledger} warn={false} /></div>
      <section className="rounded-xl border bg-card p-4">
        <h3 className="font-semibold">Activity log</h3>
        {audit?.length === 0 && <p className="mt-2 text-muted-foreground">Nothing recorded yet.</p>}
        <ul className="divide-y">
          {audit?.map((row) => (
            <li key={row.id} className="py-2.5">
              <div className="font-medium">{row.action.replace(/[._]/g, " ")}</div>
              <div className="break-words text-muted-foreground">{row.detail}</div>
              <div className="text-xs text-muted-foreground">{row.actor_name || row.actor_role}, {row.created_at ? new Date(row.created_at).toLocaleString() : ""}</div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
