"use client";

import { useMoneyFormatter } from "@/components/app/money";
import { StatusBadge, type StatusTone } from "@/components/app/status-badge";
import type { Insight } from "@/lib/engine/results";
import { formatMonth } from "@/lib/finance/format";
import { CATEGORY_LABELS } from "@/lib/finance/labels";

type Format = ReturnType<typeof useMoneyFormatter>;

function describe(insight: Insight, money: Format): { tone: StatusTone; label: string; text: string } | null {
  switch (insight.kind) {
    case "empty":
      return null;
    case "negativeCashFlow":
      return {
        tone: "critical",
        label: "Shortfall",
        text: `Planned spending, goals and investing exceed take-home pay by ${money(insight.shortfall)} a month.`,
      };
    case "unassigned":
      return {
        tone: "good",
        label: "Unassigned",
        text: `${money(insight.amount)} a month is left after everything planned. Giving it a job, such as a goal, keeps it from drifting.`,
      };
    case "overBudget":
      return {
        tone: "warning",
        label: "Over budget",
        text: `Planned spending is above the limit for ${insight.categories.map((c) => CATEGORY_LABELS[c]).join(", ")} this month.`,
      };
    case "emergencyFund":
      return {
        tone: "warning",
        label: "Emergency fund",
        text:
          insight.saved === null
            ? `Three months of essential spending is ${money(insight.cushion)}. Add an emergency fund goal to work toward it.`
            : `Your emergency fund holds ${money(insight.saved)} of the ${money(insight.cushion)} that covers three months of essentials.`,
      };
    case "extraPaycheck":
      return {
        tone: "neutral",
        label: "Extra paycheck",
        text: `${insight.incomeName} pays ${insight.paychecks} times in ${formatMonth(insight.month)}, ${money(insight.extraNet)} more than a typical month.`,
      };
  }
}

export function InsightList({ insights }: { insights: Insight[] }) {
  const money = useMoneyFormatter();
  const items = insights.map((insight) => describe(insight, money)).filter((item) => item !== null);
  if (items.length === 0) return <p className="text-sm text-muted-foreground">Nothing needs attention right now.</p>;
  return (
    <ul className="grid gap-3">
      {items.map((item) => (
        <li key={item.label} className="grid gap-1 rounded-lg border p-3">
          <StatusBadge tone={item.tone} label={item.label} />
          <p className="text-sm">{item.text}</p>
        </li>
      ))}
    </ul>
  );
}
