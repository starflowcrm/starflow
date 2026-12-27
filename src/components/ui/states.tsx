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

function Bone({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-md bg-muted", className)} />;
}

/** First visit to a list page: rows in the shape of the list while it loads. */
export function ListSkeleton({ rows = 3, className }: { rows?: number; className?: string }) {
  return (
    <div role="status" aria-label="Loading" data-loading className={cn("divide-y overflow-hidden rounded-xl border bg-card", className)}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 p-4">
          <Bone className="h-10 w-10 shrink-0 rounded-full" />
          <div className="min-w-0 flex-1 space-y-2">
            <Bone className="h-4 w-2/5" />
            <Bone className="h-3 w-3/5" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** First visit to a settings-style page: cards with a heading and a few fields. */
export function CardsSkeleton({ cards = 2, className }: { cards?: number; className?: string }) {
  return (
    <div role="status" aria-label="Loading" data-loading className={cn("space-y-5", className)}>
      {Array.from({ length: cards }, (_, i) => (
        <div key={i} className="space-y-4 rounded-xl border bg-card p-4 md:p-6">
          <Bone className="h-5 w-1/3" />
          <Bone className="h-10 w-full" />
          <Bone className="h-10 w-full" />
          <Bone className="h-4 w-1/2" />
        </div>
      ))}
    </div>
  );
}
