"use client";

import { Plus, X } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { Money } from "@/components/app/money";
import { usePlan } from "@/components/app/plan-context";
import { Button } from "@/components/ui/button";
import { previewIncome } from "@/lib/engine/engine";
import { bpsToInput, centsToInput } from "@/lib/finance/format";
import { DEDUCTION_KIND_LABELS, FREQUENCY_HINTS, FREQUENCY_LABELS } from "@/lib/finance/labels";
import { DEDUCTION_KINDS, FREQUENCIES, type DeductionKind, type Frequency, type IncomeSource } from "@/lib/finance/types";
import { newId } from "@/lib/store/finance-store";
import { incomeSchema } from "@/lib/store/schema";
import type { FormProps } from "./entity-dialog";
import { FormActions } from "./form-actions";
import { DraftReader, optionsFrom, SelectField, TextField, validateDraft, type FieldErrors } from "./form-kit";

interface DeductionDraft {
  id: string;
  name: string;
  kind: DeductionKind;
  type: "fixed" | "percent";
  value: string;
}

function toDraft(income: IncomeSource | undefined, today: string) {
  return {
    id: income?.id ?? newId(),
    name: income?.name ?? "",
    gross: income ? centsToInput(income.grossCents) : "",
    frequency: income?.frequency ?? ("biweekly" as Frequency),
    startDate: income?.startDate ?? today,
    endDate: income?.endDate ?? "",
    deductions: (income?.deductions ?? []).map<DeductionDraft>((d) => ({
      id: d.id,
      name: d.name,
      kind: d.kind,
      type: d.amount.type,
      value: d.amount.type === "fixed" ? centsToInput(d.amount.amountCents) : bpsToInput(d.amount.rateBps),
    })),
  };
}
type Draft = ReturnType<typeof toDraft>;

function readDraft(draft: Draft) {
  const reader = new DraftReader();
  const candidate = {
    id: draft.id,
    name: draft.name.trim(),
    grossCents: reader.money("grossCents", draft.gross),
    frequency: draft.frequency,
    startDate: draft.startDate,
    ...(draft.endDate ? { endDate: draft.endDate } : {}),
    deductions: draft.deductions.map((d, i) => ({
      id: d.id,
      name: d.name.trim(),
      kind: d.kind,
      amount:
        d.type === "fixed"
          ? { type: "fixed" as const, amountCents: reader.money(`deductions.${i}.amount`, d.value) }
          : { type: "percent" as const, rateBps: reader.percent(`deductions.${i}.amount`, d.value) },
    })),
  };
  return { reader, candidate };
}

export function IncomeForm({ initial, onSave, onCancel }: FormProps<IncomeSource>) {
  const { today } = usePlan();
  const [draft, setDraft] = useState(() => toDraft(initial, today));
  const [errors, setErrors] = useState<FieldErrors>({});
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const setDeduction = (index: number, patch: Partial<DeductionDraft>) =>
    setDraft((d) => ({ ...d, deductions: d.deductions.map((x, i) => (i === index ? { ...x, ...patch } : x)) }));

  const preview = useMemo(() => {
    const { reader, candidate } = readDraft(draft);
    const parsed = incomeSchema.safeParse(candidate);
    return reader.ok && parsed.success ? previewIncome(parsed.data) : null;
  }, [draft]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const { reader, candidate } = readDraft(draft);
    const income = validateDraft(reader, incomeSchema, candidate, setErrors);
    if (income) onSave(income);
  };

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <TextField id="income-name" label="Name" value={draft.name} onChange={(v) => set("name", v)} error={errors.name} placeholder="Salary" />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          id="income-gross"
          label="Gross pay per payment"
          inputMode="decimal"
          value={draft.gross}
          onChange={(v) => set("gross", v)}
          error={errors.grossCents}
          placeholder="0.00"
        />
        <SelectField
          id="income-frequency"
          label="Paid"
          value={draft.frequency}
          onChange={(v) => set("frequency", v)}
          options={optionsFrom(FREQUENCIES, FREQUENCY_LABELS)}
          hint={FREQUENCY_HINTS[draft.frequency]}
        />
        <TextField id="income-start" label="First payday" type="date" value={draft.startDate} onChange={(v) => set("startDate", v)} error={errors.startDate} />
        <TextField
          id="income-end"
          label="Last payday (optional)"
          type="date"
          value={draft.endDate}
          onChange={(v) => set("endDate", v)}
          error={errors.endDate}
        />
      </div>

      <fieldset className="grid gap-3">
        <legend className="mb-2 text-sm font-medium">Deductions per paycheck</legend>
        {draft.deductions.length === 0 && (
          <p className="text-sm text-muted-foreground">Add taxes, retirement and insurance to see take-home pay.</p>
        )}
        {draft.deductions.map((d, i) => (
          <div key={d.id} className="grid grid-cols-2 items-start gap-2 rounded-lg border p-3 sm:grid-cols-[1.4fr_1fr_1fr_1fr_auto]">
            <TextField id={`ded-${d.id}-name`} label="Name" value={d.name} onChange={(v) => setDeduction(i, { name: v })} error={errors[`deductions.${i}.name`]} />
            <SelectField id={`ded-${d.id}-kind`} label="Kind" value={d.kind} onChange={(v) => setDeduction(i, { kind: v })} options={optionsFrom(DEDUCTION_KINDS, DEDUCTION_KIND_LABELS)} />
            <SelectField
              id={`ded-${d.id}-type`}
              label="As"
              value={d.type}
              onChange={(v) => setDeduction(i, { type: v })}
              options={[
                { value: "percent", label: "% of gross" },
                { value: "fixed", label: "Fixed amount" },
              ]}
            />
            <TextField
              id={`ded-${d.id}-value`}
              label={d.type === "percent" ? "Percent" : "Amount"}
              inputMode="decimal"
              value={d.value}
              suffix={d.type === "percent" ? "%" : undefined}
              onChange={(v) => setDeduction(i, { value: v })}
              error={errors[`deductions.${i}.amount`] ?? errors[`deductions.${i}.amount.rateBps`] ?? errors[`deductions.${i}.amount.amountCents`]}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="mt-6 justify-self-end"
              aria-label={`Remove ${d.name || "deduction"}`}
              onClick={() => setDraft((x) => ({ ...x, deductions: x.deductions.filter((_, j) => j !== i) }))}
            >
              <X />
            </Button>
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="justify-self-start"
          onClick={() =>
            setDraft((x) => ({
              ...x,
              deductions: [...x.deductions, { id: newId(), name: "", kind: "tax", type: "percent", value: "" }],
            }))
          }
        >
          <Plus /> Add deduction
        </Button>
      </fieldset>

      <div aria-live="polite" className="grid grid-cols-2 gap-3 rounded-lg bg-muted/60 p-3 text-sm">
        <div>
          <p className="text-muted-foreground">Take-home per payment</p>
          <p className="text-base font-semibold">{preview ? <Money cents={preview.paycheck.net} /> : "—"}</p>
        </div>
        <div>
          <p className="text-muted-foreground">Monthly average take-home</p>
          <p className="text-base font-semibold">{preview ? <Money cents={preview.monthly.net} /> : "—"}</p>
        </div>
      </div>

      <FormActions onCancel={onCancel} submitLabel={initial ? "Save changes" : "Add income"} />
    </form>
  );
}
