"use client";

import { useState } from "react";
import { HandCoins, Star } from "lucide-react";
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
  const stars = parseInt(starCount);
  const valid = !isNaN(stars) && stars >= 1 && stars <= 10000;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) { setError("Choose an amount between 1 and 10,000 Stars"); return; }
    setSending(true); setError("");
    try {
      onSent(await messagesApi.sendTipRequest(conversationId, stars, note.trim()));
      onOpenChange(false);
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
                <p className="mt-2 flex items-center gap-1.5 break-all">
                  <Star className="h-4 w-4 shrink-0 fill-olive text-olive" />
                  <span>Tip {valid ? stars : "..."} Stars: <span className="underline underline-offset-2">t.me/$...</span></span>
                </p>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                A normal message from this account with a pay link. Tapping the link opens the Stars payment in Telegram.
              </p>
            </div>
          </div>

          <Button type="submit" size="lg" className="w-full" disabled={!valid || sending}>
            <HandCoins />
            {sending ? "Sending..." : `Request ${valid ? stars : ""} Stars`}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
