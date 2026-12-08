"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { addMonths } from "@/lib/finance/calendar-dates";
import { formatMonth } from "@/lib/finance/format";
import type { MonthKey } from "@/lib/finance/types";

export function MonthStepper({ month, onChange }: { month: MonthKey; onChange: (month: MonthKey) => void }) {
  return (
    <div className="flex items-center gap-1">
      <Button variant="outline" size="icon" aria-label="Previous month" onClick={() => onChange(addMonths(month, -1))}>
        <ChevronLeft />
      </Button>
      <p className="w-36 text-center text-sm font-medium" aria-live="polite">{formatMonth(month)}</p>
      <Button variant="outline" size="icon" aria-label="Next month" onClick={() => onChange(addMonths(month, 1))}>
        <ChevronRight />
      </Button>
    </div>
  );
}
