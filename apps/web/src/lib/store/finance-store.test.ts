import { beforeEach, describe, expect, test } from "vitest";
import { expense, income } from "@/test/fixtures";
import { emptyData } from "./defaults";
import { newId, useFinanceStore } from "./finance-store";

const state = () => useFinanceStore.getState();

describe("finance store", () => {
  beforeEach(() => useFinanceStore.setState({ data: emptyData(), status: "ready", error: null }));

  test("upsert adds, then replaces by id without mutating the old plan", () => {
    state().upsert("incomes", income());
    const before = state().data;
    state().upsert("incomes", income({ grossCents: 1 }));
    expect(state().data.incomes).toHaveLength(1);
    expect(state().data.incomes[0].grossCents).toBe(1);
    expect(before.incomes[0].grossCents).toBe(200_000);
  });

  test("remove deletes only the matching item", () => {
    state().upsert("expenses", expense());
    state().upsert("expenses", expense({ id: "power", name: "Power" }));
    state().remove("expenses", "rent");
    expect(state().data.expenses.map((e) => e.id)).toEqual(["power"]);
  });

  test("budgets are set, replaced and cleared per category", () => {
    state().setBudget("dining", 30_000);
    state().setBudget("dining", 25_000);
    expect(state().data.budgets).toEqual([{ category: "dining", monthlyLimitCents: 25_000 }]);
    state().setBudget("dining", null);
    expect(state().data.budgets).toEqual([]);
  });

  test("settings merge and reset restores defaults", () => {
    state().updateSettings({ currency: "EUR" });
    expect(state().data.settings).toMatchObject({ currency: "EUR", weekStartsOn: 0 });
    state().resetData();
    expect(state().data).toEqual(emptyData());
  });

  test("ids are unique", () => {
    expect(newId()).not.toBe(newId());
  });
});
