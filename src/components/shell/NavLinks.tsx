"use client";

import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  active: boolean;
}

/** Desktop sidebar. Icons only on tablets, icons with labels from lg up. */
export function SideNav({ items, label }: { items: NavItem[]; label: string }) {
  return (
    <nav aria-label={label} className="flex-1 space-y-1 px-3">
      {items.map(({ href, label, icon: Icon, active }) => (
        <Link
          key={href}
          href={href}
          title={label}
          aria-label={label}
          aria-current={active ? "page" : undefined}
          className={cn(
            "flex h-10 items-center gap-3 rounded-lg px-3 font-medium transition-colors max-lg:justify-center",
            active ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
          )}
        >
          <Icon className={cn("h-[18px] w-[18px] shrink-0", active && "text-brand")} />
          <span className="max-lg:hidden">{label}</span>
        </Link>
      ))}
    </nav>
  );
}

/** Phone tab bar. */
export function TabBar({ items, label, className, children }: { items: NavItem[]; label: string; className?: string; children?: React.ReactNode }) {
  return (
    <nav
      aria-label={label}
      className={cn("fixed inset-x-0 bottom-0 z-40 flex h-tabbar border-t bg-sidebar px-1 pb-safe md:hidden", className)}
    >
      {items.map(({ href, label, icon: Icon, active }) => (
        <Link key={href} href={href} aria-current={active ? "page" : undefined} className={tabClass(active)}>
          <Icon className="h-[22px] w-[22px]" />
          {label}
        </Link>
      ))}
      {children}
    </nav>
  );
}

export function tabClass(active: boolean) {
  return cn(
    "flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg text-xs font-medium",
    active ? "text-brand" : "text-muted-foreground"
  );
}
