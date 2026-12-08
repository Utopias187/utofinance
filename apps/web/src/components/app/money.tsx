"use client";

import { formatMoney } from "@/lib/finance/format";
import type { Cents } from "@/lib/finance/types";
import { cn } from "cn";
import { usePlan } from "./plan-context";

interface MoneyProps {
  cents: Cents;
  /** "auto" colors gains and losses; "none" keeps the surrounding text color. */
  tone?: "auto" | "none";
  signed?: boolean;
  compact?: boolean;
  className?: string;
}

export function Money({ cents, tone = "none", signed = false, compact = false, className }: MoneyProps) {
  const { currency } = usePlan();
  return (
    <span
      className={cn(
        "tabular-nums",
        tone === "auto" && cents > 0 && "text-positive",
        tone === "auto" && cents < 0 && "text-negative",
        className,
      )}
    >
      {formatMoney(cents, currency, { signed, compact })}
    </span>
  );
}

export function useMoneyFormatter() {
  const { currency } = usePlan();
  return (cents: Cents, options?: { compact?: boolean; signed?: boolean }) => formatMoney(cents, currency, options);
}
