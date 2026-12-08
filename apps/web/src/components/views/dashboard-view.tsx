"use client";

import { Sparkles, Wallet } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { Money, useMoneyFormatter } from "@/components/app/money";
import { PageHeader } from "@/components/app/page-header";
import { usePlan } from "@/components/app/plan-context";
import { StatCard } from "@/components/app/stat-card";
import { StatusBadge } from "@/components/app/status-badge";
import { ChartFrame } from "@/components/charts/chart-frame";
import { BarSeriesChart } from "@/components/charts/series-charts";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { formatMonth, formatPercent } from "@/lib/finance/format";
import { hasAnyData } from "@/lib/store/defaults";
import { useFinanceStore } from "@/lib/store/finance-store";
import { buildSampleData } from "@/lib/store/sample-data";
import { EventList } from "./event-list";
import { GOAL_STATUS } from "./goal-status";
import { InsightList } from "./insight-list";

const CASH_FLOW_MONTHS = 6;
const SERIES = [
  { key: "income", label: "Take-home pay", color: "var(--chart-1)" },
  { key: "expenses", label: "Expenses", color: "var(--chart-2)" },
  { key: "savings", label: "Saving and investing", color: "var(--chart-3)" },
];

function Onboarding() {
  const { today } = usePlan();
  const replaceData = useFinanceStore((s) => s.replaceData);
  return (
    <Card className="mb-6">
      <CardHeader>
        <CardTitle>Start your plan</CardTitle>
        <CardDescription>
          Add your income and regular bills, or explore with a realistic sample household. Everything stays in this browser.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2">
        <Button asChild>
          <Link href="/income">
            <Wallet /> Add income
          </Link>
        </Button>
        <Button variant="outline" onClick={() => replaceData(buildSampleData(today))}>
          <Sparkles /> Load sample data
        </Button>
      </CardContent>
    </Card>
  );
}

export function DashboardView() {
  const { engine, data, today, month } = usePlan();
  const money = useMoneyFormatter();
  const dashboard = useMemo(() => engine.dashboard(today, CASH_FLOW_MONTHS), [engine, today]);
  const { plan } = dashboard;
  const goalNames = new Map(data.goals.map((g) => [g.id, g.name]));
  const tenYears = data.investments.length > 0 ? dashboard.portfolio.at(-1) : undefined;

  const rows = dashboard.cashFlow.map((m) => ({
    label: formatMonth(m.month, "name"),
    income: m.income.net,
    expenses: m.expenses.total,
    savings: m.savings,
  }));

  return (
    <>
      <PageHeader title="Dashboard" description={`Your plan for ${formatMonth(month)}, as monthly averages.`} />
      {!hasAnyData(data) && <Onboarding />}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Take-home per month" value={<Money cents={plan.income.net} />} hint={<>From <Money cents={plan.income.gross} /> gross</>} />
        <StatCard label="Spending per month" value={<Money cents={plan.expenses.total} />} hint={<><Money cents={plan.expenses.essential} /> essential</>} />
        <StatCard
          label="Saving and investing"
          value={<Money cents={plan.totalSavings} />}
          hint={`Savings rate ${formatPercent(plan.savingsRateBps)} of gross`}
        />
        <StatCard
          label="Left over each month"
          value={<Money cents={plan.freeCashFlow} tone="auto" />}
          hint="After bills, goals and cash investing"
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <ChartFrame
            title="Cash flow"
            description="Actual paydays and due dates in each calendar month."
            series={SERIES}
            table={{
              columns: ["Month", ...SERIES.map((s) => s.label)],
              rows: dashboard.cashFlow.map((m) => ({
                key: m.month,
                cells: [formatMonth(m.month), money(m.income.net), money(m.expenses.total), money(m.savings)],
              })),
            }}
          >
            <BarSeriesChart data={rows} series={SERIES} format={(c, compact) => money(c, { compact })} />
          </ChartFrame>
        </div>
        <Card>
          <CardHeader>
            <CardTitle>Insights</CardTitle>
          </CardHeader>
          <CardContent>
            <InsightList insights={dashboard.insights} />
          </CardContent>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Next 14 days</CardTitle>
          </CardHeader>
          <CardContent>
            <EventList events={dashboard.upcoming} empty="No paydays or bills in the next two weeks." />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Goals</CardTitle>
          </CardHeader>
          <CardContent>
            {dashboard.goals.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No goals yet. <Link href="/goals" className="text-primary underline-offset-4 hover:underline">Add one</Link>.
              </p>
            ) : (
              <ul className="grid gap-4">
                {dashboard.goals.map((g) => (
                  <li key={g.goalId} className="grid gap-1.5">
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="truncate font-medium">{goalNames.get(g.goalId)}</span>
                      <StatusBadge {...GOAL_STATUS[g.status]} />
                    </div>
                    <Progress value={g.progressBps / 100} aria-label={`${goalNames.get(g.goalId)} progress`} />
                    <p className="text-xs text-muted-foreground">
                      {formatPercent(g.progressBps, 0)} saved
                      {g.projectedMonth && g.status !== "complete" ? ` · reached ${formatMonth(g.projectedMonth, "short")}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Investments in 10 years</CardTitle>
          </CardHeader>
          <CardContent>
            {tenYears ? (
              <div className="grid gap-1">
                <p className="text-2xl font-semibold tabular-nums">
                  <Money cents={tenYears.balance} />
                </p>
                <p className="text-sm text-muted-foreground">
                  <Money cents={tenYears.contributions} /> contributed, <Money cents={tenYears.growth} /> projected growth.
                </p>
                <Link href="/investments" className="mt-2 text-sm text-primary underline-offset-4 hover:underline">
                  See the projection
                </Link>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Add an investment account to project its growth.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
