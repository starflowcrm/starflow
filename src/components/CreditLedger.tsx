"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/states";

interface Ledger {
  balance: number;
  low_balance: boolean;
  low_balance_threshold: number;
  total: number;
  lines: { kind: "topup" | "commission"; id: number; amount: number; created_at: string | null; stars?: number | null; sale_usd?: number | null }[];
}

const PAGE = 20;

/** Every top-up and commission line, newest first, with a warning when the balance runs low. */
export function CreditLedger({ load, warn = true, refreshKey = 0 }: {
  load: (limit: number, offset: number) => Promise<Ledger>;
  warn?: boolean;
  /** Change it to read the balance warning and the history again, for example after a top-up */
  refreshKey?: number;
}) {
  const [ledger, setLedger] = useState<Ledger | null>(null);
  const [offset, setOffset] = useState(0);
  const [error, setError] = useState("");

  const fetchPage = useCallback(() => {
    setError("");
    load(PAGE, offset).then(setLedger).catch(() => setError("Could not load the credit history"));
  }, [load, offset]);
  useEffect(fetchPage, [fetchPage, refreshKey]);

  if (error) return <Notice onRetry={fetchPage}>{error}</Notice>;
  if (!ledger) return null;

  return (
    <div className="space-y-3">
      {warn && ledger.low_balance && (
        <Notice tone="info">
          Your credit balance is below ${ledger.low_balance_threshold.toFixed(2)}. Top up so paid unlocks keep working without a pause.
        </Notice>
      )}
      <h3 className="font-semibold">Credit history</h3>
      {ledger.lines.length === 0 ? (
        <p className="text-muted-foreground">No top-ups or Starflow fees yet.</p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {ledger.lines.map((line) => (
            <li key={`${line.kind}-${line.id}`} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
              <div className="min-w-0">
                <div className="font-medium">{line.kind === "topup" ? "Top-up" : "Starflow fee on a sale"}</div>
                <div className="text-xs text-muted-foreground">
                  {line.created_at ? new Date(line.created_at).toLocaleString() : ""}
                  {line.kind === "commission" && line.sale_usd != null && `, sale of $${line.sale_usd.toFixed(2)}${line.stars ? ` (${line.stars} Stars)` : ""}`}
                </div>
              </div>
              <div className={`shrink-0 font-medium tabular-nums ${line.amount >= 0 ? "text-success" : ""}`}>
                {line.amount >= 0 ? "+" : "-"}${Math.abs(line.amount).toFixed(2)}
              </div>
            </li>
          ))}
        </ul>
      )}
      {ledger.total > PAGE && (
        <div className="flex items-center justify-between gap-3">
          <Button variant="secondary" size="sm" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))}>Newer</Button>
          <span className="text-muted-foreground">{offset + 1} to {Math.min(offset + PAGE, ledger.total)} of {ledger.total}</span>
          <Button variant="secondary" size="sm" disabled={offset + PAGE >= ledger.total} onClick={() => setOffset(offset + PAGE)}>Older</Button>
        </div>
      )}
    </div>
  );
}
