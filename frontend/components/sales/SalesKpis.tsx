import type { ReactNode } from "react";
import { DeltaBadge } from "@/components/sales/DeltaBadge";
import { formatEur, formatEurFull, formatEurSigned, formatInt, formatIntSigned, formatPct } from "@/lib/salesFormat";
import { calcPctChange, type SalesMetric, type SalesTotalsLike, salesTotals } from "@/lib/salesMetrics";
import type { YearLabels } from "@/lib/salesYears";

interface SalesKpisProps {
  summary: SalesTotalsLike & { uniqueOrders: number };
  metric: SalesMetric;
  onMetricChange: (metric: SalesMetric) => void;
  /** Share of the global total, only when a single channel is selected. */
  weightPct: number | null;
  /** Last year's returns are missing for Amazon, so net and returns are not comparable. */
  missingPrevReturns: boolean;
  years: YearLabels;
  /** Running month, shown next to the year to date. Null in any other period. */
  monthToDate: { summary: SalesTotalsLike; monthName: string } | null;
}

function Kpi({ label, value, detail, children, primary = false }: {
  label: string;
  value: string;
  detail: string;
  children?: ReactNode;
  primary?: boolean;
}) {
  return (
    <div className="flex flex-col bg-slate-900 p-5">
      <p className="text-xs font-medium text-slate-400">{label}</p>
      <p className={`mt-1.5 font-bold tracking-tight tabular-nums text-slate-50 ${primary ? "text-3xl 2xl:text-4xl" : "text-2xl"}`}>
        {value}
      </p>
      <p className="mt-1 text-xs text-slate-400">{detail}</p>
      <div className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 pt-4 text-xs text-slate-400">{children}</div>
    </div>
  );
}

function RevenueChange({ revenue, prevRevenue, pct, inPrevious }: {
  revenue: number;
  prevRevenue: number;
  pct: number | null;
  inPrevious: string;
}) {
  if (prevRevenue <= 0) return <NoComparison />;
  return (
    <>
      <DeltaBadge pct={pct} />
      <span className="tabular-nums">
        {formatEurSigned(revenue - prevRevenue)} frente a {formatEur(prevRevenue)} {inPrevious}
      </span>
    </>
  );
}

const NoComparison = () => <span>Sin datos comparables del año anterior</span>;

export function SalesKpis({ summary, metric, onMetricChange, weightPct, missingPrevReturns, years, monthToDate }: SalesKpisProps) {
  const totals = salesTotals(summary, metric);
  const previous = `${years.previous[0].toUpperCase()}${years.previous.slice(1)}`;
  const month = monthToDate ? salesTotals(monthToDate.summary, metric) : null;
  const metricName = metric === "net" ? "neta" : "bruta";
  const returned = summary.returnedRevenue ?? 0;
  const prevReturned = summary.prevYearReturnedRevenue ?? 0;
  const returnedUnits = summary.returnedUnits ?? 0;
  const returnRate = summary.totalUnits > 0 ? (returnedUnits / summary.totalUnits) * 100 : 0;
  const perUnit = totals.units > 0 ? totals.revenue / totals.units : null;
  const prevPerUnit = totals.prevUnits > 0 ? totals.prevRevenue / totals.prevUnits : null;
  // Date slices built in the browser carry no order count: the average is then per unit only.
  const perOrder = summary.uniqueOrders > 0 ? totals.revenue / summary.uniqueOrders : null;
  const other = metric === "net"
    ? `Bruta ${formatEurFull(summary.totalRevenue)}`
    : `Neta ${formatEurFull(summary.totalRevenue - returned)}`;

  return (
    <section aria-label="Indicadores principales">
      <div
        className={`grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-slate-800 bg-slate-800 ${
          month ? "sm:grid-cols-6 xl:grid-cols-[1.4fr_1.4fr_1fr_1fr_1fr] sm:max-xl:[&>*]:col-span-2 sm:max-xl:[&>*:nth-child(-n+2)]:col-span-3" : "sm:grid-cols-2 xl:grid-cols-[1.6fr_1fr_1fr_1fr]"
        }`}
      >
        <Kpi
          primary
          label={`Facturación ${metricName}${month ? " YTD" : ""}`}
          value={formatEurFull(totals.revenue)}
          detail={weightPct !== null ? `${other}. ${formatPct(weightPct)} del total global` : other}
        >
          <RevenueChange revenue={totals.revenue} prevRevenue={totals.prevRevenue} pct={totals.revenuePct} inPrevious={years.inPrevious} />
        </Kpi>
        {month && monthToDate && (
          <Kpi
            primary
            label={`Facturación ${metricName} MTD`}
            value={formatEurFull(month.revenue)}
            detail={`${monthToDate.monthName}, hasta hoy`}
          >
            <RevenueChange revenue={month.revenue} prevRevenue={month.prevRevenue} pct={month.revenuePct} inPrevious={years.inPrevious} />
          </Kpi>
        )}
        <Kpi
          label={`Unidades ${metric === "net" ? "netas" : "brutas"}`}
          value={formatInt(totals.units)}
          detail={summary.uniqueOrders > 0 ? `${formatInt(summary.uniqueOrders)} pedidos` : `${formatInt(returnedUnits)} devueltas`}
        >
          {totals.prevUnits > 0 ? (
            <>
              <DeltaBadge pct={totals.unitsPct} />
              <span className="tabular-nums">{formatIntSigned(totals.units - totals.prevUnits)} uds</span>
            </>
          ) : <NoComparison />}
        </Kpi>
        <Kpi
          label={perOrder !== null ? "Ticket medio por pedido" : "Precio medio por unidad"}
          value={perOrder !== null ? formatEurFull(perOrder) : perUnit !== null ? formatEurFull(perUnit) : "—"}
          detail={`Facturación ${metricName}`}
        >
          {perUnit !== null && prevPerUnit !== null ? (
            <>
              <span className="tabular-nums">
                {perOrder !== null ? `Por unidad: ${formatEurFull(perUnit)}` : `${previous}: ${formatEurFull(prevPerUnit)}`}
              </span>
              <DeltaBadge pct={calcPctChange(perUnit, prevPerUnit)} />
            </>
          ) : <NoComparison />}
        </Kpi>
        <Kpi
          label="Devoluciones"
          value={returned > 0 ? `-${formatEurFull(returned)}` : formatEurFull(0)}
          detail={`${formatInt(returnedUnits)} uds, ${formatPct(returnRate)} de las vendidas`}
        >
          {!missingPrevReturns && prevReturned > 0 ? (
            <>
              <DeltaBadge pct={calcPctChange(returned, prevReturned)} invertColors />
              <span className="tabular-nums">{previous}: -{formatEur(prevReturned)}</span>
            </>
          ) : <NoComparison />}
        </Kpi>
      </div>
      {missingPrevReturns && metric === "net" && (
        <p className="mt-2 text-xs text-slate-400">
          Faltan las devoluciones de Amazon del año anterior, así que su neta sale más alta y el crecimiento real es algo mayor.{" "}
          <button type="button" onClick={() => onMetricChange("gross")} className="font-medium text-indigo-400 underline underline-offset-2">
            Comparar en bruta
          </button>
        </p>
      )}
    </section>
  );
}
