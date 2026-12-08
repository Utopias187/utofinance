"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Money } from "@/components/app/money";
import { PageHeader } from "@/components/app/page-header";
import { usePlan } from "@/components/app/plan-context";
import { StatCard } from "@/components/app/stat-card";
import { StatusBadge, type StatusTone } from "@/components/app/status-badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { parseMoney } from "@/lib/engine/engine";
import type { BudgetRow, BudgetStatus, RuleBucket } from "@/lib/engine/results";
import { centsToInput, formatPercent } from "@/lib/finance/format";
import { CATEGORY_LABELS } from "@/lib/finance/labels";
import { EXPENSE_CATEGORIES, type MonthKey } from "@/lib/finance/types";
import { useFinanceStore } from "@/lib/store/finance-store";
import { MonthStepper } from "./month-stepper";

const STATUS: Record<BudgetStatus, { tone: StatusTone; label: string }> = {
  under: { tone: "good", label: "Under" },
  near: { tone: "warning", label: "Near limit" },
  over: { tone: "critical", label: "Over" },
  unbudgeted: { tone: "neutral", label: "No limit" },
};

function LimitInput({ row }: { row: BudgetRow }) {
  const setBudget = useFinanceStore((s) => s.setBudget);
  const initial = row.limit === null ? "" : centsToInput(row.limit);
  const [text, setText] = useState(initial);
  const [lastInitial, setLastInitial] = useState(initial);
  if (initial !== lastInitial) {
    setLastInitial(initial);
    setText(initial);
  }

  const commit = () => {
    if (text === initial) return;
    if (text.trim() === "") return setBudget(row.category, null);
    const cents = parseMoney(text);
    if (cents === null || cents < 0) {
      toast.error("Enter a limit like 400.00, or leave it empty for no limit.");
      setText(initial);
      return;
    }
    setBudget(row.category, cents);
  };

  return (
    <Input
      aria-label={`Monthly limit for ${CATEGORY_LABELS[row.category]}`}
      inputMode="decimal"
      placeholder="No limit"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      className="h-8 w-28 text-right tabular-nums"
    />
  );
}

function Bucket({ name, target, bucket }: { name: string; target: string; bucket: RuleBucket }) {
  const over = bucket.actual > bucket.target;
  return (
    <div className="grid gap-1.5">
      <div className="flex items-baseline justify-between text-sm">
        <span className="font-medium">{name}</span>
        <span className="text-muted-foreground tabular-nums">
          {formatPercent(bucket.actualBps, 0)} of {target}
        </span>
      </div>
      <Progress value={Math.min(100, ((bucket.actualBps ?? 0) / 100) * (100 / Number.parseInt(target, 10)))} aria-label={`${name} against target`} />
      <p className="text-xs text-muted-foreground">
        <Money cents={bucket.actual} /> planned, target <Money cents={bucket.target} />
        {over && name !== "Savings" ? " · above target" : ""}
      </p>
    </div>
  );
}

export function BudgetView() {
  const { engine, month: currentMonth } = usePlan();
  const [month, setMonth] = useState<MonthKey>(currentMonth);
  const report = useMemo(() => engine.budgetReport(month), [engine, month]);
  const setBudget = useFinanceStore((s) => s.setBudget);
  const shown = new Set(report.rows.map((r) => r.category));
  const addable = EXPENSE_CATEGORIES.filter((c) => !shown.has(c));

  return (
    <>
      <PageHeader
        title="Budget"
        description="Monthly limits by category, checked against the bills actually due in the selected month."
        actions={<MonthStepper month={month} onChange={setMonth} />}
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Total limits" value={<Money cents={report.totalLimit} />} />
        <StatCard label="Planned this month" value={<Money cents={report.totalPlanned} />} />
        <StatCard label="Not assigned" value={<Money cents={report.rule.unassigned} tone="auto" />} hint="Take-home left after spending and saving" />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Categories</CardTitle>
            <CardDescription>Type a limit and press Enter. Clear it to remove the limit.</CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Category</TableHead>
                  <TableHead>Limit</TableHead>
                  <TableHead className="text-right">Planned</TableHead>
                  <TableHead className="text-right">Remaining</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {report.rows.map((row) => (
                  <TableRow key={row.category}>
                    <TableCell className="font-medium">{CATEGORY_LABELS[row.category]}</TableCell>
                    <TableCell><LimitInput row={row} /></TableCell>
                    <TableCell className="text-right"><Money cents={row.planned} /></TableCell>
                    <TableCell className="text-right">{row.remaining === null ? "—" : <Money cents={row.remaining} tone="auto" />}</TableCell>
                    <TableCell><StatusBadge {...STATUS[row.status]} /></TableCell>
                  </TableRow>
                ))}
                {report.rows.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                      No expenses or limits yet. Add a limit below or add expenses first.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
            {addable.length > 0 && (
              <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
                <span className="text-muted-foreground">Add a limit for:</span>
                {addable.slice(0, 8).map((c) => (
                  <button key={c} type="button" className="rounded-full border px-2.5 py-0.5 text-xs hover:bg-muted" onClick={() => setBudget(c, 0)}>
                    {CATEGORY_LABELS[c]}
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>50/30/20 check</CardTitle>
            <CardDescription>
              Needs, wants and savings as shares of <Money cents={report.rule.base} />, take-home plus payroll retirement.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-5">
            <Bucket name="Needs" target="50%" bucket={report.rule.needs} />
            <Bucket name="Wants" target="30%" bucket={report.rule.wants} />
            <Bucket name="Savings" target="20%" bucket={report.rule.savings} />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
