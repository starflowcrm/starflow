"use client";

import { useEffect, useState } from "react";
import { Lock, Star, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loading, Notice } from "@/components/ui/states";
import { channelsApi, conversationsApi, errorMessage, teamworkApi, type FanChannel, type FanInsights } from "@/lib/api";
import { FanFields, FanSpending, TeamNotes } from "@/components/FanTeamwork";
import { cn } from "@/lib/utils";
import type { Conversation } from "@/components/ConversationList";

interface LockedItem {
  message_id: number;
  stars: number;
  paid: boolean;
  paid_at: string | null;
  sent_at: string | null;
  caption: string | null;
}

interface Profile {
  notes: string | null;
  first_seen_at: string | null;
  total_spent_stars: number;
  total_spent_usd: number;
  locked_media: LockedItem[];
}

const day = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString([], { year: "numeric", month: "short", day: "numeric" }) : "Unknown";

export type PanelTab = "fan" | "spend" | "team";
const TABS: [PanelTab, string][] = [["fan", "Fan"], ["spend", "Spending"], ["team", "Team notes"]];

/** Notes, tags and spend for one fan. A slide-up sheet on phones. */
export function FanProfile({
  conversation,
  open,
  onOpenChange,
  onSaved,
  tab,
  onTab,
  me,
  canManage,
  onHanded,
}: {
  tab: PanelTab;
  onTab: (tab: PanelTab) => void;
  me: { role: string; id: number };
  canManage: boolean;
  onHanded: () => void;
  conversation: Conversation;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: (conversation: Conversation) => void;
}) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState("");
  const [nickname, setNickname] = useState(conversation.nickname ?? "");
  const [notes, setNotes] = useState("");
  const [tags, setTags] = useState<string[]>(conversation.tags ?? []);
  const [newTag, setNewTag] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [insights, setInsights] = useState<FanInsights | null>(null);
  const [fieldsTick, setFieldsTick] = useState(0);
  const [inChannels, setInChannels] = useState<FanChannel[]>([]);

  useEffect(() => {
    if (!open) return;
    setInChannels([]);
    channelsApi.ofFan(conversation.id).then((r) => setInChannels(r.channels)).catch(() => {});
  }, [open, conversation.id]);

  useEffect(() => {
    if (!open) return;
    teamworkApi.insights(conversation.id).then(setInsights).catch(() => {});
  }, [open, conversation.id, fieldsTick]);

  useEffect(() => {
    if (!open) return;
    setError("");
    conversationsApi.profile(conversation.id)
      .then((data: Profile) => { setProfile(data); setNotes(data.notes ?? ""); })
      .catch((err: unknown) => setError(errorMessage(err, "Could not load this fan's profile")));
  }, [open, conversation.id]);

  const addTag = () => {
    const tag = newTag.trim();
    if (tag && !tags.includes(tag)) setTags([...tags, tag]);
    setNewTag("");
  };

  const save = async () => {
    setSaving(true);
    setError("");
    try {
      const pending = newTag.trim();
      const allTags = pending && !tags.includes(pending) ? [...tags, pending] : tags;
      const res = await conversationsApi.update(conversation.id, { nickname, notes, tags: allTags });
      setTags(allTags);
      setNewTag("");
      onSaved({ ...conversation, nickname: nickname.trim() || null, tags: allTags, ...(res?.conversation ?? {}) });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      setError(errorMessage(err, "Could not save"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{conversation.peer_name || "Fan"}</DialogTitle>
        </DialogHeader>
        {error && <Notice className="mb-3">{error}</Notice>}
        <div className="mb-3 flex gap-1 rounded-lg bg-muted p-1" role="tablist" aria-label="Fan panel">
          {TABS.map(([key, label]) => (
            <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => onTab(key)}
              className={cn("h-9 flex-1 rounded-md text-sm touch:h-10", tab === key ? "bg-card font-medium shadow-sm" : "text-muted-foreground")}>
              {label}
            </button>
          ))}
        </div>
        {tab === "team" ? (
          <TeamNotes conversationId={conversation.id} accountId={conversation.telegram_account_id} me={me} canManage={canManage}
            assignedChatterId={conversation.assigned_chatter_id} onHanded={onHanded} />
        ) : tab === "spend" ? (
          insights ? <FanSpending insights={insights} /> : <Loading>Loading spending...</Loading>
        ) : !profile && !error ? (
          <Loading>Loading profile...</Loading>
        ) : (
          <div className="space-y-4">
            {profile && (
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg border bg-card p-3">
                  <div className="text-xs text-muted-foreground">Total spent</div>
                  <div className="mt-0.5 flex items-center gap-1 font-semibold text-success">
                    <Star className="h-4 w-4" />{profile.total_spent_stars.toLocaleString()}
                  </div>
                  <div className="text-xs text-muted-foreground">about ${profile.total_spent_usd.toFixed(2)}</div>
                </div>
                <div className="rounded-lg border bg-card p-3">
                  <div className="text-xs text-muted-foreground">First seen</div>
                  <div className="mt-0.5 font-semibold">{day(profile.first_seen_at)}</div>
                  {conversation.peer_username && <div className="truncate text-xs text-muted-foreground">@{conversation.peer_username}</div>}
                </div>
              </div>
            )}
            {inChannels.length > 0 && (
              <ul className="space-y-0.5 text-sm text-muted-foreground">
                {inChannels.map((c) => (
                  <li key={c.channel_id}>
                    In {c.title}{c.since ? `, ${c.subscriber ? "subscriber" : "member"} since ${day(c.since)}` : c.subscriber ? ", subscriber" : ""}
                    {c.subscription_until ? ` (paid until ${day(c.subscription_until)})` : ""}
                  </li>
                ))}
              </ul>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="fan-nickname">Nickname</Label>
              <Input id="fan-nickname" value={nickname} onChange={(e) => setNickname(e.target.value)} placeholder="Only your team sees this" maxLength={80} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="fan-tag">Tags</Label>
              {tags.length > 0 && (
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {tags.map((tag) => (
                    <Badge key={tag} variant="info" className="gap-1">
                      {tag}
                      <button type="button" aria-label={`Remove tag ${tag}`} onClick={() => setTags(tags.filter((t) => t !== tag))}><X className="h-3 w-3" /></button>
                    </Badge>
                  ))}
                </div>
              )}
              <div className="flex gap-2">
                <Input id="fan-tag" value={newTag} onChange={(e) => setNewTag(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addTag(); } }} placeholder="Add a tag, like VIP" maxLength={30} />
                <Button variant="outline" onClick={addTag} disabled={!newTag.trim()}>Add</Button>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="fan-notes">Notes</Label>
              <Textarea id="fan-notes" rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="What should the next chatter know about this fan?" />
            </div>
            <Button onClick={save} disabled={saving} className="w-full">{saving ? "Saving..." : saved ? "Saved" : "Save"}</Button>
            {insights && (
              <FanFields key={`fields-${insights.fields.map((f) => f.id).join("-")}`} conversationId={conversation.id} insights={insights} canManage={canManage} onChanged={() => setFieldsTick((t) => t + 1)} />
            )}
            {profile && (
              <div>
                <div className="mb-2 text-sm font-medium">Locked media sent ({profile.locked_media.length})</div>
                {profile.locked_media.length === 0 ? (
                  <div className="text-sm text-muted-foreground">Nothing sent to this fan yet.</div>
                ) : (
                  <ul className="divide-y rounded-lg border">
                    {profile.locked_media.map((item) => (
                      <li key={item.message_id} className="flex items-center gap-3 px-3 py-2 text-sm">
                        <Lock className="h-4 w-4 shrink-0 text-muted-foreground" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate">{item.caption || "Locked media"}</span>
                          <span className="block text-xs text-muted-foreground">{day(item.sent_at)}, {item.stars} stars</span>
                        </span>
                        <Badge variant={item.paid ? "success" : "outline"}>{item.paid ? "Paid" : "Unpaid"}</Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
