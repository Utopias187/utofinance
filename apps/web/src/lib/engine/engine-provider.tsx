"use client";

import { createContext, use, useEffect, useMemo, useState, type ReactNode } from "react";
import { useFinanceStore } from "@/lib/store/finance-store";
import { FinanceEngine, loadEngine, type EngineView } from "./engine";

type EngineState = { engine: FinanceEngine | null; error: string | null };

const EngineContext = createContext<EngineState>({ engine: null, error: null });

export function EngineProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<EngineState>({ engine: null, error: null });

  useEffect(() => {
    let cancelled = false;
    let instance: FinanceEngine | null = null;
    loadEngine().then(
      () => {
        if (cancelled) return;
        instance = new FinanceEngine(useFinanceStore.getState().data);
        setState({ engine: instance, error: null });
      },
      (error: unknown) => {
        if (cancelled) return;
        const message = error instanceof Error ? error.message : String(error);
        setState({ engine: null, error: `The calculation engine failed to load: ${message}` });
      },
    );
    return () => {
      cancelled = true;
      instance?.dispose();
    };
  }, []);

  return <EngineContext value={state}>{children}</EngineContext>;
}

/**
 * The engine bound to the current plan, or null until both the WebAssembly
 * module and the saved plan have loaded.
 */
export function useEngine(): EngineView | null {
  const { engine } = use(EngineContext);
  const data = useFinanceStore((state) => state.data);
  const ready = useFinanceStore((state) => state.status === "ready");
  return useMemo(() => (engine && ready ? engine.view(data) : null), [engine, ready, data]);
}

export function useEngineError(): string | null {
  return use(EngineContext).error;
}
