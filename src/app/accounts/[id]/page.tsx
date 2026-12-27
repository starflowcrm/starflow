"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import { BarChart3, ChevronRight, Images, Settings } from "lucide-react";
import { AppShell } from "@/components/shell/AppShell";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState, ListSkeleton, Notice } from "@/components/ui/states";
import { Badge } from "@/components/ui/badge";
import { getAuthData, accountsApi, errorMessage } from "@/lib/api";
import { faceOf } from "@/lib/shown";

interface Account {
  id: number;
  phone: string;
  display_name: string | null;
  username: string | null;
  is_active: boolean;
}

export default function AccountDashboard() {
  const router = useRouter();
  const params = useParams();
  const accountId = Number(params.id);
  // Opens with what the accounts list showed last time; the fresh list loads behind it
  const [account, setAccount] = useState<Account | null>(() => (accountsApi.list.last() ?? []).find((a: Account) => a.id === accountId) ?? null);
  const [loading, setLoading] = useState(() => accountsApi.list.last() === undefined);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    setError("");
    setLoading(true);
    accountsApi.list().then((accounts: Account[]) => {
      setAccount(accounts.find((a: Account) => a.id === accountId) ?? null);
    }).catch((err) => setError(errorMessage(err, "Could not load this account"))).finally(() => setLoading(false));
  }, [accountId]);

  useEffect(() => {
    const auth = getAuthData();
    if (!auth?.token) { router.replace("/login"); return; }
    if (auth.role !== "agency") { router.replace("/inbox"); return; }
    load();
  }, [router, load]);

  const back = { href: "/accounts", label: "Accounts" };
  // A list that could not load is not "Account not found" (lib/shown.ts)
  const face = faceOf({ found: !!account, loading, error });
  if (face === "loading") return <AppShell title="Account" back={back}><ListSkeleton /></AppShell>;
  if (face === "error") return <AppShell title="Account" back={back}><Notice onRetry={load}>{error}</Notice></AppShell>;

  if (!account) {
    return (
      <AppShell title="Account" back={back}>
        <EmptyState title="Account not found" action={<Link href="/accounts" className={buttonVariants()}>Back to accounts</Link>} />
      </AppShell>
    );
  }

  const sections = [
    { href: `/accounts/${accountId}/vault`, icon: Images, title: "Vault", desc: "Photos and videos ready to send" },
    { href: `/accounts/${accountId}/settings`, icon: Settings, title: "Settings", desc: "Bot for locked media, proxy" },
    { href: `/analytics?account=${accountId}`, icon: BarChart3, title: "Analytics", desc: "Sales and messages on this account" },
  ];

  return (
    <AppShell
      title={account.display_name || account.phone}
      back={back}
      description={
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Badge variant={account.is_active ? "success" : "secondary"}>{account.is_active ? "Active" : "Inactive"}</Badge>
          <span>{account.phone}</span>
          {account.username && <span>@{account.username}</span>}
        </span>
      }
    >
      <ul className="divide-y overflow-hidden rounded-xl border bg-card">
        {sections.map(({ href, icon: Icon, title, desc }) => (
          <li key={href}>
            <Link href={href} className="flex items-center gap-4 p-4 transition-colors hover:bg-accent/60 focus-visible:ring-inset focus-visible:ring-offset-0 md:p-5">
              <Icon className="h-5 w-5 shrink-0 text-brand" />
              <span className="min-w-0 flex-1">
                <span className="block text-base font-semibold">{title}</span>
                <span className="block text-muted-foreground">{desc}</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
            </Link>
          </li>
        ))}
      </ul>
    </AppShell>
  );
}
