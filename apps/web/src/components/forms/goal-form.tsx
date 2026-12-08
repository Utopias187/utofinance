"use client";

import { useMemo, useState, type FormEvent } from "react";
import { Money } from "@/components/app/money";
import { usePlan } from "@/components/app/plan-context";
import { previewGoal } from "@/lib/engine/engine";
import { bpsToInput, centsToInput, formatDuration, formatMonth } from "@/lib/finance/format";
import { GOAL_KIND_LABELS } from "@/lib/finance/labels";
import { GOAL_KINDS, type Goal } from "@/lib/finance/types";
import { newId } from "@/lib/store/finance-store";
import { goalSchema } from "@/lib/store/schema";
import type { FormProps } from "./entity-dialog";
import { FormActions } from "./form-actions";
import { DraftReader, optionsFrom, SelectField, TextField, validateDraft, type FieldErrors } from "./form-kit";

function toDraft(goal: Goal | undefined) {
  return {
    id: goal?.id ?? newId(),
    name: goal?.name ?? "",
    kind: goal?.kind ?? "emergency",
    target: goal ? centsToInput(goal.targetCents) : "",
    saved: goal ? centsToInput(goal.savedCents) : "",
    monthly: goal ? centsToInput(goal.monthlyContributionCents) : "",
    targetDate: goal?.targetDate ?? "",
    apy: goal ? bpsToInput(goal.apyBps) : "",
  };
}
type Draft = ReturnType<typeof toDraft>;

function readDraft(draft: Draft) {
  const reader = new DraftReader();
  const candidate = {
    id: draft.id,
    name: draft.name.trim(),
    kind: draft.kind,
    targetCents: reader.money("targetCents", draft.target),
    savedCents: reader.money("savedCents", draft.saved, { optional: true }),
    monthlyContributionCents: reader.money("monthlyContributionCents", draft.monthly, { optional: true }),
    apyBps: reader.percent("apyBps", draft.apy, { optional: true }),
    ...(draft.targetDate ? { targetDate: draft.targetDate } : {}),
  };
  return { reader, candidate };
}

export function GoalForm({ initial, onSave, onCancel }: FormProps<Goal>) {
  const { month } = usePlan();
  const [draft, setDraft] = useState(() => toDraft(initial));
  const [errors, setErrors] = useState<FieldErrors>({});
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));

  const preview = useMemo(() => {
    const { reader, candidate } = readDraft(draft);
    const parsed = goalSchema.safeParse(candidate);
    return reader.ok && parsed.success ? previewGoal(parsed.data, month) : null;
  }, [draft, month]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const { reader, candidate } = readDraft(draft);
    const goal = validateDraft(reader, goalSchema, candidate, setErrors);
    if (goal) onSave(goal);
  };

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField id="goal-name" label="Name" value={draft.name} onChange={(v) => set("name", v)} error={errors.name} placeholder="Emergency fund" />
        <SelectField id="goal-kind" label="Type" value={draft.kind} onChange={(v) => set("kind", v)} options={optionsFrom(GOAL_KINDS, GOAL_KIND_LABELS)} />
        <TextField id="goal-target" label="Target amount" inputMode="decimal" value={draft.target} onChange={(v) => set("target", v)} error={errors.targetCents} placeholder="0.00" />
        <TextField id="goal-saved" label="Saved so far" inputMode="decimal" value={draft.saved} onChange={(v) => set("saved", v)} error={errors.savedCents} placeholder="0.00" />
        <TextField id="goal-monthly" label="Monthly contribution" inputMode="decimal" value={draft.monthly} onChange={(v) => set("monthly", v)} error={errors.monthlyContributionCents} placeholder="0.00" />
        <TextField id="goal-apy" label="Interest (APY)" inputMode="decimal" suffix="%" value={draft.apy} onChange={(v) => set("apy", v)} error={errors.apyBps} placeholder="0" />
        <TextField id="goal-date" label="Target date (optional)" type="date" value={draft.targetDate} onChange={(v) => set("targetDate", v)} error={errors.targetDate} />
      </div>
      <div aria-live="polite" className="grid grid-cols-2 gap-3 rounded-lg bg-muted/60 p-3 text-sm">
        <div>
          <p className="text-muted-foreground">Reached in</p>
          <p className="font-semibold">
            {preview?.monthsToGoal != null && preview.projectedMonth
              ? `${formatDuration(preview.monthsToGoal)} (${formatMonth(preview.projectedMonth, "short")})`
              : preview
                ? "Not at this pace"
                : "—"}
          </p>
        </div>
        <div>
          <p className="text-muted-foreground">Needed per month for the date</p>
          <p className="font-semibold">{preview?.requiredMonthly != null ? <Money cents={preview.requiredMonthly} /> : "—"}</p>
        </div>
      </div>
      <FormActions onCancel={onCancel} submitLabel={initial ? "Save changes" : "Add goal"} />
    </form>
  );
}
