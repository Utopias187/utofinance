"use client";

import { Pencil, Plus, Receipt } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ConfirmDelete } from "@/components/app/confirm-delete";
import { EmptyState } from "@/components/app/empty-state";
import { Money } from "@/components/app/money";
import { PageHeader } from "@/components/app/page-header";
import { usePlan } from "@/components/app/plan-context";
import { StatCard } from "@/components/app/stat-card";
import { CategoryBars } from "@/components/charts/category-bars";
import { EntityDialog } from "@/components/forms/entity-dialog";
import { ExpenseForm } from "@/components/forms/expense-form";
import { optionsFrom, SelectField } from "@/components/forms/form-kit";
import { useEditor } from "@/components/forms/use-editor";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate, formatPercent } from "@/lib/finance/format";
import { CATEGORY_LABELS, FREQUENCY_LABELS } from "@/lib/finance/labels";
import { EXPENSE_CATEGORIES, type Expense, type ExpenseCategory } from "@/lib/finance/types";
import { useFinanceStore } from "@/lib/store/finance-store";

type Filter = ExpenseCategory | "all";
const FILTER_OPTIONS = [{ value: "all" as const, label: "All categories" }, ...optionsFrom(EXPENSE_CATEGORIES, CATEGORY_LABELS)];

export function ExpensesView() {
  const { engine, data, today } = usePlan();
  const upsert = useFinanceStore((s) => s.upsert);
  const remove = useFinanceStore((s) => s.remove);
  const editor = useEditor<Expense>();
  const [filter, setFilter] = useState<Filter>("all");

  const summaries = useMemo(() => new Map(engine.expenseSummaries(today).map((s) => [s.id, s])), [engine, today]);
  const totals = useMemo(() => engine.monthlyPlan().expenses, [engine]);
  const visible = data.expenses.filter((e) => filter === "all" || e.category === filter);
  const categories = Object.entries(totals.byCategory)
    .map(([category, value]) => ({ category: category as ExpenseCategory, value: value ?? 0 }))
    .sort((a, b) => b.value - a.value);

  const save = (expense: Expense) => {
    upsert("expenses", expense);
    toast.success(editor.editing ? "Expense updated." : "Expense added.");
    editor.close();
  };

  return (
    <>
      <PageHeader
        title="Expenses"
        description="Recurring bills and one-time costs. Monthly averages spread weekly, quarterly and yearly costs evenly."
        actions={<Button onClick={editor.startNew}><Plus /> Add expense</Button>}
      />

      {data.expenses.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title="No expenses yet"
          description="Add rent, utilities, subscriptions, insurance and anything else you pay."
          action={<Button onClick={editor.startNew}><Plus /> Add expense</Button>}
        />
      ) : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-3">
            <StatCard label="Spending per month" value={<Money cents={totals.total} />} />
            <StatCard label="Essential" value={<Money cents={totals.essential} />} hint={totals.total ? `${formatPercent(Math.round((totals.essential / totals.total) * 10000), 0)} of spending` : undefined} />
            <StatCard label="Discretionary" value={<Money cents={totals.discretionary} />} />
          </div>
          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader className="flex flex-row items-end justify-between gap-4">
                <CardTitle>All expenses</CardTitle>
                <SelectField id="expense-filter" label="Show" value={filter} onChange={setFilter} options={FILTER_OPTIONS} className="w-48" />
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Repeats</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                      <TableHead className="text-right">Per month</TableHead>
                      <TableHead>Next due</TableHead>
                      <TableHead><span className="sr-only">Actions</span></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {visible.map((expense) => {
                      const summary = summaries.get(expense.id);
                      return (
                        <TableRow key={expense.id}>
                          <TableCell>
                            <p className="font-medium">{expense.name}</p>
                            <p className="flex gap-1.5 text-xs text-muted-foreground">
                              {CATEGORY_LABELS[expense.category]}
                              {!expense.essential && <Badge variant="secondary">Discretionary</Badge>}
                            </p>
                          </TableCell>
                          <TableCell className="text-muted-foreground">{FREQUENCY_LABELS[expense.frequency]}</TableCell>
                          <TableCell className="text-right"><Money cents={expense.amountCents} /></TableCell>
                          <TableCell className="text-right">{summary ? <Money cents={summary.monthly} /> : "—"}</TableCell>
                          <TableCell className="text-muted-foreground">{summary?.nextDue ? formatDate(summary.nextDue) : "—"}</TableCell>
                          <TableCell>
                            <div className="flex justify-end gap-1">
                              <Button variant="ghost" size="icon-sm" aria-label={`Edit ${expense.name}`} onClick={() => editor.startEdit(expense)}>
                                <Pencil />
                              </Button>
                              <ConfirmDelete name={expense.name} onConfirm={() => remove("expenses", expense.id)} />
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                    {visible.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">Nothing in this category.</TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>By category</CardTitle>
              </CardHeader>
              <CardContent>
                <CategoryBars
                  label="Monthly spending by category"
                  items={categories.map((c) => ({ key: c.category, label: CATEGORY_LABELS[c.category], value: c.value, display: <Money cents={c.value} /> }))}
                />
              </CardContent>
            </Card>
          </div>
        </>
      )}

      <EntityDialog open={editor.open} onOpenChange={editor.setOpen} title={editor.editing ? "Edit expense" : "Add expense"}>
        <ExpenseForm initial={editor.editing} onSave={save} onCancel={editor.close} />
      </EntityDialog>
    </>
  );
}
