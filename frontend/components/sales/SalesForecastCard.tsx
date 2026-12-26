"use client";

import { useEffect, useState } from "react";
import { DeltaBadge } from "@/components/sales/DeltaBadge";
import { SalesForecastChart } from "@/components/sales/SalesForecastChart";
import { API_ORIGIN } from "@/lib/apiBase";
import { type ForecastCheck, forecastChartRows, forecastDateLabel, type MonthForecast, type SalesForecastReport } from "@/lib/salesForecast";
import { formatEur, formatPct } from "@/lib/salesFormat";
import { calcPctChange, type SalesMetric } from "@/lib/salesMetrics";

type LoadState = { status: "loading" } | { status: "error" } | { status: "ready"; report: SalesForecastReport };

function useSalesForecast(): LoadState {
  const [state, setState] = useState<LoadState>({ status: "loading" });
  useEffect(() => {
    const controller = new AbortController();
    fetch(`${API_ORIGIN}/api/sales/forecast`, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const report = (await res.json()) as SalesForecastReport;
        setState({ status: "ready", report });
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: "error" });
      });
    return () => controller.abort();
  }, []);
  return state;
}

/** Where the figure comes from; only shown with the chart open. */
function ForecastDetail({ report, data, check }: { report: SalesForecastReport; data: MonthForecast; check: ForecastCheck | null }) {
  const lastYear = Number(report.month.slice(0, 4)) - 1;
  return (
    <div id="sales-forecast-detail" className="border-t border-slate-800 px-5 py-4">
      <SalesForecastChart rows={forecastChartRows(data)} lastYear={lastYear} hasForecast />
      <p className="mt-2 text-xs text-slate-400">
        {report.lastCompleteDay.startsWith(report.month) &&
          `Vendido hasta el ${forecastDateLabel(report.lastCompleteDay)}: ${formatEur(data.sold)}. `}
        {data.avgErrorPct !== null &&
          `En los ${data.testedMonths} meses anteriores, a estas alturas, el error medio fue del ${formatPct(data.avgErrorPct)}. `}
        {check && `El ${forecastDateLabel(check.date)} preveíamos ${formatEur(check.forecast)} y el mes cerró en ${formatEur(check.real)}.`}
      </p>
    </div>
  );
}

function ForecastFigures({ report, data }: { report: SalesForecastReport; data: MonthForecast }) {
  if (data.forecast === null || data.low === null || data.high === null) {
    return <span className="text-xs text-slate-400">Datos insuficientes para este canal</span>;
  }
  return (
    <>
      <span className="text-lg font-bold tabular-nums text-slate-50">≈ {formatEur(data.forecast)}</span>
      <span className="text-xs tabular-nums text-slate-400">
        entre {formatEur(data.low)} y {formatEur(data.high)}
      </span>
      {data.lastYearTotal > 0 && (
        <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
          <DeltaBadge pct={calcPctChange(data.forecast, data.lastYearTotal)} compact />
          sobre {Number(report.month.slice(0, 4)) - 1}
        </span>
      )}
    </>
  );
}

/** One line with where the running month is heading; the chart opens on demand. */
export function SalesForecastCard({ channel, metric }: { channel: string; metric: SalesMetric }) {
  const state = useSalesForecast();
  const [open, setOpen] = useState(false);
  if (state.status === "error") return null;
  const report = state.status === "ready" ? state.report : null;
  const data = report?.channels[channel]?.[metric];
  const month = forecastDateLabel(report?.month ?? new Date().toISOString().slice(0, 7));
  const hasChart = Boolean(data && data.forecast !== null);
  return (
    <section aria-label="Previsión del mes" className="rounded-xl border border-slate-800 bg-slate-900">
      <div className="flex min-h-12 flex-wrap items-center gap-x-4 gap-y-1 px-5 py-2.5">
        <h2 className="text-xs font-medium text-slate-400">Previsión de {month}</h2>
        {report && data && <ForecastFigures report={report} data={data} />}
        {report && !data && <span className="text-xs text-slate-400">Este canal no tiene previsión</span>}
        {!report && <span className="text-xs text-slate-400">Calculando…</span>}
        {hasChart && (
          <button
            type="button"
            aria-expanded={open}
            aria-controls="sales-forecast-detail"
            onClick={() => setOpen((prev) => !prev)}
            className="ml-auto text-xs font-medium text-indigo-400 hover:underline"
          >
            {open ? "Ocultar gráfico" : "Ver gráfico"}
          </button>
        )}
      </div>
      {open && hasChart && report && data && (
        <ForecastDetail report={report} data={data} check={report.previousMonth?.[channel]?.[metric] ?? null} />
      )}
    </section>
  );
}
