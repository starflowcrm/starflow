import { cn } from "@/lib/utils";

/** Star with a flowing trail. The app icon in src/app/icon.svg uses the same shape. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={cn("h-8 w-8 shrink-0", className)}>
      <rect width="64" height="64" rx="15" className="fill-indigo dark:fill-indigo-line" />
      <path d="M37 8c1.7 11.6 6.4 16.3 18 18-11.6 1.7-16.3 6.4-18 18-1.7-11.6-6.4-16.3-18-18 11.6-1.7 16.3-6.4 18-18Z" className="fill-apricot" />
      <path d="M9 55c9.5 1.5 18.5-1.5 24.5-8" fill="none" strokeWidth="4.5" strokeLinecap="round" className="stroke-apricot" />
      <path d="M9 43.5c4.6.7 8.7-.2 12-2.7" fill="none" strokeWidth="4.5" strokeLinecap="round" className="stroke-salvia" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 font-display text-lg font-semibold tracking-tight", className)}>
      <LogoMark />
      Starflow
    </span>
  );
}
