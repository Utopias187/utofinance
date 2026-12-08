import init, {
  Engine,
  convertAmount as wasmConvertAmount,
  monthlyEquivalent as wasmMonthlyEquivalent,
  parseMoney as wasmParseMoney,
  previewGoal as wasmPreviewGoal,
  previewIncome as wasmPreviewIncome,
  type InitInput,
} from "@utofinance/engine-wasm";
import type { Cents, FinanceData, Frequency, Goal, IncomeSource, MonthKey, Scenario } from "@/lib/finance/types";
import type {
  BalancePoint,
  BudgetReport,
  CalendarEvent,
  Dashboard,
  ExpenseSummary,
  ExtraPaycheckMonth,
  GoalProjection,
  IncomePreview,
  IncomeSummary,
  InvestmentOverview,
  MonthCashFlow,
  MonthlyPlan,
  SimulationResult,
} from "./results";

let loading: Promise<void> | null = null;

/** Instantiates the WebAssembly module once; later calls share the same promise. */
export function loadEngine(source?: InitInput): Promise<void> {
  loading ??= init(source ? { module_or_path: source } : undefined).then(
    () => undefined,
    (error: unknown) => {
      loading = null;
      throw error;
    },
  );
  return loading;
}

/**
 * Typed view of the engine for one version of the plan. A new view is made
 * whenever the plan changes, so React can memoize queries on the view itself.
 */
export interface EngineView {
  dashboard(today: string, months: number): Dashboard;
  monthlyPlan(): MonthlyPlan;
  incomeSummaries(today: string): IncomeSummary[];
  expenseSummaries(today: string): ExpenseSummary[];
  extraPaychecks(from: MonthKey, months: number): ExtraPaycheckMonth[];
  cashFlowRange(start: MonthKey, months: number): MonthCashFlow[];
  budgetReport(month: MonthKey): BudgetReport;
  goalProjections(currentMonth: MonthKey): GoalProjection[];
  goalSeries(goalId: string, currentMonth: MonthKey, months: number): BalancePoint[];
  investmentOverview(years: number): InvestmentOverview;
  simulate(scenario: Scenario | null, start: MonthKey, horizon: number): SimulationResult;
  calendarEvents(from: string, to: string): CalendarEvent[];
  upcomingEvents(today: string, days: number): CalendarEvent[];
}

/**
 * Owns the single engine instance. The plan is copied into WebAssembly memory
 * only when its identity changes; every query then runs against that copy.
 */
export class FinanceEngine {
  private readonly engine: Engine;
  private loaded: FinanceData;

  constructor(data: FinanceData) {
    this.engine = new Engine(data);
    this.loaded = data;
  }

  view(data: FinanceData): EngineView {
    const engine = this.engine;
    // Views made for an older plan stay correct: each query reloads its own plan if needed.
    const query =
      <A extends unknown[], R>(call: (...args: A) => unknown) =>
      (...args: A): R => {
        if (this.loaded !== data) {
          engine.setData(data);
          this.loaded = data;
        }
        return call(...args) as R;
      };
    return {
      dashboard: query((today: string, months: number) => engine.dashboard(today, months)),
      monthlyPlan: query(() => engine.monthlyPlan()),
      incomeSummaries: query((today: string) => engine.incomeSummaries(today)),
      expenseSummaries: query((today: string) => engine.expenseSummaries(today)),
      extraPaychecks: query((from: MonthKey, months: number) => engine.extraPaychecks(from, months)),
      cashFlowRange: query((start: MonthKey, months: number) => engine.cashFlowRange(start, months)),
      budgetReport: query((month: MonthKey) => engine.budgetReport(month)),
      goalProjections: query((month: MonthKey) => engine.goalProjections(month)),
      goalSeries: query((id: string, month: MonthKey, months: number) => engine.goalSeries(id, month, months)),
      investmentOverview: query((years: number) => engine.investmentOverview(years)),
      simulate: query((scenario: Scenario | null, start: MonthKey, horizon: number) =>
        engine.simulate(scenario, start, horizon),
      ),
      calendarEvents: query((from: string, to: string) => engine.calendarEvents(from, to)),
      upcomingEvents: query((today: string, days: number) => engine.upcomingEvents(today, days)),
    };
  }

  dispose(): void {
    this.engine.free();
  }
}

/** Parses typed money into cents, or null when the text is not an amount. */
export function parseMoney(input: string): Cents | null {
  return wasmParseMoney(input) ?? null;
}

export function monthlyEquivalent(amount: Cents, frequency: Frequency): Cents {
  return wasmMonthlyEquivalent(amount, frequency);
}

export function convertAmount(amount: Cents, from: Frequency, to: Frequency): Cents | null {
  return wasmConvertAmount(amount, from, to) ?? null;
}

export function previewIncome(income: IncomeSource): IncomePreview {
  return wasmPreviewIncome(income) as IncomePreview;
}

export function previewGoal(goal: Goal, currentMonth: MonthKey): GoalProjection {
  return wasmPreviewGoal(goal, currentMonth) as GoalProjection;
}
