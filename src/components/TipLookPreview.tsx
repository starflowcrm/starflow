"use client";

import { useEffect, useState } from "react";
import { tipTemplatesApi, type TipLookAccount, type TipTemplate } from "@/lib/api";

/** The picture of a template: the agency's own upload when there is one, else the built-in card. */
export function useTipPicture(t: TipTemplate, which: "card" | "thanks"): string {
  const own = which === "card" ? t.card_image : t.thanks_image;
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!own) { setUrl(null); return; }
    let made: string | null = null;
    let gone = false;
    tipTemplatesApi.imageUrl(own).then(u => { made = u; if (gone) URL.revokeObjectURL(u); else setUrl(u); }).catch(() => {});
    return () => { gone = true; if (made) URL.revokeObjectURL(made); };
  }, [own]);
  return (own && url) || `/tip-cards/${which === "card" ? t.card : t.thanks}.jpg`;
}

export function tapLine(t: TipTemplate, stars: number | string): string {
  return (t.tap || "{emoji} Send {stars} Stars").replace("{emoji}", t.emoji || "⭐").replace("{stars}", String(stars));
}

/** Why this account cannot send this look right now (it would go out as the clean line), or "" when it can. */
export function lookProblem(t: TipTemplate, account?: TipLookAccount): string {
  if (!account) return "";
  if (!account.bot) return "This account has no bot yet, so no tip request can be sent. Set one up in Bot setup.";
  if (t.style === "unlock" && !account.connected) return "The bot is not connected to this account, so this goes out as the clean line.";
  if (t.style === "unlock" && account.can_reply === false) return "The bot is not allowed to reply for this account, so this goes out as the clean line.";
  return "";
}

/** A tip request as the fan sees it in Telegram, drawn as one chat bubble. */
export function TipLookPreview({ template: t, stars, note, amounts, wide }: {
  template: TipTemplate; stars?: number | string; note?: string; amounts?: number[]; wide?: boolean;
}) {
  const card = useTipPicture(t, "card");
  const thanks = useTipPicture(t, "thanks");
  const n = stars ?? t.stars;
  const words = (note ?? "").trim() || t.note;
  const list = amounts?.length ? amounts : t.amounts;
  const plain = t.style === "line" || t.style === "menu";
  return (
    <div className={`ml-auto w-fit max-w-[92%] overflow-hidden rounded-2xl rounded-br-md bg-bubble text-left text-bubble-foreground ${plain ? "px-3.5 py-2.5" : wide ? "w-64" : "w-60"}`}>
      {t.style === "invoice" ? (
        <>
          <div className="px-3 pt-2 text-xs opacity-75">via your bot</div>
          <div className="px-3 pb-1 font-semibold">Tip</div>
          <div className="px-3 pb-2 text-sm">{words || `A tip of ${n} Stars`}</div>
          <div className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/tip-cards/${t.card}.jpg`} alt="" className="aspect-square w-full object-cover" />
            <span className="absolute left-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-xs text-white">⭐ {n}</span>
          </div>
          <div className="m-2 rounded-lg bg-white/15 py-2 text-center text-sm font-medium">Pay ⭐ {n}</div>
        </>
      ) : t.style === "unlock" ? (
        <>
          <div className="relative overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={thanks} alt="" className="aspect-square w-full scale-110 object-cover blur-xl" />
            <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full bg-black/55 px-3 py-1.5 text-sm font-medium text-white">Unlock for ⭐ {n}</span>
          </div>
          <p className="px-3 py-2 text-sm">{t.emoji} Tip {n} Stars. {words || "This is a tip: it unlocks a thank-you card."}</p>
        </>
      ) : t.style === "menu" ? (
        <>
          <p className="whitespace-pre-wrap break-words">{words || "Send me a tip, pick any amount"}</p>
          <div className="mt-2 space-y-1">
            {list.map(a => <p key={a} className="underline underline-offset-2">{tapLine(t, a)}</p>)}
          </div>
        </>
      ) : (
        <>
          {t.style === "image" && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={card} alt="" className="aspect-square w-full object-cover" />
          )}
          <div className={t.style === "line" ? "" : "px-3 py-2"}>
            <p className="whitespace-pre-wrap break-words">{words || `Send me a tip of ${n} Stars`}</p>
            <p className="mt-2 underline underline-offset-2">{tapLine(t, n)}</p>
          </div>
        </>
      )}
    </div>
  );
}

/** The thank-you card the fan gets after paying an unlock box. */
export function TipThanksPicture({ template, className }: { template: TipTemplate; className?: string }) {
  const src = useTipPicture(template, "thanks");
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="Thank-you card" className={className} />;
}

/** Small square that stands for a template in a picker. */
export function TipLookThumb({ template: t, className }: { template: TipTemplate; className?: string }) {
  const src = useTipPicture(t, t.style === "unlock" ? "thanks" : "card");
  if (t.style === "line" || t.style === "menu")
    return <span className={`flex items-center justify-center bg-bubble text-lg text-bubble-foreground ${className}`}>{t.style === "menu" ? "☰" : t.emoji}</span>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" className={`object-cover ${t.style === "unlock" ? "blur-[2px]" : ""} ${className}`} />;
}

export const STYLE_NAMES: Record<TipTemplate["style"], string> = {
  line: "Text line", image: "Picture", menu: "Tip menu", unlock: "Unlock box", invoice: "Invoice card",
};
