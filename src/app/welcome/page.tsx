"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, ChevronRight, Circle } from "lucide-react";
import { AppShell } from "@/components/shell/AppShell";
import { buttonVariants } from "@/components/ui/button";
import { ListSkeleton, Notice } from "@/components/ui/states";
import { errorMessage, getAuthData, onboardingApi } from "@/lib/api";

interface Onboarding {
  kind: string;
  steps: { key: string; title: string; href: string; done: boolean; help: string }[];
  done: number; total: number; complete: boolean; email_verified: boolean;
}

export default function WelcomePage() {
  const router = useRouter();
  // Opens with the steps as they were last time; the fresh ones load behind them
  const [data, setData] = useState<Onboarding | null>(() => onboardingApi.get.last() ?? null);
  const [error, setError] = useState("");

  useEffect(() => {
    const auth = getAuthData();
    if (!auth?.token) { router.replace("/login"); return; }
    if (auth.role !== "agency") { router.replace("/inbox"); return; }
    onboardingApi.get().then((r) => { setData(r); setError(""); }).catch((err) => setError(errorMessage(err, "Could not load your setup steps")));
  }, [router]);

  return (
    <AppShell title="Get started" description={data?.kind === "solo" ? "Four short steps and you are selling from your own inbox." : "Five steps to a working agency inbox."}>
      <div className="mx-auto max-w-2xl space-y-4">
        {error && <Notice>{error}</Notice>}
        {!data && !error && <ListSkeleton rows={5} />}
        {data && (
          <>
            <div className="rounded-xl border bg-card p-4">
              <div className="flex items-baseline justify-between">
                <span className="font-semibold">{data.complete ? "All set" : `${data.done} of ${data.total} done`}</span>
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={data.total} aria-valuenow={data.done}>
                <div className="h-full rounded-full bg-success" style={{ width: `${(data.done / data.total) * 100}%` }} />
              </div>
            </div>
            <ol className="space-y-3">
              {data.steps.map((step, i) => (
                <li key={step.key} className="rounded-xl border bg-card">
                  <Link href={step.href} className="flex min-h-14 items-center gap-3 p-4">
                    {step.done ? <CheckCircle2 className="h-5 w-5 shrink-0 text-success" /> : <Circle className="h-5 w-5 shrink-0 text-muted-foreground" />}
                    <span className="min-w-0 flex-1 font-medium">{i + 1}. {step.title}</span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                  </Link>
                  <Link href={step.help} className="block border-t px-4 py-2.5 text-muted-foreground underline-offset-2 hover:underline">How this step works</Link>
                </li>
              ))}
            </ol>
            {!data.email_verified && <Notice tone="info">Your email is not confirmed yet. You can do that in <Link href="/settings" className="font-semibold underline">Settings</Link>.</Notice>}
            <Link href="/inbox" className={buttonVariants({ variant: data.complete ? "default" : "secondary", className: "w-full" })}>Go to the inbox</Link>
          </>
        )}
      </div>
    </AppShell>
  );
}
