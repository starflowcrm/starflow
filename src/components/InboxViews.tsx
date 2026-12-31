"use client";

import { useState } from "react";
import {
  ArrowDown, ArrowUp, Ban, Clock, Copy, Crown, Eye, Filter as FilterIcon, Flame, Gem, Gift, Heart, Lock, Moon,
  Pencil, Plus, Settings2, Sparkles, Star, Tag, Trash2, User, Zap, type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/input";
import { Notice } from "@/components/ui/states";
import {
  errorMessage, inboxApi, teamworkApi,
  type InboxCategory, type InboxCondition, type InboxFilter, type InboxSetup, type OrganizeInput,
} from "@/lib/api";
import { cn } from "@/lib/utils";
import type { Conversation } from "@/components/ConversationList";

const ICONS: Record<string, LucideIcon> = {
  tag: Tag, star: Star, crown: Crown, gem: Gem, heart: Heart, sparkles: Sparkles, clock: Clock, moon: Moon,
  ban: Ban, flame: Flame, gift: Gift, filter: FilterIcon, user: User, zap: Zap, eye: Eye, lock: Lock,
};

// Brand palette only
export const CHIP_COLORS: Record<string, string> = {
  blue: "border-info/40 bg-info/15 text-info",
  orange: "border-primary/40 bg-primary/15 text-brand",
  olive: "border-success/40 bg-success/15 text-success",
  gray: "border-border bg-muted text-muted-foreground",
  red: "border-destructive/40 bg-destructive/10 text-destructive",
  indigo: "border-border bg-secondary text-secondary-foreground",
};

export function LookIcon({ icon, className }: { icon: string; className?: string }) {
  const Icon = ICONS[icon] ?? Tag;
  return <Icon className={cn("h-3.5 w-3.5 shrink-0", className)} />;
}

export const SORTS: { key: string; label: string }[] = [
  { key: "newest", label: "Newest message" },
  { key: "unread", label: "Unread first" },
  { key: "spender", label: "Highest spender" },
  { key: "waiting", label: "Longest waiting" },
  { key: "last_purchase", label: "Last purchase" },
];

/** The row of tabs above the list: quick views, categories, then smart and saved filters. */
export function ViewBar({
  setup, view, onView, sort, onSort, isChatter, onNewFilter, onManage, selecting, onToggleSelect, total,
}: {
  setup: InboxSetup | null;
  view: string;
  onView: (view: string) => void;
  sort: string;
  onSort: (sort: string) => void;
  isChatter: boolean;
  onNewFilter: () => void;
  onManage: () => void;
  selecting: boolean;
  onToggleSelect: () => void;
  total: number | null;
}) {
  const counts = setup?.counts;
  const chip = (key: string, label: string, count?: number, color = "blue", icon?: string, title?: string) => {
    const active = view === key;
    return (
      <button
        key={key}
        type="button"
        title={title}
        aria-pressed={active}
        onClick={() => onView(key)}
        className={cn(
          "flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors touch:h-10",
          active ? cn(CHIP_COLORS[color] ?? CHIP_COLORS.blue, "font-medium") : "text-muted-foreground hover:bg-accent/60"
        )}
      >
        {icon && <LookIcon icon={icon} />}
        {label}
        {count !== undefined && <span className="tabular-nums opacity-70">{count}</span>}
      </button>
    );
  };
  return (
    <div className="space-y-2">
      <div className="-mx-3 flex gap-1.5 overflow-x-auto overscroll-x-contain px-3 pb-1 sm:max-h-[5.75rem] sm:flex-wrap sm:overflow-y-auto" role="group" aria-label="Views">
        {chip("open", "Open", counts?.all)}
        {chip("unread", "Unread", counts?.unread)}
        {chip("unassigned", "Unassigned")}
        {isChatter && chip("mine", "Mine")}
        {setup?.categories.map((c) => chip(`c:${c.id}`, c.name, counts?.categories[String(c.id)] ?? 0, c.color, c.icon, "Category: your team puts fans here by hand"))}
        {setup?.filters.map((f) => chip(
          `f:${f.id}`, f.name, counts?.filters[String(f.id)] ?? 0, f.color, f.icon,
          f.smart ? "Smart category: fills itself from a rule" : f.shared ? "Shared filter" : "Your private filter"))}
        {chip("closed", "Closed")}
        {chip("archived", "Archived")}
        {chip("snoozed", "Snoozed", counts?.snoozed || undefined, "gray", "clock", "Chats you snoozed. They come back to the top of your list when their time is up.")}
        <button type="button" onClick={onNewFilter} className="flex h-9 shrink-0 items-center gap-1 rounded-full border border-dashed px-3 text-sm text-muted-foreground hover:bg-accent/60 touch:h-10">
          <Plus className="h-3.5 w-3.5" /> Filter
        </button>
      </div>
      <div className="flex items-center gap-1.5">
        <Select aria-label="Sort chats" title="The order of the list. Pinned chats always stay on top." value={sort} onChange={(e) => onSort(e.target.value)} className="h-9 min-w-0 flex-1 text-sm touch:h-10">
          <option value="">Sort: view default</option>
          {SORTS.map((s) => <option key={s.key} value={s.key}>Sort: {s.label}</option>)}
        </Select>
        {total !== null && <span className="shrink-0 px-1 text-xs tabular-nums text-muted-foreground">{total} chats</span>}
        <Button variant={selecting ? "secondary" : "ghost"} size="sm" onClick={onToggleSelect} title="Pick several chats, then set a category or tags on all of them">
          {selecting ? "Done" : "Select"}
        </Button>
        <Button variant="ghost" size="icon" onClick={onManage} aria-label="Categories, filters and help" title="Categories, filters and what the badges mean"><Settings2 /></Button>
      </div>
    </div>
  );
}

function LookPicker({ setup, color, icon, onChange }: {
  setup: InboxSetup; color: string; icon: string; onChange: (look: { color: string; icon: string }) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Color">
        {setup.colors.map((c) => (
          <button key={c} type="button" aria-label={c} aria-pressed={color === c} onClick={() => onChange({ color: c, icon })}
            className={cn("h-9 w-9 rounded-full border-2", CHIP_COLORS[c], color === c ? "ring-2 ring-ring" : "")} />
        ))}
      </div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Icon">
        {setup.icons.map((i) => (
          <button key={i} type="button" aria-label={i} aria-pressed={icon === i} onClick={() => onChange({ color, icon: i })}
            className={cn("flex h-9 w-9 items-center justify-center rounded-lg border", icon === i ? CHIP_COLORS[color] : "text-muted-foreground")}>
            <LookIcon icon={i} className="h-4 w-4" />
          </button>
        ))}
      </div>
    </div>
  );
}

type Kind = "category" | "text" | "number" | "days" | "minutes" | "bool" | "assigned" | "account" | "status" | "custom";
const FIELDS: { field: string; label: string; kind: Kind; ops: [string, string][]; yes?: string; no?: string }[] = [
  { field: "category", label: "Category", kind: "category", ops: [["is", "is"], ["is_not", "is not"]] },
  { field: "tag", label: "Tag", kind: "text", ops: [["has", "has"], ["has_not", "does not have"]] },
  { field: "spend", label: "Total spent (Stars)", kind: "number", ops: [["over", "over"], ["under", "under"], ["between", "between"]] },
  { field: "purchases", label: "Number of purchases", kind: "number", ops: [["over", "more than"], ["under", "fewer than"]] },
  { field: "never_bought", label: "Never bought", kind: "bool", ops: [["is", "is"]] },
  { field: "last_purchase", label: "Last purchase", kind: "days", ops: [["within", "in the last"], ["older", "more than"]] },
  { field: "last_active", label: "Fan last wrote", kind: "days", ops: [["within", "in the last"], ["older", "more than"]] },
  { field: "first_seen", label: "First seen", kind: "days", ops: [["within", "in the last"], ["older", "more than"]] },
  { field: "unread", label: "Unread", kind: "bool", ops: [["is", "is"]] },
  { field: "waiting", label: "Waiting for a reply", kind: "minutes", ops: [["over", "longer than"]] },
  { field: "unpaid_offer", label: "Unpaid offer waiting", kind: "bool", ops: [["is", "is"]] },
  { field: "bot_window", label: "24h bot window", kind: "bool", ops: [["is", "is"]], yes: "Open", no: "Closed" },
  { field: "assigned", label: "Assigned chatter", kind: "assigned", ops: [["is", "is"]] },
  { field: "account", label: "Account", kind: "account", ops: [["is", "is"]] },
  { field: "pinned", label: "Pinned", kind: "bool", ops: [["is", "is"]] },
  { field: "muted", label: "Muted", kind: "bool", ops: [["is", "is"]] },
  { field: "archived", label: "Archived", kind: "bool", ops: [["is", "is"]] },
  { field: "do_not_message", label: "Do not message", kind: "bool", ops: [["is", "is"]] },
  { field: "has_notes", label: "Has notes", kind: "bool", ops: [["is", "is"]] },
  { field: "status", label: "Chat status", kind: "status", ops: [["is", "is"]] },
  { field: "text", label: "Name or username", kind: "text", ops: [["has", "contains"]] },
  { field: "snoozed", label: "Snoozed by me", kind: "bool", ops: [["is", "is"]] },
  { field: "custom", label: "Fan detail (your own fields)", kind: "custom", ops: [["has", "contains"], ["is_set", "is filled in"], ["is_empty", "is empty"]] },
];
const fieldDef = (field: string) => FIELDS.find((f) => f.field === field) ?? FIELDS[0];

function startValue(kind: Kind, isChatter: boolean): unknown {
  if (kind === "bool") return true;
  if (kind === "number") return 100;
  if (kind === "days") return 7;
  if (kind === "minutes") return 10;
  if (kind === "assigned") return isChatter ? "me" : "none";
  if (kind === "status") return "open";
  if (kind === "text") return "";
  if (kind === "custom") return { text: "" };
  return null;
}

export interface NameOption { id: number; name: string }

/** Build or change a filter. Filter plus sort saved together is a saved view. */
export function FilterDialog({
  setup, initial, canShare, isChatter, chatters, accounts, onClose, onSaved,
}: {
  setup: InboxSetup;
  initial: InboxFilter | null;
  canShare: boolean;
  isChatter: boolean;
  chatters: NameOption[];
  accounts: NameOption[];
  onClose: () => void;
  onSaved: (filter: InboxFilter) => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [look, setLook] = useState({ color: initial?.color ?? "blue", icon: initial?.icon ?? "filter" });
  const [shared, setShared] = useState(initial?.shared ?? false);
  const [match, setMatch] = useState<string>(initial?.match ?? "all");
  const [sort, setSort] = useState(initial?.sort ?? "");
  const [conditions, setConditions] = useState<InboxCondition[]>(
    initial?.conditions.length ? initial.conditions : [{ field: "spend", op: "over", value: 100 }]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const change = (index: number, next: Partial<InboxCondition>) =>
    setConditions((prev) => prev.map((c, i) => (i === index ? { ...c, ...next } : c)));

  const save = async () => {
    setBusy(true);
    setError("");
    try {
      const body = { name, ...look, shared, match, conditions, sort: sort || null };
      onSaved(initial ? await inboxApi.editFilter(initial.id, body) : await inboxApi.addFilter(body));
    } catch (err) {
      setError(errorMessage(err, "Could not save the filter"));
    } finally {
      setBusy(false);
    }
  };

  const valueInput = (c: InboxCondition, index: number) => {
    const def = fieldDef(c.field);
    const number = (value: unknown, set: (n: number) => void, label: string) => (
      <Input type="number" inputMode="numeric" min={0} aria-label={label} value={String(value ?? "")} onChange={(e) => set(Number(e.target.value))} className="w-24" />
    );
    if (def.kind === "bool") {
      return (
        <Select aria-label="Value" value={c.value ? "1" : "0"} onChange={(e) => change(index, { value: e.target.value === "1" })} className="w-28">
          <option value="1">{def.yes ?? "Yes"}</option><option value="0">{def.no ?? "No"}</option>
        </Select>
      );
    }
    if (def.kind === "category") {
      return (
        <Select aria-label="Category" value={c.value === null ? "" : String(c.value)} onChange={(e) => change(index, { value: e.target.value ? Number(e.target.value) : null })} className="min-w-0 flex-1">
          <option value="">No category</option>
          {setup.categories.map((cat) => <option key={cat.id} value={cat.id}>{cat.name}</option>)}
        </Select>
      );
    }
    if (def.kind === "assigned") {
      return (
        <Select aria-label="Chatter" value={String(c.value)} onChange={(e) => change(index, { value: /^\d+$/.test(e.target.value) ? Number(e.target.value) : e.target.value })} className="min-w-0 flex-1">
          <option value="none">Nobody (unassigned)</option>
          <option value="any">Anybody</option>
          {isChatter && <option value="me">Me</option>}
          {chatters.map((ch) => <option key={ch.id} value={ch.id}>{ch.name}</option>)}
        </Select>
      );
    }
    if (def.kind === "account") {
      return (
        <Select aria-label="Account" value={String(c.value ?? "")} onChange={(e) => change(index, { value: Number(e.target.value) })} className="min-w-0 flex-1">
          {c.value === null && <option value="">Pick an account</option>}
          {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </Select>
      );
    }
    if (def.kind === "status") {
      return (
        <Select aria-label="Status" value={String(c.value)} onChange={(e) => change(index, { value: e.target.value })} className="w-28">
          <option value="open">Open</option><option value="closed">Closed</option>
        </Select>
      );
    }
    if (def.kind === "custom") {
      const v = (c.value && typeof c.value === "object" ? c.value : {}) as { field?: number; text?: string };
      return (
        <span className="flex min-w-0 flex-1 items-center gap-1.5">
          <Select aria-label="Fan field" value={String(v.field ?? "")} onChange={(e) => change(index, { value: { field: Number(e.target.value), text: v.text ?? "" } })} className="min-w-0 flex-1">
            {v.field === undefined && <option value="">Pick a field</option>}
            {(setup.fields ?? []).map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </Select>
          {c.op === "has" && <Input aria-label="Text to look for" value={v.text ?? ""} onChange={(e) => change(index, { value: { ...v, text: e.target.value } })} className="min-w-0 flex-1" />}
        </span>
      );
    }
    if (def.kind === "text") {
      return <Input aria-label="Text" value={String(c.value ?? "")} onChange={(e) => change(index, { value: e.target.value })} className="min-w-0 flex-1" />;
    }
    if (c.op === "between") {
      const pair = Array.isArray(c.value) ? (c.value as number[]) : [0, 1000];
      return (
        <span className="flex items-center gap-1.5">
          {number(pair[0], (n) => change(index, { value: [n, pair[1]] }), "From")}
          <span className="text-sm text-muted-foreground">and</span>
          {number(pair[1], (n) => change(index, { value: [pair[0], n] }), "To")}
        </span>
      );
    }
    return (
      <span className="flex items-center gap-1.5">
        {number(c.value, (n) => change(index, { value: n }), "Number")}
        {def.kind === "days" && <span className="text-sm text-muted-foreground">days{c.op === "older" ? " ago" : ""}</span>}
        {def.kind === "minutes" && <span className="text-sm text-muted-foreground">minutes</span>}
      </span>
    );
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{initial ? "Edit filter" : "New filter"}</DialogTitle>
          <DialogDescription>
            A filter is a saved way of looking at the inbox. It shows as a tab with a live count. It only shows chats; it can never message the fans in it.
          </DialogDescription>
        </DialogHeader>
        <div className="mt-4 space-y-4">
          <Input aria-label="Filter name" placeholder="Name, for example: Spent 100+, waiting" maxLength={30} value={name} onChange={(e) => setName(e.target.value)} />
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Show chats that match</span>
            <Select aria-label="Match" value={match} onChange={(e) => setMatch(e.target.value)} className="w-40">
              <option value="all">all of these</option><option value="any">any of these</option>
            </Select>
          </div>
          <ul className="space-y-2">
            {conditions.map((c, index) => {
              const def = fieldDef(c.field);
              return (
                <li key={index} className="flex flex-wrap items-center gap-1.5 rounded-lg border p-2">
                  <Select aria-label="What to look at" value={c.field} onChange={(e) => {
                    const next = fieldDef(e.target.value);
                    change(index, { field: next.field, op: next.ops[0][0], value: startValue(next.kind, isChatter) });
                  }} className="min-w-0 flex-1 basis-40">
                    {FIELDS.map((f) => <option key={f.field} value={f.field}>{f.label}</option>)}
                  </Select>
                  {def.ops.length > 1 && (
                    <Select aria-label="How" value={c.op} onChange={(e) => change(index, {
                      op: e.target.value, value: e.target.value === "between" ? [0, 1000] : Array.isArray(c.value) ? 100 : c.value })} className="w-36">
                      {def.ops.map(([op, label]) => <option key={op} value={op}>{label}</option>)}
                    </Select>
                  )}
                  {valueInput(c, index)}
                  <Button variant="ghost" size="icon" aria-label="Remove this condition" disabled={conditions.length === 1}
                    onClick={() => setConditions((prev) => prev.filter((_, i) => i !== index))}><Trash2 /></Button>
                </li>
              );
            })}
          </ul>
          <Button variant="outline" size="sm" onClick={() => setConditions((prev) => [...prev, { field: "unread", op: "is", value: true }])}>
            <Plus /> Add condition
          </Button>
          <div className="space-y-1">
            <Select aria-label="Sort for this filter" value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="">Sort: newest message (default)</option>
              {SORTS.map((s) => <option key={s.key} value={s.key}>Sort: {s.label}</option>)}
            </Select>
            <p className="text-xs text-muted-foreground">The sort is saved with the filter, so the tab always opens in this order.</p>
          </div>
          <LookPicker setup={setup} color={look.color} icon={look.icon} onChange={setLook} />
          {canShare ? (
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1 h-4 w-4" checked={shared} onChange={(e) => setShared(e.target.checked)} />
              <span>Share with the whole agency<span className="block text-xs text-muted-foreground">Off: only you see this tab. On: every chatter sees it, for the accounts they work on.</span></span>
            </label>
          ) : (
            <p className="text-xs text-muted-foreground">This filter is private to you. Only the agency owner can share a filter with everyone.</p>
          )}
          {error && <Notice>{error}</Notice>}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
            <Button onClick={save} disabled={busy || !name.trim()}>{busy ? "Saving..." : "Save filter"}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

const LEGEND: [string, string][] = [
  ["Time on the right", "How long ago the fan last wrote."],
  ["Stars and dollars", "Everything this fan has paid through Starflow. The dollar figure is an estimate at the usual Stars rate."],
  ["Offer unpaid", "You sent locked media or a tip request in the last 7 days and the fan has not paid it yet."],
  ["Waiting", "The fan wrote last and nobody has answered. The timer is how long they have been waiting."],
  ["Bot window", "The creator's bot may write to a fan for 24 hours after the fan's last message. This shows when under 6 hours are left."],
  ["Pin", "Keeps a chat on top through every filter and sort. Your pins are yours alone; the owner can also pin for the whole team."],
  ["Do not message", "Starflow refuses to send anything to this fan until the flag is turned off."],
  ["Muted", "The chat stays in the list but looks quiet. Archived chats leave the list until you open the Archived tab."],
  ["Category and tags", "One category per fan, set by hand. Tags are free labels, as many as you like."],
  ["Smart category", "A tab that fills itself from a rule, like Gone quiet. Edit it to change the numbers."],
  ["One grey tick, in an open chat", "Your message was sent and the fan has not read it yet. Hover over the tick, or tap it, to see this in words."],
  ["Two blue ticks, in an open chat", "The fan has read your message."],
];

/** Categories, filters and the explainer for everything a row shows. */
export function ManageDialog({
  setup, canManage, onClose, onEditFilter, onChanged,
}: {
  setup: InboxSetup;
  canManage: boolean;
  onClose: () => void;
  onEditFilter: (filter: InboxFilter) => void;
  onChanged: () => void;
}) {
  const [editing, setEditing] = useState<InboxCategory | { id: null; name: string; color: string; icon: string } | null>(null);
  const [error, setError] = useState("");

  const run = async (action: () => Promise<unknown>) => {
    setError("");
    try { await action(); onChanged(); } catch (err) { setError(errorMessage(err, "That did not work")); }
  };
  const move = (index: number, step: number) => {
    const ids = setup.filters.map((f) => f.id);
    const to = index + step;
    if (to < 0 || to >= ids.length) return;
    [ids[index], ids[to]] = [ids[to], ids[index]];
    run(() => inboxApi.reorderFilters(ids));
  };
  const saveCategory = () => {
    if (!editing) return;
    const body = { name: editing.name, color: editing.color, icon: editing.icon };
    run(async () => {
      if (editing.id === null) await inboxApi.addCategory(body); else await inboxApi.editCategory(editing.id, body);
      setEditing(null);
    });
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader><DialogTitle>Inbox setup</DialogTitle></DialogHeader>
        {error && <Notice className="mt-3">{error}</Notice>}
        <h3 className="mt-4 text-sm font-semibold">Categories</h3>
        <p className="text-xs text-muted-foreground">Each fan sits in one category. {canManage ? "You define them here." : "The agency owner defines them."}</p>
        <ul className="mt-2 space-y-1">
          {setup.categories.map((c) => (
            <li key={c.id} className="flex items-center gap-2">
              <span className={cn("flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-sm", CHIP_COLORS[c.color])}><LookIcon icon={c.icon} />{c.name}</span>
              <span className="flex-1" />
              {canManage && (
                <>
                  <Button variant="ghost" size="icon" aria-label={`Edit ${c.name}`} onClick={() => setEditing(c)}><Pencil /></Button>
                  <Button variant="ghost" size="icon" aria-label={`Delete ${c.name}`} title="Fans in it stay, they just lose the category"
                    onClick={() => { if (window.confirm(`Delete the category ${c.name}? The fans in it stay.`)) run(() => inboxApi.deleteCategory(c.id)); }}><Trash2 /></Button>
                </>
              )}
            </li>
          ))}
        </ul>
        {canManage && !editing && (
          <Button variant="outline" size="sm" className="mt-2" onClick={() => setEditing({ id: null, name: "", color: "blue", icon: "tag" })}><Plus /> New category</Button>
        )}
        {editing && (
          <div className="mt-2 space-y-2 rounded-lg border p-3">
            <Input aria-label="Category name" placeholder="Category name" maxLength={30} value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
            <LookPicker setup={setup} color={editing.color} icon={editing.icon} onChange={(look) => setEditing({ ...editing, ...look })} />
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setEditing(null)}>Cancel</Button>
              <Button size="sm" disabled={!editing.name.trim()} onClick={saveCategory}>Save</Button>
            </div>
          </div>
        )}

        <h3 className="mt-6 text-sm font-semibold">Filters and smart categories</h3>
        <p className="text-xs text-muted-foreground">Tabs that fill themselves from rules. Copy one to make your own version.</p>
        <ul className="mt-2 space-y-1">
          {setup.filters.map((f, index) => (
            <li key={f.id} className="flex items-center gap-1">
              <span className={cn("flex min-w-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-sm", CHIP_COLORS[f.color])}><LookIcon icon={f.icon} /><span className="truncate">{f.name}</span></span>
              <span className="shrink-0 text-xs text-muted-foreground">{f.smart ? "Smart" : f.shared ? "Shared" : "Private"}</span>
              <span className="flex-1" />
              {f.can_edit && <Button variant="ghost" size="icon" aria-label={`Move ${f.name} up`} disabled={index === 0} onClick={() => move(index, -1)}><ArrowUp /></Button>}
              {f.can_edit && <Button variant="ghost" size="icon" aria-label={`Move ${f.name} down`} disabled={index === setup.filters.length - 1} onClick={() => move(index, 1)}><ArrowDown /></Button>}
              <Button variant="ghost" size="icon" aria-label={`Copy ${f.name}`} title="Make a private copy" onClick={() => run(() => inboxApi.duplicateFilter(f.id))}><Copy /></Button>
              {f.can_edit && <Button variant="ghost" size="icon" aria-label={`Edit ${f.name}`} onClick={() => onEditFilter(f)}><Pencil /></Button>}
              {f.can_edit && (
                <Button variant="ghost" size="icon" aria-label={`Delete ${f.name}`}
                  onClick={() => { if (window.confirm(`Delete the filter ${f.name}? No chats are touched.`)) run(() => inboxApi.deleteFilter(f.id)); }}><Trash2 /></Button>
              )}
            </li>
          ))}
        </ul>

        <h3 className="mt-6 text-sm font-semibold">What a row shows</h3>
        <dl className="mt-2 space-y-2 text-sm">
          {LEGEND.map(([term, text]) => (
            <div key={term}><dt className="font-medium">{term}</dt><dd className="text-muted-foreground">{text}</dd></div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  );
}

export type InboxRow = Conversation;

/** Organize one chat (from its row) or several picked chats. Nothing here sends a message. */
export function OrganizeDialog({
  chats, setup, canManage, onClose, onDone,
}: {
  chats: InboxRow[];
  setup: InboxSetup;
  canManage: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const [tag, setTag] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [snoozeAt, setSnoozeAt] = useState("");
  const one = chats.length === 1 ? chats[0] : null;
  const snooze = (until: Date | null) => run(() => teamworkApi.snooze(chats[0].id, until ? until.toISOString() : null));
  const tomorrow = () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); return d; };
  const ids = chats.map((c) => c.id);

  const run = async (action: () => Promise<unknown>, keepOpen = false) => {
    setBusy(true);
    setError("");
    try { await action(); onDone(); if (!keepOpen) onClose(); } catch (err) { setError(errorMessage(err, "That did not work")); } finally { setBusy(false); }
  };
  const organize = (data: OrganizeInput) => run(() => inboxApi.organize(ids, data));
  const row = (label: string, hint: string, onClick: () => void, danger = false) => (
    <button type="button" disabled={busy} onClick={onClick} className={cn("block w-full rounded-lg px-3 py-2.5 text-left hover:bg-accent/60", danger && "text-destructive")}>
      <span className="block font-medium">{label}</span>
      <span className="block text-xs text-muted-foreground">{hint}</span>
    </button>
  );

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{one ? one.nickname || one.peer_name || "Chat" : `${chats.length} chats picked`}</DialogTitle>
          <DialogDescription>This only organizes the inbox. Nothing is sent to any fan.</DialogDescription>
        </DialogHeader>
        {error && <Notice className="mt-3">{error}</Notice>}
        <div className="mt-3 text-xs font-medium text-muted-foreground">Category (one per fan)</div>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {setup.categories.map((c) => (
            <button key={c.id} type="button" disabled={busy} aria-pressed={one?.category_id === c.id} onClick={() => organize({ category_id: c.id })}
              className={cn("flex h-9 items-center gap-1.5 rounded-full border px-3 text-sm touch:h-10", one?.category_id === c.id ? CHIP_COLORS[c.color] : "text-muted-foreground hover:bg-accent/60")}>
              <LookIcon icon={c.icon} />{c.name}
            </button>
          ))}
          <button type="button" disabled={busy} onClick={() => organize({ clear_category: true })} className="h-9 rounded-full border border-dashed px-3 text-sm text-muted-foreground touch:h-10">None</button>
        </div>
        <div className="mt-4 text-xs font-medium text-muted-foreground">Tags (free labels)</div>
        {one?.tags && one.tags.length > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {one.tags.map((t) => (
              <button key={t} type="button" disabled={busy} title="Tap to remove" onClick={() => run(() => inboxApi.organize(ids, { remove_tags: [t] }), true)}
                className="h-9 rounded-full bg-info/15 px-3 text-sm text-info touch:h-10">{t} ×</button>
            ))}
          </div>
        )}
        <form className="mt-1.5 flex gap-1.5" onSubmit={(e) => { e.preventDefault(); if (tag.trim()) organize({ add_tags: [tag.trim()] }); }}>
          <Input aria-label="Tag to add" placeholder="Add a tag" maxLength={30} value={tag} onChange={(e) => setTag(e.target.value)} />
          <Button type="submit" variant="outline" disabled={busy || !tag.trim()}>Add</Button>
          {!one && <Button type="button" variant="ghost" disabled={busy || !tag.trim()} onClick={() => organize({ remove_tags: [tag.trim()] })}>Remove</Button>}
        </form>
        <div className="mt-4 space-y-0.5">
          {one && (one.pinned === "me"
            ? row("Unpin", "Take it off the top of your list", () => run(() => inboxApi.pin(one.id, false)))
            : row("Pin for me", "Keeps this chat on top of your list through every filter and sort", () => run(() => inboxApi.pin(one.id, true))))}
          {one && canManage && (one.pinned === "team"
            ? row("Unpin for the team", "Take it off the top for everyone", () => run(() => inboxApi.pin(one.id, false, true)))
            : row("Pin for the whole team", "On top for every chatter on this account", () => run(() => inboxApi.pin(one.id, true, true))))}
          {one && (one.unread_count > 0
            ? row("Mark read", "Clears the unread badge for you. Telegram is not told.", () => organize({ unread: false }))
            : row("Mark unread", "Puts the unread badge back for you, so you look at it again. Your teammates' lists do not change. Telegram is not told.", () => organize({ unread: true })))}
          {one && (one.snoozed_until ? row("End snooze", "Bring this chat back into your list now", () => snooze(null)) : (
            <div className="rounded-lg px-3 py-2.5">
              <span className="block font-medium">Snooze</span>
              <span className="block text-xs text-muted-foreground">Hides the chat from your list until the time you pick, then it comes back on top. Only a reminder for you. Nothing is sent to the fan.</span>
              <span className="mt-2 flex flex-wrap items-center gap-1.5">
                <Button variant="outline" size="sm" disabled={busy} onClick={() => snooze(new Date(Date.now() + 3600000))}>1 hour</Button>
                <Button variant="outline" size="sm" disabled={busy} onClick={() => snooze(new Date(Date.now() + 3 * 3600000))}>3 hours</Button>
                <Button variant="outline" size="sm" disabled={busy} onClick={() => snooze(tomorrow())}>Tomorrow 9:00</Button>
              </span>
              <span className="mt-1.5 flex items-center gap-1.5">
                <Input type="datetime-local" aria-label="Snooze until" value={snoozeAt} onChange={(e) => setSnoozeAt(e.target.value)} className="min-w-0 flex-1" />
                <Button variant="outline" size="sm" disabled={busy || !snoozeAt} onClick={() => snooze(new Date(snoozeAt))}>Set</Button>
              </span>
            </div>
          ))}
          {one?.muted
            ? row("Unmute", "Show this chat at full strength again", () => organize({ muted: false }))
            : row("Mute", "The chat stays in the list but is shown faded", () => organize({ muted: true }))}
          {one?.archived
            ? row("Move back to the inbox", "Take it out of the archive", () => organize({ archived: false }))
            : row("Archive", "Hides the chat from the inbox. Find it again under the Archived tab.", () => organize({ archived: true }))}
          {one && (one.do_not_message
            ? row("Allow messages again", "Turns the Do not message flag off", () => organize({ do_not_message: false }))
            : row("Do not message", "Starflow will refuse to send anything to this fan until you turn this off", () => organize({ do_not_message: true }), true))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
