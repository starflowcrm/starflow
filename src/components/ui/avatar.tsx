import { cn } from "@/lib/utils";

export function initials(name: string | null | undefined, fallback = "?"): string {
  return (name || fallback)
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

/** Colour of a Telegram account, stable per id. */
export function accountColor(id: number) {
  return `hsl(var(--account-${id % 10}))`;
}

export function Avatar({
  name,
  fallback,
  accountId,
  className,
}: {
  name: string | null | undefined;
  fallback?: string;
  /** Set for our own accounts, which each keep their own colour */
  accountId?: number;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      style={accountId === undefined ? undefined : { backgroundColor: accountColor(accountId) }}
      className={cn(
        "flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
        accountId === undefined ? "bg-secondary text-secondary-foreground" : "text-indigo",
        className
      )}
    >
      {initials(name, fallback)}
    </span>
  );
}
