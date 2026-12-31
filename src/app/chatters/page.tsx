"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Check, UserPlus } from "lucide-react";
import { AppShell } from "@/components/shell/AppShell";
import { SectionTabs, chattersAndTeamsTabs } from "@/components/shell/SectionTabs";
import { Avatar } from "@/components/ui/avatar";
import { PasswordInput } from "@/components/ui/password-input";
import { EmptyState, ListSkeleton, Notice } from "@/components/ui/states";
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
import { freshAnswer, saveNow } from "@/lib/save";
import { cn } from "@/lib/utils";

interface ChatterAccount {
  id: number;
  phone: string;
  display_name: string | null;
  via_team?: boolean;
}

interface Chatter {
  id: number;
  name: string;
  email: string;
  is_active?: boolean;
  online?: boolean;
  last_active_at?: string | null;
  team?: string | null;
  assigned_accounts: ChatterAccount[];
}

function lastActive(chatter: Chatter): string {
  if (chatter.online) return "Online now";
  if (!chatter.last_active_at) return "Not signed in yet";
  const mins = Math.max(1, Math.round((Date.now() - Date.parse(chatter.last_active_at)) / 60000));
  if (mins < 60) return `Last active ${mins} min ago`;
  if (mins < 1440) return `Last active ${Math.round(mins / 60)} h ago`;
  return `Last active ${new Date(chatter.last_active_at).toLocaleDateString([], { month: "short", day: "numeric" })}`;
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
  // Opens with what this page showed last time, then refreshes behind it
  const [chatters, setChatters] = useState<Chatter[]>(() => chattersApi.list.last() ?? []);
  const [accounts, setAccounts] = useState<Account[]>(() => (accountsApi.list.last() ?? []).filter((a: Account) => a.is_active !== false));
  const [loading, setLoading] = useState(() => chattersApi.list.last() === undefined || accountsApi.list.last() === undefined);

  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");

  const [assignChatter, setAssignChatter] = useState<Chatter | null>(null);
  const [selectedAccountIds, setSelectedAccountIds] = useState<number[]>([]);
  const [loadError, setLoadError] = useState("");
  const [removing, setRemoving] = useState<Chatter | null>(null);
  const [editing, setEditing] = useState<Chatter | null>(null);
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editPassword, setEditPassword] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState("");

  const openEdit = (chatter: Chatter) => {
    setEditing(chatter); setEditName(chatter.name); setEditEmail(chatter.email); setEditPassword(""); setEditError("");
  };

  const handleEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSavingEdit(true); setEditError("");
    try {
      await chattersApi.update(editing.id, {
        name: editName.trim(),
        email: editEmail.trim(),
        ...(editPassword ? { password: editPassword } : {}),
      });
      setEditing(null);
      await loadData();
    } catch (err) {
      setEditError(errorMessage(err, "Could not save the changes"));
    } finally { setSavingEdit(false); }
  };

  // On, off and account ticks show at once and go back if the server says no (lib/save.ts)
  const patch = (id: number, change: Partial<Chatter>) =>
    setChatters((prev) => prev.map((c) => (c.id === id ? { ...c, ...change } : c)));

  const setActive = (chatter: Chatter, active: boolean) => saveNow({
    apply: () => patch(chatter.id, { is_active: active }),
    send: () => chattersApi.update(chatter.id, { is_active: active }),
    undo: () => patch(chatter.id, { is_active: chatter.is_active }),
    saved: active ? `${chatter.name} can sign in again.` : `${chatter.name} is turned off.`,
    failed: "Could not change that login",
    refresh: loadData,
  });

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
      // Asked again if a save crossed it, so an older answer never paints over a newer change
      const [chattersData, accountsData] = await freshAnswer(() => Promise.all([
        chattersApi.list(),
        accountsApi.list(),
      ]));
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

  const handleAssign = () => {
    if (!assignChatter) return;
    const chatter = assignChatter;
    const picked: ChatterAccount[] = accounts
      .filter((a) => selectedAccountIds.includes(a.id))
      .map((a) => ({ id: a.id, phone: a.phone, display_name: a.display_name }));
    const viaTeam = chatter.assigned_accounts.filter((a) => a.via_team && !selectedAccountIds.includes(a.id));
    setAssignChatter(null);
    saveNow({
      apply: () => patch(chatter.id, { assigned_accounts: [...picked, ...viaTeam] }),
      send: () => chattersApi.assign(chatter.id, selectedAccountIds),
      undo: () => patch(chatter.id, { assigned_accounts: chatter.assigned_accounts }),
      saved: `Accounts saved for ${chatter.name}.`,
      failed: "Could not save the assignments",
      refresh: loadData,
    });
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
      title="Chatters & Teams"
      description="People who answer fans for you. Each one only sees the accounts you assign."
      actions={chatters.length > 0 && addButton}
    >
      <SectionTabs label="Chatters & Teams" tabs={chattersAndTeamsTabs("chatters")} />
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
          {assignChatter?.team && (
            <p className="text-sm text-muted-foreground">
              {assignChatter.name} also has the accounts of the team {assignChatter.team}. Those are set on the{" "}
              <Link href="/teams" className="text-brand underline underline-offset-2">Teams & pay</Link> tab.
            </p>
          )}
          <Button onClick={handleAssign} className="w-full">Save</Button>
        </DialogContent>
      </Dialog>

      <Dialog open={!!editing} onOpenChange={(open) => { if (!open) setEditing(null); }}>
        <DialogContent className="md:max-w-md">
          <DialogHeader><DialogTitle>Edit {editing?.name}</DialogTitle></DialogHeader>
          <form onSubmit={handleEdit} className="space-y-4">
            {editError && <Notice>{editError}</Notice>}
            <div className="space-y-1.5">
              <Label htmlFor="edit-name">Name</Label>
              <Input id="edit-name" autoComplete="off" value={editName} onChange={(e) => setEditName(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-email">Email</Label>
              <Input id="edit-email" type="email" autoComplete="off" value={editEmail} onChange={(e) => setEditEmail(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-password">New password</Label>
              <PasswordInput id="edit-password" autoComplete="new-password" value={editPassword} onChange={(e) => setEditPassword(e.target.value)} />
              <p className="text-xs text-muted-foreground">Leave empty to keep the current one. A new password signs them out everywhere.</p>
            </div>
            <Button type="submit" className="w-full" disabled={savingEdit}>{savingEdit ? "Saving..." : "Save"}</Button>
          </form>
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
        <ListSkeleton />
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
                <h2 className="flex items-center gap-2 truncate font-sans text-base font-semibold">
                  <span className="truncate">{chatter.name}</span>
                  {chatter.team && <Badge variant="info">{chatter.team}</Badge>}
                  {chatter.is_active === false && <Badge variant="outline">Turned off</Badge>}
                </h2>
                <div className="truncate text-muted-foreground">{chatter.email}</div>
                <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span className={cn("h-2 w-2 rounded-full", chatter.online ? "bg-success" : "bg-border")} />
                  {lastActive(chatter)}
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {chatter.assigned_accounts.length === 0 ? (
                    <Badge variant="outline">No accounts assigned</Badge>
                  ) : (
                    chatter.assigned_accounts.map((acc) => (
                      <Badge key={acc.id} variant="secondary">{acc.display_name || acc.phone}{acc.via_team ? " (team)" : ""}</Badge>
                    ))
                  )}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" size="sm" onClick={() => openEdit(chatter)}>Edit</Button>
                <Button variant="secondary" size="sm" onClick={() => setActive(chatter, chatter.is_active === false)}>
                  {chatter.is_active === false ? "Turn on" : "Turn off"}
                </Button>
                <Button variant="secondary" size="sm"
                  onClick={() => { setAssignChatter(chatter); setSelectedAccountIds(chatter.assigned_accounts.filter((a) => !a.via_team).map((a) => a.id)); }}>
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
