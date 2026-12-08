"use client";

import { useMemo, useState } from "react";
import { Money } from "@/components/app/money";
import { PageHeader } from "@/components/app/page-header";
import { usePlan } from "@/components/app/plan-context";
import { StatCard } from "@/components/app/stat-card";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { CalendarEvent } from "@/lib/engine/results";
import { monthBounds, monthGrid } from "@/lib/finance/calendar-dates";
import type { MonthKey } from "@/lib/finance/types";
import { cn } from "cn";
import { EventList } from "./event-list";
import { MonthStepper } from "./month-stepper";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function CalendarView() {
  const { engine, data, today, month: currentMonth } = usePlan();
  const [month, setMonth] = useState<MonthKey>(currentMonth);
  const weekStartsOn = data.settings.weekStartsOn;
  const { start, end } = monthBounds(month);
  const events = useMemo(() => engine.calendarEvents(start, end), [engine, start, end]);
  const byDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const e of events) map.set(e.date, [...(map.get(e.date) ?? []), e]);
    return map;
  }, [events]);
  const weeks = monthGrid(month, weekStartsOn);
  const labels = [...WEEKDAYS.slice(weekStartsOn), ...WEEKDAYS.slice(0, weekStartsOn)];
  const income = events.filter((e) => e.kind === "payday").reduce((s, e) => s + e.amountCents, 0);
  const bills = events.filter((e) => e.kind === "bill").reduce((s, e) => s + e.amountCents, 0);

  return (
    <>
      <PageHeader title="Calendar" description="Paydays and bills on the dates they actually land." actions={<MonthStepper month={month} onChange={setMonth} />} />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Take-home this month" value={<Money cents={income} />} />
        <StatCard label="Bills this month" value={<Money cents={bills} />} />
        <StatCard label="Difference" value={<Money cents={income - bills} tone="auto" signed />} />
      </div>
      <Card className="hidden md:block">
        <CardContent>
          <table className="w-full table-fixed border-collapse text-sm">
            <caption className="sr-only">Paydays and bills by day</caption>
            <thead>
              <tr>
                {labels.map((d) => (
                  <th key={d} scope="col" className="pb-2 text-left text-xs font-medium text-muted-foreground">{d}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {weeks.map((week) => (
                <tr key={week[0].date}>
                  {week.map((day) => {
                    const dayEvents = byDate.get(day.date) ?? [];
                    return (
                      <td key={day.date} className={cn("h-24 border p-1.5 align-top", !day.inMonth && "bg-muted/40 text-muted-foreground")}>
                        <span
                          className={cn("inline-flex size-6 items-center justify-center rounded-full text-xs", day.date === today && "bg-primary font-semibold text-primary-foreground")}
                          aria-current={day.date === today ? "date" : undefined}
                        >
                          {Number(day.date.slice(8))}
                        </span>
                        {day.inMonth && (
                          <ul className="mt-1 grid gap-0.5">
                            {dayEvents.slice(0, 3).map((e) => (
                              <li
                                key={e.sourceId}
                                className={cn(
                                  "truncate rounded px-1 text-[11px] leading-5",
                                  e.kind === "payday" ? "bg-[var(--chart-3)]/15 text-foreground" : "bg-muted text-foreground",
                                )}
                                title={e.label}
                              >
                                <span className="sr-only">{e.kind === "payday" ? "Payday: " : "Bill: "}</span>
                                {e.kind === "payday" ? "+ " : ""}
                                {e.label}
                              </li>
                            ))}
                            {dayEvents.length > 3 && <li className="px-1 text-[11px] text-muted-foreground">+{dayEvents.length - 3} more</li>}
                          </ul>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
      <Card className="mt-6">
        <CardHeader>
          <CardTitle>All events this month</CardTitle>
        </CardHeader>
        <CardContent>
          <EventList events={events} empty="No paydays or bills this month." />
        </CardContent>
      </Card>
    </>
  );
}
