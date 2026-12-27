"use client";

import { useSyncExternalStore } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { currentToasts, dismissToast, subscribeToasts, type Toast } from "@/lib/save";
import { cn } from "@/lib/utils";

const NONE: Toast[] = [];

/** Small messages from lib/save.ts, above the phone tabs. One for the whole app (app/layout.tsx). */
export function Toaster() {
  const toasts = useSyncExternalStore(subscribeToasts, currentToasts, () => NONE);
  return (
    <div
      data-toasts
      className="pointer-events-none fixed inset-x-0 bottom-0 z-[60] flex flex-col items-center gap-2 px-4 pb-[calc(theme(spacing.tabbar)+0.75rem)] md:pb-6"
    >
      {toasts.map((t) => (
        <button
          key={t.id}
          type="button"
          role={t.tone === "error" ? "alert" : "status"}
          onClick={() => dismissToast(t.id)}
          className={cn(
            "pointer-events-auto flex max-w-sm items-start gap-2 rounded-lg border bg-card px-3.5 py-2.5 text-left text-sm font-medium shadow-lg animate-in fade-in slide-in-from-bottom-2",
            t.tone === "error" ? "border-destructive/40 text-destructive" : "border-success/40 text-foreground"
          )}
        >
          {t.tone === "error"
            ? <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            : <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />}
          <span className="min-w-0 break-words">{t.text}</span>
        </button>
      ))}
    </div>
  );
}
