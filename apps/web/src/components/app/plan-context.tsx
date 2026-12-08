"use client";

import { createContext, use } from "react";
import type { EngineView } from "@/lib/engine/engine";
import type { CurrencyCode, FinanceData, ISODate, MonthKey } from "@/lib/finance/types";

export interface PlanContextValue {
  engine: EngineView;
  data: FinanceData;
  today: ISODate;
  month: MonthKey;
  currency: CurrencyCode;
}

export const PlanContext = createContext<PlanContextValue | null>(null);

/** Everything a page needs once the plan and engine are loaded. Only valid inside the app shell. */
export function usePlan(): PlanContextValue {
  const value = use(PlanContext);
  if (!value) throw new Error("usePlan must be used inside the app shell");
  return value;
}
