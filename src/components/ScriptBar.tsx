"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, HandCoins, ImageIcon, Lock, MessageSquareText, Pause, Play, RotateCcw, SkipForward, Square, TriangleAlert, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ScriptPersona, ScriptRender, ScriptRun } from "@/lib/api";
import { cn } from "@/lib/utils";

export interface FaqHint { script_id: number; step_id: number; variant_id: number; question: string; text: string; message_id: number }

/** Sits above the message box: the sequence this fan is in, a suggested FAQ answer,
 * warnings for the script just loaded, and the creator's voice notes.
 * Everything here only fills the message box. Nothing is sent from this bar. */
export function ScriptBar({ run, loaded, faq, persona, onLoadNext, onAction, onUseFaq, onDismissFaq, onLocked, onTip, onMedia, mediaBusy }: {
  run: ScriptRun | null;
  loaded: ScriptRender | null;
  faq: FaqHint | null;
  persona: ScriptPersona | null;
  onLoadNext: () => void;
  onAction: (action: string, branch?: string) => void;
  onUseFaq: () => void;
  onDismissFaq: () => void;
  onLocked: () => void;
  onTip: () => void;
  /** Send the free photo or video with the words in the message box. One tap, one fan. */
  onMedia: () => void;
  mediaBusy?: boolean;
}) {
  const [voice, setVoice] = useState(false);
  const hasVoice = !!persona && !!(persona.tone || persona.emojis || persona.never_say || persona.notes);
  if (!run && !loaded && !faq && !hasVoice) return null;
  const small = "h-8 px-2 text-xs";
  return (
    <div className="shrink-0 space-y-1.5 border-t bg-sidebar px-3 py-2 text-sm" aria-label="Scripts for this chat">
      {run && (
        <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-x-2 gap-y-1" role="status">
          <Zap className="h-4 w-4 shrink-0 text-brand" />
          <span className="min-w-0 flex-1 basis-48">
            <span className="font-medium">{run.script_name}</span>
            {run.step !== null && <span className="text-muted-foreground"> · Step {run.step} of {run.of}</span>}
            {run.status === "paused" && <span className="text-muted-foreground"> · paused</span>}
            {run.next && <span className="block truncate text-xs text-muted-foreground">Next: {run.next.title || run.next.preview}{run.next.note ? ` (${run.next.note})` : ""}</span>}
            {run.choose && <span className="block text-xs text-muted-foreground">What did the fan do?{run.choose.payment === "paid" ? " They paid." : run.choose.payment === "unpaid" ? " Not paid yet." : ""}</span>}
          </span>
          {run.next && run.status === "active" && <Button size="sm" onClick={onLoadNext}>Load next step</Button>}
          {run.choose && run.choose.options.map((o) => (
            <Button key={o.branch || "next"} size="sm" variant={run.choose!.suggested === o.branch ? "default" : "outline"} onClick={() => onAction("choose", o.branch)}>{o.label}</Button>
          ))}
          <span className="flex items-center">
            {run.status === "active"
              ? <Button variant="ghost" className={small} onClick={() => onAction("pause")} title="Pause"><Pause />Pause</Button>
              : <Button variant="ghost" className={small} onClick={() => onAction("resume")} title="Carry on"><Play />Carry on</Button>}
            {run.next && <Button variant="ghost" className={small} onClick={() => onAction("skip")} title="Skip this step"><SkipForward />Skip</Button>}
            <Button variant="ghost" className={small} onClick={() => onAction("restart")} title="Start again from step 1"><RotateCcw />Restart</Button>
            <Button variant="ghost" className={small} onClick={() => onAction("stop")} title="Stop the sequence for this fan"><Square />Stop</Button>
          </span>
        </div>
      )}
      {loaded && (loaded.warnings.length > 0 || loaded.attach || loaded.note) && (
        <div className="mx-auto max-w-3xl space-y-1">
          {loaded.warnings.map((w) => (
            <div key={w.kind} role="alert" className="flex items-center gap-2 text-primary"><TriangleAlert className="h-4 w-4 shrink-0" />{w.text}. Check before you send.</div>
          ))}
          {loaded.note && <div className="text-xs text-muted-foreground">Note: {loaded.note}</div>}
          {loaded.attach?.type === "media" && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <ImageIcon className="h-4 w-4 text-brand" />
              <span className="min-w-0 flex-1">
                This script goes with a free {loaded.attach.media_type === "video" ? "video" : "photo"} from the vault{loaded.attach.name ? ` (${loaded.attach.name})` : ""}. Edit the words in the message box, then send them together.
              </span>
              <Button size="sm" variant="outline" disabled={mediaBusy} onClick={onMedia}>{mediaBusy ? "Sending..." : `Send with the ${loaded.attach.media_type === "video" ? "video" : "photo"}`}</Button>
            </div>
          )}
          {loaded.attach && loaded.attach.type !== "media" && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {loaded.attach.type === "locked" ? <Lock className="h-4 w-4 text-brand" /> : <HandCoins className="h-4 w-4 text-brand" />}
              <span className="min-w-0 flex-1">
                This script goes with {loaded.attach.type === "locked" ? `locked media${loaded.attach.name ? ` (${loaded.attach.name})` : ""}` : "a tip request"}
                {loaded.attach.ask ? ", you set the amount" : ` for ${loaded.attach.stars} Stars`}. The button opens it with the item, the amount and the words filled in. You check it and send.
              </span>
              <Button size="sm" variant="outline" onClick={loaded.attach.type === "locked" ? onLocked : onTip}>{loaded.attach.type === "locked" ? "Open locked media" : "Open tip request"}</Button>
            </div>
          )}
        </div>
      )}
      {faq && (
        <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-2">
          <MessageSquareText className="h-4 w-4 shrink-0 text-info" />
          <span className="min-w-0 flex-1 basis-48">
            <span className="text-xs text-muted-foreground">Suggested answer for &quot;{faq.question}&quot;</span>
            <span className="line-clamp-2">{faq.text}</span>
          </span>
          <Button size="sm" onClick={onUseFaq}>Use</Button>
          <Button size="sm" variant="ghost" onClick={onDismissFaq}>Not now</Button>
        </div>
      )}
      {hasVoice && (
        <div className="mx-auto max-w-3xl">
          <button type="button" onClick={() => setVoice(!voice)} aria-expanded={voice} className="flex min-h-8 items-center gap-1 text-xs text-muted-foreground">
            <ChevronDown className={cn("h-3 w-3 transition-transform", voice && "rotate-180")} />Her voice
          </button>
          {voice && (
            <dl className="grid gap-x-3 gap-y-0.5 pb-1 text-xs sm:grid-cols-[auto_1fr]">
              {([["Tone", persona!.tone], ["Emojis", persona!.emojis], ["Never says", persona!.never_say], ["Notes", persona!.notes]] as const).filter(([, v]) => v).map(([k, v]) => (
                <div key={k} className="contents"><dt className="font-medium">{k}</dt><dd className="whitespace-pre-wrap text-muted-foreground">{v}</dd></div>
              ))}
            </dl>
          )}
        </div>
      )}
      <Link href="/scripts" className="sr-only">Open the Scripts section</Link>
    </div>
  );
}
