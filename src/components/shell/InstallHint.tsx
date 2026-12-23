"use client";

import { useEffect, useState } from "react";
import { Share, SquarePlus, X } from "lucide-react";
import { LogoMark } from "@/components/Logo";
import { Button } from "@/components/ui/button";

const SEEN_KEY = "starflow_install_hint";

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
}

/** "Add to Home Screen" card for phones. Shown once, then never again. */
export function InstallHint() {
  const [mode, setMode] = useState<"ios" | "prompt" | null>(null);
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent | null>(null);

  useEffect(() => {
    const installed =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const phone = window.matchMedia("(max-width: 767px) and (pointer: coarse)").matches;
    if (installed || !phone || localStorage.getItem(SEEN_KEY)) return;

    if (/iPhone|iPad|iPod/.test(navigator.userAgent)) {
      setMode("ios");
      localStorage.setItem(SEEN_KEY, "1");
      return;
    }
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPromptEvent(e as InstallPromptEvent);
      setMode("prompt");
      localStorage.setItem(SEEN_KEY, "1");
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  if (!mode) return null;

  return (
    <div className="mb-5 flex items-start gap-3 rounded-xl border bg-card p-4 md:hidden">
      <LogoMark className="h-10 w-10" />
      <div className="min-w-0 flex-1">
        <div className="font-semibold">Put Starflow on your home screen</div>
        {mode === "ios" ? (
          <p className="mt-1 text-muted-foreground">
            In Safari, tap Share <Share aria-hidden="true" className="inline h-4 w-4 align-text-bottom" />, then Add to Home
            Screen <SquarePlus aria-hidden="true" className="inline h-4 w-4 align-text-bottom" />.
          </p>
        ) : (
          <>
            <p className="mt-1 text-muted-foreground">It opens full screen, straight in your inbox.</p>
            <Button className="mt-3" onClick={() => { promptEvent?.prompt(); setMode(null); }}>Install</Button>
          </>
        )}
      </div>
      <button type="button" onClick={() => setMode(null)} aria-label="Dismiss" className="-mr-2 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
