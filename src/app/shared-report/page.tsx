"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Printer } from "lucide-react";
import { Cards, InfoSheet, TableBlock, type Metrics, type SectionData } from "@/components/analytics/Sections";
import { Button } from "@/components/ui/button";
import { Loading, Notice } from "@/components/ui/states";
import { analyticsApi, errorMessage } from "@/lib/api";

interface Shared extends SectionData { agency: string; metrics: Metrics }

function Report() {
  const token = useSearchParams().get("t") || "";
  const [data, setData] = useState<Shared | null>(null);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  useEffect(() => {
    analyticsApi.sharedReport(token).then(setData).catch((err) => setError(errorMessage(err, "This report link is not active")));
  }, [token]);

  return (
    <main className="mx-auto min-h-dvh max-w-3xl space-y-5 px-4 py-6 md:py-10">
      {error && <Notice>{error}</Notice>}
      {!data && !error && <Loading />}
      {data && (
        <>
          <header className="space-y-1">
            <p className="text-sm text-muted-foreground">{data.agency}</p>
            <h1 className="font-display text-2xl font-semibold">Payout report</h1>
            <p className="text-sm text-muted-foreground">
              {data.scope.from} to {data.scope.to}, days in {data.scope.timezone} time. Dollar amounts are an estimate at ${data.scope.usd_per_star} per Star.
            </p>
          </header>
          <Button variant="secondary" className="print:hidden" onClick={() => window.print()}><Printer />Print or save as PDF</Button>
          <Cards cards={data.cards} metrics={data.metrics} compare={false} onInfo={setInfo} />
          {data.tables.map((t) => <TableBlock key={t.key} table={t} metrics={data.metrics} onInfo={setInfo} />)}
          <p className="text-sm text-muted-foreground">Counted from recorded sales, refunds taken out. Made with Starflow.</p>
        </>
      )}
      {info && data?.metrics[info] && <InfoSheet metric={data.metrics[info]} onClose={() => setInfo("")} />}
    </main>
  );
}

export default function SharedReportPage() {
  return <Suspense fallback={<Loading />}><Report /></Suspense>;
}
