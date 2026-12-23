"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Check, UserPlus } from "lucide-react";
import { AppShell } from "@/components/shell/AppShell";
import { Avatar } from "@/components/ui/avatar";
import { PasswordInput } from "@/components/ui/password-input";
import { EmptyState, Loading, Notice } from "@/components/ui/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { getAuthData, chattersApi, accountsApi, errorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";

interface ChatterAccount {
  id: number;
  phone: string;
  display_name: string | null;
}

interface Chatter {
  id: number;
  name: string;
  email: string;
  assigned_accounts: ChatterAccount[];
}

interface Account {
  id: number;
  phone: string;
  display_name: string | null;
  is_active?: boolean;
}

export default function ChattersPage() {
  const router = useRouter();
  const [auth, setAuth] = useState<ReturnType<typeof getAuthData>>(null);
  const [chatters, setChatters] = useState<Chatter[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");

  const [assignChatter, setAssignChatter] = useState<Chatter | null>(null);
  const [selectedAccountIds, setSelectedAccountIds] = useState<number[]>([]);
  const [assigning, setAssigning] = useState(false);
  const [assignError, setAssignError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [removing, setRemoving] = useState<Chatter | null>(null);

  useEffect(() => {
    const authData = getAuthData();
    if (!authData?.token) { router.replace("/login"); return; }
    if (authData.role !== "agency") { router.replace("/inbox"); return; }
    setAuth(authData);
  }, [router]);

  useEffect(() => {
    if (!auth) return;
    loadData();
  }, [auth]);

  const loadData = async () => {
    try {
      const [chattersData, accountsData] = await Promise.all([
        chattersApi.list(),
        accountsApi.list(),
      ]);
      setChatters(chattersData);
      setAccounts(accountsData.filter((a: Account) => a.is_active !== false));
      setLoadError("");
    } catch (err) {
      setLoadError(errorMessage(err, "Could not load chatters"));
    } finally { setLoading(false); }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(""); setCreating(true);
    try {
      await chattersApi.create({ name: newName, email: newEmail, password: newPassword });
      setCreateOpen(false);
      setNewName(""); setNewEmail(""); setNewPassword("");
      await loadData();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "Failed to create chatter");
    } finally { setCreating(false); }
  };

  const handleAssign = async () => {
    if (!assignChatter) return;
    setAssigning(true);
    setAssignError("");
    try {
      await chattersApi.assign(assignChatter.id, selectedAccountIds);
      setAssignChatter(null);
      await loadData();
    } catch (err) {
      setAssignError(errorMessage(err, "Could not save the assignments"));
    } finally { setAssigning(false); }
  };

  const handleDelete = async (id: number) => {
    await chattersApi.delete(id);
    setChatters((prev) => prev.filter((c) => c.id !== id));
  };

  const toggleAccountSelection = (accountId: number) => {
    setSelectedAccountIds((prev) =>
      prev.includes(accountId)
        ? prev.filter((id) => id !== accountId)
        : [...prev, accountId]
    );
  };

  const addButton = <Button onClick={() => setCreateOpen(true)}><UserPlus />Add chatter</Button>;

  return (
    <AppShell
      title="Chatters"
      description="People who answer fans for you. Each one only sees the accounts you assign."
      actions={chatters.length > 0 && addButton}
    >
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="md:max-w-md">
          <DialogHeader><DialogTitle>Add a chatter</DialogTitle></DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            {createError && <Notice>{createError}</Notice>}
            <div className="space-y-1.5">
              <Label htmlFor="chatter-name">Name</Label>
              <Input id="chatter-name" autoComplete="off" value={newName} onChange={(e) => setNewName(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="chatter-email">Email</Label>
              <Input id="chatter-email" type="email" autoComplete="off" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="chatter-password">Password</Label>
              <PasswordInput id="chatter-password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required />
              <p className="text-xs text-muted-foreground">Give them this email and password to sign in.</p>
            </div>
            <Button type="submit" className="w-full" disabled={creating}>{creating ? "Creating..." : "Create chatter"}</Button>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!assignChatter} onOpenChange={(open) => { if (!open) setAssignChatter(null); }}>
        <DialogContent className="space-y-4 md:max-w-md">
          <DialogHeader><DialogTitle>Accounts for {assignChatter?.name}</DialogTitle></DialogHeader>
          {accounts.length === 0 ? (
            <p className="py-4 text-center text-muted-foreground">No accounts yet. Connect a Telegram account first.</p>
          ) : (
            <div className="space-y-2">
              {accounts.map((acc) => {
                const selected = selectedAccountIds.includes(acc.id);
                return (
                  <button key={acc.id} type="button" aria-pressed={selected} onClick={() => toggleAccountSelection(acc.id)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-lg border p-3 text-left transition-colors",
                      selected ? "border-info bg-info/10" : "hover:bg-accent/60"
                    )}>
                    <Avatar name={acc.display_name} fallback={acc.phone} accountId={acc.id} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{acc.display_name || acc.phone}</span>
                      <span className="block text-xs text-muted-foreground">{acc.phone}</span>
                    </span>
                    {selected && <Check className="h-5 w-5 text-info" />}
                  </button>
                );
              })}
            </div>
          )}
          {assignError && <Notice>{assignError}</Notice>}
          <Button onClick={handleAssign} className="w-full" disabled={assigning}>{assigning ? "Saving..." : "Save"}</Button>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!removing}
        title={`Remove ${removing?.name ?? "chatter"}?`}
        description="Their login stops working right away and they lose access to every account."
        confirmLabel="Remove"
        onConfirm={async () => { if (removing) await handleDelete(removing.id); }}
        onClose={() => setRemoving(null)}
      />

      {loadError && <Notice onRetry={loadData} className="mb-4">{loadError}</Notice>}

      {loading ? (
        <Loading />
      ) : chatters.length === 0 ? (
        !loadError && (
          <EmptyState art="empty-team" title="No chatters yet" action={addButton}>
            Add a login for each person on your team. Working alone? You can skip this and use your{" "}
            <Link href="/inbox" className="text-brand underline underline-offset-2">inbox</Link>.
          </EmptyState>
        )
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {chatters.map((chatter) => (
            <li key={chatter.id} className="flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-0 flex-1 basis-52">
                <h2 className="truncate font-sans text-base font-semibold">{chatter.name}</h2>
                <div className="truncate text-muted-foreground">{chatter.email}</div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {chatter.assigned_accounts.length === 0 ? (
                    <Badge variant="outline">No accounts assigned</Badge>
                  ) : (
                    chatter.assigned_accounts.map((acc) => (
                      <Badge key={acc.id} variant="secondary">{acc.display_name || acc.phone}</Badge>
                    ))
                  )}
                </div>
              </div>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm"
                  onClick={() => { setAssignError(""); setAssignChatter(chatter); setSelectedAccountIds(chatter.assigned_accounts.map((a) => a.id)); }}>
                  Manage accounts
                </Button>
                <Button variant="danger" size="sm" onClick={() => setRemoving(chatter)}>Remove</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </AppShell>
  );
}
