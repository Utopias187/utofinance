"use client";

import { useEffect, useRef, useState } from "react";
import { optionsFrom, SelectField, TextField } from "@/components/forms/form-kit";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { loadEngine, parseMoney, previewGoal, previewIncome } from "@/lib/engine/engine";
import { localToday, toMonthKey } from "@/lib/finance/calendar-dates";
import { formatDuration, formatMoney, formatMonth, parsePercent } from "@/lib/finance/format";
import { FREQUENCY_LABELS } from "@/lib/finance/labels";
import type { Frequency } from "@/lib/finance/types";

const PAY_FREQUENCIES = ["weekly", "biweekly", "semimonthly", "monthly"] as const satisfies readonly Frequency[];
const PREVIEW_START = "2026-01-02";

/** Loads the WebAssembly engine once the preview is close to the viewport. */
function useEngineWhenVisible() {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"idle" | "ready" | "failed">("idle");
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        observer.disconnect();
        loadEngine().then(
          () => setState("ready"),
          () => setState("failed"),
        );
      },
      { rootMargin: "200px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return { ref, state };
}

function Result({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-muted/60 p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-lg font-semibold tabular-nums">{value}</p>
    </div>
  );
}

function PaycheckPreview() {
  const [gross, setGross] = useState("2850");
  const [frequency, setFrequency] = useState<(typeof PAY_FREQUENCIES)[number]>("biweekly");
  const [tax, setTax] = useState("22");
  const [retirement, setRetirement] = useState("6");
  const grossCents = parseMoney(gross);
  const taxBps = parsePercent(tax);
  const retirementBps = parsePercent(retirement);
  const valid = grossCents !== null && grossCents >= 0 && taxBps !== null && retirementBps !== null && taxBps + retirementBps <= 10_000 && taxBps >= 0 && retirementBps >= 0;
  const preview = valid
    ? previewIncome({
        id: "preview",
        name: "Preview",
        grossCents,
        frequency,
        startDate: PREVIEW_START,
        deductions: [
          { id: "tax", name: "Taxes", kind: "tax", amount: { type: "percent", rateBps: taxBps } },
          { id: "ret", name: "401(k)", kind: "retirement", amount: { type: "percent", rateBps: retirementBps } },
        ],
      })
    : null;
  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-3">
        <TextField id="lp-gross" label="Gross per paycheck" inputMode="decimal" value={gross} onChange={setGross} />
        <SelectField id="lp-freq" label="Paid" value={frequency} onChange={setFrequency} options={optionsFrom(PAY_FREQUENCIES, FREQUENCY_LABELS)} />
        <TextField id="lp-tax" label="Taxes" inputMode="decimal" suffix="%" value={tax} onChange={setTax} />
        <TextField id="lp-ret" label="401(k)" inputMode="decimal" suffix="%" value={retirement} onChange={setRetirement} />
      </div>
      <div className="grid grid-cols-2 gap-3" aria-live="polite">
        <Result label="Take-home per paycheck" value={preview ? formatMoney(preview.paycheck.net) : "—"} />
        <Result label="Monthly average" value={preview ? formatMoney(preview.monthly.net) : "—"} />
      </div>
    </div>
  );
}

function GoalPreview() {
  const [target, setTarget] = useState("15000");
  const [saved, setSaved] = useState("2500");
  const [monthly, setMonthly] = useState("450");
  const [apy, setApy] = useState("4");
  const values = [parseMoney(target), parseMoney(saved), parseMoney(monthly)];
  const apyBps = parsePercent(apy);
  const [month] = useState(() => toMonthKey(localToday()));
  const [t, s, m] = values;
  const valid = t !== null && s !== null && m !== null && t > 0 && s >= 0 && m >= 0 && apyBps !== null && apyBps >= 0;
  const projection = valid
    ? previewGoal({ id: "preview", name: "Preview", kind: "emergency", targetCents: t, savedCents: s, monthlyContributionCents: m, apyBps }, month)
    : null;
  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-3">
        <TextField id="lg-target" label="Target" inputMode="decimal" value={target} onChange={setTarget} />
        <TextField id="lg-saved" label="Saved so far" inputMode="decimal" value={saved} onChange={setSaved} />
        <TextField id="lg-monthly" label="Monthly saving" inputMode="decimal" value={monthly} onChange={setMonthly} />
        <TextField id="lg-apy" label="Interest (APY)" inputMode="decimal" suffix="%" value={apy} onChange={setApy} />
      </div>
      <div className="grid grid-cols-2 gap-3" aria-live="polite">
        <Result label="Time to reach it" value={projection?.monthsToGoal != null ? formatDuration(projection.monthsToGoal) : "—"} />
        <Result
          label="Done by"
          value={projection?.projectedMonth ? formatMonth(projection.projectedMonth) : projection ? "Not at this pace" : "—"}
        />
      </div>
    </div>
  );
}

export function LivePreview() {
  const { ref, state } = useEngineWhenVisible();
  return (
    <div ref={ref} className="rounded-2xl border bg-card p-5 shadow-sm sm:p-6">
      <div className="mb-4 flex items-center justify-between gap-2">
        <p className="text-sm font-medium">Try the engine</p>
        <p className="font-mono text-xs text-muted-foreground">{state === "ready" ? "Rust + WebAssembly, running locally" : state === "failed" ? "Engine failed to load" : "Loading engine..."}</p>
      </div>
      {state === "ready" ? (
        <Tabs defaultValue="paycheck">
          <TabsList className="mb-4" aria-label="Preview">
            <TabsTrigger value="paycheck">Paycheck</TabsTrigger>
            <TabsTrigger value="goal">Savings goal</TabsTrigger>
          </TabsList>
          <TabsContent value="paycheck"><PaycheckPreview /></TabsContent>
          <TabsContent value="goal"><GoalPreview /></TabsContent>
        </Tabs>
      ) : (
        <div className="h-[300px] animate-pulse rounded-lg bg-muted/60" aria-hidden="true" />
      )}
    </div>
  );
}
