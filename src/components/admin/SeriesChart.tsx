"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

export interface SeriesPoint {
  bucket: string;
  value: number;
}

/** A bar chart you tap to read: one bar per period, the picked bar's value shown above. */
export function SeriesChart({ title, points, format = String }: { title: string; points: SeriesPoint[]; format?: (n: number) => string }) {
  const [picked, setPicked] = useState<number | null>(null);
  const max = Math.max(1, ...points.map((p) => p.value));
  const shown = picked != null && points[picked] ? points[picked] : null;

  return (
    <section className="rounded-xl border bg-card p-4" aria-label={`${title} over time`}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-semibold">{title}</h2>
        <p className="text-right text-muted-foreground" role="status">
          {shown ? <><span className="font-medium text-foreground">{format(shown.value)}</span> in the week of {shown.bucket}</> : "Tap a bar to see its value"}
        </p>
      </div>
      {points.length === 0 ? (
        <p className="py-10 text-center text-muted-foreground">Nothing in this period yet.</p>
      ) : (
        <>
          <div className="mt-4 flex h-32 items-end gap-1 overflow-hidden">
            {points.map((p, i) => (
              <button
                key={p.bucket}
                type="button"
                aria-label={`${p.bucket}: ${format(p.value)}`}
                onClick={() => setPicked(i)}
                className="flex h-full min-w-0 flex-1 items-end"
              >
                <span
                  className={cn("block w-full rounded-t-sm", picked === i ? "bg-primary" : "bg-brand/70")}
                  style={{ height: `${Math.max(2, (p.value / max) * 100)}%` }}
                />
              </button>
            ))}
          </div>
          <div className="mt-2 flex justify-between text-xs text-muted-foreground">
            <span>{points[0].bucket}</span>
            <span>{points[points.length - 1].bucket}</span>
          </div>
        </>
      )}
    </section>
  );
}
