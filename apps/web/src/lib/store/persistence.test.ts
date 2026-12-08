import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { income } from "@/test/fixtures";
import { emptyData } from "./defaults";
import { useFinanceStore } from "./finance-store";
import { readRecord, writeRecord } from "./idb";
import { recoverWith, startPersistence } from "./persistence";

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const waitFor = async (check: () => boolean) => {
  for (let i = 0; i < 50 && !check(); i++) await flush();
  expect(check()).toBe(true);
};

describe("IndexedDB persistence", () => {
  let stop: (() => void) | undefined;

  beforeEach(async () => {
    await writeRecord({ version: 1, savedAt: "", data: emptyData() });
    useFinanceStore.setState({ data: emptyData(), status: "loading", persistent: true, error: null });
  });

  afterEach(() => {
    stop?.();
    vi.unstubAllGlobals();
  });

  test("saves changes and loads them again after a reload", async () => {
    stop = startPersistence();
    await waitFor(() => useFinanceStore.getState().status === "ready");
    useFinanceStore.getState().upsert("incomes", income());
    stop();
    stop = undefined;

    useFinanceStore.setState({ data: emptyData(), status: "loading" });
    stop = startPersistence();
    await waitFor(() => useFinanceStore.getState().data.incomes.length === 1);
    expect((await readRecord())?.version).toBe(1);
  });

  test("leaves invalid saved data untouched and reports it", async () => {
    await writeRecord({ version: 1, savedAt: "", data: { incomes: "broken" } });
    stop = startPersistence();
    await waitFor(() => useFinanceStore.getState().status === "error");
    expect(useFinanceStore.getState().error).toContain("Saved data could not be read");
    useFinanceStore.getState().upsert("incomes", income());
    await flush();
    expect((await readRecord())?.data).toEqual({ incomes: "broken" });

    recoverWith(emptyData());
    expect(useFinanceStore.getState().status).toBe("ready");
  });

  test("refuses data saved by a newer version", async () => {
    await writeRecord({ version: 99, savedAt: "", data: emptyData() });
    stop = startPersistence();
    await waitFor(() => useFinanceStore.getState().status === "error");
    expect(useFinanceStore.getState().error).toContain("newer version");
  });

  test("keeps working in memory when IndexedDB is unavailable", () => {
    vi.stubGlobal("indexedDB", undefined);
    stop = startPersistence();
    expect(useFinanceStore.getState()).toMatchObject({ status: "ready", persistent: false });
  });

  test("reloads when another tab saves", async () => {
    stop = startPersistence();
    await waitFor(() => useFinanceStore.getState().status === "ready");
    await writeRecord({ version: 1, savedAt: "", data: { ...emptyData(), incomes: [income({ id: "other-tab" })] } });
    new BroadcastChannel("utofinance:plan").postMessage("saved");
    await waitFor(() => useFinanceStore.getState().data.incomes[0]?.id === "other-tab");
  });

  test("writes each change straight away", async () => {
    stop = startPersistence();
    await waitFor(() => useFinanceStore.getState().status === "ready");
    useFinanceStore.getState().upsert("incomes", income({ id: "immediate" }));
    await flush();
    const record = await readRecord();
    expect((record?.data as { incomes: { id: string }[] }).incomes.map((i) => i.id)).toEqual(["immediate"]);
  });
});
