"use client";

import { useState, type FormEvent } from "react";
import { bpsToInput, centsToInput } from "@/lib/finance/format";
import { ACCOUNT_TYPE_LABELS } from "@/lib/finance/labels";
import { ACCOUNT_TYPES, type InvestmentAccount } from "@/lib/finance/types";
import { newId } from "@/lib/store/finance-store";
import { investmentSchema } from "@/lib/store/schema";
import type { FormProps } from "./entity-dialog";
import { FormActions } from "./form-actions";
import { DraftReader, optionsFrom, SelectField, TextField, validateDraft, type FieldErrors } from "./form-kit";

function toDraft(account: InvestmentAccount | undefined) {
  return {
    id: account?.id ?? newId(),
    name: account?.name ?? "",
    type: account?.type ?? "401k",
    balance: account ? centsToInput(account.balanceCents) : "",
    monthly: account ? centsToInput(account.monthlyContributionCents) : "",
    fundedBy: account?.fundedBy ?? "paycheck",
    match: account ? bpsToInput(account.employerMatchBps) : "",
    expectedReturn: account ? bpsToInput(account.expectedReturnBps) : "6",
    stocks: String(account?.allocation.stocks ?? 80),
    bonds: String(account?.allocation.bonds ?? 15),
    cash: String(account?.allocation.cash ?? 5),
  };
}
type Draft = ReturnType<typeof toDraft>;

export function InvestmentForm({ initial, onSave, onCancel }: FormProps<InvestmentAccount>) {
  const [draft, setDraft] = useState(() => toDraft(initial));
  const [errors, setErrors] = useState<FieldErrors>({});
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const reader = new DraftReader();
    const candidate = {
      id: draft.id,
      name: draft.name.trim(),
      type: draft.type,
      balanceCents: reader.money("balanceCents", draft.balance, { optional: true }),
      monthlyContributionCents: reader.money("monthlyContributionCents", draft.monthly, { optional: true }),
      fundedBy: draft.fundedBy,
      employerMatchBps: reader.percent("employerMatchBps", draft.match, { optional: true }),
      expectedReturnBps: reader.percent("expectedReturnBps", draft.expectedReturn, { allowNegative: true }),
      allocation: {
        stocks: reader.integer("allocation.stocks", draft.stocks, 0, 100),
        bonds: reader.integer("allocation.bonds", draft.bonds, 0, 100),
        cash: reader.integer("allocation.cash", draft.cash, 0, 100),
      },
    };
    const account = validateDraft(reader, investmentSchema, candidate, setErrors);
    if (account) onSave(account);
  };

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField id="inv-name" label="Name" value={draft.name} onChange={(v) => set("name", v)} error={errors.name} placeholder="Workplace 401(k)" />
        <SelectField id="inv-type" label="Account type" value={draft.type} onChange={(v) => set("type", v)} options={optionsFrom(ACCOUNT_TYPES, ACCOUNT_TYPE_LABELS)} />
        <TextField id="inv-balance" label="Current balance" inputMode="decimal" value={draft.balance} onChange={(v) => set("balance", v)} error={errors.balanceCents} placeholder="0.00" />
        <TextField id="inv-monthly" label="Your monthly contribution" inputMode="decimal" value={draft.monthly} onChange={(v) => set("monthly", v)} error={errors.monthlyContributionCents} placeholder="0.00" />
        <SelectField
          id="inv-funded"
          label="Paid from"
          value={draft.fundedBy}
          onChange={(v) => set("fundedBy", v)}
          options={[
            { value: "paycheck", label: "Payroll deduction" },
            { value: "cash", label: "Take-home cash" },
          ]}
          hint={draft.fundedBy === "paycheck" ? "Already taken out of gross pay, so not counted again." : "Comes out of take-home pay each month."}
        />
        <TextField
          id="inv-match"
          label="Employer match"
          inputMode="decimal"
          suffix="%"
          value={draft.match}
          onChange={(v) => set("match", v)}
          error={errors.employerMatchBps}
          hint="Share of your contribution the employer adds."
          placeholder="0"
        />
        <TextField id="inv-return" label="Expected annual return" inputMode="decimal" suffix="%" value={draft.expectedReturn} onChange={(v) => set("expectedReturn", v)} error={errors.expectedReturnBps} />
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Allocation</legend>
        <div className="grid grid-cols-3 gap-3">
          <TextField id="inv-stocks" label="Stocks" inputMode="numeric" suffix="%" value={draft.stocks} onChange={(v) => set("stocks", v)} error={errors["allocation.stocks"]} />
          <TextField id="inv-bonds" label="Bonds" inputMode="numeric" suffix="%" value={draft.bonds} onChange={(v) => set("bonds", v)} error={errors["allocation.bonds"]} />
          <TextField id="inv-cash" label="Cash" inputMode="numeric" suffix="%" value={draft.cash} onChange={(v) => set("cash", v)} error={errors["allocation.cash"]} />
        </div>
        {errors.allocation && <p className="mt-1.5 text-xs text-destructive">{errors.allocation}</p>}
      </fieldset>
      <FormActions onCancel={onCancel} submitLabel={initial ? "Save changes" : "Add account"} />
    </form>
  );
}
