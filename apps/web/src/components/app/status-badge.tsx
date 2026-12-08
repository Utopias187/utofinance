import { CircleAlert, CircleCheck, CircleMinus, TriangleAlert } from "lucide-react";
import { cn } from "cn";

export type StatusTone = "good" | "warning" | "critical" | "neutral";

const ICONS = { good: CircleCheck, warning: TriangleAlert, critical: CircleAlert, neutral: CircleMinus } as const;
const ICON_COLOR = {
  good: "text-[var(--status-good)]",
  warning: "text-[var(--status-warning)]",
  critical: "text-[var(--status-critical)]",
  neutral: "text-muted-foreground",
} as const;

/** Status is never conveyed by color alone: each tone carries its own icon and a text label. */
export function StatusBadge({ tone, label, className }: { tone: StatusTone; label: string; className?: string }) {
  const Icon = ICONS[tone];
  return (
    <span className={cn("inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap", className)}>
      <Icon className={cn("size-3.5", ICON_COLOR[tone])} aria-hidden="true" />
      {label}
    </span>
  );
}
