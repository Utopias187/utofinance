"use client";

import { Pencil, Plus, TrendingUp } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ConfirmDelete } from "@/components/app/confirm-delete";
import { EmptyState } from "@/components/app/empty-state";
import { Money, useMoneyFormatter } from "@/components/app/money";
import { PageHeader } from "@/components/app/page-header";
import { usePlan } from "@/components/app/plan-context";
import { StatCard } from "@/components/app/stat-card";
import { ChartFrame } from "@/components/charts/chart-frame";
import { StackedAreaChart } from "@/components/charts/series-charts";
import { EntityDialog } from "@/components/forms/entity-dialog";
import { InvestmentForm } from "@/components/forms/investment-form";
import { useEditor } from "@/components/forms/use-editor";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatPercent } from "@/lib/finance/format";
import { ACCOUNT_TYPE_LABELS } from "@/lib/finance/labels";
import type { InvestmentAccount } from "@/lib/finance/types";
import { useFinanceStore } from "@/lib/store/finance-store";

const HORIZONS = [10, 20, 30] as const;
const SERIES = [
  { key: "starting", label: "Starting balance", color: "var(--chart-1)" },
  { key: "contributions", label: "Contributions and match", color: "var(--chart-2)" },
  { key: "growth", label: "Growth", color: "var(--chart-3)" },
];

export function InvestmentsView() {
  const { engine, data } = usePlan();
  const money = useMoneyFormatter();
  const upsert = useFinanceStore((s) => s.upsert);
  const remove = useFinanceStore((s) => s.remove);
  const editor = useEditor<InvestmentAccount>();
  const [years, setYears] = useState<(typeof HORIZONS)[number]>(20);
  const overview = useMemo(() => engine.investmentOverview(years), [engine, years]);
  const byId = new Map(overview.accounts.map((a) => [a.id, a]));
  const start = overview.portfolio[0];
  const end = overview.portfolio.at(-1);
  const monthlyIn = data.investments.reduce((sum, a) => sum + a.monthlyContributionCents + (byId.get(a.id)?.employerMatch ?? 0), 0);

  const save = (account: InvestmentAccount) => {
    upsert("investments", account);
    toast.success(editor.editing ? "Account updated." : "Account added.");
    editor.close();
  };

  return (
    <>
      <PageHeader
        title="Investments"
        description="Projections assume a steady return compounded monthly. Real returns vary year to year; treat this as planning, not a forecast."
        actions={<Button onClick={editor.startNew}><Plus /> Add account</Button>}
      />
      {data.investments.length === 0 ? (
        <EmptyState
          icon={TrendingUp}
          title="No investment accounts"
          description="Add a 401(k), IRA, HSA or brokerage account to project its growth."
          action={<Button onClick={editor.startNew}><Plus /> Add account</Button>}
        />
      ) : (
        <div className="grid gap-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard label="Balance today" value={<Money cents={start?.balance ?? 0} />} />
            <StatCard label="Going in each month" value={<Money cents={monthlyIn} />} hint="Your contributions plus employer match" />
            <StatCard label={`Projected in ${years} years`} value={<Money cents={end?.balance ?? 0} />} hint={end ? <><Money cents={end.growth} /> of it growth</> : undefined} />
          </div>
          <Tabs value={String(years)} onValueChange={(v) => setYears(Number(v) as (typeof HORIZONS)[number])}>
            <TabsList aria-label="Projection length">
              {HORIZONS.map((h) => (
                <TabsTrigger key={h} value={String(h)}>{h} years</TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <ChartFrame
            title="Portfolio projection"
            series={SERIES}
            table={{
              columns: ["Year", "Balance", "Contributions", "Growth"],
              rows: overview.portfolio.map((y) => ({ key: String(y.year), cells: [`Year ${y.year}`, money(y.balance), money(y.contributions), money(y.growth)] })),
            }}
          >
            <StackedAreaChart
              data={overview.portfolio.map((y) => ({
                label: `Yr ${y.year}`,
                starting: y.balance - y.contributions - y.growth,
                contributions: y.contributions,
                growth: y.growth,
              }))}
              series={SERIES}
              format={(c, compact) => money(c, { compact })}
            />
          </ChartFrame>
          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Accounts</CardTitle>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Account</TableHead>
                      <TableHead className="text-right">Balance</TableHead>
                      <TableHead className="text-right">Monthly</TableHead>
                      <TableHead className="text-right">Return</TableHead>
                      <TableHead className="text-right">In {years} yrs</TableHead>
                      <TableHead><span className="sr-only">Actions</span></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.investments.map((a) => (
                      <TableRow key={a.id}>
                        <TableCell>
                          <p className="font-medium">{a.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {ACCOUNT_TYPE_LABELS[a.type]} · {a.fundedBy === "paycheck" ? "payroll" : "from cash"}
                          </p>
                        </TableCell>
                        <TableCell className="text-right"><Money cents={a.balanceCents} /></TableCell>
                        <TableCell className="text-right">
                          <Money cents={a.monthlyContributionCents} />
                          {(byId.get(a.id)?.employerMatch ?? 0) > 0 && (
                            <p className="text-xs text-muted-foreground">+<Money cents={byId.get(a.id)?.employerMatch ?? 0} /> match</p>
                          )}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{formatPercent(a.expectedReturnBps, 1)}</TableCell>
                        <TableCell className="text-right"><Money cents={byId.get(a.id)?.projectedBalance ?? 0} /></TableCell>
                        <TableCell>
                          <div className="flex justify-end gap-1">
                            <Button variant="ghost" size="icon-sm" aria-label={`Edit ${a.name}`} onClick={() => editor.startEdit(a)}>
                              <Pencil />
                            </Button>
                            <ConfirmDelete name={a.name} onConfirm={() => remove("investments", a.id)} />
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Overall allocation</CardTitle>
              </CardHeader>
              <CardContent>
                {overview.allocation ? (
                  <dl className="grid gap-3 text-sm">
                    {(["stocks", "bonds", "cash"] as const).map((k) => (
                      <div key={k} className="grid gap-1">
                        <div className="flex justify-between">
                          <dt className="capitalize">{k}</dt>
                          <dd className="tabular-nums">{overview.allocation![k].toFixed(1)}%</dd>
                        </div>
                        <div className="h-2 rounded-full bg-muted" aria-hidden="true">
                          <div className="h-full rounded-full bg-[var(--chart-1)]" style={{ width: `${overview.allocation![k]}%` }} />
                        </div>
                      </div>
                    ))}
                  </dl>
                ) : (
                  <p className="text-sm text-muted-foreground">Weighted by balance once an account holds money.</p>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
      <EntityDialog open={editor.open} onOpenChange={editor.setOpen} title={editor.editing ? "Edit account" : "Add account"}>
        <InvestmentForm initial={editor.editing} onSave={save} onCancel={editor.close} />
      </EntityDialog>
    </>
  );
}
