"use client";

import { useEffect, type ReactNode } from "react";
import { EngineProvider } from "@/lib/engine/engine-provider";
import { startPersistence } from "@/lib/store/persistence";

export function AppProviders({ children }: { children: ReactNode }) {
  useEffect(() => startPersistence(), []);
  return <EngineProvider>{children}</EngineProvider>;
}
