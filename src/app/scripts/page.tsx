"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Archive, ChevronDown, ChevronUp, Copy, FlaskConical, GitBranch, GripVertical, History, MessageSquareText, Plus, Star, Trash2, Trophy } from "lucide-react";
import { AppShell } from "@/components/shell/AppShell";
import { SectionTabs, scriptsAndGamesTabs } from "@/components/shell/SectionTabs";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FolderPicker } from "@/components/ui/folder-picker";
import { Input, Select, Textarea } from "@/components/ui/input";
import { EmptyState, ListSkeleton, Loading, Notice } from "@/components/ui/states";
import {
  errorMessage, getAuthData, scriptsApi, vaultApi,
  type FaqGroup, type Script, type ScriptBody, type ScriptLibrary, type ScriptNumbers, type ScriptStep, type ScriptVariant,
} from "@/lib/api";
import { freshAnswer, saveNow } from "@/lib/save";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useBusy } from "@/lib/useBusy";
import { cn } from "@/lib/utils";

type Tab = "all" | "message" | "sequence" | "faq" | "finder";
const TABS: [Tab, string][] = [["all", "All"], ["message", "Messages"], ["sequence", "Sequences"], ["faq", "FAQ"], ["finder", "Common questions"]];
const KIND_LABEL = { message: "Message", sequence: "Sequence", faq: "FAQ" } as const;
const pct = (n: number | null) => (n === null ? "no data yet" : `${Math.round(n * 100)}%`);

function blank(kind: Script["kind"]): ScriptBody {
  return { kind, name: "", shortcut: "", folder: kind === "faq" ? "FAQ" : "", tags: [], account_id: null, question: "", keywords: "",
    steps: [{ key: "n1", parent: null, branch: "", title: "", note: "", variants: [{ text: "" }] }] };
}

function toBody(s: Script): ScriptBody {
  return { kind: s.kind, name: s.name, shortcut: s.shortcut, folder: s.folder, tags: s.tags, account_id: s.account_id, question: s.question, keywords: s.keywords,
    steps: s.steps.map((x) => ({ ...x, key: String(x.id), parent: x.parent_id ? String(x.parent_id) : null })) };
}

export default function ScriptsPage() {
  const router = useRouter();
  // Opens with what this page showed last time, then refreshes behind it
  const [lib, setLib] = useState<ScriptLibrary | null>(() => scriptsApi.library.last() ?? null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("all");
  const [q, setQ] = useState("");
  const [folder, setFolder] = useState("");
  const [scope, setScope] = useState("");
  const [show, setShow] = useState<"" | "favorites" | "recent" | "archived">("");
  const [editing, setEditing] = useState<{ id: number | null; body: ScriptBody } | null>(null);
  const [tools, setTools] = useState<"" | "import" | "voice" | "team">("");
  const [drag, setDrag] = useState<number | null>(null);
  const [owner, setOwner] = useState(false);

  const load = useCallback(async () => {
    try {
      // Asked again if a save crossed it, so an older answer never paints over a newer change
      setLib(await freshAnswer(() => scriptsApi.library()));
      setError("");
    } catch (err) { setError(errorMessage(err, "Could not load scripts")); }
  }, []);

  useEffect(() => {
    const auth = getAuthData();
    if (!auth?.token) { router.replace("/login"); return; }
    setOwner(auth.role === "agency");
    load();
  }, [router, load]);

  const folders = useMemo(() => Array.from(new Set((lib?.scripts ?? []).map((s) => s.folder).filter(Boolean))).sort(), [lib]);
  const accountName = (id: number | null) => (id === null ? "Everyone" : lib?.accounts.find((a) => a.id === id)?.name ?? "One creator");
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let list = (lib?.scripts ?? []).filter((s) =>
      (show === "archived" ? s.archived : !s.archived) &&
      (tab === "all" || tab === "finder" || s.kind === tab) &&
      (!folder || s.folder === folder) &&
      (!scope || String(s.account_id ?? "all") === scope) &&
      (show !== "favorites" || s.favorite) && (show !== "recent" || s.last_used_at) &&
      (!needle || [s.name, s.shortcut, s.folder, s.question, s.keywords, ...s.tags, ...s.steps.flatMap((x) => x.variants.map((v) => v.text))].join(" ").toLowerCase().includes(needle)));
    if (show === "recent") list = [...list].sort((a, b) => (b.last_used_at ?? "").localeCompare(a.last_used_at ?? ""));
    return list;
  }, [lib, q, tab, folder, scope, show]);

  // Stars, archive, order and the edit ticks show at once and go back if the server says no (lib/save.ts)
  const patch = (id: number, change: Partial<Script>) =>
    setLib((l) => l && { ...l, scripts: l.scripts.map((s) => (s.id === id ? { ...s, ...change } : s)) });
  const star = (s: Script) => saveNow({
    apply: () => patch(s.id, { favorite: !s.favorite }),
    send: () => scriptsApi.favorite(s.id, !s.favorite),
    undo: () => patch(s.id, { favorite: s.favorite }),
    failed: "The star was not saved. Try again.",
    refresh: load,
  });
  const archive = (s: Script) => saveNow({
    apply: () => patch(s.id, { archived: !s.archived }),
    send: () => scriptsApi.archive(s.id, !s.archived),
    undo: () => patch(s.id, { archived: s.archived }),
    saved: s.archived ? `Brought back "${s.name}".` : `Archived "${s.name}".`,
    refresh: load,
  });
  const reorder = (ids: number[]) => {
    if (!lib) return;
    const before = lib.scripts;
    const byId = new Map(before.map((s) => [s.id, s]));
    saveNow({
      apply: () => setLib((l) => l && { ...l, scripts: ids.flatMap((id) => byId.get(id) ?? []) }),
      send: () => scriptsApi.reorder(ids),
      undo: () => { setLib((l) => l && { ...l, scripts: before }); load(); },
      failed: "The new order was not saved. Try again.",
      refresh: load,
    });
  };
  // A copy needs its number from the server, so it shows when the server answers
  const duplicate = (s: Script) => saveNow({
    apply: () => {},
    send: () => scriptsApi.duplicate(s.id),
    undo: () => {},
    saved: `Copied "${s.name}".`,
    after: (copy) => setLib((l) => l && (l.scripts.some((x) => x.id === copy.id) ? l : { ...l, scripts: l.scripts.flatMap((x) => (x.id === s.id ? [x, copy] : [x])) })),
    refresh: load,
  });
  const setCanEdit = (chatter: { id: number; can_edit: boolean }, on: boolean) => {
    const tick = (value: boolean) => setLib((l) => l && { ...l, team: (l.team ?? []).map((c) => (c.id === chatter.id ? { ...c, can_edit: value } : c)) });
    saveNow({ apply: () => tick(on), send: () => scriptsApi.setPermission(chatter.id, on), undo: () => tick(chatter.can_edit), refresh: load });
  };
  const drop = (onto: number) => {
    if (drag === null || drag === onto || !lib) return;
    const ids = lib.scripts.map((s) => s.id).filter((id) => id !== drag);
    ids.splice(ids.indexOf(onto), 0, drag);
    setDrag(null);
    reorder(ids);
  };
  // Phones have no drag: move a script one place up or down among the rows on screen
  const nudge = (id: number, by: -1 | 1) => {
    if (!lib) return;
    const at = rows.findIndex((s) => s.id === id);
    const other = rows[at + by];
    if (at < 0 || !other) return;
    const ids = lib.scripts.map((s) => s.id);
    const a = ids.indexOf(id), b = ids.indexOf(other.id);
    [ids[a], ids[b]] = [ids[b], ids[a]];
    reorder(ids);
  };
  const exportCsv = async () => {
    try {
      const out = await scriptsApi.exportCsv();
      const url = URL.createObjectURL(new Blob([out.csv], { type: "text/csv" }));
      const a = document.createElement("a");
      a.href = url; a.download = out.filename; a.click();
      URL.revokeObjectURL(url);
    } catch (err) { setError(errorMessage(err, "Could not export")); }
  };

  const canEdit = !!lib?.can_edit;
  return (
    <AppShell
      title="Scripts & Games"
      description="Premade messages, step by step sequences and answers to common questions. A script only fills the message box. You always press send yourself."
      actions={canEdit ? (
        <>
          <Button onClick={() => setEditing({ id: null, body: blank(tab === "sequence" || tab === "faq" ? tab : "message") })}><Plus />New script</Button>
          <Button variant="outline" onClick={() => setTools("import")}>Import</Button>
          <Button variant="outline" onClick={exportCsv}>Export</Button>
          <Button variant="outline" onClick={() => setTools("voice")}>Creator voice</Button>
          {owner && <Button variant="outline" onClick={() => setTools("team")}>Who can edit</Button>}
        </>
      ) : undefined}
    >
      <SectionTabs label="Scripts & Games" tabs={scriptsAndGamesTabs("scripts")} />
      {error && <Notice className="mb-3" onRetry={load}>{error}</Notice>}
      {!lib ? (!error && <ListSkeleton rows={4} />) : (
        <>
          <div className="-mx-1 mb-3 flex gap-1 overflow-x-auto px-1" role="tablist" aria-label="Kinds of script">
            {TABS.filter(([t]) => t !== "finder" || canEdit).map(([t, label]) => (
              <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
                className={cn("h-10 shrink-0 rounded-lg px-3 text-sm font-medium", tab === t ? "bg-secondary text-secondary-foreground" : "text-muted-foreground hover:bg-accent")}>
                {label}
              </button>
            ))}
          </div>
          {tab === "finder" ? <Finder onSaved={load} /> : (
            <>
              <div className="mb-3 grid gap-2 sm:grid-cols-4">
                <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search scripts" aria-label="Search scripts" />
                <Select value={folder} onChange={(e) => setFolder(e.target.value)} aria-label="Folder">
                  <option value="">All folders</option>
                  {folders.map((f) => <option key={f}>{f}</option>)}
                </Select>
                <Select value={scope} onChange={(e) => setScope(e.target.value)} aria-label="Creator">
                  <option value="">All creators</option>
                  <option value="all">For everyone</option>
                  {lib.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </Select>
                <Select value={show} onChange={(e) => setShow(e.target.value as typeof show)} aria-label="Show">
                  <option value="">In use</option>
                  <option value="favorites">My favorites</option>
                  <option value="recent">I used recently</option>
                  <option value="archived">Archived</option>
                </Select>
              </div>
              {rows.length === 0 ? (
                <EmptyState title="No scripts here">{canEdit ? "Make one with New script, or change the filters." : "Your agency has not added scripts here yet."}</EmptyState>
              ) : (
                <ul className="divide-y overflow-hidden rounded-xl border bg-card">
                  {rows.map((s) => {
                    const test = s.steps.some((x) => x.variants.filter((v) => v.status !== "retired").length > 1);
                    return (
                      <li key={s.id} draggable={canEdit} onDragStart={() => setDrag(s.id)} onDragOver={(e) => e.preventDefault()} onDrop={() => drop(s.id)}
                        className={cn("flex items-center gap-1 px-2 max-md:flex-wrap max-md:pb-1", drag === s.id && "opacity-50")}>
                        {canEdit && <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-muted-foreground max-md:hidden" aria-hidden />}
                        <button type="button" onClick={() => setEditing({ id: s.id, body: toBody(s) })} className="min-w-0 flex-1 py-3 text-left max-md:basis-full max-md:pb-0">
                          <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="font-medium">{s.name}</span>
                            {s.shortcut && <span className="font-mono text-xs text-brand">/{s.shortcut}</span>}
                            <span className="rounded bg-secondary px-1.5 py-0.5 text-xs text-secondary-foreground">{KIND_LABEL[s.kind]}{s.kind === "sequence" ? `, ${s.steps.length} steps` : ""}</span>
                            {test && <span className="flex items-center gap-1 text-xs text-info"><FlaskConical className="h-3 w-3" />A/B test</span>}
                            {s.steps.some((x) => x.branch) && <span className="flex items-center gap-1 text-xs text-info"><GitBranch className="h-3 w-3" />Paths</span>}
                          </span>
                          <span className="line-clamp-1 text-sm text-muted-foreground">{s.steps[0]?.variants[0]?.text}</span>
                          <span className="text-xs text-muted-foreground">{[s.folder, accountName(s.account_id), ...s.tags.map((t) => `#${t}`)].filter(Boolean).join(" · ")}</span>
                        </button>
                        <Button variant="ghost" size="icon" className="max-md:ml-auto" aria-label={s.favorite ? "Remove from my favorites" : "Add to my favorites"} aria-pressed={s.favorite}
                          onClick={() => star(s)}>
                          <Star className={cn(s.favorite && "fill-primary text-primary")} />
                        </Button>
                        {canEdit && (
                          <span className="flex md:hidden">
                            <button type="button" aria-label={`Move ${s.name} up`} disabled={rows[0]?.id === s.id} onClick={() => nudge(s.id, -1)}
                              className="flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent disabled:opacity-30"><ChevronUp className="h-4 w-4" /></button>
                            <button type="button" aria-label={`Move ${s.name} down`} disabled={rows[rows.length - 1]?.id === s.id} onClick={() => nudge(s.id, 1)}
                              className="flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent disabled:opacity-30"><ChevronDown className="h-4 w-4" /></button>
                          </span>
                        )}
                        {canEdit && (
                          <>
                            <Button variant="ghost" size="icon" aria-label="Duplicate" title="Duplicate" onClick={() => duplicate(s)}><Copy /></Button>
                            <Button variant="ghost" size="icon" aria-label={s.archived ? "Bring back" : "Archive"} title={s.archived ? "Bring back" : "Archive"}
                              onClick={() => archive(s)}><Archive /></Button>
                          </>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}
          {editing && (
            <Editor key={editing.id ?? "new"} lib={lib} id={editing.id} start={editing.body} canEdit={canEdit}
              onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />
          )}
          {tools === "import" && <ImportDialog lib={lib} onClose={() => { setTools(""); load(); }} />}
          {tools === "voice" && <VoiceDialog lib={lib} onClose={() => { setTools(""); load(); }} />}
          {tools === "team" && (
            <Dialog open onOpenChange={() => setTools("")}>
              <DialogContent>
                <DialogHeader><DialogTitle>Who can edit scripts</DialogTitle></DialogHeader>
                <p className="mt-1 text-sm text-muted-foreground">You can always edit. Everyone on the team can use scripts. Tick the people who may also write and change them.</p>
                <ul className="mt-3 divide-y">
                  {(lib.team ?? []).map((c) => (
                    <li key={c.id}>
                      <label className="flex min-h-11 items-center gap-3">
                        <input type="checkbox" className="h-5 w-5 accent-[var(--primary)]" checked={c.can_edit} onChange={(e) => setCanEdit(c, e.target.checked)} />
                        {c.name}
                      </label>
                    </li>
                  ))}
                  {(lib.team ?? []).length === 0 && <li className="py-3 text-sm text-muted-foreground">No chatters yet.</li>}
                </ul>
              </DialogContent>
            </Dialog>
          )}
        </>
      )}
    </AppShell>
  );
}

function Numbers({ n }: { n?: ScriptNumbers }) {
  if (!n || !n.sends) return <span className="text-xs text-muted-foreground">Not sent yet</span>;
  return (
    <span className="text-xs text-muted-foreground">
      Sent {n.sends} · replies {pct(n.reply_rate)} · unlocks {pct(n.unlock_rate)} · <span className="text-success">{n.stars_per_send ?? 0} Stars per send</span>
    </span>
  );
}

/** The sequence drawn as a tree, for computers: one box per step, paths side by side. Click a box to jump to the step. */
function StepMap({ steps, names }: { steps: ScriptStep[]; names: Record<string, string> }) {
  const keys = new Set(steps.map((x) => x.key));
  const kids = (key: string | null | undefined) => steps.filter((x) => (key ? x.parent === key : !x.parent || !keys.has(x.parent)));
  const node = (step: ScriptStep, level: number): React.ReactNode => {
    const below = level < 20 ? kids(step.key) : [];
    const live = step.variants.filter((v) => v.status !== "retired");
    const attach = live[0]?.attach?.type;
    return (
      <li key={step.key} className="flex flex-col items-center">
        {level > 0 && <span className="h-3 w-px bg-border" aria-hidden />}
        <button type="button" onClick={() => document.getElementById(`step-${step.key}`)?.scrollIntoView({ behavior: "smooth", block: "center" })}
          className={cn("w-40 rounded-lg border bg-card px-2 py-1.5 text-left text-xs hover:border-info", step.branch && "border-t-4 border-t-info")}>
          {step.branch && <span className="block truncate font-medium text-info">If: {names[step.branch] ?? step.branch}</span>}
          <span className="block truncate font-medium">{step.title || `Step ${steps.indexOf(step) + 1}`}</span>
          <span className="line-clamp-2 text-muted-foreground">{live[0]?.text || "No words yet"}</span>
          <span className="mt-0.5 flex flex-wrap gap-1 text-[0.6875rem] text-muted-foreground">
            {live.length > 1 && <span className="flex items-center gap-0.5 text-info"><FlaskConical className="h-3 w-3" />A/B, {live.length} versions</span>}
            {attach && <span>{attach === "locked" ? "Locked media" : attach === "tip" ? "Tip request" : "Free media"}</span>}
          </span>
        </button>
        {below.length > 0 && (
          <>
            <span className="h-3 w-px bg-border" aria-hidden />
            <ul className={cn("flex items-start gap-3", below.length > 1 && "border-t border-border")}>{below.map((x) => node(x, level + 1))}</ul>
          </>
        )}
      </li>
    );
  };
  return (
    <div className="overflow-x-auto rounded-xl border bg-secondary/30 p-3 max-md:hidden" data-step-map>
      <p className="mb-2 text-xs text-muted-foreground">The map of this sequence. Paths sit side by side. Click a box to jump to that step below.</p>
      <ul className="flex w-max min-w-full items-start justify-center gap-3">{kids(null).map((x) => node(x, 0))}</ul>
    </div>
  );
}

function Editor({ lib, id, start, canEdit, onClose, onSaved }: {
  lib: ScriptLibrary; id: number | null; start: ScriptBody; canEdit: boolean; onClose: () => void; onSaved: () => void;
}) {
  const [body, setBody] = useState<ScriptBody>(start);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [stats, setStats] = useState<Awaited<ReturnType<typeof scriptsApi.stats>> | null>(null);
  const [history, setHistory] = useState<Awaited<ReturnType<typeof scriptsApi.versions>> | null>(null);
  const [vault, setVault] = useState<{ id: number; name: string; default_star_price?: number }[]>([]);

  useEffect(() => {
    if (id) scriptsApi.stats(id).then(setStats).catch(() => {});
    vaultApi.list().then((d) => setVault(d.items ?? [])).catch(() => {});
  }, [id]);

  const set = (patch: Partial<ScriptBody>) => setBody((b) => ({ ...b, ...patch }));
  const setStep = (i: number, patch: Partial<ScriptStep>) => setBody((b) => ({ ...b, steps: b.steps.map((x, n) => (n === i ? { ...x, ...patch } : x)) }));
  const setVariant = (i: number, j: number, patch: Partial<ScriptVariant>) =>
    setStep(i, { variants: body.steps[i].variants.map((v, n) => (n === j ? { ...v, ...patch } : v)) });
  const depth = (step: ScriptStep): number => {
    let d = 0;
    let cur: ScriptStep | undefined = step;
    while (cur?.parent && d < 20) { const p: string = cur.parent; cur = body.steps.find((x) => x.key === p); d += 1; }
    return d;
  };
  const label = (i: number) => body.steps[i].title || `Step ${i + 1}`;
  const addStep = (after: number, branch = "") => setBody((b) => {
    const steps = [...b.steps];
    let at = after + 1;
    // keep a step's own followers together: add after the last step under it
    const under = (k: string | undefined): boolean => !!k && (k === b.steps[after].key || under(b.steps.find((x) => x.key === k)?.parent ?? undefined));
    while (at < steps.length && under(steps[at].parent ?? undefined)) at += 1;
    steps.splice(at, 0, { key: `n${Date.now()}`, parent: b.steps[after].key, branch, title: "", note: "", variants: [{ text: "" }] });
    return { ...b, steps };
  });
  const removeStep = (i: number) => setBody((b) => {
    const gone = new Set([b.steps[i].key]);
    b.steps.forEach((x) => { if (x.parent && gone.has(x.parent)) gone.add(x.key); });
    return { ...b, steps: b.steps.filter((x) => !gone.has(x.key)) };
  });

  const save = async () => {
    setBusy(true); setError("");
    try {
      const clean = { ...body, steps: body.steps.map((x) => ({ ...x, id: typeof x.id === "number" ? x.id : undefined })) };
      if (id) await scriptsApi.update(id, clean); else await scriptsApi.create(clean);
      onSaved();
    } catch (err) { setError(errorMessage(err, "Could not save")); setBusy(false); }
  };
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try { await fn(); onSaved(); } catch (err) { setError(errorMessage(err, "That did not work")); setBusy(false); }
  };
  const [askDelete, setAskDelete] = useState(false);

  const isSeq = body.kind === "sequence";
  return (
    <>
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader><DialogTitle>{id ? (canEdit ? "Edit script" : body.name) : "New script"}</DialogTitle></DialogHeader>
        <fieldset disabled={!canEdit || busy} className="mt-3 space-y-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="text-sm">Kind
              <Select value={body.kind} onChange={(e) => set({ kind: e.target.value as Script["kind"] })}>
                <option value="message">Message (one message)</option>
                <option value="sequence">Sequence (steps in order, with paths)</option>
                <option value="faq">FAQ answer (suggested when a fan asks)</option>
              </Select>
            </label>
            <label className="text-sm">Name<Input value={body.name} onChange={(e) => set({ name: e.target.value })} maxLength={80} placeholder="Warm hello" /></label>
            {body.kind === "faq" && (
              <>
                <label className="text-sm">The question fans ask<Input value={body.question} onChange={(e) => set({ question: e.target.value })} placeholder="Do you do calls?" /></label>
                <label className="text-sm">Words that mean this question, with commas<Input value={body.keywords} onChange={(e) => set({ keywords: e.target.value })} placeholder="call, video call, facetime" /></label>
              </>
            )}
            {!isSeq && <label className="text-sm">Shortcut, typed after /<Input value={body.shortcut} onChange={(e) => set({ shortcut: e.target.value })} maxLength={30} placeholder="hello" /></label>}
            <div className="text-sm"><label htmlFor="script-folder">Folder</label>
              <FolderPicker id="script-folder" value={body.folder} onChange={(folder) => set({ folder })} folders={lib.scripts.map((s) => s.folder)} maxLength={40} disabled={!canEdit || busy} />
            </div>
            <label className="text-sm">Tags, with commas<Input value={body.tags.join(", ")} onChange={(e) => set({ tags: e.target.value.split(",").map((t) => t.trimStart()) })} /></label>
            <label className="text-sm">Who it is for
              <Select value={body.account_id ?? ""} onChange={(e) => set({ account_id: e.target.value ? Number(e.target.value) : null })}>
                <option value="">Every creator in the agency</option>
                {lib.accounts.map((a) => <option key={a.id} value={a.id}>Only {a.name}</option>)}
              </Select>
            </label>
          </div>
          <p className="rounded-lg bg-secondary/40 px-3 py-2 text-xs text-muted-foreground">
            Put a fan&apos;s details in with {lib.variables.map((v) => `{${v.key}}`).join(" ")}. Add a fallback after a bar: {"{nickname|you}"}.
            Offer several wordings with {"{Hey|Hi|Hello}"} and Starflow picks one each time, so messages do not all read the same.
          </p>

          {isSeq && body.steps.length > 1 && <StepMap steps={body.steps} names={lib.branches} />}

          <ol className="space-y-3">
            {body.steps.map((step, i) => (
              <li key={step.key} id={`step-${step.key}`} style={{ marginLeft: `${Math.min(depth(step), 4) * (typeof window !== "undefined" && window.innerWidth < 640 ? 12 : 28)}px` }}
                className={cn("rounded-xl border bg-card p-3", step.branch && "border-l-4 border-l-info")}>
                {isSeq && (
                  <div className="mb-2 grid gap-2 sm:grid-cols-3">
                    <label className="text-xs text-muted-foreground">Step name<Input value={step.title} onChange={(e) => setStep(i, { title: e.target.value })} placeholder={`Step ${i + 1}`} /></label>
                    {i > 0 && (
                      <>
                        <label className="text-xs text-muted-foreground">Comes after
                          <Select value={step.parent ?? ""} onChange={(e) => setStep(i, { parent: e.target.value })}>
                            {body.steps.slice(0, i).map((p, n) => <option key={p.key} value={p.key}>{label(n)}</option>)}
                          </Select>
                        </label>
                        <label className="text-xs text-muted-foreground">When
                          <Select value={step.branch} onChange={(e) => setStep(i, { branch: e.target.value })}>
                            <option value="">Always (the next step)</option>
                            {Object.entries(lib.branches).map(([k, v]) => <option key={k} value={k}>The fan: {v.toLowerCase()}</option>)}
                          </Select>
                        </label>
                      </>
                    )}
                  </div>
                )}
                {step.variants.map((v, j) => {
                  const live = step.variants.filter((x) => x.status !== "retired").length;
                  return (
                    <div key={j} className={cn("mb-2", v.status === "retired" && "opacity-60")}>
                      {step.variants.length > 1 && (
                        <div className="mb-1 flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-semibold">Version {"ABCDE"[j]}</span>
                          {v.status === "winner" && <span className="flex items-center gap-1 text-success"><Trophy className="h-3 w-3" />Winner</span>}
                          {v.status === "retired" && <span>Retired</span>}
                          <Numbers n={v.id ? stats?.variants[String(v.id)] : undefined} />
                          {v.id && v.status !== "winner" && <button type="button" className="text-brand underline" onClick={() => run(() => scriptsApi.variantStatus(v.id!, "winner"))}>Declare winner</button>}
                          {v.id && v.status !== "retired" && live > 1 && <button type="button" className="text-brand underline" onClick={() => run(() => scriptsApi.variantStatus(v.id!, "retired"))}>Retire</button>}
                          {v.id && v.status !== "active" && <button type="button" className="text-brand underline" onClick={() => run(() => scriptsApi.variantStatus(v.id!, "active"))}>Test again</button>}
                          {!v.id && <button type="button" className="text-destructive underline" onClick={() => setStep(i, { variants: step.variants.filter((_, n) => n !== j) })}>Remove</button>}
                        </div>
                      )}
                      <Textarea rows={3} value={v.text} onChange={(e) => setVariant(i, j, { text: e.target.value })} maxLength={4000}
                        placeholder={body.kind === "faq" ? "The answer" : "The message"} aria-label={`Message, version ${"ABCDE"[j]}`} />
                      <div className="mt-1 grid gap-2 sm:grid-cols-3">
                        <Select aria-label="Attach" value={v.attach?.type ?? ""} onChange={(e) => setVariant(i, j, {
                          attach: e.target.value ? { type: e.target.value as "locked" | "tip" | "media", ask: e.target.value !== "media", stars: null } : null })}>
                          <option value="">Text only</option>
                          <option value="locked">With locked media from the vault</option>
                          <option value="tip">With a tip request</option>
                          <option value="media">With a free photo or video from the vault</option>
                        </Select>
                        {(v.attach?.type === "locked" || v.attach?.type === "media") && (
                          <Select aria-label="Vault item" value={v.attach.vault_item_id ?? ""} onChange={(e) => setVariant(i, j, { attach: { ...v.attach!, vault_item_id: Number(e.target.value) } })}>
                            <option value="">Pick the item</option>
                            {vault.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                          </Select>
                        )}
                        {v.attach && v.attach.type !== "media" && (
                          <Select aria-label="Price" value={v.attach.ask ? "ask" : "fixed"} onChange={(e) => setVariant(i, j, { attach: { ...v.attach!, ask: e.target.value === "ask", stars: e.target.value === "ask" ? null : 50 } })}>
                            <option value="ask">Ask the amount at send</option>
                            <option value="fixed">Fixed amount</option>
                          </Select>
                        )}
                        {v.attach && v.attach.type !== "media" && !v.attach.ask && (
                          <Input type="number" min={1} max={10000} aria-label="Stars" value={v.attach.stars ?? ""} onChange={(e) => setVariant(i, j, { attach: { ...v.attach!, stars: Number(e.target.value) } })} />
                        )}
                      </div>
                    </div>
                  );
                })}
                {step.variants.length === 1 && <Numbers n={step.id ? stats?.steps[String(step.id)] : undefined} />}
                {isSeq && <label className="mt-2 block text-xs text-muted-foreground">Note for the chatter (the fan never sees it)<Input value={step.note} onChange={(e) => setStep(i, { note: e.target.value })} maxLength={500} placeholder="Wait for a reply before this step" /></label>}
                {canEdit && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {step.variants.length < 5 && <Button type="button" variant="outline" size="sm" onClick={() => setStep(i, { variants: [...step.variants, { text: "" }] })}><FlaskConical />Add a version to test</Button>}
                    {isSeq && <Button type="button" variant="outline" size="sm" onClick={() => addStep(i)}><Plus />Next step</Button>}
                    {isSeq && <Button type="button" variant="outline" size="sm" onClick={() => addStep(i, "paid")}><GitBranch />Add a path</Button>}
                    {isSeq && i > 0 && <Button type="button" variant="danger" size="sm" onClick={() => removeStep(i)}><Trash2 />Remove step</Button>}
                  </div>
                )}
              </li>
            ))}
          </ol>
          {isSeq && <p className="text-xs text-muted-foreground">A sequence never sends itself. In a chat it shows the next step above the message box, and the chatter taps to load it, can change it, and presses send.</p>}
        </fieldset>
        {stats && stats.total.sends > 0 && (
          <div className="mt-3 rounded-lg border p-3 text-sm">
            <div className="font-medium">How it is doing</div>
            <Numbers n={stats.total} />
            <ul className="mt-1 text-xs text-muted-foreground">{stats.people.map((p) => <li key={p.name}>{p.name}: sent {p.sends}, {p.stars} Stars</li>)}</ul>
          </div>
        )}
        {history && (
          <div className="mt-3 rounded-lg border p-3 text-sm">
            <div className="font-medium">Earlier versions</div>
            {history.versions.length === 0 ? <p className="text-muted-foreground">This script has not been changed yet.</p> : (
              <ul className="divide-y">
                {history.versions.map((v) => (
                  <li key={v.version} className="flex items-center gap-2 py-2">
                    <span className="min-w-0 flex-1">
                      <span className="block">Version {v.version}{v.saved_by ? `, by ${v.saved_by}` : ""}{v.created_at ? `, replaced ${new Date(v.created_at).toLocaleString()}` : ""}</span>
                      <span className="line-clamp-1 text-xs text-muted-foreground">{v.preview}</span>
                    </span>
                    <Button variant="outline" size="sm" onClick={() => run(() => scriptsApi.restore(id!, v.version))}>Restore</Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {error && <Notice className="mt-3">{error}</Notice>}
        {canEdit && (
          <div className="mt-4 flex flex-wrap gap-2">
            <Button onClick={save} disabled={busy}>Save</Button>
            {id && <Button variant="outline" onClick={() => scriptsApi.versions(id).then(setHistory).catch(() => {})}><History />History</Button>}
            {id && lib.accounts.length > 1 && (
              <Select className="w-auto" aria-label="Copy to another creator" value="" onChange={(e) => e.target.value && run(() => scriptsApi.duplicate(id, Number(e.target.value)))}>
                <option value="">Copy to a creator...</option>
                {lib.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </Select>
            )}
            {id && <Button variant="danger" onClick={() => setAskDelete(true)}><Trash2 />Delete</Button>}
          </div>
        )}
      </DialogContent>
    </Dialog>
    <ConfirmDialog
      open={askDelete}
      title="Delete this script for good?"
      description="Its past numbers are kept."
      confirmLabel="Delete"
      onConfirm={async () => { if (id) await run(() => scriptsApi.remove(id)); }}
      onClose={() => setAskDelete(false)}
    />
    </>
  );
}

function Finder({ onSaved }: { onSaved: () => void }) {
  const [groups, setGroups] = useState<FaqGroup[] | null>(null);
  const [looked, setLooked] = useState(0);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<number[]>([]);

  useEffect(() => {
    scriptsApi.faqFinder().then((r) => { setGroups(r.groups); setLooked(r.looked_at); }).catch((err) => setError(errorMessage(err, "Could not look through the chats")));
  }, []);

  if (error) return <Notice>{error}</Notice>;
  if (!groups) return <Loading>Looking through the last 90 days of chats...</Loading>;
  return (
    <div>
      <p className="mb-3 text-sm text-muted-foreground">
        Starflow read {looked} questions fans asked in the last 90 days and grouped the ones that ask the same thing, with the answers your team gave most.
        This is done by matching words on Starflow&apos;s own server. No fan message is sent to any outside service.
      </p>
      {groups.length === 0 ? (
        <EmptyState title="No repeated questions yet">A question shows up here once at least two fans have asked it.</EmptyState>
      ) : (
        <ul className="space-y-3">
          {groups.map((g, i) => (
            <li key={i} className="rounded-xl border bg-card p-3">
              <div className="flex flex-wrap items-baseline gap-2">
                <MessageSquareText className="h-4 w-4 shrink-0 self-center text-info" />
                <span className="font-medium">{g.question}</span>
                <span className="text-xs text-muted-foreground">asked {g.asked} times by {g.fans} fans</span>
                {(g.have_faq || saved.includes(i)) && <span className="text-xs text-success">You have an FAQ answer for this</span>}
              </div>
              {g.other_wordings.length > 0 && <p className="mt-1 text-xs text-muted-foreground">Also asked as: {g.other_wordings.join(" / ")}</p>}
              {g.answers.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">No text answer was found for this one.</p> : (
                <ul className="mt-2 space-y-1">
                  {g.answers.map((a) => (
                    <li key={a.message_id} className="flex items-center gap-2 rounded-lg bg-secondary/40 px-3 py-2">
                      <span className="min-w-0 flex-1 text-sm">{a.text} <span className="text-xs text-muted-foreground">(answered this way {a.times} {a.times === 1 ? "time" : "times"})</span></span>
                      <Button size="sm" variant="outline" onClick={() => scriptsApi.faqFromMessage(a.message_id, g.question).then(() => { setSaved((s) => [...s, i]); onSaved(); }).catch((err) => setError(errorMessage(err, "Could not save")))}>
                        Save as FAQ answer
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ImportDialog({ lib, onClose }: { lib: ScriptLibrary; onClose: () => void }) {
  const [text, setText] = useState("");
  const [account, setAccount] = useState("");
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  const [busy, run] = useBusy();
  const go = async () => {
    setError("");
    try {
      const r = await scriptsApi.importText(text, account ? Number(account) : null);
      setResult(`Added ${r.imported} ${r.imported === 1 ? "script" : "scripts"}.${r.skipped.length ? ` Skipped ${r.skipped.length}: ${r.skipped.map((s) => `number ${s.row} (${s.why})`).join("; ")}` : ""}`);
      setText("");
    } catch (err) { setError(errorMessage(err, "Could not import")); }
  };
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader><DialogTitle>Import scripts</DialogTitle></DialogHeader>
        <p className="mt-1 text-sm text-muted-foreground">
          Paste your messages with an empty line between them. Start one with /shortcut on its own line to give it a shortcut. Write Q: and A: lines to make an FAQ answer.
          You can also paste or pick a CSV file, such as one made with Export.
        </p>
        <Textarea className="mt-3" rows={10} value={text} onChange={(e) => setText(e.target.value)} placeholder={"/hello\nHey {nickname|you}, how is your day?\n\nQ: Do you do calls?\nA: No calls, but I love chatting here"} aria-label="Scripts to import" />
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <Input type="file" accept=".csv,.txt,text/csv,text/plain" aria-label="CSV or text file" onChange={(e) => e.target.files?.[0]?.text().then(setText)} />
          <Select value={account} onChange={(e) => setAccount(e.target.value)} aria-label="Who they are for">
            <option value="">For every creator</option>
            {lib.accounts.map((a) => <option key={a.id} value={a.id}>Only {a.name}</option>)}
          </Select>
        </div>
        {result && <Notice tone="success" className="mt-3">{result}</Notice>}
        {error && <Notice className="mt-3">{error}</Notice>}
        <Button className="mt-4" onClick={() => run(go)} disabled={!text.trim() || busy}>{busy ? "Importing..." : "Import"}</Button>
      </DialogContent>
    </Dialog>
  );
}

function VoiceDialog({ lib, onClose }: { lib: ScriptLibrary; onClose: () => void }) {
  const [account, setAccount] = useState(lib.accounts[0]?.id ?? 0);
  const found = lib.personas.find((p) => p.account_id === account);
  const [form, setForm] = useState({ tone: found?.tone ?? "", emojis: found?.emojis ?? "", never_say: found?.never_say ?? "", notes: found?.notes ?? "" });
  const [note, setNote] = useState("");
  const pick = (id: number) => {
    const p = lib.personas.find((x) => x.account_id === id);
    setAccount(id); setNote("");
    setForm({ tone: p?.tone ?? "", emojis: p?.emojis ?? "", never_say: p?.never_say ?? "", notes: p?.notes ?? "" });
  };
  const field = (key: keyof typeof form, label: string, hint: string) => (
    <label className="mt-2 block text-sm">{label}
      <Textarea rows={2} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} placeholder={hint} />
    </label>
  );
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader><DialogTitle>Creator voice</DialogTitle></DialogHeader>
        <p className="mt-1 text-sm text-muted-foreground">Notes on how each creator writes. Chatters see them beside the message box in her chats.</p>
        {lib.accounts.length === 0 ? <p className="mt-3 text-sm">Connect an account first.</p> : (
          <>
            <Select className="mt-3" value={account} onChange={(e) => pick(Number(e.target.value))} aria-label="Creator">
              {lib.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </Select>
            {field("tone", "Tone", "Warm and playful, short messages, lower case")}
            {field("emojis", "Emojis she uses", "🙂 and ✨, never more than one per message")}
            {field("never_say", "Things she never says", "Never says babe. Never talks about meeting.")}
            {field("notes", "Anything else", "From Texas, has a dog called Milo")}
            {note && <Notice tone="success" className="mt-3">{note}</Notice>}
            <Button className="mt-4" onClick={() => scriptsApi.savePersona(account, form).then(() => setNote("Saved.")).catch((err) => setNote(errorMessage(err, "Could not save")))}>Save</Button>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
