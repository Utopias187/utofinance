"use client";

import type { ReactNode } from "react";
import type { z } from "zod";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { parseMoney } from "@/lib/engine/engine";
import { parsePercent } from "@/lib/finance/format";
import type { BasisPoints, Cents } from "@/lib/finance/types";
import { cn } from "cn";

export type FieldErrors = Record<string, string>;

/** Maps zod issues to field paths ("deductions.0.amount") so each input can show its own message. */
export function collectErrors(error: z.ZodError): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".");
    errors[key] ??= issue.message;
  }
  return errors;
}

/**
 * Reads typed amounts and percentages while recording a message for every
 * field that does not parse, so one submit reports all problems at once.
 */
export class DraftReader {
  readonly errors: FieldErrors = {};

  money(field: string, text: string, { allowNegative = false, optional = false } = {}): Cents {
    if (optional && text.trim() === "") return 0;
    const cents = parseMoney(text);
    if (cents === null) this.errors[field] = "Enter an amount like 1250.00";
    else if (!allowNegative && cents < 0) this.errors[field] = "Amount cannot be negative";
    return cents ?? 0;
  }

  percent(field: string, text: string, { allowNegative = false, optional = false } = {}): BasisPoints {
    if (optional && text.trim() === "") return 0;
    const bps = parsePercent(text);
    if (bps === null) this.errors[field] = "Enter a percentage like 4.5";
    else if (!allowNegative && bps < 0) this.errors[field] = "Percentage cannot be negative";
    return bps ?? 0;
  }

  integer(field: string, text: string, min: number, max: number): number {
    const value = Number(text);
    if (!/^\d+$/.test(text.trim()) || value < min || value > max) {
      this.errors[field] = `Enter a whole number from ${min} to ${max}`;
    }
    return Number.isFinite(value) ? Math.trunc(value) : min;
  }

  get ok(): boolean {
    return Object.keys(this.errors).length === 0;
  }
}

/**
 * Runs the parsed draft through its schema. Returns the item when everything
 * is valid, otherwise null after handing every message to `setErrors`.
 */
export function validateDraft<T>(
  reader: DraftReader,
  schema: z.ZodType<T>,
  candidate: unknown,
  setErrors: (errors: FieldErrors) => void,
): T | null {
  const result = schema.safeParse(candidate);
  const errors = { ...(result.success ? {} : collectErrors(result.error)), ...reader.errors };
  setErrors(errors);
  return result.success && reader.ok ? result.data : null;
}

export function Field({
  id,
  label,
  error,
  hint,
  className,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("grid gap-1.5", className)}>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-xs text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

type TextFieldProps = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: string;
  className?: string;
  type?: "text" | "date";
  inputMode?: "decimal" | "numeric" | "text";
  placeholder?: string;
  suffix?: string;
};

export function TextField({ id, label, value, onChange, error, hint, className, type = "text", inputMode, placeholder, suffix }: TextFieldProps) {
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <Field id={id} label={label} error={error} hint={hint} className={className}>
      <div className="relative">
        <Input
          id={id}
          type={type}
          inputMode={inputMode}
          value={value}
          placeholder={placeholder}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          onChange={(event) => onChange(event.target.value)}
          className={cn(inputMode === "decimal" && "tabular-nums", suffix && "pr-8")}
          autoComplete="off"
        />
        {suffix && (
          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">
            {suffix}
          </span>
        )}
      </div>
    </Field>
  );
}

export function SelectField<T extends string>({
  id,
  label,
  value,
  onChange,
  options,
  error,
  hint,
  className,
}: {
  id: string;
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: readonly { value: T; label: string }[];
  error?: string;
  hint?: string;
  className?: string;
}) {
  return (
    <Field id={id} label={label} error={error} hint={hint} className={className}>
      <Select value={value} onValueChange={(next) => onChange(next as T)}>
        <SelectTrigger id={id} className="w-full" aria-invalid={error ? true : undefined}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

export function SwitchField({
  id,
  label,
  description,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4 rounded-lg border p-3">
      <div>
        <Label htmlFor={id}>{label}</Label>
        {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

export function optionsFrom<T extends string>(values: readonly T[], labels: Record<T, string>) {
  return values.map((value) => ({ value, label: labels[value] }));
}
