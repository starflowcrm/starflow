"use client";

import { useEffect, useState } from "react";
import { ArrowRightLeft, Star, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loading, Notice } from "@/components/ui/states";
import { errorMessage, teamworkApi, type FanInsights, type TeamMember, type ThreadNote } from "@/lib/api";
import { cn } from "@/lib/utils";

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString([], { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";

const Hint = ({ children }: { children: React.ReactNode }) => <p className="text-xs text-muted-foreground">{children}</p>;

/** What this fan paid for, what they left unpaid, and the agency's own fan fields. */
export function FanSpending({ insights }: { insights: FanInsights }) {
  const stat = (label: string, value: React.ReactNode, hint: string) => (
    <div className="rounded-lg border bg-card p-3" title={hint}>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-0.5 font-semibold tabular-nums">{value}</div>
      <div className="text-xs text-muted-foreground">{hint}</div>
    </div>
  );
  const offered = insights.bought + insights.not_bought.filter((o) => o.kind !== "tip").length;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        {stat("Average spend", <span className="text-success">★ {insights.average_stars.toLocaleString()}</span>, `About $${insights.average_usd.toFixed(2)} per purchase or tip`)}
        {stat("Biggest purchase", insights.biggest ? <span className="text-success">★ {insights.biggest.stars.toLocaleString()}</span> : "None yet", insights.biggest ? when(insights.biggest.at) : "Nothing paid so far")}
        {stat("Bought", `${insights.bought} of ${offered}`, "Locked media opened, out of all locked media sent")}
        {stat("Tips", insights.tips, "Tip requests this fan paid")}
      </div>
      <div>
        <div className="text-sm font-medium">Spend history</div>
        <Hint>Every unlock and tip paid through Starflow, newest first.</Hint>
        {insights.timeline.length === 0 ? (
          <div className="mt-2 text-sm text-muted-foreground">This fan has not paid for anything yet.</div>
        ) : (
          <ul className="mt-2 divide-y rounded-lg border">
            {insights.timeline.map((t) => (
              <li key={t.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                <Star className="h-4 w-4 shrink-0 text-success" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{t.item || (t.kind === "tip" ? "Tip" : "Locked media")}</span>
                  <span className="block text-xs text-muted-foreground">{when(t.at)}</span>
                </span>
                <span className="shrink-0 text-right tabular-nums">
                  <span className="block font-medium text-success">★ {t.stars.toLocaleString()}</span>
                  <span className="block text-xs text-muted-foreground">{t.kind === "tip" ? "Tip" : "Unlock"} · ${t.usd.toFixed(2)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div>
        <div className="text-sm font-medium">Offered, not bought ({insights.not_bought.length})</div>
        <Hint>Locked media and tip requests this fan has not paid. Useful before you offer the same thing again.</Hint>
        {insights.not_bought.length > 0 && (
          <ul className="mt-2 divide-y rounded-lg border">
            {insights.not_bought.map((o) => (
              <li key={o.message_id} className="flex items-center gap-3 px-3 py-2 text-sm">
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{o.item || (o.kind === "tip" ? "Tip request" : "Locked media")}</span>
                  <span className="block text-xs text-muted-foreground">{when(o.sent_at)}</span>
                </span>
                <Badge variant="outline" className="tabular-nums">★ {o.stars}</Badge>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/** The agency's own facts about a fan, like a birthday. The owner decides which fields exist. */
export function FanFields({
  conversationId, insights, canManage, onChanged,
}: {
  conversationId: number;
  insights: FanInsights;
  canManage: boolean;
  onChanged: () => void;
}) {
  const [values, setValues] = useState<Record<string, string>>(insights.values);
  const [name, setName] = useState("");
  const [kind, setKind] = useState("text");
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState("");
  const [error, setError] = useState("");

  const run = async (action: () => Promise<unknown>, done = "") => {
    setBusy(true);
    setError("");
    try { await action(); setState(done); onChanged(); } catch (err) { setError(errorMessage(err, "That did not work")); } finally { setBusy(false); }
  };

  return (
    <div className="space-y-2">
      <div>
        <div className="text-sm font-medium">Fan details</div>
        <Hint>Your agency&apos;s own fields. Only your team sees them, and you can filter the inbox by them.</Hint>
      </div>
      {error && <Notice>{error}</Notice>}
      {insights.fields.map((f) => (
        <div key={f.id} className="flex items-center gap-2">
          <Label htmlFor={`field-${f.id}`} className="w-24 shrink-0 truncate">{f.name}</Label>
          <Input
            id={`field-${f.id}`}
            type={f.kind === "date" ? "date" : f.kind === "number" ? "number" : "text"}
            value={values[String(f.id)] ?? ""}
            maxLength={200}
            onChange={(e) => { setState(""); setValues({ ...values, [String(f.id)]: e.target.value }); }}
            className="min-w-0 flex-1"
          />
          {canManage && (
            <Button variant="ghost" size="icon" disabled={busy} aria-label={`Remove the field ${f.name}`} title="Remove this field for every fan"
              onClick={() => { if (window.confirm(`Remove the field "${f.name}" for every fan?`)) run(() => teamworkApi.deleteField(f.id)); }}>
              <Trash2 />
            </Button>
          )}
        </div>
      ))}
      {insights.fields.length > 0 && (
        <Button variant="outline" size="sm" disabled={busy} onClick={() => run(() => teamworkApi.setFields(conversationId, Object.fromEntries(insights.fields.map((f) => [String(f.id), values[String(f.id)] ?? ""]))), "Saved")}>
          {state || "Save details"}
        </Button>
      )}
      {canManage && (
        <form className="flex gap-1.5 pt-1" onSubmit={(e) => { e.preventDefault(); if (name.trim()) run(() => teamworkApi.addField(name.trim(), kind)).then(() => setName("")); }}>
          <Input aria-label="New field name" placeholder="New field, like City" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} className="min-w-0 flex-1" />
          <Select aria-label="Kind of field" value={kind} onChange={(e) => setKind(e.target.value)} className="w-24">
            <option value="text">Text</option><option value="date">Date</option><option value="number">Number</option>
          </Select>
          <Button type="submit" variant="outline" disabled={busy || !name.trim()}>Add</Button>
        </form>
      )}
    </div>
  );
}

/** Private notes on the chat, with mentions, and handing the chat to a teammate. */
export function TeamNotes({
  conversationId, accountId, me, canManage, assignedChatterId, onHanded,
}: {
  conversationId: number;
  accountId: number;
  me: { role: string; id: number };
  canManage: boolean;
  assignedChatterId: number | null;
  onHanded: () => void;
}) {
  const [notes, setNotes] = useState<ThreadNote[] | null>(null);
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [text, setText] = useState("");
  const [mentions, setMentions] = useState<TeamMember[]>([]);
  const [handTo, setHandTo] = useState("");
  const [handNote, setHandNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    teamworkApi.notes(conversationId).then(setNotes).catch((err) => setError(errorMessage(err, "Could not load the notes")));
    teamworkApi.team().then(setTeam).catch(() => {});
  }, [conversationId]);

  const isMe = (role: string, id: number) => role === me.role && id === me.id;
  const others = team.filter((p) => !isMe(p.role, p.id) && (p.account_ids === null || p.account_ids.includes(accountId)));
  const receivers = others.filter((p) => p.role === "chatter" && p.id !== assignedChatterId);
  const canHand = canManage || assignedChatterId === null || assignedChatterId === me.id;

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try { await action(); } catch (err) { setError(errorMessage(err, "That did not work")); } finally { setBusy(false); }
  };
  const add = () => run(async () => {
    const note = await teamworkApi.addNote(conversationId, text, mentions.map((m) => ({ role: m.role, id: m.id })));
    setNotes((prev) => [...(prev ?? []), note]);
    setText("");
    setMentions([]);
  });
  const hand = () => run(async () => {
    const res = await teamworkApi.handoff(conversationId, Number(handTo), handNote);
    setNotes((prev) => [...(prev ?? []), res.note]);
    setHandTo("");
    setHandNote("");
    onHanded();
  });

  return (
    <div className="space-y-4">
      {error && <Notice>{error}</Notice>}
      <div>
        <div className="text-sm font-medium">Team notes</div>
        <Hint>Private to your team. The fan never sees these. Each note keeps who wrote it and when.</Hint>
        {notes === null ? <Loading>Loading notes...</Loading> : notes.length === 0 ? (
          <div className="mt-2 text-sm text-muted-foreground">No notes on this chat yet.</div>
        ) : (
          <ul className="mt-2 space-y-2">
            {notes.map((n) => (
              <li key={n.id} className={cn("rounded-lg border p-3 text-sm", n.kind === "handoff" ? "border-primary/40 bg-primary/10" : "bg-card")}>
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  {n.kind === "handoff" && <ArrowRightLeft className="h-3.5 w-3.5 text-brand" />}
                  <span className="font-medium text-foreground">{n.author_name}</span>
                  <span className="flex-1">{when(n.created_at)}</span>
                  {(canManage || isMe(n.author_role, n.author_id)) && (
                    <button type="button" aria-label="Delete this note" className="text-muted-foreground hover:text-destructive"
                      onClick={() => run(async () => { await teamworkApi.deleteNote(conversationId, n.id); setNotes((prev) => (prev ?? []).filter((x) => x.id !== n.id)); })}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <div className="mt-1 whitespace-pre-wrap break-words">{n.text}</div>
                {n.mentions.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {n.mentions.map((m) => <span key={`${m.role}-${m.id}`} className="rounded-full bg-info/15 px-2 py-0.5 text-xs text-info">{n.kind === "handoff" ? "Handed to " : "@"}{m.name}</span>)}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        <Textarea aria-label="New team note" rows={2} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a note for your team" className="mt-2" />
        {others.length > 0 && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-muted-foreground" title="A mentioned teammate gets a notice in their inbox while they are signed in">Mention:</span>
            {others.map((p) => {
              const on = mentions.some((m) => m.role === p.role && m.id === p.id);
              return (
                <button key={`${p.role}-${p.id}`} type="button" aria-pressed={on}
                  onClick={() => setMentions(on ? mentions.filter((m) => !(m.role === p.role && m.id === p.id)) : [...mentions, p])}
                  className={cn("h-8 rounded-full border px-2.5 text-xs touch:h-10", on ? "border-info/40 bg-info/15 text-info" : "text-muted-foreground hover:bg-accent/60")}>
                  @{p.name}
                </button>
              );
            })}
          </div>
        )}
        <Button className="mt-2" size="sm" disabled={busy || !text.trim()} onClick={add}>Add note</Button>
      </div>
      {canHand && receivers.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-sm font-medium">Hand this chat over</div>
          <Hint>Gives the chat to a teammate on this account and leaves your note on top for them. Nothing is sent to the fan.</Hint>
          <Select aria-label="Hand to" value={handTo} onChange={(e) => setHandTo(e.target.value)}>
            <option value="">Pick a teammate</option>
            {receivers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
          <Textarea aria-label="Handover note" rows={2} maxLength={2000} value={handNote} onChange={(e) => setHandNote(e.target.value)} placeholder="What should they know? For example: he asked for a custom video, quoted 500 Stars" />
          <Button variant="outline" size="sm" disabled={busy || !handTo} onClick={hand}><ArrowRightLeft />Hand over</Button>
        </div>
      )}
    </div>
  );
}
