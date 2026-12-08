"use client";

import { Pencil, Plus, Wallet } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ConfirmDelete } from "@/components/app/confirm-delete";
import { EmptyState } from "@/components/app/empty-state";
import { Money } from "@/components/app/money";
import { PageHeader } from "@/components/app/page-header";
import { usePlan } from "@/components/app/plan-context";
import { StatCard } from "@/components/app/stat-card";
import { EntityDialog } from "@/components/forms/entity-dialog";
import { optionsFrom, SelectField, TextField } from "@/components/forms/form-kit";
import { IncomeForm } from "@/components/forms/income-form";
import { useEditor } from "@/components/forms/use-editor";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { convertAmount, parseMoney } from "@/lib/engine/engine";
import type { PayBreakdown } from "@/lib/engine/results";
import { formatDate, formatMonth } from "@/lib/finance/format";
import { DEDUCTION_KIND_LABELS, FREQUENCY_LABELS } from "@/lib/finance/labels";
import { DEDUCTION_KINDS, FREQUENCIES, type Frequency, type IncomeSource } from "@/lib/finance/types";
import { useFinanceStore } from "@/lib/store/finance-store";

function Breakdown({ pay }: { pay: PayBreakdown }) {
  return (
    <dl className="grid gap-1 text-sm">
      <div className="flex justify-between">
        <dt className="text-muted-foreground">Gross</dt>
        <dd><Money cents={pay.gross} /></dd>
      </div>
      {DEDUCTION_KINDS.filter((kind) => pay.deductions[kind] > 0).map((kind) => (
        <div key={kind} className="flex justify-between">
          <dt className="text-muted-foreground">{DEDUCTION_KIND_LABELS[kind]}</dt>
          <dd><Money cents={-pay.deductions[kind]} /></dd>
        </div>
      ))}
      <div className="mt-1 flex justify-between border-t pt-1 font-medium">
        <dt>Take-home</dt>
        <dd><Money cents={pay.net} /></dd>
      </div>
    </dl>
  );
}

const CONVERTIBLE = FREQUENCIES.filter((f) => f !== "once");

function FrequencyConverter() {
  const [amount, setAmount] = useState("1000");
  const [from, setFrom] = useState<Exclude<Frequency, "once">>("biweekly");
  const cents = parseMoney(amount);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Pay period converter</CardTitle>
        <CardDescription>Weekly is 52 payments a year, biweekly 26, twice a month 24.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="grid grid-cols-2 gap-3">
          <TextField id="conv-amount" label="Amount" inputMode="decimal" value={amount} onChange={setAmount} error={cents === null ? "Enter an amount" : undefined} />
          <SelectField id="conv-from" label="Every" value={from} onChange={setFrom} options={optionsFrom(CONVERTIBLE, FREQUENCY_LABELS)} />
        </div>
        <dl className="grid gap-1 text-sm" aria-live="polite">
          {CONVERTIBLE.map((to) => {
            const converted = cents === null ? null : convertAmount(cents, from, to);
            return (
              <div key={to} className="flex justify-between">
                <dt className="text-muted-foreground">{FREQUENCY_LABELS[to]}</dt>
                <dd className="font-medium">{converted === null ? "—" : <Money cents={converted} />}</dd>
              </div>
            );
          })}
        </dl>
      </CardContent>
    </Card>
  );
}

export function IncomeView() {
  const { engine, data, today, month } = usePlan();
  const upsert = useFinanceStore((s) => s.upsert);
  const remove = useFinanceStore((s) => s.remove);
  const editor = useEditor<IncomeSource>();

  const summaries = useMemo(() => new Map(engine.incomeSummaries(today).map((s) => [s.id, s])), [engine, today]);
  const plan = useMemo(() => engine.monthlyPlan(), [engine]);
  const extras = useMemo(() => engine.extraPaychecks(month, 12), [engine, month]);
  const names = new Map(data.incomes.map((i) => [i.id, i.name]));

  const save = (income: IncomeSource) => {
    upsert("incomes", income);
    toast.success(editor.editing ? "Income updated." : "Income added.");
    editor.close();
  };

  return (
    <>
      <PageHeader
        title="Income"
        description="Every paycheck and payment, with deductions applied per paycheck and rounded to the cent."
        actions={<Button onClick={editor.startNew}><Plus /> Add income</Button>}
      />

      {data.incomes.length > 0 && (
        <div className="mb-6 grid gap-4 sm:grid-cols-3">
          <StatCard label="Gross per month" value={<Money cents={plan.income.gross} />} hint="Average across the year" />
          <StatCard label="Deductions per month" value={<Money cents={plan.income.totalDeductions} />} hint="Taxes, retirement, insurance" />
          <StatCard label="Take-home per month" value={<Money cents={plan.income.net} />} />
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="grid content-start gap-4 lg:col-span-2">
          {data.incomes.length === 0 ? (
            <EmptyState
              icon={Wallet}
              title="No income yet"
              description="Add a salary, hourly job, side business or any regular payment."
              action={<Button onClick={editor.startNew}><Plus /> Add income</Button>}
            />
          ) : (
            data.incomes.map((income) => {
              const summary = summaries.get(income.id);
              return (
                <Card key={income.id}>
                  <CardHeader>
                    <CardTitle>{income.name}</CardTitle>
                    <CardDescription>
                      {FREQUENCY_LABELS[income.frequency]}
                      {summary?.nextPayday ? ` · next payday ${formatDate(summary.nextPayday, "long")}` : " · no upcoming payday"}
                    </CardDescription>
                    <CardAction className="flex gap-1">
                      <Button variant="ghost" size="icon-sm" aria-label={`Edit ${income.name}`} onClick={() => editor.startEdit(income)}>
                        <Pencil />
                      </Button>
                      <ConfirmDelete name={income.name} onConfirm={() => remove("incomes", income.id)} />
                    </CardAction>
                  </CardHeader>
                  {summary && (
                    <CardContent className="grid gap-6 sm:grid-cols-2">
                      <div>
                        <h3 className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">Per payment</h3>
                        <Breakdown pay={summary.paycheck} />
                      </div>
                      <div>
                        <h3 className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">Monthly average</h3>
                        <Breakdown pay={summary.monthly} />
                      </div>
                    </CardContent>
                  )}
                </Card>
              );
            })
          )}
        </div>

        <div className="grid content-start gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Extra paycheck months</CardTitle>
              <CardDescription>Months in the next year with more paydays than usual.</CardDescription>
            </CardHeader>
            <CardContent>
              {extras.length === 0 ? (
                <p className="text-sm text-muted-foreground">None in the next 12 months.</p>
              ) : (
                <ul className="grid gap-2 text-sm">
                  {extras.map((x) => (
                    <li key={`${x.incomeId}-${x.month}`} className="flex justify-between gap-3">
                      <span>
                        {formatMonth(x.month)} <span className="text-muted-foreground">· {names.get(x.incomeId)}, {x.paychecks} paydays</span>
                      </span>
                      <Money cents={x.extraNet} signed tone="auto" />
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
          <FrequencyConverter />
        </div>
      </div>

      <EntityDialog open={editor.open} onOpenChange={editor.setOpen} title={editor.editing ? "Edit income" : "Add income"}>
        <IncomeForm initial={editor.editing} onSave={save} onCancel={editor.close} />
      </EntityDialog>
    </>
  );
}
