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

type Style = "line" | "image" | "card" | "menu" | "unlock" | "invoice";
const STYLES: { key: Style; name: string; needs: string }[] = [
  { key: "line", name: "Text line", needs: "A normal message from this account. Tapping the underlined line opens the Stars payment in Telegram." },
  { key: "image", name: "Picture", needs: "A picture from this account with the tappable line under it. Works in any chat, no bot permission needed." },
  { key: "card", name: "Link card", needs: "The tappable line with Telegram's large preview card of the payment. In our test on 12/25 Telegram built the card without the picture, so the fan may see the card with text only." },
  { key: "menu", name: "Tip menu", needs: "One message with a tappable line per amount, so the fan picks. Only the first payment counts unless it is pinned." },
  { key: "unlock", name: "Unlock box", needs: "Telegram's own blurred box with the price on it. The fan pays the tip and it opens into a thank-you card. Sent by the bot, so the bot must be allowed to reply and the fan must have written in the last 24 hours." },
  { key: "invoice", name: "Invoice card", needs: "A real invoice card with a picture and a Pay button, sent by this account via its bot. The bot needs inline mode on in BotFather (/setinline)." },
];
const TIP_CARDS = ["tip-indigo", "tip-apricot", "tip-paper"];
const THANKS_CARDS = ["thanks-indigo", "thanks-apricot"];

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
  const [style, setStyle] = useState<Style>("line");
  const [amounts, setAmounts] = useState<number[]>([50, 100, 250, 500]);
  const [card, setCard] = useState(TIP_CARDS[0]);
  const [thanks, setThanks] = useState(THANKS_CARDS[0]);
  const menu = style === "menu";
  const stars = menu ? Math.min(...amounts, 10000) : parseInt(starCount);
  const valid = menu ? amounts.length >= 2 && amounts.length <= 6 : !isNaN(stars) && stars >= 1 && stars <= 10000;
  const picture = style === "unlock" ? thanks : card;
  const toggleAmount = (n: number) =>
    setAmounts(list => (list.includes(n) ? list.filter(x => x !== n) : [...list, n]).sort((a, b) => a - b));
  const addAmount = () => {
    const n = parseInt(starCount);
    if (!isNaN(n) && n >= 1 && n <= 10000 && !amounts.includes(n) && amounts.length < 6) toggleAmount(n);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) { setError(menu ? "Pick between 2 and 6 amounts for the menu" : "Choose an amount between 1 and 10,000 Stars"); return; }
    setSending(true); setError("");
    try {
      const { pin_error: pinError, ...message } = await messagesApi.sendTipRequest(conversationId, stars, note.trim(), pin,
        { style, amounts: menu ? amounts : undefined, card: style === "line" || menu ? undefined : picture });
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
            <p className="font-medium">Look</p>
            <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="How the request looks">
              {STYLES.map(option => (
                <button key={option.key} type="button" aria-pressed={style === option.key} data-style={option.key}
                  onClick={() => { setStyle(option.key); setError(""); }}
                  className={`min-h-11 rounded-xl border px-1.5 py-1.5 text-sm leading-tight transition-colors ${style === option.key ? "border-primary bg-primary/10 font-medium" : "text-muted-foreground hover:bg-accent/60"}`}>
                  {option.name}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="tip-amount">{menu ? "Amounts on the menu (2 to 6)" : "Amount in Stars"}</Label>
            <div className="flex gap-2">
              <Input id="tip-amount" type="number" inputMode="numeric" min={1} max={10000} value={starCount}
                onChange={e => setStarCount(e.target.value)} />
              {menu && <Button type="button" variant="outline" className="shrink-0" onClick={addAmount}>Add</Button>}
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1" role="group" aria-label={menu ? "Menu amounts" : "Quick amounts"}>
              {(menu ? Array.from(new Set([...QUICK, ...amounts])).sort((a, b) => a - b) : QUICK).map(n => {
                const on = menu ? amounts.includes(n) : stars === n;
                return (
                  <button key={n} type="button" aria-pressed={on} onClick={() => menu ? toggleAmount(n) : setStarCount(String(n))}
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
              placeholder="Thank you for the support" />
          </div>

          {style !== "line" && !menu && (
            <div className="space-y-1.5">
              <p className="font-medium">{style === "unlock" ? "Thank-you card the fan unlocks" : "Picture"}</p>
              <div className="flex gap-2" role="group" aria-label="Picture">
                {(style === "unlock" ? THANKS_CARDS : TIP_CARDS).map(name => (
                  <button key={name} type="button" aria-pressed={picture === name} aria-label={name.replace("-", " ")}
                    onClick={() => (style === "unlock" ? setThanks : setCard)(name)}
                    className={`h-16 w-16 overflow-hidden rounded-xl border-2 ${picture === name ? "border-primary" : "border-transparent opacity-70"}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/tip-cards/${name}.jpg`} alt="" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <p className="font-medium">What the fan sees</p>
            <div className="rounded-xl bg-muted p-3" data-preview={style}>
              <div className={`ml-auto w-fit max-w-[90%] overflow-hidden rounded-2xl rounded-br-md bg-bubble text-bubble-foreground ${style === "line" || menu ? "px-3.5 py-2.5" : "w-60"}`}>
                {style === "invoice" ? (
                  <>
                    <div className="px-3 pt-2 text-xs opacity-75">via your bot</div>
                    <div className="px-3 pb-1 font-semibold">Tip</div>
                    <div className="px-3 pb-2 text-sm">{note.trim() || `A tip of ${valid ? stars : "..."} Stars`}</div>
                    <div className="relative">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`/tip-cards/${picture}.jpg`} alt="" className="aspect-square w-full object-cover" />
                      <span className="absolute left-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-xs text-white">⭐ {valid ? stars : "..."}</span>
                    </div>
                    <div className="m-2 rounded-lg bg-white/15 py-2 text-center text-sm font-medium">Pay ⭐ {valid ? stars : "..."}</div>
                  </>
                ) : style === "unlock" ? (
                  <>
                    <div className="relative">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`/tip-cards/${picture}.jpg`} alt="" className="aspect-square w-full scale-110 object-cover blur-xl" />
                      <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full bg-black/55 px-3 py-1.5 text-sm font-medium text-white">Unlock for ⭐ {valid ? stars : "..."}</span>
                    </div>
                    <p className="px-3 py-2 text-sm">⭐ Tip {valid ? stars : "..."} Stars. {note.trim() || "This is a tip: it unlocks a thank-you card."}</p>
                  </>
                ) : menu ? (
                  <>
                    <p className="whitespace-pre-wrap break-words">{note.trim() || "Send me a tip, pick any amount"}</p>
                    <div className="mt-2 space-y-1">
                      {amounts.map(n => <p key={n} className="underline underline-offset-2">⭐ Send {n} Stars</p>)}
                    </div>
                  </>
                ) : (
                  <>
                    {style === "image" && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={`/tip-cards/${picture}.jpg`} alt="" className="aspect-square w-full object-cover" />
                    )}
                    {style === "card" && (
                      <div className="m-2 overflow-hidden rounded-lg border-l-4 border-white/50 bg-white/10">
                        <div className="px-2 pt-1.5 text-xs font-semibold">Telegram</div>
                        <div className="px-2 pb-1.5 text-xs">Tip. {note.trim() || `A tip of ${valid ? stars : "..."} Stars`}</div>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={`/tip-cards/${picture}.jpg`} alt="" className="aspect-square w-full object-cover" />
                      </div>
                    )}
                    <div className={style === "line" ? "" : "px-3 py-2"}>
                      <p className="whitespace-pre-wrap break-words">{note.trim() || `Send me a tip of ${valid ? stars : "..."} Stars`}</p>
                      <p className="mt-2 underline underline-offset-2">⭐ Send {valid ? stars : "..."} Stars</p>
                    </div>
                  </>
                )}
              </div>
              <p className="mt-2 text-xs text-muted-foreground">{STYLES.find(option => option.key === style)?.needs}</p>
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
            {sending ? "Sending..." : `${menu ? "Send the tip menu" : `Request ${valid ? stars : ""} Stars`}${pin ? " and pin" : ""}`}
          </Button>
        </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
