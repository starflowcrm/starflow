import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { DocsShell } from "@/components/shell/DocsShell";
import { HELP_PAGES } from "@/lib/helpContent";

export const metadata: Metadata = { title: "Help", description: "Guides for setting up and running Starflow." };

const topics = [
  ...HELP_PAGES.slice(0, 2).map((p) => ({ href: `/docs/${p.slug}`, title: p.title, description: p.description })),
  { href: "/docs/bot-setup", title: "Bot setup", description: "Create your bot and connect it so you can sell locked media." },
  ...HELP_PAGES.slice(2).map((p) => ({ href: `/docs/${p.slug}`, title: p.title, description: p.description })),
  { href: "/docs/glossary", title: "Analytics glossary", description: "Every number on the Analytics page: what it is, how it is counted and why it matters." },
];

export default function HelpIndex() {
  return (
    <DocsShell title="Help" description="Guides for setting up and running Starflow.">
      <ul className="max-w-3xl space-y-3">
        {topics.map((t) => (
          <li key={t.href}>
            <Link href={t.href} className="flex min-h-14 items-center gap-3 rounded-xl border bg-card p-4">
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{t.title}</span>
                <span className="block text-muted-foreground">{t.description}</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
            </Link>
          </li>
        ))}
      </ul>
    </DocsShell>
  );
}
