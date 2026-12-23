import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DocsShell } from "@/components/shell/DocsShell";
import { HELP_PAGES } from "@/lib/helpContent";

export const dynamicParams = false;
export const generateStaticParams = () => HELP_PAGES.map(({ slug }) => ({ slug }));

export function generateMetadata({ params }: { params: { slug: string } }): Metadata {
  const page = HELP_PAGES.find((p) => p.slug === params.slug);
  return page ? { title: page.title, description: page.description } : {};
}

export default function HelpArticle({ params }: { params: { slug: string } }) {
  const page = HELP_PAGES.find((p) => p.slug === params.slug);
  if (!page) notFound();

  return (
    <DocsShell title={page.title} description={page.description}>
      <div className="max-w-3xl space-y-4">
        {page.sections.map((section) => (
          <section key={section.heading} className="space-y-3 rounded-xl border bg-card p-4 md:p-6">
            <h2 className="text-lg font-semibold">{section.heading}</h2>
            {section.body.map((text) => <p key={text} className="text-muted-foreground">{text}</p>)}
            {section.steps && (
              <ol className="list-decimal space-y-1.5 pl-5 text-muted-foreground marker:text-foreground">
                {section.steps.map((step) => <li key={step}>{step}</li>)}
              </ol>
            )}
          </section>
        ))}
        <Link href="/docs" className="inline-flex min-h-11 items-center font-medium text-brand underline-offset-2 hover:underline">All help topics</Link>
      </div>
    </DocsShell>
  );
}
