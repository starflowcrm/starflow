"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";

export interface SectionTab {
  href: string;
  label: string;
  active: boolean;
}

/**
 * The tabs across the top of a section that holds what used to be separate pages
 * (Scripts & Games, Chatters & Teams). Every tab has its own address, so an old
 * link or bookmark lands on the right one.
 */
export function SectionTabs({ label, tabs }: { label: string; tabs: SectionTab[] }) {
  return (
    <nav aria-label={label} className="-mx-1 mb-4 flex gap-1 overflow-x-auto border-b px-1">
      {tabs.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          aria-current={t.active ? "page" : undefined}
          className={cn(
            "-mb-px flex h-11 shrink-0 items-center border-b-2 px-3 font-medium transition-colors",
            t.active ? "border-brand text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

/** Scripts & Games: the scripts library, content menus, and games (tip games, auctions, tip goals). */
export function scriptsAndGamesTabs(on: "scripts" | "menus" | "games"): SectionTab[] {
  return [
    { href: "/scripts", label: "Scripts", active: on === "scripts" },
    { href: "/sell?tab=menus", label: "Menus", active: on === "menus" },
    { href: "/sell?tab=games", label: "Games", active: on === "games" },
  ];
}

/** Chatters & Teams: the chatter accounts, and their teams, rates and pay. */
export function chattersAndTeamsTabs(on: "chatters" | "teams"): SectionTab[] {
  return [
    { href: "/chatters", label: "Chatters", active: on === "chatters" },
    { href: "/teams", label: "Teams & pay", active: on === "teams" },
  ];
}
