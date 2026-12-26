"use client";

import { type ReactNode, useEffect, useMemo, useState } from "react";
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

function Figure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2">
      <dt className="text-slate-400">{label}</dt>
      <dd className="text-right font-semibold tabular-nums text-slate-100">{children}</dd>
    </div>
  );
}

function Headline({ data, lastYear }: { data: MonthForecast; lastYear: string }) {
  if (data.forecast === null || data.low === null || data.high === null) {
    return (
      <div>
        <p className="text-lg font-semibold text-slate-100">Datos insuficientes</p>
        <p className="mt-1 text-xs text-slate-400">
          Este canal vende pocos días o varía demasiado para dar una cifra fiable a estas alturas del mes.
        </p>
      </div>
    );
  }
  return (
    <div>
      <p className="text-3xl font-bold tracking-tight tabular-nums text-slate-50 xl:text-4xl">≈ {formatEur(data.forecast)}</p>
      <p className="mt-1 text-sm tabular-nums text-slate-300">
        Entre {formatEur(data.low)} y {formatEur(data.high)}
      </p>
      {data.lastYearTotal > 0 && (
        <p className="mt-3 flex flex-wrap items-center gap-2 text-xs tabular-nums text-slate-400">
          <DeltaBadge pct={calcPctChange(data.forecast, data.lastYearTotal)} />
          frente a {formatEur(data.lastYearTotal)} en {lastYear}
        </p>
      )}
    </div>
  );
}

function Accuracy({ data, check }: { data: MonthForecast; check: ForecastCheck | null }) {
  if (data.avgErrorPct === null && !check) return null;
  return (
    <div className="mt-3 space-y-1 text-xs text-slate-400">
      {data.avgErrorPct !== null && (
        <p>
          Aplicado a los {data.testedMonths} meses anteriores en este mismo día, este cálculo se desvió de media un {formatPct(data.avgErrorPct)}.
        </p>
      )}
      {check && (
        <p>
          El {forecastDateLabel(check.date)} preveíamos {formatEur(check.forecast)} y el mes cerró en {formatEur(check.real)}.
        </p>
      )}
    </div>
  );
}

function ForecastBody({ report, channel, metric }: { report: SalesForecastReport; channel: string; metric: SalesMetric }) {
  const data = report.channels[channel]?.[metric];
  const rows = useMemo(() => (data ? forecastChartRows(data) : []), [data]);
  if (!data) return <p className="mt-3 text-sm text-slate-400">Este canal no tiene previsión.</p>;
  const lastYear = Number(report.month.slice(0, 4)) - 1;
  const started = report.lastCompleteDay.startsWith(report.month);
  return (
    <div className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
      <div>
        <Headline data={data} lastYear={String(lastYear)} />
        <dl className="mt-4 divide-y divide-slate-800 border-y border-slate-800 text-sm">
          <Figure label={started ? `Vendido hasta el ${forecastDateLabel(report.lastCompleteDay)}` : "Vendido"}>{formatEur(data.sold)}</Figure>
          {data.forecast !== null && <Figure label="Queda por vender">≈ {formatEur(data.forecast - data.sold)}</Figure>}
        </dl>
        <Accuracy data={data} check={report.previousMonth?.[channel]?.[metric] ?? null} />
      </div>
      <SalesForecastChart rows={rows} lastYear={lastYear} hasForecast={data.forecast !== null} />
    </div>
  );
}

/** Where the running month is heading. Always the current month, whatever period the page shows. */
export function SalesForecastCard({ channel, channelLabel, metric }: { channel: string; channelLabel: string; metric: SalesMetric }) {
  const state = useSalesForecast();
  const month = forecastDateLabel(state.status === "ready" ? state.report.month : new Date().toISOString().slice(0, 7));
  return (
    <section aria-label="Previsión del mes" className="rounded-xl border border-slate-800 bg-slate-900 p-5 sm:p-6">
      <h2 className="text-base font-semibold text-slate-50">Previsión de {month}</h2>
      <p className="mt-0.5 text-xs text-slate-400">
        {channelLabel}, facturación {metric === "net" ? "neta" : "bruta"} al cierre del mes. El día de hoy no cuenta hasta que termine.
      </p>
      {state.status === "loading" && <p className="mt-4 text-sm text-slate-400">Calculando la previsión…</p>}
      {state.status === "error" && (
        <p className="mt-4 text-sm text-slate-400">La previsión no está disponible. Aparecerá con la próxima actualización de datos.</p>
      )}
      {state.status === "ready" && <ForecastBody report={state.report} channel={channel} metric={metric} />}
    </section>
  );
}
