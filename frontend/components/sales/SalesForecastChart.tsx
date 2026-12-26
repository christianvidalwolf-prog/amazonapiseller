"use client";

import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { type ForecastChartRow, forecastDateLabel } from "@/lib/salesForecast";
import { formatEur } from "@/lib/salesFormat";

const SOLD_COLOR = "#4f46e5";
const LAST_YEAR_COLOR = "#737373";
const TICK = { fill: "#64748b", fontSize: 11 };

function ForecastTooltip({ active, payload, lastYear }: { active?: boolean; payload?: Array<{ payload: ForecastChartRow }>; lastYear: number }) {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  const lines: Array<[string, string]> = [
    ...(row.sold !== null ? [["Vendido", formatEur(row.sold)] as [string, string]] : []),
    ...(row.sold === null && row.forecast !== null ? [["Previsto", formatEur(row.forecast)] as [string, string]] : []),
    ...(row.sold === null && row.range ? [["Margen", `${formatEur(row.range[0])} a ${formatEur(row.range[1])}`] as [string, string]] : []),
    [String(lastYear), formatEur(row.lastYear)],
  ];
  return (
    <div className="rounded-lg border border-slate-800 bg-slate-900 p-3 text-xs shadow-lg">
      <p className="font-semibold text-slate-100">Hasta el {forecastDateLabel(row.date)}</p>
      <dl className="mt-1.5 space-y-0.5">
        {lines.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-5">
            <dt className="text-slate-400">{label}</dt>
            <dd className="font-semibold tabular-nums text-slate-100">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function LegendKey({ label, color, dashed = false }: { label: string; color: string; dashed?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <svg width="20" height="6" aria-hidden="true">
        <line x1="0" y1="3" x2="20" y2="3" stroke={color} strokeWidth="2" strokeDasharray={dashed ? "5 3" : undefined} />
      </svg>
      {label}
    </span>
  );
}

/** Sales accumulated since day 1: sold so far, expected until month end and the same month last year. */
export function SalesForecastChart({ rows, lastYear, hasForecast }: { rows: ForecastChartRow[]; lastYear: number; hasForecast: boolean }) {
  return (
    <div className="min-w-0">
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-300">
        <LegendKey label="Vendido" color={SOLD_COLOR} />
        {hasForecast && <LegendKey label="Previsto" color={SOLD_COLOR} dashed />}
        <LegendKey label={String(lastYear)} color={LAST_YEAR_COLOR} />
      </div>
      <div className="mt-3 h-44">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="#ececec" />
            <XAxis dataKey="day" tick={TICK} axisLine={{ stroke: "#d4d4d4" }} tickLine={false} minTickGap={16} />
            <YAxis tick={TICK} axisLine={false} tickLine={false} tickFormatter={formatEur} width={64} />
            <Tooltip content={<ForecastTooltip lastYear={lastYear} />} cursor={{ stroke: "#a3a3a3" }} />
            <Area dataKey="range" stroke="none" fill={SOLD_COLOR} fillOpacity={0.14} activeDot={false} isAnimationActive={false} />
            <Line dataKey="lastYear" stroke={LAST_YEAR_COLOR} strokeWidth={1.5} dot={false} isAnimationActive={false} />
            <Line dataKey="forecast" stroke={SOLD_COLOR} strokeWidth={2} strokeDasharray="5 3" dot={false} isAnimationActive={false} />
            <Line dataKey="sold" stroke={SOLD_COLOR} strokeWidth={2} dot={false} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
