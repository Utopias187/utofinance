"use client";

import { useMemo, useState, type FormEvent } from "react";
import { Money } from "@/components/app/money";
import { usePlan } from "@/components/app/plan-context";
import { monthlyEquivalent } from "@/lib/engine/engine";
import { centsToInput } from "@/lib/finance/format";
import { CATEGORY_LABELS, FREQUENCY_LABELS } from "@/lib/finance/labels";
import { EXPENSE_CATEGORIES, FREQUENCIES, type Expense } from "@/lib/finance/types";
import { newId } from "@/lib/store/finance-store";
import { expenseSchema } from "@/lib/store/schema";
import type { FormProps } from "./entity-dialog";
import { FormActions } from "./form-actions";
import { DraftReader, optionsFrom, SelectField, SwitchField, TextField, validateDraft, type FieldErrors } from "./form-kit";

const ESSENTIAL_BY_DEFAULT = new Set(["housing", "utilities", "groceries", "insurance", "healthcare", "debt", "childcare", "transportation"]);

function toDraft(expense: Expense | undefined, today: string) {
  return {
    id: expense?.id ?? newId(),
    name: expense?.name ?? "",
    amount: expense ? centsToInput(expense.amountCents) : "",
    frequency: expense?.frequency ?? "monthly",
    category: expense?.category ?? "housing",
    startDate: expense?.startDate ?? today,
    endDate: expense?.endDate ?? "",
    essential: expense?.essential ?? true,
    autopay: expense?.autopay ?? false,
  } satisfies Record<string, unknown>;
}
type Draft = ReturnType<typeof toDraft>;

function readDraft(draft: Draft) {
  const reader = new DraftReader();
  const { amount, endDate, ...rest } = draft;
  const candidate = {
    ...rest,
    name: draft.name.trim(),
    amountCents: reader.money("amountCents", amount),
    ...(endDate ? { endDate } : {}),
  };
  return { reader, candidate };
}

export function ExpenseForm({ initial, onSave, onCancel }: FormProps<Expense>) {
  const { today } = usePlan();
  const [draft, setDraft] = useState(() => toDraft(initial, today));
  const [errors, setErrors] = useState<FieldErrors>({});
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));

  const monthly = useMemo(() => {
    const { reader, candidate } = readDraft(draft);
    return reader.ok && draft.frequency !== "once" ? monthlyEquivalent(candidate.amountCents, draft.frequency) : null;
  }, [draft]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const { reader, candidate } = readDraft(draft);
    const expense = validateDraft(reader, expenseSchema, candidate, setErrors);
    if (expense) onSave(expense);
  };

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <TextField id="expense-name" label="Name" value={draft.name} onChange={(v) => set("name", v)} error={errors.name} placeholder="Rent" />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField id="expense-amount" label="Amount" inputMode="decimal" value={draft.amount} onChange={(v) => set("amount", v)} error={errors.amountCents} placeholder="0.00" />
        <SelectField id="expense-frequency" label="Repeats" value={draft.frequency} onChange={(v) => set("frequency", v)} options={optionsFrom(FREQUENCIES, FREQUENCY_LABELS)} />
        <SelectField
          id="expense-category"
          label="Category"
          value={draft.category}
          onChange={(v) => setDraft((d) => ({ ...d, category: v, essential: ESSENTIAL_BY_DEFAULT.has(v) }))}
          options={optionsFrom(EXPENSE_CATEGORIES, CATEGORY_LABELS)}
        />
        <TextField
          id="expense-start"
          label={draft.frequency === "once" ? "Date" : "First due date"}
          type="date"
          value={draft.startDate}
          onChange={(v) => set("startDate", v)}
          error={errors.startDate}
        />
        {draft.frequency !== "once" && (
          <TextField id="expense-end" label="Ends (optional)" type="date" value={draft.endDate} onChange={(v) => set("endDate", v)} error={errors.endDate} />
        )}
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <SwitchField id="expense-essential" label="Essential" description="Counts toward needs in the 50/30/20 check." checked={draft.essential} onChange={(v) => set("essential", v)} />
        <SwitchField id="expense-autopay" label="Autopay" description="Marked on the bill calendar." checked={draft.autopay} onChange={(v) => set("autopay", v)} />
      </div>
      <p aria-live="polite" className="rounded-lg bg-muted/60 p-3 text-sm">
        <span className="text-muted-foreground">Monthly average: </span>
        <span className="font-semibold">{monthly === null ? (draft.frequency === "once" ? "one-time" : "—") : <Money cents={monthly} />}</span>
      </p>
      <FormActions onCancel={onCancel} submitLabel={initial ? "Save changes" : "Add expense"} />
    </form>
  );
}
