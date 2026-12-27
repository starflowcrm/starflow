"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/shell/AppShell";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CardsSkeleton, Notice } from "@/components/ui/states";
import { TipLookPreview, TipThanksPicture, lookProblem, STYLE_NAMES } from "@/components/TipLookPreview";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { errorMessage, getAuthData, tipTemplatesApi, type TipLookAccount, type TipLooks, type TipTemplate } from "@/lib/api";
import { freshAnswer, saveNow, toast } from "@/lib/save";
import { saveInSteps } from "@/lib/guard";

const card = "rounded-xl border bg-card p-4 md:p-6 space-y-4";
const hint = "text-xs text-muted-foreground";

interface Draft {
  id?: number; name: string; base: string; note: string; tap: string; emoji: string; stars: string; amounts: string;
  account: string; cardFile: File | null; thanksFile: File | null;
}

export default function TipLookPage() {
  const router = useRouter();
  // Opens with what this page showed last time, then refreshes behind it
  const [looks, setLooks] = useState<TipLooks | null>(() => tipTemplatesApi.list.last() ?? null);
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [draftError, setDraftError] = useState("");
  const [removing, setRemoving] = useState<TipTemplate | null>(null);

  const load = useCallback(async () => {
    try {
      // Asked again if a save crossed it, so an older answer never paints over a newer change
      setLooks(await freshAnswer(() => tipTemplatesApi.list()));
    } catch (err) {
      setMessage({ tone: "error", text: errorMessage(err, "Could not load the tip looks") });
    }
  }, []);

  useEffect(() => {
    if (!getAuthData()?.token) { router.replace("/login"); return; }
    load();
  }, [router, load]);

  // These show at once and go back if the server says no (lib/save.ts)
  const change = (next: (l: TipLooks) => TipLooks, send: () => Promise<unknown>, saved: string) => {
    if (!looks) return;
    const before = looks;
    setMessage(null);
    saveNow({ apply: () => setLooks(next(before)), send, undo: () => { setLooks(before); load(); }, saved, refresh: load });
  };
  const setAgencyDefault = (key: string, saved: string) => change(
    l => ({ ...l, agency_default: key, accounts: l.accounts.map(a => (a.own ? a : { ...a, default: key })) }),
    () => tipTemplatesApi.setDefaults({ agency_default: key }), saved);
  const setLocked = (on: boolean) => change(
    l => ({ ...l, locked: on }), () => tipTemplatesApi.setDefaults({ locked: on }),
    on ? "Locked. Chatters now send the default look only." : "Unlocked. Chatters can pick a look per send.");
  const setAccountDefault = (a: TipLookAccount, key: string) => change(
    l => ({ ...l, accounts: l.accounts.map(x => (x.id === a.id ? { ...x, own: key || null, default: key || l.agency_default } : x)) }),
    () => tipTemplatesApi.setDefaults({ account_id: a.id, account_default: key }), `Saved for ${a.name}.`);
  const removeTemplate = (t: TipTemplate) => change(
    l => ({ ...l, templates: l.templates.filter(x => x.key !== t.key) }),
    () => tipTemplatesApi.remove(t.id!), "Template deleted.");

  const byKey = (key: string) => looks?.templates.find(t => t.key === key);
  const startFrom = (t: TipTemplate) => {
    setDraftError("");
    setDraft({
      id: t.builtin ? undefined : t.id, name: t.builtin ? `My ${t.name}` : t.name, base: t.builtin ? t.key : t.base || "clean-line",
      note: t.note, tap: t.tap, emoji: t.emoji, stars: String(t.stars), amounts: t.amounts.join(", "),
      account: t.account_id ? String(t.account_id) : "", cardFile: null, thanksFile: null,
    });
  };
  const draftBase = draft ? byKey(draft.base) : undefined;
  const draftAmounts = draft ? draft.amounts.split(/[,\s]+/).map(Number).filter(n => n > 0) : [];
  const draftPreview: TipTemplate | undefined = draft && draftBase ? {
    ...draftBase, ...(draft.id ? byKey(`custom-${draft.id}`) : {}), name: draft.name, note: draft.note, tap: draft.tap || draftBase.tap,
    emoji: draft.emoji || "⭐", stars: parseInt(draft.stars) || 100, amounts: draftAmounts.length ? draftAmounts : draftBase.amounts,
  } as TipTemplate : undefined;

  const saveDraft = async () => {
    if (!draft) return;
    setBusy(true); setDraftError("");
    try {
      const body = { name: draft.name, base: draft.base, note: draft.note, tap: draft.tap, emoji: draft.emoji,
        stars: parseInt(draft.stars) || 0, amounts: draftAmounts, account_id: draft.account ? Number(draft.account) : null };
      const { row: saved, extraError } = await saveInSteps(
        () => (draft.id ? tipTemplatesApi.update(draft.id, body) : tipTemplatesApi.create(body)),
        // Remembered the moment it is saved: if a picture fails below, Save changes this
        // template instead of making a second one
        (row) => { if (row.id) setDraft(d => (d ? { ...d, id: row.id } : d)); },
        async (row) => {
          if (draft.cardFile && row.id) await tipTemplatesApi.uploadImage(row.id, "card", draft.cardFile);
          if (draft.thanksFile && row.id) await tipTemplatesApi.uploadImage(row.id, "thanks", draft.thanksFile);
        },
      );
      if (extraError) {
        await load();
        const why = errorMessage(extraError, "");
        setDraftError(`"${saved.name}" is saved, but the picture did not upload.${why ? ` ${why}` : ""} Press Save to try the picture again.`);
        return;
      }
      setDraft(null);
      await load();
      toast(`Saved "${saved.name}". You can now set it as a default.`);
    } catch (err) {
      setDraftError(errorMessage(err, "The template was not saved. Try again."));
    } finally { setBusy(false); }
  };

  const edit = looks?.can_edit;
  const options = (accountId?: number) => (looks?.templates || [])
    .filter(t => !t.account_id || t.account_id === accountId)
    .map(t => <option key={t.key} value={t.key}>{t.name}{t.builtin ? "" : " (yours)"}</option>);

  return (
    <AppShell title="Tip look" description="Choose how a tip request looks to the fan.">
      <div className="mx-auto max-w-5xl space-y-5">
        {message && <Notice tone={message.tone}>{message.text}</Notice>}
        {!looks && !message && <CardsSkeleton />}
        {looks && (
          <>
            <section className={card}>
              <div>
                <h2 className="text-base font-semibold">Defaults</h2>
                <p className={hint}>
                  The default is the look the Request a tip sheet opens on. Pinned tip requests use the same look.
                  {edit ? "" : " Only the owner can change these."}
                </p>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="agency-default">Default for the whole agency</Label>
                  <Select id="agency-default" value={looks.agency_default} disabled={!edit || busy}
                    onChange={e => setAgencyDefault(e.target.value, "Agency default saved.")}>
                    {options()}
                  </Select>
                  <p className={hint}>What is this: every creator account uses this look unless you give it its own below. New accounts start on it.</p>
                </div>
                <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border p-3">
                  <input type="checkbox" checked={looks.locked} disabled={!edit || busy}
                    onChange={e => setLocked(e.target.checked)}
                    className="mt-0.5 h-5 w-5 shrink-0 accent-[hsl(var(--primary))]" />
                  <span className="min-w-0">
                    <span className="block font-medium">Lock the look for chatters</span>
                    <span className={`mt-0.5 block ${hint}`}>What is this: when on, chatters can only send the default look of each account. When off, they can switch look for one send. The owner can always switch.</span>
                  </span>
                </label>
              </div>
              {looks.accounts.length > 0 && (
                <div className="space-y-3">
                  <div>
                    <h3 className="font-medium">Per creator account</h3>
                    <p className={hint}>What is this: give one creator a different look from the agency default. Leave it on Follow the agency default to inherit.</p>
                  </div>
                  {looks.accounts.map(a => {
                    const chosen = byKey(a.default);
                    const problem = chosen ? lookProblem(chosen, a) : "";
                    return (
                      <div key={a.id} className="space-y-1" data-account={a.id}>
                        <div className="flex flex-col gap-1.5 md:flex-row md:items-center md:gap-3">
                          <span className="min-w-0 truncate font-medium md:w-56">{a.name}</span>
                          <Select aria-label={`Tip look for ${a.name}`} value={a.own && byKey(a.own) ? a.own : ""} disabled={!edit || busy} className="md:max-w-xs"
                            onChange={e => setAccountDefault(a, e.target.value)}>
                            <option value="">Follow the agency default ({byKey(looks.agency_default)?.name})</option>
                            {options(a.id)}
                          </Select>
                        </div>
                        {problem && <p className="text-xs font-medium text-primary">{problem}</p>}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="space-y-3">
              <div>
                <h2 className="text-base font-semibold">Gallery</h2>
                <p className={hint}>
                  Each look is shown the way the fan sees it in Telegram. If an account cannot send a look, the request goes out as the Clean line instead and Starflow tells you why.
                  {edit ? " Tap Make my own to change the wording, amounts or pictures and save it as your own template." : ""}
                </p>
              </div>
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {looks.templates.map(t => (
                  <article key={t.key} data-template={t.key} className="flex flex-col rounded-xl border bg-card p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="truncate font-semibold">{t.name}</h3>
                        <p className={hint}>{STYLE_NAMES[t.style]}{t.builtin ? "" : " · your own"}{t.account_id ? ` · only ${looks.accounts.find(a => a.id === t.account_id)?.name || "one account"}` : ""}</p>
                      </div>
                      {looks.agency_default === t.key && <span className="shrink-0 rounded-full bg-olive/15 px-2 py-0.5 text-xs font-medium">Agency default</span>}
                    </div>
                    {/* A phone-sized frame so the look is judged at the size the fan gets it */}
                    <div className="mx-auto my-3 w-full max-w-[320px] rounded-[1.75rem] border-4 border-foreground/15 bg-muted p-3" data-phone>
                      <div className="mb-2 w-fit max-w-[70%] rounded-2xl rounded-bl-md bg-card px-3 py-2 text-sm">You are the best 🥰</div>
                      <TipLookPreview template={t} wide />
                      {t.style === "unlock" && (
                        <div className="mt-2">
                          <p className="mb-1 text-right text-[11px] text-muted-foreground">After the fan pays</p>
                          <TipThanksPicture template={t} className="ml-auto aspect-square w-40 rounded-2xl rounded-br-md object-cover" />
                        </div>
                      )}
                    </div>
                    <div className="mt-auto space-y-2">
                      <div>
                        <p className="text-xs font-medium">What it needs</p>
                        <ul className={`list-disc pl-4 ${hint}`}>{t.needs.map(n => <li key={n}>{n}</li>)}</ul>
                      </div>
                      {edit && (
                        <div className="flex flex-wrap gap-2">
                          {looks.agency_default !== t.key && !t.account_id && (
                            <Button type="button" variant="outline" size="sm" disabled={busy}
                              onClick={() => setAgencyDefault(t.key, `${t.name} is now the agency default.`)}>
                              Use as default
                            </Button>
                          )}
                          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => startFrom(t)}>
                            {t.builtin ? "Make my own" : "Edit"}
                          </Button>
                          {!t.builtin && t.id && (
                            <Button type="button" variant="ghost" size="sm" disabled={busy}
                              onClick={() => setRemoving(t)}>
                              Delete
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            </section>
          </>
        )}
      </div>

      <ConfirmDialog
        open={!!removing}
        title={`Delete "${removing?.name ?? "template"}"?`}
        description="Accounts using it go back to the agency default."
        confirmLabel="Delete"
        onConfirm={async () => { if (removing) removeTemplate(removing); }}
        onClose={() => setRemoving(null)}
      />

      <Dialog open={!!draft} onOpenChange={o => { if (!o) setDraft(null); }}>
        <DialogContent className="space-y-4 md:max-w-lg">
          <DialogHeader>
            <DialogTitle>{draft?.id ? "Edit your template" : "Make your own template"}</DialogTitle>
            <DialogDescription>Starts from {draftBase?.name}. Change the wording, the amounts and the pictures, then save.</DialogDescription>
          </DialogHeader>
          {draft && draftBase && (
            <form className="space-y-3" onSubmit={e => { e.preventDefault(); saveDraft(); }}>
              {draftError && <Notice>{draftError}</Notice>}
              {draftPreview && <div className="rounded-xl bg-muted p-3"><TipLookPreview template={draftPreview} /></div>}
              <div className="space-y-1.5">
                <Label htmlFor="tpl-name">Name</Label>
                <Input id="tpl-name" value={draft.name} maxLength={40} onChange={e => setDraft({ ...draft, name: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tpl-note">Wording</Label>
                <Input id="tpl-note" value={draft.note} maxLength={200} onChange={e => setDraft({ ...draft, note: e.target.value })} />
                <p className={hint}>What is this: the message above the tip line. The chatter can still type a different note for one send.</p>
              </div>
              <div className="grid grid-cols-[1fr_5rem] gap-2">
                <div className="space-y-1.5">
                  <Label htmlFor="tpl-tap">Tip line</Label>
                  <Input id="tpl-tap" value={draft.tap} maxLength={60} onChange={e => setDraft({ ...draft, tap: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="tpl-emoji">Emoji</Label>
                  <Input id="tpl-emoji" value={draft.emoji} maxLength={8} onChange={e => setDraft({ ...draft, emoji: e.target.value })} />
                </div>
              </div>
              <p className={hint}>What is this: the line the fan taps to pay. Keep {"{stars}"} in it, the amount goes there. {"{emoji}"} is replaced by the emoji.</p>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1.5">
                  <Label htmlFor="tpl-stars">Default amount</Label>
                  <Input id="tpl-stars" type="number" inputMode="numeric" min={1} max={10000} value={draft.stars} onChange={e => setDraft({ ...draft, stars: e.target.value })} />
                </div>
                {draftBase.style === "menu" && (
                  <div className="space-y-1.5">
                    <Label htmlFor="tpl-amounts">Menu amounts</Label>
                    <Input id="tpl-amounts" value={draft.amounts} placeholder="50, 100, 250" onChange={e => setDraft({ ...draft, amounts: e.target.value })} />
                  </div>
                )}
              </div>
              <p className={hint}>What is this: the Stars amount the sheet opens on{draftBase.style === "menu" ? ", and the 2 to 6 amounts on the menu, separated by commas" : ""}.</p>
              <div className="space-y-1.5">
                <Label htmlFor="tpl-account">Who can use it</Label>
                <Select id="tpl-account" value={draft.account} onChange={e => setDraft({ ...draft, account: e.target.value })}>
                  <option value="">Every creator account</option>
                  {looks?.accounts.map(a => <option key={a.id} value={a.id}>Only {a.name}</option>)}
                </Select>
              </div>
              {(draftBase.style === "image" || draftBase.style === "unlock") && (
                <div className="space-y-2">
                  {draftBase.style === "image" && (
                    <div className="space-y-1.5">
                      <Label htmlFor="tpl-card">Your own card picture (optional)</Label>
                      <input id="tpl-card" type="file" accept="image/jpeg,image/png" className="block w-full text-sm"
                        onChange={e => setDraft({ ...draft, cardFile: e.target.files?.[0] || null })} />
                    </div>
                  )}
                  {draftBase.style === "unlock" && (
                    <div className="space-y-1.5">
                      <Label htmlFor="tpl-thanks">Your own thank-you picture (optional)</Label>
                      <input id="tpl-thanks" type="file" accept="image/jpeg,image/png" className="block w-full text-sm"
                        onChange={e => setDraft({ ...draft, thanksFile: e.target.files?.[0] || null })} />
                    </div>
                  )}
                  <p className={hint}>What is this: a JPG or PNG up to 10 MB, square works best. It replaces the built-in picture for this template. Nothing explicit: Telegram shows it before the fan pays.</p>
                </div>
              )}
              {draftBase.style === "invoice" && <p className={hint}>Invoice cards use the built-in picture. Your own pictures work on Picture and Unlock box looks.</p>}
              <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? "Saving..." : "Save template"}</Button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
