"use client";

import { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import { AppShell } from "@/components/shell/AppShell";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";
import { getAuthData, accountsApi } from "@/lib/api";

export default function AccountAnalyticsPage() {
  const router = useRouter();
  const params = useParams();
  const accountId = Number(params.id);
  const [accountName, setAccountName] = useState("");

  useEffect(() => {
    const auth = getAuthData();
    if (!auth?.token) { router.replace("/login"); return; }
    if (auth.role !== "agency") { router.replace("/inbox"); return; }

    accountsApi.list().then((accounts: { id: number; display_name: string | null; phone: string }[]) => {
      const found = accounts.find((a) => a.id === accountId);
      if (found) setAccountName(found.display_name || found.phone);
    }).catch(() => {});
  }, [router, accountId]);

  return (
    <AppShell title="Analytics" description={accountName} back={{ href: `/accounts/${accountId}`, label: "Account" }}>
      <div className="rounded-xl border bg-card">
        <EmptyState title="Analytics is coming soon" action={<Link href="/inbox" className={buttonVariants({ variant: "secondary" })}>Go to inbox</Link>}>
          Numbers for this account will show up here once this page is ready.
        </EmptyState>
      </div>
    </AppShell>
  );
}
