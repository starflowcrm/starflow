import type { Metadata } from "next";
import Link from "next/link";
import { DocsShell } from "@/components/shell/DocsShell";
import glossary from "@/lib/metricsGlossary.json";

export const metadata: Metadata = { title: "Analytics glossary", description: "Every number on the Analytics page: what it is, how it is counted and why it matters." };

interface Entry { label: string; what: string; how: string; why: string; since: string }

export default function Glossary() {
  const entries = (Object.values(glossary.metrics) as Entry[]).sort((a, b) => a.label.localeCompare(b.label));
  return (
    <DocsShell title="Analytics glossary" description="Every number on the Analytics page: what it is, how it is counted and why it matters.">
      <div className="max-w-3xl space-y-4">
        <section className="space-y-3 rounded-xl border bg-card p-4 md:p-6">
          <h2 className="text-lg font-semibold">Before you read the numbers</h2>
          <p className="text-muted-foreground">Every number is counted from recorded sales and messages. Nothing is guessed. Where something is an estimate or a suggestion, it says so.</p>
          <p className="text-muted-foreground">Stars are shown with a dollar estimate at ${glossary.usd_per_star} per Star. Days and hours follow the timezone you pick on the Analytics page.</p>
          <p className="text-muted-foreground">Chatters see their own numbers only, unless the owner switches on the option that lets chatters see all numbers on the Analytics page. Tap the (i) next to any number on the Analytics page to see the same text as here.</p>
        </section>
        {entries.map((m) => (
          <section key={m.label} id={m.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")} className="space-y-2 rounded-xl border bg-card p-4 md:p-6">
            <h2 className="text-lg font-semibold">{m.label}</h2>
            <p>{m.what}</p>
            <p className="text-muted-foreground"><span className="font-medium text-foreground">How it is counted: </span>{m.how}</p>
            <p className="text-muted-foreground"><span className="font-medium text-foreground">Why it matters: </span>{m.why}</p>
            {m.since && <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">{m.since}</p>}
          </section>
        ))}
        <Link href="/docs" className="inline-flex min-h-11 items-center font-medium text-brand underline-offset-2 hover:underline">All help topics</Link>
      </div>
    </DocsShell>
  );
}
