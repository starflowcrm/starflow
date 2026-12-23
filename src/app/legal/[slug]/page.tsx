import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DocsShell } from "@/components/shell/DocsShell";
import { LEGAL_PAGES } from "@/lib/legalContent";

export const dynamicParams = false;
export const generateStaticParams = () => LEGAL_PAGES.map(({ slug }) => ({ slug }));

export function generateMetadata({ params }: { params: { slug: string } }): Metadata {
  const page = LEGAL_PAGES.find((p) => p.slug === params.slug);
  return page ? { title: `${page.title} (draft)`, robots: { index: false } } : {};
}

export default function LegalPage({ params }: { params: { slug: string } }) {
  const page = LEGAL_PAGES.find((p) => p.slug === params.slug);
  if (!page) notFound();

  return (
    <DocsShell title={page.title} description="Starflow CRM">
      <div className="max-w-3xl space-y-4">
        <div role="note" className="rounded-lg border border-primary/40 bg-primary/10 px-3.5 py-3">
          <p className="font-semibold">DRAFT, not yet reviewed by a lawyer</p>
          <p className="text-muted-foreground">Parts marked [BLANK] are still to be filled in. This text is a working draft and may change.</p>
        </div>
        {page.sections.map((section) => (
          <section key={section.heading} className="space-y-2 rounded-xl border bg-card p-4 md:p-6">
            <h2 className="text-lg font-semibold">{section.heading}</h2>
            {section.body.map((text) => <p key={text} className="text-muted-foreground">{text}</p>)}
          </section>
        ))}
        <nav aria-label="Legal" className="flex flex-wrap gap-x-5">
          {LEGAL_PAGES.filter((p) => p.slug !== page.slug).map((p) => (
            <Link key={p.slug} href={`/legal/${p.slug}`} className="inline-flex min-h-11 items-center font-medium text-brand underline-offset-2 hover:underline">{p.title}</Link>
          ))}
        </nav>
      </div>
    </DocsShell>
  );
}
