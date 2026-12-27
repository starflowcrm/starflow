"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { HandCoins, Pin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Notice } from "@/components/ui/states";
import { messagesApi, tipTemplatesApi, errorMessage, getAuthData, type TipLooks, type TipTemplate } from "@/lib/api";
import { amountToShow } from "@/lib/guard";
import { starsText } from "@/lib/utils";
import { TipLookPreview, TipLookThumb, lookProblem, STYLE_NAMES } from "@/components/TipLookPreview";

const QUICK = [50, 100, 250, 500, 1000];

// The looks of a chat as last read in this tab, per sign-in. The window opens with them
// at once, so nothing moves under the chatter's fingers a moment later.
const keptLooks = new Map<string, TipLooks>();
const looksKey = (conversationId: number) => { const who = getAuthData(); return `${who?.role}:${who?.user_id}:${conversationId}`; };

// Used until the gallery has loaded, or if it cannot be reached: the plain line always works
const CLEAN: TipTemplate = { key: "clean-line", name: "Clean line", style: "line", look: "clean", note: "", emoji: "⭐", stars: 100,
  amounts: [], tap: "{emoji} Send {stars} Stars", card: "tip-indigo", thanks: "thanks-indigo", builtin: true, account_id: null,
  needs: ["A bot set up for this account (tips are paid through it)"] };

export function TipRequestModal({ open, onOpenChange, conversationId, fanName, onSent, preset }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  conversationId: number;
  fanName?: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onSent: (message: any) => void;
  /** From a script: the amount, the note and the look filled in. The chatter still checks and sends. */
  preset?: { stars?: number | null; note?: string; template?: string | null } | null;
}) {
  const [starCount, setStarCount] = useState("100");
  const [note, setNote] = useState((preset?.note ?? "").slice(0, 200));
  // The preset is read once, when the window opens
  const [wanted] = useState({ stars: preset?.stars ?? null, template: preset?.template ?? null });
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [pin, setPin] = useState(false);
  // Set when the request went out but Telegram did not pin it
  const [pinProblem, setPinProblem] = useState("");
  // Set when the chosen look could not be used and the clean line went out instead
  const [fallback, setFallback] = useState("");
  const [looks, setLooks] = useState<TipLooks | null>(null);
  const [template, setTemplate] = useState<TipTemplate>(CLEAN);
  const [amounts, setAmounts] = useState<number[]>([50, 100, 250, 500]);
  // What the chatter set by hand in this window. Nothing that loads later may change it:
  // a wrong amount would go to a real fan.
  const byHand = useRef<{ amount: boolean; amounts: boolean; look: string | null }>({ amount: false, amounts: false, look: null });
  const typeAmount = (value: string) => { byHand.current.amount = true; setStarCount(value); };
  const show = (t: TipTemplate) => {
    setTemplate(t); setError("");
    setStarCount(now => amountToShow(byHand.current.amount, now, t.stars));
    if (t.amounts.length && !byHand.current.amounts) setAmounts(t.amounts);
  };
  const pick = (t: TipTemplate) => { byHand.current.look = t.key; show(t); };
  // Open on the look the owner set for this creator account
  useEffect(() => {
    if (!open) return;
    let gone = false;
    byHand.current = { amount: false, amounts: false, look: null };
    const fill = (data: TipLooks) => {
      setLooks(data);
      // A look the chatter picked by hand stays picked
      const mine = data.can_switch !== false && byHand.current.look ? data.templates.find(t => t.key === byHand.current.look) : undefined;
      if (mine) { show(mine); return; }
      const look = data.can_switch !== false && wanted.template ? data.templates.find(t => t.key === wanted.template) : undefined;
      const first = look ?? data.templates.find(t => t.key === data.default);
      if (first) show(first);
      if (wanted.stars) setStarCount(now => amountToShow(byHand.current.amount, now, wanted.stars));
    };
    const key = looksKey(conversationId);
    const kept = keptLooks.get(key);
    if (kept) fill(kept);
    tipTemplatesApi.list(conversationId).then(data => {
      keptLooks.set(key, data);
      if (!gone) fill(data);
    }).catch(() => {});
    return () => { gone = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, conversationId, wanted]);
  const style = template.style;
  const canSwitch = looks?.can_switch !== false;
  const choices = looks ? (canSwitch ? looks.templates : looks.templates.filter(t => t.key === looks.default)) : [CLEAN];
  const problem = lookProblem(template, looks?.accounts.find(a => a.id === looks.account_id));
  const menu = style === "menu";
  const stars = menu ? Math.min(...amounts, 10000) : parseInt(starCount);
  const valid = menu ? amounts.length >= 2 && amounts.length <= 6 : !isNaN(stars) && stars >= 1 && stars <= 10000;
  const toggleAmount = (n: number) => {
    byHand.current.amounts = true;
    setAmounts(list => (list.includes(n) ? list.filter(x => x !== n) : [...list, n]).sort((a, b) => a - b));
  };
  const addAmount = () => {
    const n = parseInt(starCount);
    if (!isNaN(n) && n >= 1 && n <= 10000 && !amounts.includes(n) && amounts.length < 6) toggleAmount(n);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) { setError(menu ? "Pick between 2 and 6 amounts for the menu" : "Choose an amount between 1 and 10,000 Stars"); return; }
    setSending(true); setError("");
    try {
      const { pin_error: pinError, fallback_reason: reason, ...message } = await messagesApi.sendTipRequest(conversationId, stars, note.trim(), pin,
        { template: template.key, amounts: menu ? amounts : undefined });
      onSent(message);
      if (reason) setFallback(reason);
      if (pinError) setPinProblem(pinError);
      if (!reason && !pinError) onOpenChange(false);
    } catch (err) {
      setError(errorMessage(err, "The tip request was not sent. Try again."));
    } finally { setSending(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="space-y-5 md:max-w-md">
        <DialogHeader>
          <DialogTitle>Request a tip</DialogTitle>
          <DialogDescription>Ask {fanName || "the fan"} for Stars with no photo or video attached.</DialogDescription>
        </DialogHeader>

        {pinProblem || fallback ? (
          <div className="space-y-4">
            {fallback && <Notice tone="info" data-fallback>{fallback}</Notice>}
            {pinProblem && <Notice tone="info">The tip request was sent, but it is not pinned. {pinProblem} You can also pin it from the chat: tap Pin on the tip request.</Notice>}
            <Button type="button" size="lg" className="w-full" onClick={() => onOpenChange(false)}>Done</Button>
          </div>
        ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <Notice>{error}</Notice>}

          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <p className="font-medium">Tip look</p>
              <Link href="/settings/tip-look" className="text-xs text-muted-foreground underline underline-offset-2">See all looks</Link>
            </div>
            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label="How the request looks">
              {choices.map(option => (
                <button key={option.key} type="button" aria-pressed={template.key === option.key} data-style={option.style} data-template={option.key}
                  onClick={() => pick(option)}
                  className={`w-[4.75rem] shrink-0 rounded-xl border p-1 text-center text-xs leading-tight transition-colors ${template.key === option.key ? "border-primary bg-primary/10 font-medium" : "text-muted-foreground hover:bg-accent/60"}`}>
                  <TipLookThumb template={option} className="mx-auto mb-1 h-14 w-full rounded-lg" />
                  <span className="line-clamp-2 block min-h-[2rem]">{option.name}</span>
                </button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              {!canSwitch ? "The owner has locked the tip look for this account, so every request uses this one."
                : looks?.default === template.key ? "This is the default look for this creator account. You can pick another for this one send."
                : "Used for this one send only. The default stays as the owner set it."}
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="tip-amount">{menu ? "Amounts on the menu (2 to 6)" : "Amount in Stars"}</Label>
            <div className="flex gap-2">
              <Input id="tip-amount" type="number" inputMode="numeric" min={1} max={10000} value={starCount}
                onChange={e => typeAmount(e.target.value)} />
              {menu && <Button type="button" variant="outline" className="shrink-0" onClick={addAmount}>Add</Button>}
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1" role="group" aria-label={menu ? "Menu amounts" : "Quick amounts"}>
              {(menu ? Array.from(new Set([...QUICK, ...amounts])).sort((a, b) => a - b) : QUICK).map(n => {
                const on = menu ? amounts.includes(n) : stars === n;
                return (
                  <button key={n} type="button" aria-pressed={on} onClick={() => menu ? toggleAmount(n) : typeAmount(String(n))}
                    className={`h-11 min-w-[3.25rem] flex-1 rounded-full border px-2 text-sm tabular-nums transition-colors md:h-9 ${on ? "border-olive bg-olive/15 font-medium" : "text-muted-foreground hover:bg-accent/60"}`}>
                    {n}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="tip-note">Note (optional)</Label>
            <Input id="tip-note" value={note} maxLength={200} onChange={e => setNote(e.target.value)}
              placeholder={template.note || "Thank you for the support"} />
          </div>

          <div className="space-y-1.5">
            <p className="font-medium">What the fan sees</p>
            <div className="rounded-xl bg-muted p-3" data-preview={template.key}>
              <TipLookPreview template={template} stars={valid ? stars : "..."} note={note} amounts={menu ? amounts : undefined} />
              <p className="mt-2 text-xs text-muted-foreground">{STYLE_NAMES[style]}. Needs: {template.needs.join("; ")}.</p>
              {problem && <p className="mt-1 text-xs font-medium text-primary">{problem}</p>}
            </div>
          </div>

          <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border p-3">
            <input type="checkbox" checked={pin} onChange={e => setPin(e.target.checked)}
              className="mt-0.5 h-5 w-5 shrink-0 accent-[hsl(var(--primary))]" />
            <span className="min-w-0">
              <span className="flex items-center gap-1.5 font-medium"><Pin className="h-4 w-4" />Pin this tip request</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                It stays at the top of the chat for you and the fan, with no notification. While it is pinned the fan can tip again and again. Pinning it takes down the one pinned before.
              </span>
            </span>
          </label>

          <Button type="submit" size="lg" className="w-full" disabled={!valid || sending}>
            <HandCoins />
            {sending ? "Sending..." : `${menu ? "Send the tip menu" : `Request ${valid ? starsText(stars) : "Stars"}`}${pin ? " and pin" : ""}`}
          </Button>
        </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
