import { cn } from "@/lib/utils";

export function AdminPage({ title, actions, children }: { title: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{title}</h1>
        {actions}
      </div>
      {children}
    </div>
  );
}

export function Stats({ items }: { items: { label: string; value: React.ReactNode }[] }) {
  return (
    <dl className="grid grid-cols-2 overflow-hidden rounded-xl border bg-card lg:grid-cols-4">
      {items.map(({ label, value }, i) => (
        <div key={label} className={cn("p-4 md:p-5", i % 2 === 1 && "border-l", i > 1 && "border-t lg:border-t-0", i === 2 && "lg:border-l")}>
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="mt-1 font-display text-xl font-semibold tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export const shortDate = (value: string | null) => (value ? new Date(value).toLocaleDateString() : "-");
export const usd = (value: number) => `$${value.toFixed(2)}`;
