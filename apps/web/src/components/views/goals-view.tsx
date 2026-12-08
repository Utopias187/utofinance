"use client";

import { Pencil, Plus, Target } from "lucide-react";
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
import { GoalForm } from "@/components/forms/goal-form";
import { useEditor } from "@/components/forms/use-editor";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import type { GoalProjection } from "@/lib/engine/results";
import { formatDate, formatDuration, formatMonth, formatPercent } from "@/lib/finance/format";
import { GOAL_KIND_LABELS } from "@/lib/finance/labels";
import type { Goal } from "@/lib/finance/types";
import { useFinanceStore } from "@/lib/store/finance-store";
import { GOAL_STATUS } from "./goal-status";

const DEFAULT_CHART_MONTHS = 36;
const MAX_CHART_MONTHS = 120;

function GoalChart({ goal, projection }: { goal: Goal; projection: GoalProjection }) {
  const { engine, month } = usePlan();
  const money = useMoneyFormatter();
  const months = Math.min(MAX_CHART_MONTHS, Math.max(12, (projection.monthsToGoal ?? DEFAULT_CHART_MONTHS) + 3));
  const points = useMemo(() => engine.goalSeries(goal.id, month, months), [engine, goal.id, month, months]);
  const series = [
    { key: "target", label: "Target", color: "var(--chart-axis)" },
    { key: "balance", label: "Projected balance", color: "var(--chart-1)" },
  ];
  return (
    <ChartFrame
      title={`${goal.name} projection`}
      description={`Monthly contributions of ${money(goal.monthlyContributionCents)} with ${formatPercent(goal.apyBps, 2)} APY, compounded monthly.`}
      series={series}
      table={{
        columns: ["Month", "Projected balance"],
        rows: points.map((p) => ({ key: p.month, cells: [formatMonth(p.month), money(p.balance)] })),
      }}
    >
      <LineSeriesChart
        data={points.map((p) => ({ label: formatMonth(p.month, "short"), balance: p.balance, target: goal.targetCents }))}
        series={series}
        format={(c, compact) => money(c, { compact })}
      />
    </ChartFrame>
  );
}

export function GoalsView() {
  const { engine, data, month } = usePlan();
  const upsert = useFinanceStore((s) => s.upsert);
  const remove = useFinanceStore((s) => s.remove);
  const editor = useEditor<Goal>();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const projections = useMemo(() => new Map(engine.goalProjections(month).map((p) => [p.goalId, p])), [engine, month]);

  const selected = data.goals.find((g) => g.id === selectedId) ?? data.goals[0];
  const selectedProjection = selected && projections.get(selected.id);

  const save = (goal: Goal) => {
    upsert("goals", goal);
    toast.success(editor.editing ? "Goal updated." : "Goal added.");
    editor.close();
  };

  return (
    <>
      <PageHeader
        title="Goals"
        description="Savings targets with a projected finish date and the monthly amount needed to hit a deadline."
        actions={<Button onClick={editor.startNew}><Plus /> Add goal</Button>}
      />
      {data.goals.length === 0 ? (
        <EmptyState
          icon={Target}
          title="No goals yet"
          description="An emergency fund, a down payment, a trip or paying off a card."
          action={<Button onClick={editor.startNew}><Plus /> Add goal</Button>}
        />
      ) : (
        <div className="grid gap-6">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {data.goals.map((goal) => {
              const p = projections.get(goal.id);
              if (!p) return null;
              return (
                <Card key={goal.id} className={goal.id === selected?.id ? "ring-2 ring-primary/40" : undefined}>
                  <CardHeader>
                    <CardTitle>{goal.name}</CardTitle>
                    <CardDescription>
                      {GOAL_KIND_LABELS[goal.kind]}
                      {goal.targetDate ? ` · by ${formatDate(goal.targetDate, "long")}` : ""}
                    </CardDescription>
                    <CardAction className="flex gap-1">
                      <Button variant="ghost" size="icon-sm" aria-label={`Edit ${goal.name}`} onClick={() => editor.startEdit(goal)}>
                        <Pencil />
                      </Button>
                      <ConfirmDelete name={goal.name} onConfirm={() => remove("goals", goal.id)} />
                    </CardAction>
                  </CardHeader>
                  <CardContent className="grid gap-3">
                    <div className="flex items-baseline justify-between">
                      <p className="text-lg font-semibold tabular-nums">
                        <Money cents={goal.savedCents} /> <span className="text-sm font-normal text-muted-foreground">of <Money cents={goal.targetCents} /></span>
                      </p>
                      <StatusBadge {...GOAL_STATUS[p.status]} />
                    </div>
                    <Progress value={p.progressBps / 100} aria-label={`${goal.name}: ${formatPercent(p.progressBps, 0)} saved`} />
                    <dl className="grid grid-cols-2 gap-2 text-sm">
                      <div>
                        <dt className="text-muted-foreground">Contributing</dt>
                        <dd><Money cents={goal.monthlyContributionCents} />/mo</dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Reached</dt>
                        <dd>
                          {p.status === "complete"
                            ? "Done"
                            : p.projectedMonth && p.monthsToGoal !== null
                              ? `${formatMonth(p.projectedMonth, "short")} (${formatDuration(p.monthsToGoal)})`
                              : "Not at this pace"}
                        </dd>
                      </div>
                      {p.requiredMonthly !== null && p.status !== "complete" && (
                        <div className="col-span-2">
                          <dt className="text-muted-foreground">Needed for the deadline</dt>
                          <dd><Money cents={p.requiredMonthly} />/mo</dd>
                        </div>
                      )}
                    </dl>
                    <Button variant="outline" size="sm" className="justify-self-start" aria-pressed={goal.id === selected?.id} onClick={() => setSelectedId(goal.id)}>
                      Show projection
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>
          {selected && selectedProjection && <GoalChart goal={selected} projection={selectedProjection} />}
        </div>
      )}
      <EntityDialog open={editor.open} onOpenChange={editor.setOpen} title={editor.editing ? "Edit goal" : "Add goal"}>
        <GoalForm initial={editor.editing} onSave={save} onCancel={editor.close} />
      </EntityDialog>
    </>
  );
}
