"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AppShell } from "@/components/shell/AppShell";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { CardsSkeleton, Notice } from "@/components/ui/states";
import { analyticsApi, clearAuth, errorMessage, getAuthData, setAuthData, settingsApi } from "@/lib/api";
import { toast } from "@/lib/save";

interface Profile {
  role: string; name: string; email: string; agency_name: string; kind: string;
  email_verified: boolean; deletion_requested_at: string | null;
}
interface AuditRow { id: number; actor_role: string; actor_name: string | null; action: string; detail: string; created_at: string | null }

const card = "rounded-xl border bg-card p-4 md:p-6 space-y-4";

function timezones(): string[] {
  try {
    return (Intl as unknown as { supportedValuesOf: (k: string) => string[] }).supportedValuesOf("timeZone");
  } catch {
    return ["UTC", "America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "Europe/London", "Europe/Berlin", "Asia/Manila"];
  }
}

export default function SettingsPage() {
  const router = useRouter();
  // Opens with what this page showed last time, then refreshes behind it
  const [profile, setProfile] = useState<Profile | null>(() => settingsApi.profile.last() ?? null);
  const [name, setName] = useState<string>(() => settingsApi.profile.last()?.name ?? "");
  const [kind, setKind] = useState<string>(() => settingsApi.profile.last()?.kind || "agency");
  const shown = useRef<Profile | null>(profile);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [deletePassword, setDeletePassword] = useState("");
  const [audit, setAudit] = useState<AuditRow[] | null>(null);
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [askSignOut, setAskSignOut] = useState(false);
  // Agency-wide choices for the numbers (they used to sit among the Analytics filters). Owner only.
  const [numbers, setNumbers] = useState<{ timezone: string; chatters_see_all: boolean } | null>(null);

  const load = useCallback(async () => {
    try {
      const p: Profile = await settingsApi.profile();
      const was = shown.current;
      shown.current = p;
      setProfile(p);
      // A quiet refresh must not overwrite what is being typed
      setName((cur) => (!was || cur === was.name ? p.name : cur));
      setKind((cur) => (!was || cur === (was.kind || "agency") ? p.kind || "agency" : cur));
    } catch (err) {
      setMessage({ tone: "error", text: errorMessage(err, "Could not load settings") });
    }
  }, []);

  useEffect(() => {
    if (!getAuthData()?.token) { router.replace("/login"); return; }
    load();
  }, [router, load]);

  // These wait for the server. The answer shows by the thumb, not at the top of a long page.
  const run = async (work: () => Promise<string>) => {
    setBusy(true);
    setMessage(null);
    try {
      toast(await work());
    } catch (err) {
      toast(errorMessage(err, "Something went wrong"), "error");
    } finally {
      setBusy(false);
    }
  };

  const isAgency = profile?.role === "agency";
  useEffect(() => {
    if (!isAgency) return;
    analyticsApi.meta().then((m: { timezone: string; chatters_see_all: boolean }) => setNumbers({ timezone: m.timezone, chatters_see_all: m.chatters_see_all }))
      .catch(() => setNumbers(null));
  }, [isAgency]);
  const saveNumbers = (change: { timezone?: string; chatters_see_all?: boolean }, done: string) => run(async () => {
    await analyticsApi.saveSettings(change);
    setNumbers((n) => (n ? { ...n, ...change } : n));
    return done;
  });

  return (
    <AppShell title="Settings" description="Your name, password and sign-ins.">
      <div className="mx-auto max-w-2xl space-y-5">
        {message && <Notice tone={message.tone}>{message.text}</Notice>}
        {!profile && !message && <CardsSkeleton />}
        {profile && (
          <>
            <Link href="/settings/tip-look" className={`${card} block space-y-1 transition-colors hover:bg-accent/40`}>
              <span className="block font-semibold">Tip look</span>
              <span className="block text-sm text-muted-foreground">Choose how a tip request looks to the fan: pick from the gallery, set the default for each creator account, or make your own.</span>
            </Link>
            <form
              className={card}
              onSubmit={(e) => {
                e.preventDefault();
                run(async () => {
                  await settingsApi.updateProfile(isAgency ? { name, kind } : { name });
                  const auth = getAuthData();
                  if (auth) setAuthData({ ...auth, name });
                  await load();
                  return "Saved.";
                });
              }}
            >
              <h2 className="text-lg font-semibold">Profile</h2>
              <div className="space-y-1.5">
                <Label htmlFor="name">{isAgency ? "Agency or creator name" : "Your name"}</Label>
                <Input id="name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} />
              </div>
              {isAgency && (
                <div className="space-y-1.5">
                  <Label htmlFor="kind">How you use Starflow</Label>
                  <Select id="kind" value={kind} onChange={(e) => setKind(e.target.value)}>
                    <option value="agency">Agency with chatters</option>
                    <option value="solo">Solo creator</option>
                  </Select>
                </div>
              )}
              <p className="text-muted-foreground">
                Sign-in email: <span className="break-all text-foreground">{profile.email}</span>
                {isAgency && (profile.email_verified ? " (confirmed)" : " (not confirmed yet)")}
              </p>
              <div className="flex flex-wrap gap-2 max-md:[&>*]:w-full">
                <Button type="submit" disabled={busy}>Save</Button>
                {isAgency && !profile.email_verified && (
                  <Button type="button" variant="secondary" disabled={busy} onClick={() => run(async () => {
                    const r = await settingsApi.sendVerification();
                    return r.mail === true ? "We sent you a link to confirm your email." : "Email sending is not set up yet. Support can confirm your email for you.";
                  })}>Confirm my email</Button>
                )}
              </div>
            </form>

            <form
              className={card}
              onSubmit={(e) => {
                e.preventDefault();
                run(async () => {
                  const r = await settingsApi.changePassword(current, next);
                  const auth = getAuthData();
                  if (auth && r.token) setAuthData({ ...auth, token: r.token });
                  setCurrent("");
                  setNext("");
                  return "Password changed. Other devices were signed out.";
                });
              }}
            >
              <h2 className="text-lg font-semibold">Change password</h2>
              <div className="space-y-1.5">
                <Label htmlFor="current">Current password</Label>
                <PasswordInput id="current" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="next">New password</Label>
                <PasswordInput id="next" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} required minLength={8} />
              </div>
              <Button type="submit" disabled={busy} className="max-md:w-full">Change password</Button>
            </form>

            <section className={card}>
              <h2 className="text-lg font-semibold">Signed-in devices</h2>
              <p className="text-muted-foreground">
                Starflow does not keep a list of each device yet. If you lost a phone or shared a password, sign out everywhere: every device, this one included, has to sign in again.
              </p>
              <Button variant="secondary" disabled={busy} className="max-md:w-full" onClick={() => setAskSignOut(true)}>Log out everywhere</Button>
            </section>

            {isAgency && (
              <>
                {numbers && (
                  <section className={card} id="numbers">
                    <h2 className="text-lg font-semibold">Numbers and reports</h2>
                    <p className="text-muted-foreground">These two choices apply to the whole agency, for everyone who signs in.</p>
                    <div className="space-y-2">
                      <Label htmlFor="timezone">Timezone</Label>
                      <Select id="timezone" className="md:max-w-sm" value={numbers.timezone} disabled={busy}
                        onChange={(e) => saveNumbers({ timezone: e.target.value }, "Timezone saved")}>
                        {Array.from(new Set([numbers.timezone, ...timezones()])).map((z) => <option key={z} value={z}>{z}</option>)}
                      </Select>
                      <p className="text-sm text-muted-foreground">Days and hours in Analytics, Chatters & Teams and shared reports are counted in this timezone.</p>
                    </div>
                    <div className="space-y-1">
                      <label className="flex min-h-11 items-center gap-2">
                        <input type="checkbox" className="h-5 w-5 accent-[hsl(var(--primary))]" checked={numbers.chatters_see_all} disabled={busy}
                          onChange={(e) => saveNumbers({ chatters_see_all: e.target.checked }, e.target.checked ? "Chatters now see everyone's numbers" : "Chatters now see only their own numbers")} />
                        Chatters can see everyone&apos;s numbers
                      </label>
                      <p className="text-sm text-muted-foreground">Off: each chatter sees only their own numbers. On: chatters see everyone&apos;s numbers on the accounts they work. Payout report and Account health stay with you either way.</p>
                    </div>
                  </section>
                )}
                <section className={card}>
                  <h2 className="text-lg font-semibold">Activity log</h2>
                  <p className="text-muted-foreground">Who added or removed chatters, changed prices, connected or removed accounts.</p>
                  {!audit && <Button variant="secondary" className="max-md:w-full" onClick={() => settingsApi.audit().then(setAudit).catch((err) => setMessage({ tone: "error", text: errorMessage(err, "Could not load the log") }))}>Show the log</Button>}
                  {audit && audit.length === 0 && <p className="text-muted-foreground">Nothing recorded yet.</p>}
                  {audit && audit.length > 0 && (
                    <ul className="divide-y">
                      {audit.map((row) => (
                        <li key={row.id} className="py-2.5">
                          <div className="font-medium">{row.action.replace(/[._]/g, " ")}</div>
                          <div className="break-words text-muted-foreground">{row.detail}</div>
                          <div className="text-xs text-muted-foreground">
                            {row.actor_name || row.actor_role}, {row.created_at ? new Date(row.created_at).toLocaleString() : ""}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <section className={card}>
                  <h2 className="text-lg font-semibold">Your data</h2>
                  <p className="text-muted-foreground">Download your accounts, chatters, vault list, sales and credit history as one file. Message text is not included.</p>
                  <Button variant="secondary" disabled={busy} className="max-md:w-full" onClick={() => run(async () => { await settingsApi.exportData(); return "Download started."; })}>Download my data</Button>
                </section>

                <section className={card}>
                  <h2 className="text-lg font-semibold">Delete this account</h2>
                  {profile.deletion_requested_at ? (
                    <>
                      <Notice tone="info">Deletion was requested on {new Date(profile.deletion_requested_at).toLocaleDateString()}. Nothing is deleted until our team confirms with you.</Notice>
                      <Button variant="secondary" disabled={busy} className="max-md:w-full" onClick={() => run(async () => { await settingsApi.cancelDeletion(); await load(); return "Deletion request withdrawn."; })}>Keep my account</Button>
                    </>
                  ) : (
                    <form className="space-y-4" onSubmit={(e) => {
                      e.preventDefault();
                      run(async () => { await settingsApi.requestDeletion(deletePassword); setDeletePassword(""); await load(); return "Deletion requested. Our team will confirm with you before anything is removed."; });
                    }}>
                      <p className="text-muted-foreground">This sends a request to our team. Nothing is removed right away, and you can withdraw the request here.</p>
                      <div className="space-y-1.5">
                        <Label htmlFor="delete-password">Your password</Label>
                        <PasswordInput id="delete-password" autoComplete="current-password" value={deletePassword} onChange={(e) => setDeletePassword(e.target.value)} required />
                      </div>
                      <Button type="submit" variant="destructive" disabled={busy} className="max-md:w-full">Request deletion</Button>
                    </form>
                  )}
                </section>
              </>
            )}
          </>
        )}
      </div>
      <ConfirmDialog
        open={askSignOut}
        title="Sign out of every device?"
        description="This one included. Every device has to sign in again."
        confirmLabel="Log out everywhere"
        onConfirm={async () => {
          try {
            await settingsApi.logoutEverywhere();
            clearAuth();
            router.push("/login");
          } catch (err) {
            toast(errorMessage(err, "Could not sign out"), "error");
          }
        }}
        onClose={() => setAskSignOut(false)}
      />
    </AppShell>
  );
}
