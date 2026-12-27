"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { AppShell } from "@/components/shell/AppShell";
import { Avatar } from "@/components/ui/avatar";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState, ListSkeleton, Notice } from "@/components/ui/states";
import { accountsApi, errorMessage, getAuthData } from "@/lib/api";

interface Account {
  id: number;
  phone: string;
  display_name: string | null;
  username: string | null;
}

/** Every vault belongs to one account, so this page picks the account. */
export default function VaultPickerPage() {
  const router = useRouter();
  // Opens with the list this sign-in saw last time, then refreshes behind it
  const [accounts, setAccounts] = useState<Account[] | null>(() => {
    const kept: Account[] | undefined = accountsApi.list.last();
    return kept && kept.length !== 1 ? kept : null;
  });
  const [error, setError] = useState("");
  const [agency, setAgency] = useState(true);

  const load = useCallback(async () => {
    setError("");
    try {
      const list: Account[] = await accountsApi.list();
      if (list.length === 1) router.replace(`/accounts/${list[0].id}/vault`);
      else setAccounts(list);
    } catch (err) {
      setError(errorMessage(err, "Could not load accounts"));
    }
  }, [router]);

  useEffect(() => {
    const auth = getAuthData();
    if (!auth?.token) { router.replace("/login"); return; }
    setAgency(auth.role === "agency");
    // One account: straight to its vault, without waiting for the list again
    const kept: Account[] | undefined = accountsApi.list.last();
    if (kept?.length === 1) router.replace(`/accounts/${kept[0].id}/vault`);
    load();
  }, [router, load]);

  return (
    <AppShell title="Vault" description="Each account has its own vault. Pick one to open it.">
      {error ? (
        <Notice onRetry={load}>{error}</Notice>
      ) : !accounts ? (
        <ListSkeleton />
      ) : accounts.length === 0 ? (
        <EmptyState
          art="empty-vault"
          title={agency ? "Connect an account first" : "No accounts yet"}
          action={agency ? <Link href="/accounts" className={buttonVariants()}>Go to accounts</Link> : undefined}
        >
          {agency ? "Your photos and videos are stored per Telegram account." : "You see the vault of each account your agency assigns to you."}
        </EmptyState>
      ) : (
        <ul className="divide-y overflow-hidden rounded-xl border bg-card">
          {accounts.map((a) => (
            <li key={a.id}>
              <Link href={`/accounts/${a.id}/vault`} className="flex items-center gap-3 p-4 transition-colors hover:bg-accent/60 focus-visible:ring-inset focus-visible:ring-offset-0">
                <Avatar name={a.display_name} fallback={a.phone} accountId={a.id} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{a.display_name || a.phone}</span>
                  <span className="block truncate text-muted-foreground">{a.username ? `@${a.username}` : a.phone}</span>
                </span>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </AppShell>
  );
}
