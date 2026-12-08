import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { income } from "@/test/fixtures";
import { emptyData } from "./defaults";
import { useFinanceStore } from "./finance-store";

const idb = vi.hoisted(() => ({
  isIndexedDbAvailable: vi.fn(() => true),
  readRecord: vi.fn(),
  writeRecord: vi.fn(),
}));
vi.mock("./idb", () => idb);

const { startPersistence } = await import("./persistence");
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("persistence failures", () => {
  let stop: (() => void) | undefined;

  beforeEach(() => {
    useFinanceStore.setState({ data: emptyData(), status: "loading", persistent: true, error: null });
  });

  afterEach(() => {
    stop?.();
    vi.unstubAllGlobals();
  });

  test("falls back to memory when storage refuses to open", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    idb.readRecord.mockRejectedValueOnce(new Error("SecurityError"));
    stop = startPersistence();
    await tick();
    expect(useFinanceStore.getState()).toMatchObject({ status: "ready", persistent: false, error: null });
  });

  test("reports a failed save without losing the change", async () => {
    idb.readRecord.mockResolvedValueOnce(undefined);
    idb.writeRecord.mockRejectedValueOnce(new Error("QuotaExceededError"));
    stop = startPersistence();
    await tick();
    useFinanceStore.getState().upsert("incomes", income());
    await tick();
    expect(useFinanceStore.getState().error).toBe("Changes could not be saved on this device: QuotaExceededError");
    expect(useFinanceStore.getState().data.incomes).toHaveLength(1);

    idb.writeRecord.mockResolvedValueOnce(undefined);
    useFinanceStore.getState().upsert("incomes", income({ grossCents: 1 }));
    await tick();
    expect(useFinanceStore.getState().error).toBeNull();
  });
});
