import type { ReactNode } from "react";

export interface CategoryBar {
  key: string;
  label: string;
  value: number;
  display: ReactNode;
}

/**
 * Ranked horizontal bars in one hue. With up to sixteen categories a list of
 * bars reads far better than a pie, and every value is printed beside its bar.
 */
export function CategoryBars({ items, label }: { items: CategoryBar[]; label: string }) {
  const max = Math.max(...items.map((item) => item.value), 1);
  return (
    <ul className="grid gap-2.5" aria-label={label}>
      {items.map((item) => (
        <li key={item.key} className="grid grid-cols-[7.5rem_1fr_auto] items-center gap-3 text-sm">
          <span className="truncate text-muted-foreground">{item.label}</span>
          <span className="h-2 rounded-full bg-muted" aria-hidden="true">
            <span className="block h-full rounded-full bg-[var(--chart-1)]" style={{ width: `${(item.value / max) * 100}%` }} />
          </span>
          <span className="text-right font-medium tabular-nums">{item.display}</span>
        </li>
      ))}
    </ul>
  );
}
