"use client";

import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { Money } from "@/components/app/money";
import type { CalendarEvent } from "@/lib/engine/results";
import { formatDate } from "@/lib/finance/format";

export function EventList({ events, empty }: { events: CalendarEvent[]; empty: string }) {
  if (events.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="divide-y">
      {events.map((event) => {
        const payday = event.kind === "payday";
        const Icon = payday ? ArrowDownLeft : ArrowUpRight;
        return (
          <li key={`${event.date}-${event.sourceId}`} className="flex items-center gap-3 py-2.5 text-sm">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted" aria-hidden="true">
              <Icon className={payday ? "size-4 text-positive" : "size-4 text-muted-foreground"} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{event.label}</p>
              <p className="text-xs text-muted-foreground">
                {formatDate(event.date, "long")}
                {event.autopay && " · autopay"}
              </p>
            </div>
            <span className="sr-only">{payday ? "Income" : "Bill"}</span>
            <Money cents={payday ? event.amountCents : -event.amountCents} tone="auto" signed className="font-medium" />
          </li>
        );
      })}
    </ul>
  );
}
