import type { FinanceData } from "@/lib/finance/types";
import { useFinanceStore } from "./finance-store";
import { isIndexedDbAvailable, readRecord, writeRecord } from "./idb";
import { DATA_FORMAT_VERSION, financeDataSchema, firstIssue } from "./schema";

const SAVE_DELAY_MS = 250;
const CHANNEL = "utofinance:plan";

type LoadResult = { ok: true; data: FinanceData | null } | { ok: false; error: string };

async function loadStored(): Promise<LoadResult> {
  const record = await readRecord();
  if (!record) return { ok: true, data: null };
  if (record.version > DATA_FORMAT_VERSION) {
    return { ok: false, error: "This plan was saved by a newer version of UtoFinance. Reload to update the app." };
  }
  const parsed = financeDataSchema.safeParse(record.data);
  if (!parsed.success) return { ok: false, error: `Saved data could not be read: ${firstIssue(parsed.error)}` };
  return { ok: true, data: parsed.data };
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Leaves the error state with a fresh or imported plan, which is then saved. */
export function recoverWith(data: FinanceData): void {
  useFinanceStore.setState({ status: "ready", error: null, data });
}

/**
 * Loads the saved plan from IndexedDB, then writes every change back after a
 * short pause. Other open tabs are told about each save and reload it, so two
 * windows never overwrite each other with stale copies. Returns a cleanup.
 */
export function startPersistence(): () => void {
  const store = useFinanceStore;
  if (!isIndexedDbAvailable()) {
    store.setState({ status: "ready", persistent: false });
    return () => {};
  }

  const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(CHANNEL);
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pending: FinanceData | null = null;
  let applyingRemote = false;
  let stopped = false;

  const save = async () => {
    timer = null;
    const data = pending;
    pending = null;
    if (!data) return;
    try {
      await writeRecord({ version: DATA_FORMAT_VERSION, savedAt: new Date().toISOString(), data });
      channel?.postMessage("saved");
      if (store.getState().error) store.setState({ error: null });
    } catch (error) {
      store.setState({ error: `Changes could not be saved on this device: ${describe(error)}` });
    }
  };

  const flush = () => {
    if (timer === null) return;
    clearTimeout(timer);
    void save();
  };

  const applyStored = async () => {
    try {
      const result = await loadStored();
      if (stopped) return;
      if (!result.ok) {
        store.setState({ status: "error", error: result.error });
        return;
      }
      applyingRemote = true;
      store.setState({ status: "ready", error: null, ...(result.data ? { data: result.data } : {}) });
      applyingRemote = false;
    } catch (error) {
      if (stopped) return;
      // Private browsing modes can refuse storage outright; keep working in memory.
      store.setState({ status: "ready", persistent: false, error: null });
      console.warn("IndexedDB unavailable, keeping the plan in memory only:", describe(error));
    }
  };

  const unsubscribe = store.subscribe((state, previous) => {
    if (applyingRemote || state.data === previous.data) return;
    if (state.status !== "ready" || !state.persistent) return;
    pending = state.data;
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(() => void save(), SAVE_DELAY_MS);
  });

  const onMessage = () => {
    if (pending === null) void applyStored();
  };
  const onHide = () => {
    if (document.visibilityState === "hidden") flush();
  };

  channel?.addEventListener("message", onMessage);
  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", onHide);
  void applyStored();

  return () => {
    stopped = true;
    flush();
    unsubscribe();
    channel?.removeEventListener("message", onMessage);
    channel?.close();
    window.removeEventListener("pagehide", flush);
    document.removeEventListener("visibilitychange", onHide);
  };
}
