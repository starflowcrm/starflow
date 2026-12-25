"use client";

import { useState } from "react";
import { HandCoins, Pin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Notice } from "@/components/ui/states";
import { messagesApi, errorMessage } from "@/lib/api";

const QUICK = [50, 100, 250, 500, 1000];

export function TipRequestModal({ open, onOpenChange, conversationId, fanName, onSent }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  conversationId: number;
  fanName?: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onSent: (message: any) => void;
}) {
  const [starCount, setStarCount] = useState("100");
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [pin, setPin] = useState(false);
  // Set when the request went out but Telegram did not pin it
  const [pinProblem, setPinProblem] = useState("");
  const stars = parseInt(starCount);
  const valid = !isNaN(stars) && stars >= 1 && stars <= 10000;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) { setError("Choose an amount between 1 and 10,000 Stars"); return; }
    setSending(true); setError("");
    try {
      const { pin_error: pinError, ...message } = await messagesApi.sendTipRequest(conversationId, stars, note.trim(), pin);
      onSent(message);
      if (pinError) setPinProblem(pinError);
      else onOpenChange(false);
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

        {pinProblem ? (
          <div className="space-y-4">
            <Notice tone="info">The tip request was sent, but it is not pinned. {pinProblem} You can also pin it from the chat: tap Pin on the tip request.</Notice>
            <Button type="button" size="lg" className="w-full" onClick={() => onOpenChange(false)}>Done</Button>
          </div>
        ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <Notice>{error}</Notice>}

          <div className="space-y-1.5">
            <Label htmlFor="tip-amount">Amount in Stars</Label>
            <Input id="tip-amount" type="number" inputMode="numeric" min={1} max={10000} value={starCount}
              onChange={e => setStarCount(e.target.value)} />
            <div className="flex flex-wrap gap-1.5 pt-1" role="group" aria-label="Quick amounts">
              {QUICK.map(n => (
                <button key={n} type="button" aria-pressed={stars === n} onClick={() => setStarCount(String(n))}
                  className={`h-11 min-w-[3.25rem] flex-1 rounded-full border px-2 text-sm tabular-nums transition-colors md:h-9 ${stars === n ? "border-olive bg-olive/15 font-medium" : "text-muted-foreground hover:bg-accent/60"}`}>
                  {n}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="tip-note">Note (optional)</Label>
            <Input id="tip-note" value={note} maxLength={300} onChange={e => setNote(e.target.value)}
              placeholder="Thank you for the support" />
          </div>

          <div className="space-y-1.5">
            <p className="font-medium">What the fan sees</p>
            <div className="rounded-xl bg-muted p-3">
              <div className="ml-auto w-fit max-w-[90%] rounded-2xl rounded-br-md bg-bubble px-3.5 py-2.5 text-bubble-foreground">
                <p className="whitespace-pre-wrap break-words">{note.trim() || `Send me a tip of ${valid ? stars : "..."} Stars`}</p>
                <p className="mt-2 underline underline-offset-2">⭐ Send {valid ? stars : "..."} Stars</p>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                A normal message from this account. Tapping the underlined line opens the Stars payment in Telegram.
              </p>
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
            {sending ? "Sending..." : `Request ${valid ? stars : ""} Stars${pin ? " and pin" : ""}`}
          </Button>
        </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
