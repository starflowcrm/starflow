"use client";

import { Input, Select } from "@/components/ui/input";

export interface Period { key: string; start: string; end: string }

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const shift = (d: Date, days: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);

const PRESETS: { key: string; label: string; range: (today: Date) => [Date, Date] }[] = [
  // weeks run Monday to Sunday
  { key: "week", label: "This week", range: (t) => [shift(t, -((t.getDay() + 6) % 7)), t] },
  { key: "last-week", label: "Last week", range: (t) => { const mon = shift(t, -((t.getDay() + 6) % 7) - 7); return [mon, shift(mon, 6)]; } },
  { key: "month", label: "This month", range: (t) => [new Date(t.getFullYear(), t.getMonth(), 1), t] },
  { key: "last-month", label: "Last month", range: (t) => [new Date(t.getFullYear(), t.getMonth() - 1, 1), new Date(t.getFullYear(), t.getMonth(), 0)] },
  { key: "30", label: "Last 30 days", range: (t) => [shift(t, -29), t] },
];

export function periodOf(key: string): Period {
  const preset = PRESETS.find((p) => p.key === key) ?? PRESETS[0];
  const [start, end] = preset.range(new Date());
  return { key: preset.key, start: iso(start), end: iso(end) };
}

/** A pay period: this week, last month, or any two dates. */
export function PeriodPicker({ value, onChange }: { value: Period; onChange: (p: Period) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select aria-label="Period" className="w-auto" value={value.key}
        onChange={(e) => onChange(e.target.value === "custom" ? { ...value, key: "custom" } : periodOf(e.target.value))}>
        {PRESETS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
        <option value="custom">Pick dates</option>
      </Select>
      {value.key === "custom" && (
        <>
          <Input aria-label="From" type="date" className="w-auto" value={value.start} max={value.end}
            onChange={(e) => e.target.value && onChange({ ...value, start: e.target.value })} />
          <Input aria-label="To" type="date" className="w-auto" value={value.end} min={value.start}
            onChange={(e) => e.target.value && onChange({ ...value, end: e.target.value })} />
        </>
      )}
    </div>
  );
}
