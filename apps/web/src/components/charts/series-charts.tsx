"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { SeriesSpec } from "./chart-frame";

export type SeriesRow = { label: string } & Record<string, number | string>;

interface SeriesChartProps {
  data: SeriesRow[];
  series: SeriesSpec[];
  /** Formats a cents value for axis ticks and the tooltip. */
  format: (cents: number, compact?: boolean) => string;
}

const AXIS = { stroke: "var(--chart-axis)", fontSize: 12, tickLine: false, axisLine: false } as const;

interface TooltipState {
  active?: boolean;
  label?: string | number;
  payload?: readonly { dataKey?: unknown; value?: unknown }[];
}

function ChartTooltip({ active, payload, label, series, format }: TooltipState & Omit<SeriesChartProps, "data">) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md">
      <p className="mb-1 font-medium">{label}</p>
      <ul className="grid gap-0.5">
        {series.map((s) => {
          const item = payload.find((p) => p.dataKey === s.key);
          if (!item || typeof item.value !== "number") return null;
          return (
            <li key={s.key} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <span className="size-2 rounded-sm" style={{ background: s.color }} aria-hidden="true" />
                {s.label}
              </span>
              <span className="font-medium tabular-nums">{format(item.value)}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function axes(format: SeriesChartProps["format"]) {
  return [
    <CartesianGrid key="grid" vertical={false} stroke="var(--chart-grid)" />,
    <XAxis key="x" dataKey="label" {...AXIS} minTickGap={16} />,
    <YAxis key="y" {...AXIS} width={64} tickFormatter={(v: number) => format(v, true)} />,
    <ReferenceLine key="zero" y={0} stroke="var(--chart-axis)" strokeOpacity={0.5} />,
  ];
}

export function BarSeriesChart({ data, series, format }: SeriesChartProps) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} barGap={2} barCategoryGap="24%" margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
        {axes(format)}
        <Tooltip cursor={{ fill: "var(--muted)", opacity: 0.6 }} content={({ active, payload, label }) => <ChartTooltip active={active} payload={payload} label={label} series={series} format={format} />} />
        {series.map((s) => (
          <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

export function LineSeriesChart({ data, series, format }: SeriesChartProps) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
        {axes(format)}
        <Tooltip cursor={{ stroke: "var(--chart-axis)", strokeDasharray: "3 3" }} content={({ active, payload, label }) => <ChartTooltip active={active} payload={payload} label={label} series={series} format={format} />} />
        {series.map((s, i) => (
          <Line
            key={s.key}
            dataKey={s.key}
            name={s.label}
            stroke={s.color}
            strokeWidth={2}
            strokeDasharray={i === 0 && series.length > 1 ? "5 4" : undefined}
            dot={false}
            activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--card)" }}
            isAnimationActive={false}
          />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}

export function StackedAreaChart({ data, series, format }: SeriesChartProps) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
        {axes(format)}
        <Tooltip cursor={{ stroke: "var(--chart-axis)", strokeDasharray: "3 3" }} content={({ active, payload, label }) => <ChartTooltip active={active} payload={payload} label={label} series={series} format={format} />} />
        {series.map((s) => (
          <Area
            key={s.key}
            dataKey={s.key}
            name={s.label}
            stackId="total"
            stroke={s.color}
            strokeWidth={2}
            fill={s.color}
            fillOpacity={0.18}
            isAnimationActive={false}
          />
        ))}
      </AreaChart>
    </ResponsiveContainer>
  );
}
