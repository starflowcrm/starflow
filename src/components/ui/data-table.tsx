import * as React from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export interface Column<T> {
  label: string;
  render: (row: T) => React.ReactNode;
  align?: "right";
  /** Shown as the title of the card on phones */
  primary?: boolean;
}

/** A table on wide screens, a list of cards on phones. */
export function DataTable<T>({
  columns,
  rows,
  rowKey,
  onRowClick,
  rowLabel,
  footer,
  empty,
}: {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => React.Key;
  onRowClick?: (row: T) => void;
  rowLabel?: (row: T) => string;
  /** One cell per column, empty string for none */
  footer?: React.ReactNode[];
  empty: string;
}) {
  if (rows.length === 0) {
    return <div className="rounded-xl border bg-card px-6 py-12 text-center text-muted-foreground">{empty}</div>;
  }
  const primary = columns.filter((c) => c.primary);
  const rest = columns.filter((c) => !c.primary);

  return (
    <>
      <div className="hidden overflow-x-auto rounded-xl border bg-card md:block">
        <table className="w-full">
          <thead>
            <tr className="border-b">
              {columns.map((c) => (
                <th
                  key={c.label}
                  scope="col"
                  className={cn("px-4 py-3 text-left text-xs font-medium text-muted-foreground", c.align === "right" && "text-right")}
                >
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((row) => (
              <tr
                key={rowKey(row)}
                onClick={onRowClick && (() => onRowClick(row))}
                className={cn(onRowClick && "cursor-pointer transition-colors hover:bg-accent/50")}
              >
                {columns.map((c, i) => (
                  <td key={c.label} className={cn("px-4 py-3", c.align === "right" && "text-right tabular-nums")}>
                    {onRowClick && i === 0 ? (
                      <button
                        type="button"
                        aria-label={rowLabel?.(row)}
                        onClick={(e) => { e.stopPropagation(); onRowClick(row); }}
                        className="rounded-sm text-left font-medium touch:inline-flex touch:min-h-10 touch:items-center"
                      >
                        {c.render(row)}
                      </button>
                    ) : (
                      c.render(row)
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          {footer && (
            <tfoot>
              <tr className="border-t bg-muted/50 font-semibold">
                {footer.map((cell, i) => (
                  <td key={i} className={cn("px-4 py-3", columns[i]?.align === "right" && "text-right tabular-nums")}>{cell}</td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      <ul className="grid gap-3 sm:grid-cols-2 sm:items-start md:hidden">
        {rows.map((row) => {
          const body = (
            <>
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0 font-medium">{primary.map((c) => <div key={c.label}>{c.render(row)}</div>)}</div>
                {onRowClick && <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />}
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5">
                {rest.map((c) => (
                  <div key={c.label} className="min-w-0">
                    <dt className="text-xs text-muted-foreground">{c.label}</dt>
                    <dd className="mt-0.5 break-words tabular-nums">{c.render(row)}</dd>
                  </div>
                ))}
              </dl>
            </>
          );
          return (
            <li key={rowKey(row)}>
              {onRowClick ? (
                <button type="button" aria-label={rowLabel?.(row)} onClick={() => onRowClick(row)} className="w-full rounded-xl border bg-card p-4 text-left">
                  {body}
                </button>
              ) : (
                <div className="rounded-xl border bg-card p-4">{body}</div>
              )}
            </li>
          );
        })}
        {footer && (
          <li className="rounded-xl border bg-muted/50 p-4 sm:col-span-2">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 font-semibold">
              {footer.map((cell, i) => cell !== "" && columns[i] && i > 0 && (
                <div key={i}>
                  <dt className="text-xs font-normal text-muted-foreground">Total {columns[i].label.toLowerCase()}</dt>
                  <dd className="mt-0.5 tabular-nums">{cell}</dd>
                </div>
              ))}
            </dl>
          </li>
        )}
      </ul>
    </>
  );
}
