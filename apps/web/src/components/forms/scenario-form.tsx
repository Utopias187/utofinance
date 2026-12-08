"use client";

import { Plus, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { bpsToInput, centsToInput } from "@/lib/finance/format";
import type { Scenario } from "@/lib/finance/types";
import { newId } from "@/lib/store/finance-store";
import { scenarioSchema } from "@/lib/store/schema";
import type { FormProps } from "./entity-dialog";
import { FormActions } from "./form-actions";
import { DraftReader, SwitchField, TextField, validateDraft, type FieldErrors } from "./form-kit";

function toDraft(scenario: Scenario | undefined) {
  return {
    id: scenario?.id ?? newId(),
    name: scenario?.name ?? "",
    horizon: String(scenario?.horizonMonths ?? 24),
    incomeChange: scenario ? bpsToInput(scenario.incomeChangeBps) : "0",
    expenseChange: scenario ? bpsToInput(scenario.expenseChangeBps) : "0",
    extraExpense: scenario ? centsToInput(scenario.extraMonthlyExpenseCents) : "",
    extraSavings: scenario ? centsToInput(scenario.extraMonthlySavingsCents) : "",
    interrupted: scenario?.incomeInterruption != null,
    interruptStart: String(scenario?.incomeInterruption?.startOffset ?? 0),
    interruptMonths: String(scenario?.incomeInterruption?.months ?? 3),
    events: (scenario?.events ?? []).map((e) => ({ id: e.id, label: e.label, month: String(e.monthOffset), amount: centsToInput(e.amountCents) })),
  };
}
type Draft = ReturnType<typeof toDraft>;
type EventDraft = Draft["events"][number];

export function ScenarioForm({ initial, onSave, onCancel }: FormProps<Scenario>) {
  const [draft, setDraft] = useState(() => toDraft(initial));
  const [errors, setErrors] = useState<FieldErrors>({});
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const setEvent = (index: number, patch: Partial<EventDraft>) =>
    setDraft((d) => ({ ...d, events: d.events.map((e, i) => (i === index ? { ...e, ...patch } : e)) }));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const reader = new DraftReader();
    const candidate = {
      id: draft.id,
      name: draft.name.trim(),
      horizonMonths: reader.integer("horizonMonths", draft.horizon, 1, 120),
      incomeChangeBps: reader.percent("incomeChangeBps", draft.incomeChange, { allowNegative: true, optional: true }),
      expenseChangeBps: reader.percent("expenseChangeBps", draft.expenseChange, { allowNegative: true, optional: true }),
      extraMonthlyExpenseCents: reader.money("extraMonthlyExpenseCents", draft.extraExpense, { optional: true }),
      extraMonthlySavingsCents: reader.money("extraMonthlySavingsCents", draft.extraSavings, { optional: true }),
      incomeInterruption: draft.interrupted
        ? {
            startOffset: reader.integer("incomeInterruption.startOffset", draft.interruptStart, 0, 119),
            months: reader.integer("incomeInterruption.months", draft.interruptMonths, 1, 120),
          }
        : null,
      events: draft.events.map((e, i) => ({
        id: e.id,
        label: e.label.trim(),
        monthOffset: reader.integer(`events.${i}.monthOffset`, e.month, 0, 119),
        amountCents: reader.money(`events.${i}.amountCents`, e.amount, { allowNegative: true }),
      })),
    };
    const scenario = validateDraft(reader, scenarioSchema, candidate, setErrors);
    if (scenario) onSave(scenario);
  };

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField id="sc-name" label="Name" value={draft.name} onChange={(v) => set("name", v)} error={errors.name} placeholder="Job change" />
        <TextField id="sc-horizon" label="Months to simulate" inputMode="numeric" value={draft.horizon} onChange={(v) => set("horizon", v)} error={errors.horizonMonths} hint="Up to 120 months." />
        <TextField id="sc-income" label="Income change" inputMode="decimal" suffix="%" value={draft.incomeChange} onChange={(v) => set("incomeChange", v)} error={errors.incomeChangeBps} hint="Negative for a pay cut." />
        <TextField id="sc-expense" label="Expense change" inputMode="decimal" suffix="%" value={draft.expenseChange} onChange={(v) => set("expenseChange", v)} error={errors.expenseChangeBps} />
        <TextField id="sc-extra-exp" label="Extra monthly expense" inputMode="decimal" value={draft.extraExpense} onChange={(v) => set("extraExpense", v)} error={errors.extraMonthlyExpenseCents} placeholder="0.00" />
        <TextField id="sc-extra-sav" label="Extra monthly saving" inputMode="decimal" value={draft.extraSavings} onChange={(v) => set("extraSavings", v)} error={errors.extraMonthlySavingsCents} placeholder="0.00" />
      </div>
      <SwitchField id="sc-interrupt" label="Income stops for a while" description="Models a layoff, leave or gap between jobs." checked={draft.interrupted} onChange={(v) => set("interrupted", v)} />
      {draft.interrupted && (
        <div className="grid grid-cols-2 gap-4">
          <TextField id="sc-int-start" label="Starting in month" inputMode="numeric" value={draft.interruptStart} onChange={(v) => set("interruptStart", v)} error={errors["incomeInterruption.startOffset"]} hint="0 is this month." />
          <TextField id="sc-int-months" label="For how many months" inputMode="numeric" value={draft.interruptMonths} onChange={(v) => set("interruptMonths", v)} error={errors["incomeInterruption.months"]} />
        </div>
      )}
      <fieldset className="grid gap-3">
        <legend className="mb-2 text-sm font-medium">One-time events</legend>
        {draft.events.map((e, i) => (
          <div key={e.id} className="grid grid-cols-[1fr_auto] items-start gap-2 rounded-lg border p-3 sm:grid-cols-[1.5fr_0.7fr_1fr_auto]">
            <TextField id={`ev-${e.id}-label`} label="Label" value={e.label} onChange={(v) => setEvent(i, { label: v })} error={errors[`events.${i}.label`]} className="col-span-2 sm:col-span-1" />
            <TextField id={`ev-${e.id}-month`} label="Month" inputMode="numeric" value={e.month} onChange={(v) => setEvent(i, { month: v })} error={errors[`events.${i}.monthOffset`]} />
            <TextField id={`ev-${e.id}-amount`} label="Amount (+/-)" inputMode="decimal" value={e.amount} onChange={(v) => setEvent(i, { amount: v })} error={errors[`events.${i}.amountCents`]} />
            <Button type="button" variant="ghost" size="icon-sm" className="mt-6" aria-label={`Remove ${e.label || "event"}`} onClick={() => setDraft((d) => ({ ...d, events: d.events.filter((_, j) => j !== i) }))}>
              <X />
            </Button>
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="justify-self-start"
          onClick={() => setDraft((d) => ({ ...d, events: [...d.events, { id: newId(), label: "", month: "1", amount: "" }] }))}
        >
          <Plus /> Add event
        </Button>
      </fieldset>
      <FormActions onCancel={onCancel} submitLabel={initial ? "Save changes" : "Add scenario"} />
    </form>
  );
}
