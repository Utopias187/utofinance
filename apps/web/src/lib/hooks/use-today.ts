"use client";

import { useSyncExternalStore } from "react";
import { localToday } from "@/lib/finance/calendar-dates";
import type { ISODate } from "@/lib/finance/types";

const REFRESH_MS = 60_000;

function subscribe(onChange: () => void): () => void {
  const interval = setInterval(onChange, REFRESH_MS);
  document.addEventListener("visibilitychange", onChange);
  return () => {
    clearInterval(interval);
    document.removeEventListener("visibilitychange", onChange);
  };
}

const serverSnapshot = (): null => null;
const clientSnapshot = (): ISODate => localToday();

/**
 * Today's date in the user's time zone. Null during server rendering, so the
 * prerendered HTML never bakes in the build date; it rolls over at midnight.
 */
export function useToday(): ISODate | null {
  return useSyncExternalStore(subscribe, clientSnapshot, serverSnapshot);
}
