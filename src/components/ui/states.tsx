import * as React from "react";
import Image from "next/image";
import { AlertCircle, CheckCircle2, Info, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

const TONES = {
  error: { icon: AlertCircle, className: "border-destructive/30 bg-destructive/10 text-destructive" },
  success: { icon: CheckCircle2, className: "border-success/30 bg-success/10 text-success" },
  info: { icon: Info, className: "border-info/30 bg-info/10 text-info" },
};

/** Inline message: something failed, worked, or needs attention. */
export function Notice({
  tone = "error",
  onRetry,
  className,
  children,
}: {
  tone?: keyof typeof TONES;
  onRetry?: () => void;
  className?: string;
  children: React.ReactNode;
}) {
  const { icon: Icon, className: toneClass } = TONES[tone];
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn("flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-sm", toneClass, className)}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0 flex-1 break-words">
        {children}
        {onRetry && (
          <>
            {" "}
            <button type="button" onClick={onRetry} className="font-semibold underline underline-offset-2">
              Try again
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export function Loading({ children = "Loading...", className }: { children?: React.ReactNode; className?: string }) {
  return (
    <div role="status" className={cn("flex items-center justify-center gap-2 py-16 text-muted-foreground", className)}>
      <Loader2 className="h-4 w-4 animate-spin" />
      {children}
    </div>
  );
}

export function EmptyState({
  art,
  title,
  children,
  action,
  className,
}: {
  art?: "empty-inbox" | "empty-accounts" | "empty-vault" | "empty-team" | "offline";
  title: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mx-auto flex max-w-sm flex-col items-center px-6 py-12 text-center", className)}>
      {art && (
        <Image
          src={`/art/${art}.webp`}
          alt=""
          width={640}
          height={480}
          unoptimized
          className="mb-6 h-auto w-56 rounded-xl"
        />
      )}
      <h2 className="text-lg font-semibold">{title}</h2>
      {children && <p className="mt-1.5 text-muted-foreground">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
