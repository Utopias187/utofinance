"use client";

import { FlaskConical, Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ConfirmDelete } from "@/components/app/confirm-delete";
import { EmptyState } from "@/components/app/empty-state";
import { Money, useMoneyFormatter } from "@/components/app/money";
import { PageHeader } from "@/components/app/page-header";
import { usePlan } from "@/components/app/plan-context";
import { StatusBadge } from "@/components/app/status-badge";
import { ChartFrame } from "@/components/charts/chart-frame";
import { LineSeriesChart } from "@/components/charts/series-charts";
import { EntityDialog } from "@/components/forms/entity-dialog";
import { ScenarioForm } from "@/components/forms/scenario-form";
import { useEditor } from "@/components/forms/use-editor";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { SimulationSummary } from "@/lib/engine/results";
import { formatMonth, formatPercent } from "@/lib/finance/format";
import type { Scenario } from "@/lib/finance/types";
import { useFinanceStore } from "@/lib/store/finance-store";
import { cn } from "cn";

const BASELINE_MONTHS = 24;

function describeScenario(s: Scenario, money: ReturnType<typeof useMoneyFormatter>): string {
  const parts: string[] = [];
  if (s.incomeChangeBps) parts.push(`income ${s.incomeChangeBps > 0 ? "+" : ""}${formatPercent(s.incomeChangeBps)}`);
  if (s.expenseChangeBps) parts.push(`expenses ${s.expenseChangeBps > 0 ? "+" : ""}${formatPercent(s.expenseChangeBps)}`);
  if (s.extraMonthlyExpenseCents) parts.push(`${money(s.extraMonthlyExpenseCents)}/mo more spending`);
  if (s.extraMonthlySavingsCents) parts.push(`${money(s.extraMonthlySavingsCents)}/mo more saving`);
  if (s.incomeInterruption) parts.push(`no income for ${s.incomeInterruption.months} mo`);
  if (s.events.length) parts.push(`${s.events.length} one-time event${s.events.length > 1 ? "s" : ""}`);
  return parts.length ? parts.join(", ") : "No changes from your current plan";
}

function SummaryRows({ baseline, scenario }: { baseline: SimulationSummary; scenario: SimulationSummary | null }) {
  const row = (label: string, pick: (s: SimulationSummary) => React.ReactNode) => (
    <TableRow>
      <TableCell className="text-muted-foreground">{label}</TableCell>
      <TableCell className="text-right">{pick(baseline)}</TableCell>
      {scenario && <TableCell className="text-right">{pick(scenario)}</TableCell>}
    </TableRow>
  );
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead><span className="sr-only">Measure</span></TableHead>
          <TableHead className="text-right">Current plan</TableHead>
          {scenario && <TableHead className="text-right">Scenario</TableHead>}
        </TableRow>
      </TableHeader>
      <TableBody>
        {row("Ending cash", (s) => <Money cents={s.endingCash} tone="auto" />)}
        {row("Lowest cash", (s) => (
          <>
            <Money cents={s.lowestCash} tone="auto" />
            {s.lowestCashMonth && <span className="block text-xs text-muted-foreground">{formatMonth(s.lowestCashMonth, "short")}</span>}
          </>
        ))}
        {row("Months below zero", (s) =>
          s.negativeMonths === 0 ? (
            <StatusBadge tone="good" label="None" />
          ) : (
            <StatusBadge tone="critical" label={`${s.negativeMonths}, from ${formatMonth(s.firstNegativeMonth ?? "", "short")}`} />
          ),
        )}
        {row("Saved and invested", (s) => <Money cents={s.totalSaved} />)}
        {row("Average monthly net", (s) => <Money cents={s.averageNet} tone="auto" />)}
      </TableBody>
    </Table>
  );
}

export function SimulatorView() {
  const { engine, data, month } = usePlan();
  const money = useMoneyFormatter();
  const upsert = useFinanceStore((s) => s.upsert);
  const remove = useFinanceStore((s) => s.remove);
  const editor = useEditor<Scenario>();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const scenario = data.scenarios.find((s) => s.id === selectedId) ?? data.scenarios[0] ?? null;
  const horizon = scenario?.horizonMonths ?? BASELINE_MONTHS;

  const baseline = useMemo(() => engine.simulate(null, month, horizon), [engine, month, horizon]);
  const result = useMemo(() => (scenario ? engine.simulate(scenario, month, horizon) : null), [engine, scenario, month, horizon]);

  const series = [
    { key: "baseline", label: "Current plan", color: "var(--chart-1)" },
    ...(scenario ? [{ key: "scenario", label: scenario.name, color: "var(--chart-2)" }] : []),
  ];
  const rows = baseline.points.map((p, i) => ({
    label: formatMonth(p.month, "short"),
    baseline: p.cash,
    ...(result ? { scenario: result.points[i]?.cash ?? 0 } : {}),
  }));

  const save = (item: Scenario) => {
    upsert("scenarios", item);
    setSelectedId(item.id);
    toast.success(editor.editing ? "Scenario updated." : "Scenario added.");
    editor.close();
  };

  return (
    <>
      <PageHeader
        title="Simulator"
        description="Month-by-month cash balance under your current plan and a what-if scenario, using real paydays and due dates."
        actions={<Button onClick={editor.startNew}><Plus /> New scenario</Button>}
      />
      <p className="mb-4 text-sm text-muted-foreground">
        Starting from <Money cents={data.settings.startingBalanceCents} /> in cash.{" "}
        <Link href="/settings" className="text-primary underline-offset-4 hover:underline">Change starting balance</Link>
      </p>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="grid content-start gap-6 lg:col-span-2">
          <ChartFrame
            title="Cash balance"
            description={`${horizon} months from ${formatMonth(month)}.`}
            series={series}
            table={{
              columns: ["Month", ...series.map((s) => s.label)],
              rows: baseline.points.map((p, i) => ({
                key: p.month,
                cells: [formatMonth(p.month), money(p.cash), ...(result ? [money(result.points[i]?.cash ?? 0)] : [])],
              })),
            }}
          >
            <LineSeriesChart data={rows} series={series} format={(c, compact) => money(c, { compact })} />
          </ChartFrame>
          <Card>
            <CardHeader>
              <CardTitle>Outcome</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <SummaryRows baseline={baseline.summary} scenario={result?.summary ?? null} />
            </CardContent>
          </Card>
        </div>
        <Card className="content-start">
          <CardHeader>
            <CardTitle>Scenarios</CardTitle>
          </CardHeader>
          <CardContent>
            {data.scenarios.length === 0 ? (
              <EmptyState icon={FlaskConical} title="No scenarios" description="Try a raise, a job loss, a new car payment or a big one-time expense." />
            ) : (
              <ul className="grid gap-2">
                {data.scenarios.map((s) => (
                  <li key={s.id} className={cn("flex items-start gap-2 rounded-lg border p-3", s.id === scenario?.id && "border-primary/50 bg-accent/40")}>
                    <button type="button" className="min-w-0 flex-1 text-left" aria-pressed={s.id === scenario?.id} onClick={() => setSelectedId(s.id)}>
                      <p className="font-medium">{s.name}</p>
                      <p className="text-xs text-muted-foreground">{describeScenario(s, money)}</p>
                    </button>
                    <Button variant="ghost" size="icon-sm" aria-label={`Edit ${s.name}`} onClick={() => editor.startEdit(s)}>
                      <Pencil />
                    </Button>
                    <ConfirmDelete name={s.name} onConfirm={() => remove("scenarios", s.id)} />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
      <EntityDialog open={editor.open} onOpenChange={editor.setOpen} title={editor.editing ? "Edit scenario" : "New scenario"} description="Month 0 is the current month.">
        <ScenarioForm initial={editor.editing} onSave={save} onCancel={editor.close} />
      </EntityDialog>
    </>
  );
}
