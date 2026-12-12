"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { PeriodSalesDetail, type PeriodSalesDetailResult } from "@/components/sales/PeriodSalesDetail";
import { ReturnReasonDetailModal } from "@/components/sales/ReturnReasonDetailModal";
import { calcPctChange, DeltaBadge, YoYComparisonPanel } from "@/components/sales/YoYComparisonPanel";
import { API_ORIGIN } from "@/lib/apiBase";
import { usePrivacy } from "@/lib/PrivacyContext";
import { formatSelectedMonthsLabel, sliceSalesReportByDates } from "@/lib/salesFilter";

const API_URL = API_ORIGIN;

interface DailySalesRecord {
  date: string;
  revenue: number;
  returnedRevenue?: number;
  netRevenue?: number;
  units: number;
  returnedUnits?: number;
  netUnits?: number;
  returnRatePct?: number | null;
  prevYearDate: string;
  prevYearRevenue: number;
  prevYearReturnedRevenue?: number;
  prevYearNetRevenue?: number;
  prevYearUnits: number;
  prevYearReturnedUnits?: number;
  prevYearNetUnits?: number;
  revenueDiff: number;
  revenueGrowthPct: number | null;
  unitsDiff: number;
  unitsGrowthPct: number | null;
}

interface WeeklySalesRecord {
  weekStart: string;
  weekEnd: string;
  revenue: number;
  returnedRevenue?: number;
  netRevenue?: number;
  units: number;
  returnedUnits?: number;
  netUnits?: number;
  orders: number;
  returnsCount?: number;
  prevYearRevenue: number;
  prevYearReturnedRevenue?: number;
  prevYearNetRevenue?: number;
  prevYearUnits: number;
  prevYearReturnedUnits?: number;
  prevYearNetUnits?: number;
  revenueGrowthPct: number | null;
}

interface ReturnReasonSummary {
  reason: string;
  label: string;
  count: number;
  units: number;
  revenue: number;
}

interface SalesSummary {
  totalRevenue: number;
  returnedRevenue?: number;
  netRevenue?: number;
  productRevenue?: number;
  shippingRevenue?: number;
  productTax?: number;
  shippingTax?: number;
  promotions?: number;
  customerReimbursements?: number;
  totalUnits: number;
  returnedUnits?: number;
  netUnits?: number;
  returnRateUnits?: number | null;
  returnRateRevenue?: number | null;
  uniqueOrders: number;
  orderLines: number;
  returnsCount?: number;
  prevYearTotalRevenue?: number;
  prevYearReturnedRevenue?: number;
  prevYearNetRevenue?: number;
  prevYearTotalUnits?: number;
  prevYearReturnedUnits?: number;
  prevYearNetUnits?: number;
  revenueGrowthYoY?: number | null;
  unitsGrowthYoY?: number | null;
  hasPreviousYearData?: boolean;
  byChannel: Array<{ channel: string; revenue: number; returnedRevenue?: number; netRevenue?: number }>;
  byFulfillment: Array<{ channel: string; units: number }>;
  byDay: DailySalesRecord[];
  byWeek: WeeklySalesRecord[];
  topProducts: Array<{
    sku: string;
    name: string;
    units: number;
    returnedUnits?: number;
    netUnits?: number;
    revenue: number;
    returnedRevenue?: number;
    netRevenue?: number;
    returnRatePct?: number | null;
  }>;
  returnsByReason?: ReturnReasonSummary[];
}

interface SalesReport {
  availableChannels: string[];
  summaries: Record<string, SalesSummary>;
}

interface ChartRow {
  key: string;
  label: string;
  axisLabel: string;
  revenue: number;
  returnedRevenue: number;
  netRevenue: number;
  prevYearRevenue?: number;
  prevYearReturnedRevenue?: number;
  prevYearNetRevenue?: number;
  units: number;
  returnedUnits: number;
  netUnits: number;
  prevYearUnits?: number;
  prevYearNetUnits?: number;
  orders?: number;
  returnsCount?: number;
  revenueGrowthPct?: number | null;
  revenueDiff?: number;
  date?: string;
  prevYearDate?: string;
  weekEnd?: string;
}

function addDays(dateStr: string, days: number): string {
  const date = new Date(`${dateStr}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

const MONTH_NAMES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];
const MONTH_PERIOD = /^\d{4}-\d{2}$/;

/** Months of the current year up to today, most recent first, e.g. { value: "2026-09", label: "Septiembre 2026" }. */
function monthOptions(): Array<{ value: string; label: string }> {
  const now = new Date();
  const year = now.getUTCFullYear();
  const options = [];
  for (let m = now.getUTCMonth(); m >= 0; m--) {
    options.push({ value: `${year}-${String(m + 1).padStart(2, "0")}`, label: `${MONTH_NAMES[m]} ${year}` });
  }
  return options;
}

const GLOBAL_CHANNEL = "ALL";
const AMAZON_GLOBAL_CHANNEL = "AMAZON_ALL";

const CHANNEL_LABELS: Record<string, string> = {
  [GLOBAL_CHANNEL]: "Total Global (Todos los Canales)",
  [AMAZON_GLOBAL_CHANNEL]: "Amazon (Todos los Países)",
  "Amazon.es": "Amazon España",
  "Amazon.de": "Amazon Alemania",
  "Amazon.fr": "Amazon Francia",
  "Amazon.it": "Amazon Italia",
  "Amazon.nl": "Amazon Países Bajos",
  "Amazon.com.be": "Amazon Bélgica",
  "Amazon.pl": "Amazon Polonia",
  "Amazon.se": "Amazon Suecia",
  "Amazon.co.uk": "Amazon Reino Unido",
  PrestaShop: "PrestaShop (vidalregals.com)",
  Cdiscount: "Cdiscount (Francia)",
  "Non-Amazon": "Fuera de Amazon",
};

const channelLabel = (channel: string) => CHANNEL_LABELS[channel] ?? channel;

interface ChannelDailyDef {
  summaryKey: string;
  label: string;
  field: string;
  color: string;
}

interface ChannelDailyRow {
  date: string;
  totalRevenue: number;
  totalUnits: number;
  [key: string]: number | string;
}

const DEFAULT_DAY_WINDOW = 15;
const DAY_WINDOW_PRESETS = [7, 15, 30, 60, 90] as const;

const shiftIsoDate = (iso: string, days: number) => {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

const CHANNEL_DEFS: ChannelDailyDef[] = [
  { summaryKey: AMAZON_GLOBAL_CHANNEL, label: "Amazon", field: "amazon", color: "#f59e0b" },
  { summaryKey: "PrestaShop", label: "PrestaShop", field: "prestashop", color: "#10b981" },
  { summaryKey: "Cdiscount", label: "Cdiscount", field: "cdiscount", color: "#f43f5e" },
];

const currency = (value: number) =>
  value.toLocaleString("es-ES", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const currencyFull = (value: number) =>
  value.toLocaleString("es-ES", { style: "currency", currency: "EUR" });
const number = (value: number) => value.toLocaleString("es-ES");

const shortDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("es-ES", { day: "2-digit", month: "short", timeZone: "UTC" });

const fullDisplayDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("es-ES", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });

function StatCard({
  label,
  value,
  subtitle,
  comparison,
  accent: _accent,
}: {
  label: string;
  value: string;
  subtitle?: string;
  comparison?: {
    pct?: number | null;
    deltaText?: string;
    prevText?: string;
    invertColors?: boolean;
    text?: string;
    positive?: boolean | null;
  };
  accent: "emerald" | "blue" | "indigo" | "amber" | "rose" | "slate";
}) {
  return (
    <div className="relative overflow-hidden rounded-xl border border-slate-800/80 bg-[#0a0a0a] p-5 text-white">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#a3a3a3]">{label}</p>
      <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-white">{value}</p>
      {subtitle && <p className="mt-1 text-xs text-[#a3a3a3]">{subtitle}</p>}
      {comparison && (comparison.pct !== undefined || comparison.text) && (
        <div className="mt-2.5 pt-2 border-t border-slate-800/80 space-y-1 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            {comparison.pct !== undefined ? (
              <DeltaBadge pct={comparison.pct} invertColors={comparison.invertColors} compact />
            ) : comparison.text ? (
              <span
                className={`font-semibold flex items-center gap-0.5 ${
                  comparison.positive === true
                    ? "text-[#34d399]"
                    : comparison.positive === false
                    ? "text-[#f87171]"
                    : "text-[#a3a3a3]"
                }`}
              >
                {comparison.positive === true ? "▲ " : comparison.positive === false ? "▼ " : ""}
                {comparison.text}
              </span>
            ) : null}
            {comparison.deltaText && (
              <span
                className={`font-mono text-[11px] font-semibold ${
                  comparison.pct !== undefined && comparison.pct !== null
                    ? (comparison.invertColors ? comparison.pct < 0 : comparison.pct > 0)
                      ? "text-emerald-400"
                      : (comparison.invertColors ? comparison.pct > 0 : comparison.pct < 0)
                      ? "text-rose-400"
                      : "text-slate-400"
                    : "text-slate-400"
                }`}
              >
                {comparison.deltaText}
              </span>
            )}
          </div>
          {comparison.prevText && (
            <p className="text-[11px] text-slate-500 font-mono">{comparison.prevText}</p>
          )}
        </div>
      )}
    </div>
  );
}

function SectionCard({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-6 shadow-sm">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-300">{title}</h2>
      {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
      <div className="mt-4">{children}</div>
    </div>
  );
}

interface ChartTooltipPayloadEntry {
  dataKey: string;
  name: string;
  value: number;
  payload: ChartRow;
}

function ChartTooltip({
  active,
  payload,
  showNet = true,
  channels = [],
}: {
  active?: boolean;
  payload?: ChartTooltipPayloadEntry[];
  showNet?: boolean;
  channels?: ChannelDailyDef[];
}) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  const hasPrevYear = (row.prevYearNetRevenue ?? row.prevYearRevenue ?? 0) > 0;

  return (
    <div className="rounded-xl border border-slate-700 bg-slate-950/95 p-3.5 text-xs shadow-2xl backdrop-blur max-w-xs">
      <p className="font-bold text-slate-200 border-b border-slate-800 pb-1.5">{row.label}</p>
      
      {/* Facturación Neta */}
      <div className="mt-2.5 flex items-center justify-between gap-4">
        <span className="text-emerald-400 font-semibold flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
          Facturación Neta:
        </span>
        <span className="font-bold text-emerald-300 font-mono">{currencyFull(row.netRevenue)}</span>
      </div>

      {/* Facturación Bruta & Devoluciones */}
      <div className="text-[11px] text-slate-400 pl-3.5 mt-1 space-y-0.5 border-l border-slate-800 ml-1">
        <div className="flex justify-between gap-2">
          <span>Bruta:</span>
          <span className="font-mono text-slate-300">{currencyFull(row.revenue)}</span>
        </div>
        {row.returnedRevenue > 0 && (
          <div className="flex justify-between gap-2 text-rose-400 font-mono">
            <span>Devoluciones:</span>
            <span>-{currencyFull(row.returnedRevenue)} ({row.returnedUnits} uds)</span>
          </div>
        )}
        <div className="text-slate-500 pt-0.5">
          {number(row.netUnits)} uds netas {row.orders !== undefined ? `· ${number(row.orders)} pedidos` : ""}
        </div>
      </div>

      {/* Per-channel split of the bar (only when several channels are stacked) */}
      {channels.length > 1 && (
        <div className="mt-2.5 pt-2 border-t border-slate-800/80 space-y-1">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Por canal ({showNet ? "neta" : "bruta"})
          </p>
          {channels.map((def) => {
            const value = Number((row as unknown as Record<string, number>)[`bar_${def.field}`] ?? 0);
            const total = showNet ? row.netRevenue : row.revenue;
            const share = total > 0 ? (value / total) * 100 : 0;
            return (
              <div key={def.field} className="flex items-center justify-between gap-4">
                <span className="flex items-center gap-1.5 text-slate-300">
                  <span className="w-2 h-2 rounded-sm inline-block" style={{ backgroundColor: def.color }} />
                  {def.label}
                </span>
                <span className="font-mono text-slate-200">
                  {currencyFull(value)}
                  <span className="ml-1.5 text-slate-500">{share.toFixed(0)}%</span>
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* Previous Year Comparison */}
      {hasPrevYear && (
        <div className="mt-2.5 pt-2 border-t border-slate-800/80">
          <div className="flex items-center justify-between gap-4">
            <span className="text-slate-400 font-medium flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-slate-500 inline-block" />
              {row.prevYearDate
                ? `Mismo día (${shortDate(row.prevYearDate)})`
                : row.weekEnd
                ? "Misma semana 2025"
                : "Mismo mes 2025"}:
            </span>
            <span className="font-semibold text-slate-300 font-mono">
              {currencyFull(showNet ? (row.prevYearNetRevenue ?? row.prevYearRevenue ?? 0) : (row.prevYearRevenue ?? 0))}
            </span>
          </div>
          <div className="text-[11px] text-slate-500 pl-3.5 mt-0.5">
            {number(row.prevYearNetUnits ?? row.prevYearUnits ?? 0)} uds
          </div>

          {/* Growth diff */}
          {row.revenueGrowthPct !== undefined && row.revenueGrowthPct !== null && (
            <div className="mt-2 flex items-center justify-between text-xs font-semibold px-2 py-1 rounded bg-slate-900 border border-slate-800">
              <span className="text-slate-400">Variación YoY (Neto):</span>
              <span
                className={
                  row.revenueGrowthPct > 0
                    ? "text-emerald-400"
                    : row.revenueGrowthPct < 0
                    ? "text-rose-400"
                    : "text-slate-400"
                }
              >
                {row.revenueGrowthPct > 0 ? "+" : ""}
                {row.revenueGrowthPct.toFixed(1)}% (
                {row.revenueDiff && row.revenueDiff > 0 ? "+" : ""}
                {currencyFull(row.revenueDiff ?? 0)})
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ChannelDailyTooltip({
  active,
  payload,
  defs,
  metric,
}: {
  active?: boolean;
  payload?: Array<{ payload?: Record<string, unknown> }>;
  defs: ChannelDailyDef[];
  metric: "revenue" | "units";
}) {
  if (!active || !payload?.length) return null;
  const raw = payload[0]?.payload;
  if (!raw || typeof raw.date !== "string" || !raw.date) return null;
  const row = raw as Record<string, number | string>;
  const date = row.date;

  const entries = defs.filter(
    (def) => Number(row[`${def.field}${metric === "revenue" ? "Revenue" : "Units"}`] ?? 0) > 0
  );

  return (
    <div className="rounded-xl border border-slate-700 bg-slate-950/95 p-3.5 text-xs shadow-2xl backdrop-blur">
      <p className="font-bold text-slate-200 border-b border-slate-800 pb-1.5">{fullDisplayDate(String(date))}</p>
      <div className="mt-1.5 space-y-0.5">
        {entries.map((def) => (
          <div key={def.field} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-slate-300 font-medium">
              <span className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: def.color }} />
              {def.label}:
            </span>
            <span className="font-mono font-semibold text-slate-100">
              {metric === "revenue"
                ? currencyFull(Number(row[`${def.field}Revenue`] ?? 0))
                : `${number(Number(row[`${def.field}Units`] ?? 0))} uds`}
            </span>
          </div>
        ))}
        <div className="flex items-center justify-between gap-4 border-t border-slate-800/80 pt-1.5 mt-1">
          <span className="text-slate-400 font-semibold">Total:</span>
          <span className="font-mono font-bold text-indigo-300">
            {metric === "revenue"
              ? currencyFull(Number(row.totalRevenue ?? 0))
              : `${number(Number(row.totalUnits ?? 0))} uds`}
          </span>
        </div>
      </div>
    </div>
  );
}

export default function SalesPage() {
  const { maskProductName, maskSku } = usePrivacy();
  const [rawReport, setRawReport] = useState<SalesReport | null>(null);
  const [yearReport, setYearReport] = useState<SalesReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [period, setPeriod] = useState("2026");
  const [customFrom, setCustomFrom] = useState("2026-11-01");
  const [customTo, setCustomTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [selectedMonths, setSelectedMonths] = useState<string[]>(() => {
    const now = new Date();
    const y = now.getUTCFullYear();
    const m = now.getUTCMonth() + 1;
    const months: string[] = [];
    for (let i = Math.max(1, m - 2); i <= m; i++) {
      months.push(`${y}-${String(i).padStart(2, "0")}`);
    }
    return months;
  });
  const [channel, setChannel] = useState(GLOBAL_CHANNEL);
  const [granularity, setGranularity] = useState<"month" | "week" | "day">("week");
  // Daily view shows only the last N days by default so the bars stay readable;
  // null = custom range from dayFrom/dayTo (empty = open-ended).
  const [dayPreset, setDayPreset] = useState<number | null>(DEFAULT_DAY_WINDOW);
  const [dayFrom, setDayFrom] = useState("");
  const [dayTo, setDayTo] = useState("");
  const [compareYoY, setCompareYoY] = useState(true);
  const [chartMetric, setChartMetric] = useState<"net" | "gross">("net");
  const isCustomFilter = period === "custom_range" || period === "multi_month";

  // Selected period detail state
  const [selectedPeriod, setSelectedPeriod] = useState<{
    key: string;
    label: string;
    start: string;
    end: string;
    type: "day" | "week" | "month";
  } | null>(null);

  const [periodDetail, setPeriodDetail] = useState<PeriodSalesDetailResult | null>(null);
  const [periodLoading, setPeriodLoading] = useState(false);
  const [periodError, setPeriodError] = useState<string | null>(null);

  // Selected return reason detail modal state
  const [selectedReason, setSelectedReason] = useState<ReturnReasonSummary | null>(null);
  const [reasonReturns, setReasonReturns] = useState<PeriodSalesDetailResult | null>(null);
  const [reasonLoading, setReasonLoading] = useState(false);
  const [reasonError, setReasonError] = useState<string | null>(null);

  // When changing period, adapt granularity naturally
  const handlePeriodChange = (newPeriod: string) => {
    setPeriod(newPeriod);
    setSelectedPeriod(null);
    if (newPeriod === "this_month" || MONTH_PERIOD.test(newPeriod) || newPeriod === "custom_range") {
      setGranularity("day");
      if (newPeriod === "custom_range") {
        setDayPreset(null);
        setDayFrom("");
        setDayTo("");
      }
    } else if (newPeriod === "2026" || newPeriod === "multi_month") {
      setGranularity("month");
    }
  };

  useEffect(() => {
    const needsYearData = period === "2026" || period === "custom_range" || period === "multi_month";
    if (needsYearData && yearReport) {
      setRawReport(yearReport);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);
    let url = `${API_URL}/api/sales/summary`;
    const isMonth = MONTH_PERIOD.test(period);
    const periodKey = isMonth || period === "this_month" || period === "last_30d" ? period : "year";
    const now = new Date();
    if (isMonth) {
      const [year, month] = period.split("-").map(Number);
      const monthStart = new Date(Date.UTC(year, month - 1, 1)).toISOString();
      const monthEnd = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999)).toISOString();
      const todayEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999)).toISOString();
      const effectiveEnd = monthEnd < todayEnd ? monthEnd : todayEnd;
      url += `?start=${encodeURIComponent(monthStart)}&end=${encodeURIComponent(effectiveEnd)}`;
    } else if (period === "this_month") {
      const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
      url += `?start=${encodeURIComponent(start)}`;
    } else if (period === "last_30d") {
      const start = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();
      url += `?start=${encodeURIComponent(start)}`;
    } else {
      url += `?start=2026-01-01T00:00:00.000Z`;
    }
    url += `&period=${periodKey}`;

    fetch(url)
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.message || `HTTP ${res.status}`);
        }
        return res.json();
      })
      .then((data: SalesReport) => {
        setRawReport(data);
        if (periodKey === "year") {
          setYearReport(data);
          const allDays = data.summaries[GLOBAL_CHANNEL]?.byDay ?? [];
          if (allDays.length > 0) {
            const lastDay = allDays[allDays.length - 1].date;
            setCustomTo((prev) => (prev > lastDay ? lastDay : prev));
          }
        }
        setChannel(GLOBAL_CHANNEL);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Error cargando ventas"))
      .finally(() => setLoading(false));
  }, [period, yearReport]);

  const report = useMemo<SalesReport | null>(() => {
    if (period === "custom_range") {
      const base = yearReport ?? rawReport;
      if (!base) return null;
      return sliceSalesReportByDates(base, (d) => (!customFrom || d >= customFrom) && (!customTo || d <= customTo));
    }
    if (period === "multi_month") {
      const base = yearReport ?? rawReport;
      if (!base) return null;
      const monthSet = new Set(selectedMonths);
      return sliceSalesReportByDates(base, (d) => monthSet.has(d.slice(0, 7)));
    }
    return rawReport;
  }, [period, yearReport, rawReport, customFrom, customTo, selectedMonths]);

  const yearBounds = useMemo(() => {
    const days = yearReport?.summaries[GLOBAL_CHANNEL]?.byDay ?? [];
    return {
      min: days[0]?.date ?? "2026-01-01",
      max: days[days.length - 1]?.date ?? new Date().toISOString().slice(0, 10),
    };
  }, [yearReport]);

  // Fetch detailed breakdown whenever selectedPeriod or channel changes
  useEffect(() => {
    if (!selectedPeriod) {
      setPeriodDetail(null);
      setPeriodLoading(false);
      setPeriodError(null);
      return;
    }
    const controller = new AbortController();
    setPeriodDetail(null);
    setPeriodLoading(true);
    setPeriodError(null);

    const params = new URLSearchParams({
      start: selectedPeriod.start,
      end: selectedPeriod.end,
      channel: channel,
    });

    fetch(`${API_URL}/api/sales/details?${params.toString()}`, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => null);
          throw new Error(body?.message || `HTTP ${res.status}`);
        }
        return res.json();
      })
      .then((data: PeriodSalesDetailResult) => {
        if (!controller.signal.aborted) setPeriodDetail(data);
      })
      .catch((err) => {
        if (!controller.signal.aborted) setPeriodError(err instanceof Error ? err.message : "Error cargando desglose detallado");
      })
      .finally(() => {
        if (!controller.signal.aborted) setPeriodLoading(false);
      });
    return () => controller.abort();
  }, [selectedPeriod, channel]);

  // Compute active period start and end ISO dates
  const currentPeriodRange = useMemo(() => {
    const isMonth = MONTH_PERIOD.test(period);
    const now = new Date();
    if (period === "custom_range") {
      const s = customFrom || yearBounds.min;
      const e = customTo || yearBounds.max;
      return { start: `${s}T00:00:00.000Z`, end: `${e}T23:59:59.999Z` };
    }
    if (period === "multi_month" && selectedMonths.length > 0) {
      const sorted = [...selectedMonths].sort();
      const first = sorted[0];
      const [ly, lm] = sorted[sorted.length - 1].split("-").map(Number);
      const lastEnd = new Date(Date.UTC(ly, lm, 0, 23, 59, 59, 999)).toISOString();
      return { start: `${first}-01T00:00:00.000Z`, end: lastEnd };
    }
    if (isMonth) {
      const [year, month] = period.split("-").map(Number);
      const monthStart = new Date(Date.UTC(year, month - 1, 1)).toISOString();
      const monthEnd = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999)).toISOString();
      const todayEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999)).toISOString();
      const effectiveEnd = monthEnd < todayEnd ? monthEnd : todayEnd;
      return { start: monthStart, end: effectiveEnd };
    } else if (period === "this_month") {
      const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
      const end = now.toISOString();
      return { start, end };
    } else if (period === "last_30d") {
      const start = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();
      const end = now.toISOString();
      return { start, end };
    } else {
      return { start: "2026-01-01T00:00:00.000Z", end: now.toISOString() };
    }
  }, [period, customFrom, customTo, selectedMonths, yearBounds]);

  // Period human-readable label
  const currentPeriodLabel = useMemo(() => {
    if (period === "2026") return "Todo el año 2026";
    if (period === "this_month") return `Mes actual (${MONTH_NAMES[new Date().getUTCMonth()]})`;
    if (period === "last_30d") return "Últimos 30 días";
    if (period === "custom_range") {
      return `${customFrom ? shortDate(customFrom) : "Inicio"} – ${customTo ? shortDate(customTo) : "Hoy"} 2026`;
    }
    if (period === "multi_month") {
      return formatSelectedMonthsLabel(selectedMonths);
    }
    if (MONTH_PERIOD.test(period)) {
      const [y, m] = period.split("-").map(Number);
      return `${MONTH_NAMES[m - 1]} ${y}`;
    }
    return period;
  }, [period, customFrom, customTo, selectedMonths]);

  // Fetch details for the return reason modal when selectedReason is set
  useEffect(() => {
    if (!selectedReason) {
      setReasonReturns(null);
      setReasonLoading(false);
      setReasonError(null);
      return;
    }

    // If periodDetail already contains returns and matches channel, we can reuse it
    if (periodDetail?.returns && periodDetail.channel === channel) {
      setReasonReturns(periodDetail);
      setReasonLoading(false);
      setReasonError(null);
      return;
    }

    const controller = new AbortController();
    setReasonReturns(null);
    setReasonLoading(true);
    setReasonError(null);

    const params = new URLSearchParams({
      start: currentPeriodRange.start,
      end: currentPeriodRange.end,
      channel: channel,
    });

    fetch(`${API_URL}/api/sales/details?${params.toString()}`, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => null);
          throw new Error(body?.message || `HTTP ${res.status}`);
        }
        return res.json();
      })
      .then((data: PeriodSalesDetailResult) => {
        if (!controller.signal.aborted) setReasonReturns(data);
      })
      .catch((err) => {
        if (!controller.signal.aborted) setReasonError(err instanceof Error ? err.message : "Error cargando devoluciones");
      })
      .finally(() => {
        if (!controller.signal.aborted) setReasonLoading(false);
      });

    return () => controller.abort();
  }, [selectedReason, currentPeriodRange, channel, periodDetail]);

  const summary = report?.summaries[channel] ?? null;


  const [channelDailyMetric, setChannelDailyMetric] = useState<"revenue" | "units">("revenue");

  // Bars stack the sales of each macro-channel (Amazon / PrestaShop / Cdiscount) when the
  // global view is selected; any other view draws a single bar in that channel's colour.
  const barChannels = useMemo(() => {
    if (!report) return [] as typeof CHANNEL_DEFS;
    if (channel === GLOBAL_CHANNEL) return CHANNEL_DEFS.filter((def) => report.summaries[def.summaryKey]);
    const own = CHANNEL_DEFS.find((def) => def.summaryKey === channel);
    const isAmazon = channel === AMAZON_GLOBAL_CHANNEL || channel.startsWith("Amazon");
    const color = own?.color ?? (isAmazon ? CHANNEL_DEFS[0].color : "#6366f1");
    return [{ summaryKey: channel, label: channelLabel(channel), field: "selected", color }];
  }, [report, channel]);

  // Daily breakdown per macro-channel (Amazon / PrestaShop / Cdiscount), built client-side
  // from each channel summary's byDay series.
  const channelDaily = useMemo(() => {
    if (!report) return { rows: [], channels: [] as typeof CHANNEL_DEFS };

    const defs = CHANNEL_DEFS.filter((def) => report.summaries[def.summaryKey]);
    const byDate = new Map<string, ChannelDailyRow>();

    for (const def of defs) {
      for (const day of report.summaries[def.summaryKey].byDay) {
        if (!byDate.has(day.date)) {
          byDate.set(day.date, { date: day.date, totalRevenue: 0, totalUnits: 0 });
        }
        const entry = byDate.get(day.date)!;
        entry[`${def.field}Revenue`] = Number(entry[`${def.field}Revenue`] ?? 0) + day.revenue;
        entry[`${def.field}Units`] = Number(entry[`${def.field}Units`] ?? 0) + day.units;
      }
    }

    const rows = [...byDate.values()]
      .sort((a, b) => (a.date < b.date ? -1 : 1))
      .map((entry) => {
        entry.totalRevenue = defs.reduce((acc, def) => acc + Number(entry[`${def.field}Revenue`] ?? 0), 0);
        entry.totalUnits = defs.reduce((acc, def) => acc + Number(entry[`${def.field}Units`] ?? 0), 0);
        return entry;
      });

    return { rows, channels: defs };
  }, [report]);

  const chartRows: ChartRow[] = useMemo(() => {
    if (!summary) return [];
    if (granularity === "month") {
      const monthMap = new Map<string, {
        revenue: number;
        returnedRevenue: number;
        prevYearRevenue: number;
        prevYearReturnedRevenue: number;
        units: number;
        returnedUnits: number;
        prevYearUnits: number;
        prevYearReturnedUnits: number;
      }>();

      for (const row of summary.byDay) {
        const ym = row.date.slice(0, 7); // e.g. "2026-03"
        const cur = monthMap.get(ym) ?? {
          revenue: 0,
          returnedRevenue: 0,
          prevYearRevenue: 0,
          prevYearReturnedRevenue: 0,
          units: 0,
          returnedUnits: 0,
          prevYearUnits: 0,
          prevYearReturnedUnits: 0,
        };
        cur.revenue += row.revenue;
        cur.returnedRevenue += row.returnedRevenue || 0;
        cur.prevYearRevenue += row.prevYearRevenue || 0;
        cur.prevYearReturnedRevenue += row.prevYearReturnedRevenue || 0;
        cur.units += row.units;
        cur.returnedUnits += row.returnedUnits || 0;
        cur.prevYearUnits += row.prevYearUnits || 0;
        cur.prevYearReturnedUnits += row.prevYearReturnedUnits || 0;
        monthMap.set(ym, cur);
      }

      return [...monthMap.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([ym, data]) => {
        const [y, m] = ym.split("-").map(Number);
        const mIdx = m - 1;
        const monthName = MONTH_NAMES[mIdx] ?? ym;
        const netRevenue = Number((data.revenue - data.returnedRevenue).toFixed(2));
        const prevYearNetRevenue = Number((data.prevYearRevenue - data.prevYearReturnedRevenue).toFixed(2));
        const revenueDiff = netRevenue - prevYearNetRevenue;
        const revenueGrowthPct = prevYearNetRevenue > 0
          ? ((netRevenue - prevYearNetRevenue) / prevYearNetRevenue) * 100
          : null;

        return {
          key: ym,
          label: `${monthName} ${y}`,
          axisLabel: monthName.slice(0, 3),
          revenue: data.revenue,
          returnedRevenue: data.returnedRevenue,
          netRevenue,
          prevYearRevenue: data.prevYearRevenue,
          prevYearReturnedRevenue: data.prevYearReturnedRevenue,
          prevYearNetRevenue,
          units: data.units,
          returnedUnits: data.returnedUnits,
          netUnits: data.units - data.returnedUnits,
          prevYearUnits: data.prevYearUnits,
          prevYearNetUnits: data.prevYearUnits - data.prevYearReturnedUnits,
          revenueGrowthPct,
          revenueDiff,
        };
      });
    }
    if (granularity === "week") {
      return summary.byWeek.map((row) => {
        const netRevenue = row.netRevenue ?? Number((row.revenue - (row.returnedRevenue || 0)).toFixed(2));
        const prevYearNetRevenue = row.prevYearNetRevenue ?? Number((row.prevYearRevenue - (row.prevYearReturnedRevenue || 0)).toFixed(2));
        return {
          key: row.weekStart,
          weekEnd: row.weekEnd,
          label: `${shortDate(row.weekStart)} – ${shortDate(row.weekEnd)}`,
          axisLabel: shortDate(row.weekStart),
          revenue: row.revenue,
          returnedRevenue: row.returnedRevenue || 0,
          netRevenue,
          prevYearRevenue: row.prevYearRevenue,
          prevYearReturnedRevenue: row.prevYearReturnedRevenue || 0,
          prevYearNetRevenue,
          units: row.units,
          returnedUnits: row.returnedUnits || 0,
          netUnits: row.netUnits ?? (row.units - (row.returnedUnits || 0)),
          prevYearUnits: row.prevYearUnits,
          prevYearNetUnits: row.prevYearNetUnits ?? (row.prevYearUnits - (row.prevYearReturnedUnits || 0)),
          orders: row.orders,
          returnsCount: row.returnsCount || 0,
          revenueGrowthPct: row.revenueGrowthPct,
          revenueDiff: netRevenue - prevYearNetRevenue,
        };
      });
    }
    return summary.byDay.map((row) => {
      const netRevenue = row.netRevenue ?? Number((row.revenue - (row.returnedRevenue || 0)).toFixed(2));
      const prevYearNetRevenue = row.prevYearNetRevenue ?? Number((row.prevYearRevenue - (row.prevYearReturnedRevenue || 0)).toFixed(2));
      return {
        key: row.date,
        date: row.date,
        prevYearDate: row.prevYearDate,
        label: fullDisplayDate(row.date),
        axisLabel: shortDate(row.date),
        revenue: row.revenue,
        returnedRevenue: row.returnedRevenue || 0,
        netRevenue,
        prevYearRevenue: row.prevYearRevenue,
        prevYearReturnedRevenue: row.prevYearReturnedRevenue || 0,
        prevYearNetRevenue,
        units: row.units,
        returnedUnits: row.returnedUnits || 0,
        netUnits: row.netUnits ?? (row.units - (row.returnedUnits || 0)),
        prevYearUnits: row.prevYearUnits,
        prevYearNetUnits: row.prevYearNetUnits ?? (row.prevYearUnits - (row.prevYearReturnedUnits || 0)),
        revenueGrowthPct: row.revenueGrowthPct,
        revenueDiff: row.revenueDiff,
      };
    });
  }, [summary, granularity]);

  const chartData: ChartRow[] = useMemo(() => {
    if (!report || chartRows.length === 0) return chartRows;
    const weekStarts = (summary?.byWeek ?? []).map((w) => w.weekStart).sort();
    const bucketOf = (date: string) => {
      if (granularity === "month") return date.slice(0, 7);
      if (granularity === "day") return date;
      let key = weekStarts[0] ?? date;
      for (const start of weekStarts) {
        if (start <= date) key = start;
        else break;
      }
      return key;
    };

    const totals = new Map<string, Record<string, number>>();
    for (const def of barChannels) {
      const days = report.summaries[def.summaryKey]?.byDay ?? [];
      for (const day of days) {
        const value = chartMetric === "net"
          ? day.netRevenue ?? day.revenue - (day.returnedRevenue || 0)
          : day.revenue;
        const bucket = totals.get(bucketOf(day.date)) ?? {};
        totals.set(bucketOf(day.date), { ...bucket, [def.field]: (bucket[def.field] ?? 0) + value });
      }
    }

    return chartRows.map((row) => {
      const bucket = totals.get(row.key) ?? {};
      const stacks = Object.fromEntries(
        barChannels.map((def) => [`bar_${def.field}`, Number((bucket[def.field] ?? 0).toFixed(2))]),
      );
      return { ...row, ...stacks };
    });
  }, [report, summary, chartRows, barChannels, granularity, chartMetric]);

  const lastDataDay = chartData.length ? chartData[chartData.length - 1].key : "";
  const firstDataDay = chartData.length ? chartData[0].key : "";
  const visibleChartData: ChartRow[] = useMemo(() => {
    if (granularity !== "day" || isCustomFilter) return chartData;
    if (dayPreset !== null) {
      const from = shiftIsoDate(lastDataDay, -(dayPreset - 1));
      return chartData.filter((row) => row.key >= from);
    }
    return chartData.filter((row) => (!dayFrom || row.key >= dayFrom) && (!dayTo || row.key <= dayTo));
  }, [chartData, granularity, isCustomFilter, dayPreset, dayFrom, dayTo, lastDataDay]);

  const applyDayPreset = (days: number | null) => {
    setDayPreset(days);
    if (days === null) {
      setDayFrom("");
      setDayTo("");
    }
  };

  const handleSelectRow = (row: ChartRow) => {
    if (selectedPeriod?.key === row.key) {
      setSelectedPeriod(null);
      return;
    }

    if (granularity === "month") {
      const ym = row.key; // "2026-03"
      const [year, month] = ym.split("-").map(Number);
      const start = new Date(Date.UTC(year, month - 1, 1)).toISOString();
      const end = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999)).toISOString();
      setSelectedPeriod({
        key: row.key,
        label: `Mes de ${row.label}`,
        start,
        end,
        type: "month",
      });
    } else if (granularity === "day") {
      const d = row.date || row.key;
      setSelectedPeriod({
        key: row.key,
        label: fullDisplayDate(d),
        start: d,
        end: d,
        type: "day",
      });
    } else {
      const start = row.key;
      const end = row.weekEnd || addDays(start, 6);
      setSelectedPeriod({
        key: row.key,
        label: `Semana ${row.label}`,
        start,
        end,
        type: "week",
      });
    }

    setTimeout(() => {
      const el = document.getElementById("sales-period-detail");
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    }, 100);
  };

  const netRevenue = summary ? (summary.netRevenue ?? (summary.totalRevenue - (summary.returnedRevenue || 0))) : 0;
  const globalNetRevenue = useMemo(() => {
    const g = report?.summaries[GLOBAL_CHANNEL];
    return g ? (g.netRevenue ?? (g.totalRevenue - (g.returnedRevenue || 0))) : 0;
  }, [report]);
  const selectedChannelWeightPct =
    channel !== GLOBAL_CHANNEL && globalNetRevenue > 0 ? (netRevenue / globalNetRevenue) * 100 : null;
  const visibleNetRevenueTotal = useMemo(
    () => visibleChartData.reduce((acc, row) => acc + row.netRevenue, 0),
    [visibleChartData]
  );
  const totalFulfillmentUnits = useMemo(
    () => (summary?.byFulfillment ?? []).reduce((acc, row) => acc + row.units, 0),
    [summary]
  );
  const topProductsNetSharePct = useMemo(() => {
    if (!summary?.topProducts?.length || netRevenue <= 0) return 0;
    const sumTop = summary.topProducts.reduce(
      (acc, p) => acc + (p.netRevenue ?? (p.revenue - (p.returnedRevenue || 0))),
      0
    );
    return (sumTop / netRevenue) * 100;
  }, [summary, netRevenue]);
  const returnedRevenue = summary?.returnedRevenue || 0;
  const returnedUnits = summary?.returnedUnits || 0;
  const netUnits = summary ? (summary.netUnits ?? (summary.totalUnits - returnedUnits)) : 0;
  const prevNetRevenue = summary
    ? (summary.prevYearNetRevenue ?? ((summary.prevYearTotalRevenue ?? 0) - (summary.prevYearReturnedRevenue || 0)))
    : 0;
  const prevGrossRevenue = summary?.prevYearTotalRevenue ?? 0;
  const prevReturnedRevenue = summary?.prevYearReturnedRevenue ?? 0;
  const prevNetUnits = summary
    ? (summary.prevYearNetUnits ?? ((summary.prevYearTotalUnits ?? 0) - (summary.prevYearReturnedUnits || 0)))
    : 0;
  const netRevDiff = netRevenue - prevNetRevenue;
  const netRevPct = summary?.revenueGrowthYoY ?? calcPctChange(netRevenue, prevNetRevenue);
  const grossRevDiff = (summary?.totalRevenue ?? 0) - prevGrossRevenue;
  const grossRevPct = calcPctChange(summary?.totalRevenue ?? 0, prevGrossRevenue);
  const returnedRevDiff = returnedRevenue - prevReturnedRevenue;
  const returnedRevPct = calcPctChange(returnedRevenue, prevReturnedRevenue);
  const netUnitsDiff = netUnits - prevNetUnits;
  const netUnitsPct = summary?.unitsGrowthYoY ?? calcPctChange(netUnits, prevNetUnits);
  const signedEur = (v: number) => `${v > 0 ? "+" : ""}${currency(v)}`;
  const signedInt = (v: number) => `${v > 0 ? "+" : ""}${number(v)}`;

  return (
    <main className="mx-auto max-w-[1600px] px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-4 pb-6 border-b border-slate-800">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
                <span className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 text-lg">
                  📈
                </span>
                Ventas y Rendimiento Multicanal
              </h1>
              <span className="text-xs px-2.5 py-1 rounded-full font-medium border bg-indigo-500/10 text-indigo-400 border-indigo-500/30 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-pulse" />
                Comparativa YoY + Devoluciones
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-400">
              {channel === GLOBAL_CHANNEL
                ? "Métricas consolidadas de facturación global (Amazon, PrestaShop y Cdiscount) comparadas con 2025."
                : `Métricas de facturación para ${channelLabel(channel)} comparadas con el año anterior (2025).`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-400">Periodo:</span>
            <select
              value={period}
              onChange={(e) => handlePeriodChange(e.target.value)}
              className="rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
            >
              <option value="2026">Todo el año 2026</option>
              <option value="this_month">Mes actual ({MONTH_NAMES[new Date().getUTCMonth()]})</option>
              <option value="last_30d">Últimos 30 días</option>
              <option value="custom_range">📅 Rango personalizado (Desde – Hasta)</option>
              <option value="multi_month">🗓️ Seleccionar varios meses</option>
              <optgroup label="Un mes concreto">
                {monthOptions().map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </optgroup>
            </select>
            <button
              type="button"
              onClick={() => handlePeriodChange("custom_range")}
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                period === "custom_range"
                  ? "bg-indigo-600 text-white border-indigo-500"
                  : "bg-slate-900 text-slate-300 border-slate-800 hover:bg-slate-800"
              }`}
            >
              📅 Rango custom
            </button>
            <button
              type="button"
              onClick={() => handlePeriodChange("multi_month")}
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                period === "multi_month"
                  ? "bg-indigo-600 text-white border-indigo-500"
                  : "bg-slate-900 text-slate-300 border-slate-800 hover:bg-slate-800"
              }`}
            >
              🗓️ Varios meses
            </button>
          </div>
        </div>

        {/* Custom Date Range Picker Bar */}
        {period === "custom_range" && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-500/30 bg-indigo-950/20 px-4 py-3 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-semibold text-indigo-300">Rango personalizado:</span>
              <label className="flex items-center gap-1.5 text-slate-300">
                <span>Desde</span>
                <input
                  type="date"
                  value={customFrom}
                  min={yearBounds.min}
                  max={customTo || yearBounds.max}
                  onChange={(e) => {
                    setCustomFrom(e.target.value);
                    setSelectedPeriod(null);
                  }}
                  className="rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1 text-slate-100 focus:border-indigo-500 focus:outline-none"
                />
              </label>
              <label className="flex items-center gap-1.5 text-slate-300">
                <span>Hasta</span>
                <input
                  type="date"
                  value={customTo}
                  min={customFrom || yearBounds.min}
                  max={yearBounds.max}
                  onChange={(e) => {
                    setCustomTo(e.target.value);
                    setSelectedPeriod(null);
                  }}
                  className="rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1 text-slate-100 focus:border-indigo-500 focus:outline-none"
                />
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { label: "Últimos 7d", from: shiftIsoDate(yearBounds.max, -6), to: yearBounds.max },
                { label: "Últimos 14d", from: shiftIsoDate(yearBounds.max, -13), to: yearBounds.max },
                { label: "Últimos 30d", from: shiftIsoDate(yearBounds.max, -29), to: yearBounds.max },
                { label: "Black Friday (20 Nov–2 Dic)", from: "2026-11-20", to: "2026-12-02" },
                { label: "Q4 (Oct–Dic)", from: "2026-10-01", to: yearBounds.max },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setCustomFrom(preset.from < yearBounds.min ? yearBounds.min : preset.from);
                    setCustomTo(preset.to > yearBounds.max ? yearBounds.max : preset.to);
                    setSelectedPeriod(null);
                  }}
                  className="rounded-md border border-slate-700 bg-slate-900/80 px-2 py-1 text-[11px] text-slate-300 hover:border-indigo-400 hover:text-white transition"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Multi-Month Picker Bar */}
        {period === "multi_month" && (
          <div className="space-y-2.5 rounded-xl border border-indigo-500/30 bg-indigo-950/20 px-4 py-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-indigo-300">
                Selecciona uno o varios meses ({selectedMonths.length} seleccionados):
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { label: "Q1 (Ene–Mar)", months: ["2026-01", "2026-02", "2026-03"] },
                  { label: "Q2 (Abr–Jun)", months: ["2026-04", "2026-05", "2026-06"] },
                  { label: "Q3 (Jul–Sep)", months: ["2026-07", "2026-08", "2026-09"] },
                  { label: "Q4 (Oct–Dic)", months: ["2026-10", "2026-11", "2026-12"] },
                  { label: "1er Sem", months: ["2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06"] },
                  { label: "2º Sem", months: ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"] },
                  {
                    label: "Todos",
                    months: Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, "0")}`),
                  },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setSelectedMonths(preset.months);
                      setSelectedPeriod(null);
                    }}
                    className="rounded-md border border-slate-700 bg-slate-900/80 px-2 py-1 text-[11px] text-slate-300 hover:border-indigo-400 hover:text-white transition"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {MONTH_NAMES.map((mName, idx) => {
                const ym = `2026-${String(idx + 1).padStart(2, "0")}`;
                const active = selectedMonths.includes(ym);
                return (
                  <button
                    key={ym}
                    type="button"
                    onClick={() => {
                      setSelectedMonths((prev) => {
                        if (prev.includes(ym)) {
                          return prev.length > 1 ? prev.filter((x) => x !== ym) : prev;
                        }
                        return [...prev, ym].sort();
                      });
                      setSelectedPeriod(null);
                    }}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? "bg-indigo-600 text-white border-indigo-400 shadow-sm"
                        : "bg-slate-950/70 text-slate-400 border-slate-800 hover:text-slate-200 hover:border-slate-700"
                    }`}
                  >
                    {mName.slice(0, 3)}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Marketplace Switcher Tabs */}
        <div className="flex flex-wrap items-center gap-2 pt-2">
          <button
            type="button"
            onClick={() => setChannel(GLOBAL_CHANNEL)}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all border ${
              channel === GLOBAL_CHANNEL
                ? "bg-indigo-600 text-white border-indigo-500 shadow-sm shadow-indigo-500/20"
                : "bg-slate-900/80 text-slate-300 border-slate-800 hover:bg-slate-800 hover:text-slate-50"
            }`}
          >
            <span>🌐 Total Global</span>
            {report?.summaries[GLOBAL_CHANNEL] && (
              <>
                <span className={`px-1.5 py-0.2 rounded text-[10px] font-bold ${channel === GLOBAL_CHANNEL ? "bg-indigo-700 text-white" : "bg-slate-800 text-slate-400"}`}>
                  {currency(report.summaries[GLOBAL_CHANNEL].totalRevenue)}
                </span>
                {report.summaries[GLOBAL_CHANNEL].revenueGrowthYoY !== undefined && report.summaries[GLOBAL_CHANNEL].revenueGrowthYoY !== null && (
                  <DeltaBadge pct={report.summaries[GLOBAL_CHANNEL].revenueGrowthYoY} compact />
                )}
              </>
            )}
          </button>

          {/* Amazon Master Button & Country Selector */}
          <div className="flex items-center gap-1 bg-slate-900/60 p-1 rounded-lg border border-slate-800">
            <button
              type="button"
              onClick={() => setChannel(AMAZON_GLOBAL_CHANNEL)}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold transition-all ${
                channel === AMAZON_GLOBAL_CHANNEL
                  ? "bg-amber-500 text-slate-950 font-bold shadow-sm shadow-amber-500/20"
                  : channel.startsWith("Amazon") || channel === "Non-Amazon"
                  ? "bg-amber-500/20 text-amber-300 hover:bg-amber-500/30"
                  : "text-slate-300 hover:bg-slate-800 hover:text-slate-50"
              }`}
            >
              <span>🛒 Amazon (Todos los Países)</span>
              {report?.summaries[AMAZON_GLOBAL_CHANNEL] && (
                <>
                  <span className={`px-1.5 py-0.2 rounded text-[10px] font-bold ${channel === AMAZON_GLOBAL_CHANNEL ? "bg-amber-600 text-white" : "bg-slate-800 text-slate-400"}`}>
                    {currency(report.summaries[AMAZON_GLOBAL_CHANNEL].totalRevenue)}
                  </span>
                  {report.summaries[AMAZON_GLOBAL_CHANNEL].revenueGrowthYoY !== undefined && report.summaries[AMAZON_GLOBAL_CHANNEL].revenueGrowthYoY !== null && (
                    <DeltaBadge pct={report.summaries[AMAZON_GLOBAL_CHANNEL].revenueGrowthYoY} compact />
                  )}
                </>
              )}
            </button>

            <select
              value={channel.startsWith("Amazon") || channel === "Non-Amazon" || channel === AMAZON_GLOBAL_CHANNEL ? channel : ""}
              onChange={(e) => {
                if (e.target.value) setChannel(e.target.value);
              }}
              disabled={!report}
              aria-label="Seleccionar país de Amazon"
              className={`rounded-md border px-2.5 py-1 text-xs focus:outline-none transition-all ${
                channel !== GLOBAL_CHANNEL && (channel.startsWith("Amazon") || channel === "Non-Amazon" || channel === AMAZON_GLOBAL_CHANNEL)
                  ? "bg-amber-500/15 border-amber-500/40 text-amber-200 font-semibold"
                  : "bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700"
              }`}
            >
              <option value={AMAZON_GLOBAL_CHANNEL}>🌍 Todos los países de Amazon</option>
              {report?.availableChannels.filter((c) => c.startsWith("Amazon") || c === "Non-Amazon").map((ch) => {
                const chSum = report.summaries[ch];
                const yoy = chSum?.revenueGrowthYoY;
                const yoyTxt = yoy !== undefined && yoy !== null ? ` · ${yoy > 0 ? "+" : ""}${yoy.toFixed(1)}%` : "";
                return (
                  <option key={ch} value={ch}>
                    {channelLabel(ch)} {chSum ? `(${currency(chSum.totalRevenue)}${yoyTxt})` : ""}
                  </option>
                );
              })}
            </select>
          </div>

          {/* PrestaShop */}
          {report?.availableChannels.includes("PrestaShop") && (
            <button
              type="button"
              onClick={() => setChannel("PrestaShop")}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all border ${
                channel === "PrestaShop"
                  ? "bg-emerald-600 text-white border-emerald-500 shadow-sm shadow-emerald-500/20"
                  : "bg-slate-900/80 text-slate-300 border-slate-800 hover:bg-slate-800 hover:text-slate-50"
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              <span>PrestaShop</span>
              {report?.summaries["PrestaShop"] && (
                <>
                  <span className={`px-1.5 py-0.2 rounded text-[10px] font-bold ${channel === "PrestaShop" ? "bg-emerald-700 text-white" : "bg-slate-800 text-slate-400"}`}>
                    {currency(report.summaries["PrestaShop"].totalRevenue)}
                  </span>
                  {report.summaries["PrestaShop"].revenueGrowthYoY !== undefined && report.summaries["PrestaShop"].revenueGrowthYoY !== null && (
                    <DeltaBadge pct={report.summaries["PrestaShop"].revenueGrowthYoY} compact />
                  )}
                </>
              )}
            </button>
          )}

          {/* Cdiscount */}
          {report?.availableChannels.includes("Cdiscount") && (
            <button
              type="button"
              onClick={() => setChannel("Cdiscount")}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all border ${
                channel === "Cdiscount"
                  ? "bg-rose-600 text-white border-rose-500 shadow-sm shadow-rose-500/20"
                  : "bg-slate-900/80 text-slate-300 border-slate-800 hover:bg-slate-800 hover:text-slate-50"
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-rose-400" />
              <span>Cdiscount</span>
              {report?.summaries["Cdiscount"] && (
                <>
                  <span className={`px-1.5 py-0.2 rounded text-[10px] font-bold ${channel === "Cdiscount" ? "bg-rose-700 text-white" : "bg-slate-800 text-slate-400"}`}>
                    {currency(report.summaries["Cdiscount"].totalRevenue)}
                  </span>
                  {report.summaries["Cdiscount"].revenueGrowthYoY !== undefined && report.summaries["Cdiscount"].revenueGrowthYoY !== null && (
                    <DeltaBadge pct={report.summaries["Cdiscount"].revenueGrowthYoY} compact />
                  )}
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {loading && (
        <div className="mt-10 flex items-center gap-3 text-slate-400 py-12 justify-center">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-slate-700 border-t-indigo-400" />
          <span>Cargando métricas de ventas, devoluciones y comparativa interanual...</span>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-lg bg-red-950/40 border border-red-800 text-red-300 text-sm">
          Error: {error}
        </div>
      )}

      {summary && !loading && (
        <>
          {/* Main KPI StatCards Grid (6 Cards) */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-6">
            <StatCard
              label="Facturación Neta"
              value={currencyFull(netRevenue)}
              subtitle={
                selectedChannelWeightPct !== null
                  ? `Peso global: ${selectedChannelWeightPct.toFixed(1)}% del total`
                  : "Bruta - Devoluciones"
              }
              comparison={
                prevNetRevenue > 0
                  ? {
                      pct: netRevPct,
                      deltaText: signedEur(netRevDiff),
                      prevText: `2025: ${currency(prevNetRevenue)}`,
                    }
                  : undefined
              }
              accent="emerald"
            />
            <StatCard
              label="Facturación Bruta"
              value={currencyFull(summary.totalRevenue)}
              subtitle={
                isCustomFilter
                  ? `${summary.byDay.length} días en selección`
                  : `${number(summary.uniqueOrders)} pedidos`
              }
              comparison={
                prevGrossRevenue > 0
                  ? {
                      pct: grossRevPct,
                      deltaText: signedEur(grossRevDiff),
                      prevText: `2025: ${currency(prevGrossRevenue)}`,
                    }
                  : undefined
              }
              accent="indigo"
            />
            <StatCard
              label="Devoluciones"
              value={`-${currencyFull(returnedRevenue)}`}
              subtitle={`${number(returnedUnits)} uds devueltas (${summary.returnRateUnits?.toFixed(1) ?? "0"}%)`}
              comparison={
                prevReturnedRevenue > 0
                  ? {
                      pct: returnedRevPct,
                      deltaText: signedEur(returnedRevDiff),
                      prevText: `2025: -${currency(prevReturnedRevenue)}`,
                      invertColors: true,
                    }
                  : undefined
              }
              accent="rose"
            />
            <StatCard
              label="Unidades Netas"
              value={number(netUnits)}
              subtitle={`${number(summary.totalUnits)} uds brutas`}
              comparison={
                prevNetUnits > 0
                  ? {
                      pct: netUnitsPct,
                      deltaText: `${signedInt(netUnitsDiff)} uds`,
                      prevText: `2025: ${number(prevNetUnits)} uds`,
                    }
                  : undefined
              }
              accent="blue"
            />
            <StatCard
              label="Facturación 2025 (Neta)"
              value={currencyFull(prevNetRevenue)}
              subtitle={`${number(prevNetUnits)} uds netas · ${number(summary.prevYearTotalUnits ?? 0)} brutas`}
              comparison={{
                text: `Bruta 2025: ${currency(prevGrossRevenue)}`,
                positive: null,
              }}
              accent="slate"
            />
            <StatCard
              label={isCustomFilter ? "Precio medio / ud (Neto)" : "Ticket medio (Neto)"}
              value={
                isCustomFilter
                  ? netUnits > 0
                    ? currencyFull(netRevenue / netUnits)
                    : "-"
                  : summary.uniqueOrders
                  ? currencyFull(netRevenue / summary.uniqueOrders)
                  : "-"
              }
              subtitle={
                isCustomFilter
                  ? summary.totalUnits > 0
                    ? `Bruto: ${currencyFull(summary.totalRevenue / summary.totalUnits)}/ud`
                    : undefined
                  : summary.uniqueOrders
                  ? `Bruto: ${currencyFull(summary.totalRevenue / summary.uniqueOrders)}`
                  : undefined
              }
              comparison={
                netUnits > 0 && prevNetUnits > 0
                  ? {
                      pct: calcPctChange(netRevenue / netUnits, prevNetRevenue / prevNetUnits),
                      deltaText: `${currencyFull(netRevenue / netUnits)}/ud`,
                      prevText: `2025: ${currencyFull(prevNetRevenue / prevNetUnits)}/ud`,
                    }
                  : undefined
              }
              accent="amber"
            />
          </div>

          {/* Breakdown Pills (hidden on client-side custom slices where per-day tax/promo breakdown isn't stored) */}
          {!isCustomFilter ? (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-7">
              {[
                ["Producto", summary.productRevenue, "text-slate-200"],
                ["Envíos", summary.shippingRevenue, "text-slate-200"],
                ["IVA producto", summary.productTax, "text-slate-200"],
                ["IVA envío", summary.shippingTax, "text-slate-200"],
                ["Promociones", summary.promotions, "text-amber-400"],
                ["Devoluciones", -returnedRevenue, "text-rose-400 font-semibold"],
                ["Otros", summary.customerReimbursements, "text-slate-200"],
              ].map(([label, value, colorClass]) => {
                const numVal = Number(value || 0);
                const weightPct =
                  summary.totalRevenue > 0 ? (Math.abs(numVal) / summary.totalRevenue) * 100 : 0;
                return (
                  <div
                    key={String(label)}
                    className={`rounded-lg border p-3 ${
                      label === "Devoluciones"
                        ? "border-rose-900/50 bg-rose-950/20"
                        : "border-slate-800 bg-slate-900/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <p className="text-[11px] text-slate-400">{label}</p>
                      <span className="text-[10px] font-mono text-slate-400">
                        {numVal < 0 ? "-" : ""}
                        {weightPct.toFixed(1)}%
                      </span>
                    </div>
                    <p className={`mt-1 text-sm font-mono ${colorClass}`}>
                      {currencyFull(numVal)}
                    </p>
                    <div className="mt-2 h-1 w-full rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          label === "Devoluciones"
                            ? "bg-rose-500"
                            : label === "Promociones"
                            ? "bg-amber-400"
                            : "bg-indigo-400"
                        }`}
                        style={{ width: `${Math.min(100, Math.max(0, weightPct))}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-lg border border-slate-800 bg-slate-900/40 px-4 py-2.5 text-xs text-slate-400">
              Filtro personalizado activo (<strong className="text-slate-200">{currentPeriodLabel}</strong> · {summary.byDay.length} días): KPIs, comparativa 2026 vs 2025 (Global, Canales y Países), gráfico y tablas reflejan exactamente las fechas seleccionadas. Haz clic en cualquier día, semana o mes del desglose para ver sus pedidos y productos.
            </div>
          )}

          {/* Dedicated YoY 2026 vs 2025 Panel: Global, by Channel, and by Country */}
          {report && (
            <YoYComparisonPanel
              summaries={report.summaries}
              availableChannels={report.availableChannels}
              selectedChannel={channel}
              onSelectChannel={setChannel}
              metric={chartMetric}
              onMetricChange={setChartMetric}
              periodLabel={currentPeriodLabel}
            />
          )}

          {/* Trend & Chart Card */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-6 shadow-sm">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-300 flex items-center gap-2">
                  <span>Tendencia de Facturación</span>
                  <span className={`text-[11px] px-2 py-0.5 rounded font-mono ${
                    chartMetric === "net"
                      ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                      : "bg-indigo-500/10 text-indigo-400 border border-indigo-500/20"
                  }`}>
                    {chartMetric === "net" ? "Facturación Neta" : "Facturación Bruta"}
                  </span>
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  {granularity === "month"
                    ? "Desglose mensual comparado mes a mes con 2025."
                    : granularity === "week"
                    ? "Desglose semanal comparado semana a semana con 2025."
                    : "Desglose diario comparado con el mismo día de 2025."}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {/* Metric Selector: Net vs Gross */}
                <div className="inline-flex rounded-lg border border-slate-800 bg-slate-950 p-1 text-xs">
                  <button
                    type="button"
                    onClick={() => setChartMetric("net")}
                    className={`rounded-md px-2.5 py-1 transition-colors font-medium ${
                      chartMetric === "net"
                        ? "bg-emerald-600 text-white shadow-sm"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    Neta
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartMetric("gross")}
                    className={`rounded-md px-2.5 py-1 transition-colors font-medium ${
                      chartMetric === "gross"
                        ? "bg-indigo-600 text-white shadow-sm"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    Bruta
                  </button>
                </div>

                {/* YoY Toggle */}
                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer bg-slate-950 px-3 py-1.5 rounded-lg border border-slate-800 hover:border-slate-700 transition-colors">
                  <input
                    type="checkbox"
                    checked={compareYoY}
                    onChange={(e) => setCompareYoY(e.target.checked)}
                    className="rounded border-slate-700 bg-slate-900 text-indigo-600 focus:ring-0 cursor-pointer"
                  />
                  <span>Comparar 2025</span>
                </label>

                {/* Month / Week / Day Switch */}
                <div className="inline-flex rounded-lg border border-slate-800 bg-slate-950 p-1 text-xs">
                  <button
                    type="button"
                    onClick={() => setGranularity("month")}
                    className={`rounded-md px-3 py-1 transition-colors font-medium ${
                      granularity === "month" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    Mensual
                  </button>
                  <button
                    type="button"
                    onClick={() => setGranularity("week")}
                    className={`rounded-md px-3 py-1 transition-colors font-medium ${
                      granularity === "week" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    Semanal
                  </button>
                  <button
                    type="button"
                    onClick={() => setGranularity("day")}
                    className={`rounded-md px-3 py-1 transition-colors font-medium ${
                      granularity === "day" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    Diario
                  </button>
                </div>
              </div>
            </div>

            {granularity === "day" && (
              <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
                <span className="text-slate-500 font-medium">Rango:</span>
                <div className="flex items-center rounded-lg border border-slate-800 bg-slate-950 p-0.5">
                  {DAY_WINDOW_PRESETS.map((days) => (
                    <button
                      key={days}
                      type="button"
                      onClick={() => applyDayPreset(days)}
                      className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                        dayPreset === days ? "bg-slate-50 text-slate-900" : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      {days} días
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => applyDayPreset(null)}
                    className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                      dayPreset === null && !dayFrom && !dayTo ? "bg-slate-50 text-slate-900" : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    Todo
                  </button>
                </div>
                <label className="flex items-center gap-1.5 text-slate-500">
                  Desde
                  <input
                    type="date"
                    value={dayPreset !== null ? shiftIsoDate(lastDataDay || "2026-01-01", -(dayPreset - 1)) : dayFrom}
                    min={firstDataDay}
                    max={dayTo || lastDataDay}
                    onChange={(event) => {
                      setDayPreset(null);
                      setDayFrom(event.target.value);
                      if (dayPreset !== null) setDayTo(lastDataDay);
                    }}
                    className="rounded-md border border-slate-800 bg-slate-900 px-2 py-1 text-slate-200"
                  />
                </label>
                <label className="flex items-center gap-1.5 text-slate-500">
                  Hasta
                  <input
                    type="date"
                    value={dayPreset !== null ? lastDataDay : dayTo}
                    min={dayFrom || firstDataDay}
                    max={lastDataDay}
                    onChange={(event) => {
                      if (dayPreset !== null) setDayFrom(shiftIsoDate(lastDataDay, -(dayPreset - 1)));
                      setDayPreset(null);
                      setDayTo(event.target.value);
                    }}
                    className="rounded-md border border-slate-800 bg-slate-900 px-2 py-1 text-slate-200"
                  />
                </label>
              </div>
            )}

            {/* Stacked bars per channel + dashed previous-year line */}
            <div className="mt-6 h-72 sm:h-80">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={visibleChartData}
                  margin={{ top: 8, right: 8, left: 8, bottom: 0 }}
                  className="cursor-pointer"
                  onClick={(state) => {
                    if (state && state.activePayload && state.activePayload.length > 0) {
                      const row = state.activePayload[0].payload as ChartRow;
                      handleSelectRow(row);
                    }
                  }}
                >
                  <CartesianGrid vertical={false} stroke="#ececec" />
                  <XAxis
                    dataKey="axisLabel"
                    tick={{ fill: "#64748b", fontSize: 11 }}
                    axisLine={{ stroke: "#d4d4d4" }}
                    tickLine={false}
                    interval={granularity === "day" ? Math.max(0, Math.ceil(visibleChartData.length / 31) - 1) : 0}
                  />
                  <YAxis
                    tick={{ fill: "#64748b", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(value: number) => currency(value)}
                    width={64}
                  />
                  <Tooltip content={<ChartTooltip showNet={chartMetric === "net"} channels={barChannels} />} cursor={{ fill: "rgba(99,102,241,0.08)" }} />
                  <Legend
                    verticalAlign="top"
                    align="right"
                    wrapperStyle={{ paddingBottom: 12, fontSize: 11 }}
                    formatter={(value) => {
                      const def = barChannels.find((d) => `bar_${d.field}` === value);
                      const label = def
                        ? def.label
                        : value === "prevYearNetRevenue" || value === "prevYearRevenue"
                        ? `2025 (${chartMetric === "net" ? "Neta" : "Bruta"})`
                        : String(value);
                      return <span className="text-xs text-slate-300">{label}</span>;
                    }}
                  />
                  {barChannels.map((def, index) => (
                    <Bar
                      key={def.field}
                      dataKey={`bar_${def.field}`}
                      name={`bar_${def.field}`}
                      stackId="sales"
                      fill={def.color}
                      maxBarSize={56}
                      radius={index === barChannels.length - 1 ? [3, 3, 0, 0] : [0, 0, 0, 0]}
                      cursor="pointer"
                    />
                  ))}
                  {compareYoY && (
                    <Line
                      type="monotone"
                      dataKey={chartMetric === "net" ? "prevYearNetRevenue" : "prevYearRevenue"}
                      name={chartMetric === "net" ? "prevYearNetRevenue" : "prevYearRevenue"}
                      stroke="#525252"
                      strokeWidth={1.5}
                      strokeDasharray="4 4"
                      dot={false}
                      activeDot={{ r: 4, cursor: "pointer" }}
                    />
                  )}
                </ComposedChart>
              </ResponsiveContainer>
            </div>

            {/* Interactive Selected Period Detail Dropdown/Panel */}
            {selectedPeriod && (
              <div id="sales-period-detail" className="mt-6 pt-6 border-t border-slate-800/80">
                <PeriodSalesDetail
                  title={selectedPeriod.label}
                  data={periodDetail}
                  loading={periodLoading}
                  error={periodError}
                  onClose={() => setSelectedPeriod(null)}
                />
              </div>
            )}

            {/* Scrollable Compact Breakdown Table with Sticky Header */}
            <div className="mt-8 border-t border-slate-800/80 pt-6">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                  Tabla de Desglose {granularity === "month" ? "Mensual" : granularity === "week" ? "Semanal" : "Día a Día"} ({visibleChartData.length} registros)
                </h3>
                <span className="text-[11px] text-slate-500">
                  Haz clic en cualquier fila o en &quot;Ver detalle&quot; para desplegar sus pedidos y devoluciones
                </span>
              </div>
              <div className="overflow-x-auto overflow-y-auto max-h-80 rounded-lg border border-slate-800 bg-slate-950/40">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-slate-950 text-slate-400 font-semibold uppercase tracking-wider border-b border-slate-800 z-10">
                    <tr>
                      <th className="py-2.5 px-4">{granularity === "month" ? "Mes" : granularity === "week" ? "Semana" : "Fecha"}</th>
                      <th className="py-2.5 px-4 text-right">Fact. Bruta 2026</th>
                      <th className="py-2.5 px-4 text-right">Devoluciones</th>
                      <th className="py-2.5 px-4 text-right font-bold text-emerald-400">Fact. Neta 2026</th>
                      <th className="py-2.5 px-4 text-right">Peso %</th>
                      {compareYoY && <th className="py-2.5 px-4 text-right">Fact. Neta 2025</th>}
                      {compareYoY && <th className="py-2.5 px-4 text-right">Var. € YoY</th>}
                      <th className="py-2.5 px-4 text-right">Uds Netas</th>
                      {compareYoY && <th className="py-2.5 px-4 text-right">Uds 2025</th>}
                      {compareYoY && <th className="py-2.5 px-4 text-right">Var. Uds YoY</th>}
                      <th className="py-2.5 px-4 text-center">Detalle</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {[...visibleChartData].reverse().map((row) => {
                      const prevNetRevRow = row.prevYearNetRevenue ?? row.prevYearRevenue ?? 0;
                      const prevNetUnitsRow = row.prevYearNetUnits ?? row.prevYearUnits ?? 0;
                      const revDiffRow = row.netRevenue - prevNetRevRow;
                      const growth = row.revenueGrowthPct ?? calcPctChange(row.netRevenue, prevNetRevRow);
                      const unitsDiffRow = row.netUnits - prevNetUnitsRow;
                      const unitsGrowth = calcPctChange(row.netUnits, prevNetUnitsRow);
                      const isSelected = selectedPeriod?.key === row.key;

                      return (
                        <tr
                          key={row.key}
                          onClick={() => handleSelectRow(row)}
                          className={`cursor-pointer transition-colors ${
                            isSelected
                              ? "bg-indigo-950/40 border-l-4 border-indigo-500"
                              : "hover:bg-slate-800/30"
                          }`}
                        >
                          <td className="py-2 px-4 font-medium text-slate-200">
                            <div className="flex items-center gap-2">
                              {isSelected && <span className="text-indigo-400 text-xs">●</span>}
                              <span>{row.label}</span>
                            </div>
                            {granularity === "day" && row.prevYearDate && compareYoY && (
                              <div className="text-[10px] text-slate-500 pl-3.5">
                                vs {shortDate(row.prevYearDate)} 2025
                              </div>
                            )}
                          </td>
                          <td className="py-2 px-4 text-right font-mono text-slate-400">
                            {currencyFull(row.revenue)}
                          </td>
                          <td className="py-2 px-4 text-right font-mono">
                            {row.returnedRevenue > 0 ? (
                              <span className="text-rose-400">
                                -{currencyFull(row.returnedRevenue)}
                                <span className="text-[10px] text-slate-500 ml-1">({row.returnedUnits})</span>
                              </span>
                            ) : (
                              <span className="text-slate-600">-</span>
                            )}
                          </td>
                          <td className="py-2 px-4 text-right font-semibold text-emerald-400 font-mono">
                            {currencyFull(row.netRevenue)}
                          </td>
                          <td className="py-2 px-4 text-right font-mono whitespace-nowrap">
                            {visibleNetRevenueTotal > 0 ? (
                              <div className="flex items-center justify-end gap-1.5">
                                <div className="hidden md:block w-10 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-indigo-400"
                                    style={{
                                      width: `${Math.min(100, Math.max(2, (row.netRevenue / visibleNetRevenueTotal) * 100))}%`,
                                    }}
                                  />
                                </div>
                                <span className="text-slate-300 text-[11px]">
                                  {((row.netRevenue / visibleNetRevenueTotal) * 100).toFixed(1)}%
                                </span>
                              </div>
                            ) : (
                              <span className="text-slate-600">—</span>
                            )}
                          </td>
                          {compareYoY && (
                            <td className="py-2 px-4 text-right font-medium text-slate-400 font-mono">
                              {currencyFull(prevNetRevRow)}
                            </td>
                          )}
                          {compareYoY && (
                            <td className="py-2 px-4 text-right whitespace-nowrap">
                              <div className="flex flex-col items-end gap-0.5">
                                <DeltaBadge pct={growth} compact />
                                {prevNetRevRow > 0 && (
                                  <span
                                    className={`text-[10px] font-mono ${
                                      revDiffRow > 0 ? "text-emerald-400/90" : revDiffRow < 0 ? "text-rose-400/90" : "text-slate-500"
                                    }`}
                                  >
                                    {signedEur(revDiffRow)}
                                  </span>
                                )}
                              </div>
                            </td>
                          )}
                          <td className="py-2 px-4 text-right text-slate-300 font-medium font-mono">
                            {number(row.netUnits)}
                          </td>
                          {compareYoY && (
                            <td className="py-2 px-4 text-right text-slate-500 font-mono">
                              {number(prevNetUnitsRow)}
                            </td>
                          )}
                          {compareYoY && (
                            <td className="py-2 px-4 text-right whitespace-nowrap">
                              <div className="flex flex-col items-end gap-0.5">
                                <DeltaBadge pct={unitsGrowth} compact />
                                {prevNetUnitsRow > 0 && (
                                  <span
                                    className={`text-[10px] font-mono ${
                                      unitsDiffRow > 0 ? "text-emerald-400/90" : unitsDiffRow < 0 ? "text-rose-400/90" : "text-slate-500"
                                    }`}
                                  >
                                    {signedInt(unitsDiffRow)} uds
                                  </span>
                                )}
                              </div>
                            </td>
                          )}
                          <td className="py-2 px-4 text-center">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSelectRow(row);
                              }}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                                isSelected
                                  ? "bg-indigo-600 text-white shadow-sm"
                                  : "bg-slate-800/80 text-slate-300 hover:bg-slate-700 hover:text-slate-50"
                              }`}
                            >
                              <span>{isSelected ? "Ocultar ▲" : "Ver detalle ▼"}</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Daily Breakdown by Channel (Amazon / PrestaShop / Cdiscount) */}
          {channelDaily.rows.length > 0 && (
            <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-6 shadow-sm">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-300 flex items-center gap-2">
                    <span>Desglose Diario de Pedidos por Canal</span>
                    <span className="text-[11px] px-2 py-0.5 rounded font-mono bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                      Día a Día
                    </span>
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Pedidos diarios por canal — {channelDaily.channels.map((def) => def.label).join(" · ")} en euros y unidades (periodo {period}).
                  </p>
                </div>
                <div className="inline-flex rounded-lg border border-slate-800 bg-slate-950 p-1 text-xs">
                  <button
                    type="button"
                    onClick={() => setChannelDailyMetric("revenue")}
                    className={`rounded-md px-2.5 py-1 transition-colors font-medium ${
                      channelDailyMetric === "revenue" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    Euros (€)
                  </button>
                  <button
                    type="button"
                    onClick={() => setChannelDailyMetric("units")}
                    className={`rounded-md px-2.5 py-1 transition-colors font-medium ${
                      channelDailyMetric === "units" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    Unidades
                  </button>
                </div>
              </div>

              <div className="mt-6 h-64 sm:h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={channelDaily.rows}
                    margin={{ top: 8, right: 8, left: 8, bottom: 0 }}
                  >
                    <CartesianGrid vertical={false} stroke="#ececec" />
                    <XAxis
                      dataKey="date"
                      tick={{ fill: "#64748b", fontSize: 11 }}
                      axisLine={{ stroke: "#d4d4d4" }}
                      tickLine={false}
                      tickFormatter={(value: string) => shortDate(value)}
                      interval={Math.max(0, Math.ceil(channelDaily.rows.length / 15) - 1)}
                    />
                    <YAxis
                      tick={{ fill: "#64748b", fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(value: number) => (channelDailyMetric === "revenue" ? currency(value) : number(value))}
                      width={64}
                    />
                    <Tooltip
                      content={
                        <ChannelDailyTooltip defs={channelDaily.channels} metric={channelDailyMetric} />
                      }
                      cursor={{ fill: "rgba(99,102,241,0.08)" }}
                    />
                    <Legend
                      verticalAlign="top"
                      align="right"
                      wrapperStyle={{ paddingBottom: 12, fontSize: 11 }}
                    />
                    {channelDaily.channels.map((def) => (
                      <Line
                        key={def.field}
                        type="monotone"
                        dataKey={`${def.field}${channelDailyMetric === "revenue" ? "Revenue" : "Units"}`}
                        name={def.label}
                        stroke={def.color}
                        strokeWidth={2}
                        dot={false}
                        activeDot={{ r: 5, stroke: def.color }}
                        connectNulls
                      />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>

              <div className="mt-6 border-t border-slate-800/80 pt-4">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                    Tabla Diaria por Canal ({channelDaily.rows.length} días)
                  </h3>
                  <span className="text-[11px] text-slate-500">Facturación bruta (€) y unidades vendidas por canal y día</span>
                </div>
                <div className="overflow-x-auto overflow-y-auto max-h-80 rounded-lg border border-slate-800 bg-slate-950/40">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-slate-950 text-slate-400 font-semibold uppercase tracking-wider border-b border-slate-800 z-10">
                      <tr>
                        <th className="py-2.5 px-4">Fecha</th>
                        {channelDaily.channels.map((def) => (
                          <Fragment key={def.field}>
                            <th className="py-2.5 px-4 text-right" colSpan={2}>
                              <span className="inline-flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: def.color }} />
                                {def.label}
                              </span>
                            </th>
                          </Fragment>
                        ))}
                        <th className="py-2.5 px-4 text-right" colSpan={2}>Total</th>
                      </tr>
                      <tr className="text-[10px] text-slate-500 border-b border-slate-800/60">
                        <th className="py-1.5 px-4"></th>
                        {channelDaily.channels.map((def) => (
                          <Fragment key={def.field}>
                            <th className="py-1.5 px-3 text-right font-normal">{channelDailyMetric === "revenue" ? "€" : "Uds"}</th>
                            <th className="py-1.5 px-3 text-right font-normal">{channelDailyMetric === "revenue" ? "Uds" : "€"}</th>
                          </Fragment>
                        ))}
                        <th className="py-1.5 px-3 text-right font-normal">{channelDailyMetric === "revenue" ? "€" : "Uds"}</th>
                        <th className="py-1.5 px-3 text-right font-normal">{channelDailyMetric === "revenue" ? "Uds" : "€"}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {[...channelDaily.rows].reverse().map((row) => (
                        <tr key={row.date} className="hover:bg-slate-800/30 transition-colors">
                          <td className="py-2 px-4 font-medium text-slate-200">{fullDisplayDate(row.date)}</td>
                          {channelDaily.channels.map((def) => (
                            <Fragment key={def.field}>
                              <td className="py-2 px-3 text-right font-mono text-slate-400">
                                {channelDailyMetric === "revenue"
                                  ? currencyFull(Number(row[`${def.field}Revenue`] ?? 0))
                                  : number(Number(row[`${def.field}Units`] ?? 0))}
                              </td>
                              <td className="py-2 px-3 text-right font-mono text-slate-500">
                                {channelDailyMetric === "revenue"
                                  ? number(Number(row[`${def.field}Units`] ?? 0))
                                  : currencyFull(Number(row[`${def.field}Revenue`] ?? 0))}
                              </td>
                            </Fragment>
                          ))}
                          <td className="py-2 px-3 text-right font-mono font-semibold text-emerald-400">
                            {channelDailyMetric === "revenue" ? currencyFull(row.totalRevenue ?? 0) : number(row.totalUnits ?? 0)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-slate-500">
                            {channelDailyMetric === "revenue" ? number(row.totalUnits ?? 0) : currencyFull(row.totalRevenue ?? 0)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Channels & Logistics Grid */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <SectionCard title="Ventas por marketplace / canal" subtitle="Comparativa 2026 vs 2025 en facturación neta y unidades">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-800 text-slate-400 uppercase font-semibold">
                    <tr>
                      <th className="py-2">Canal / Marketplace</th>
                      <th className="py-2 text-right">Fact. Neta 2026</th>
                      <th className="py-2 text-right">Peso %</th>
                      <th className="py-2 text-right">Fact. Neta 2025</th>
                      <th className="py-2 text-right">Var. %</th>
                      <th className="py-2 text-right">Uds Netas (YoY)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {summary.byChannel.map((row) => {
                      const chReturned = row.returnedRevenue || 0;
                      const chNet = row.netRevenue ?? (row.revenue - chReturned);
                      const chWeightPct = netRevenue > 0 ? (chNet / netRevenue) * 100 : 0;
                      const chSummary = report?.summaries[row.channel];
                      const chPrevNet = chSummary
                        ? (chSummary.prevYearNetRevenue ?? ((chSummary.prevYearTotalRevenue ?? 0) - (chSummary.prevYearReturnedRevenue || 0)))
                        : 0;
                      const chRevPct = chSummary?.revenueGrowthYoY ?? calcPctChange(chNet, chPrevNet);
                      const chNetUnits = chSummary ? (chSummary.netUnits ?? (chSummary.totalUnits - (chSummary.returnedUnits || 0))) : null;
                      const chPrevUnits = chSummary
                        ? (chSummary.prevYearNetUnits ?? ((chSummary.prevYearTotalUnits ?? 0) - (chSummary.prevYearReturnedUnits || 0)))
                        : 0;
                      const chUnitsPct = chNetUnits !== null ? (chSummary?.unitsGrowthYoY ?? calcPctChange(chNetUnits, chPrevUnits)) : null;

                      return (
                        <tr
                          key={row.channel}
                          onClick={() => setChannel(row.channel)}
                          className="hover:bg-slate-800/50 cursor-pointer transition-colors"
                        >
                          <td className="py-2 font-medium text-slate-300 flex items-center gap-2">
                            <span className={`w-2 h-2 rounded-full ${row.channel === "PrestaShop" ? "bg-emerald-400" : row.channel === "Cdiscount" ? "bg-rose-400" : "bg-amber-400"}`} />
                            {channelLabel(row.channel)}
                          </td>
                          <td className="py-2 text-right font-mono font-semibold text-emerald-400">{currencyFull(chNet)}</td>
                          <td className="py-2 text-right font-mono whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1.5">
                              <div className="hidden sm:block w-12 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-indigo-400"
                                  style={{ width: `${Math.min(100, Math.max(2, chWeightPct))}%` }}
                                />
                              </div>
                              <span className="text-slate-200 font-semibold">{chWeightPct.toFixed(1)}%</span>
                            </div>
                          </td>
                          <td className="py-2 text-right font-mono text-slate-400">
                            {chPrevNet > 0 ? currencyFull(chPrevNet) : "—"}
                          </td>
                          <td className="py-2 text-right">
                            <DeltaBadge pct={chRevPct} compact />
                          </td>
                          <td className="py-2 text-right font-mono">
                            {chNetUnits !== null ? (
                              <span className="inline-flex items-center gap-1.5">
                                <span className="text-blue-300 font-semibold">{number(chNetUnits)}</span>
                                <DeltaBadge pct={chUnitsPct} compact />
                              </span>
                            ) : (
                              <span className="text-slate-600">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </SectionCard>

            <SectionCard
              title="Logística de Envíos (Ventas FBA vs FBM)"
              subtitle="Unidades acumuladas vendidas y despachadas según el canal logístico en este periodo (no es el stock actual de almacén)"
            >
              <ul className="divide-y divide-slate-800/80">
                {summary.byFulfillment.map((row) => {
                  const pctUnits = totalFulfillmentUnits > 0 ? (row.units / totalFulfillmentUnits) * 100 : 0;
                  const isFba = row.channel.toLowerCase().includes("amazon") || row.channel.toLowerCase().includes("afn");
                  return (
                    <li key={row.channel} className="py-3 text-sm space-y-2">
                      <div className="flex justify-between gap-3">
                        <div className="flex flex-col">
                          <span className="font-medium text-slate-300">
                            {isFba
                              ? "FBA (Enviado por almacenes de Amazon)"
                              : "FBM (Enviado por Vendedor / Almacén propio)"}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {isFba
                              ? "Ventas gestionadas vía Prime / logística Amazon"
                              : "Ventas gestionadas con stock de proveedor / propio"}
                          </span>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-semibold text-blue-400 font-mono">{number(row.units)} uds</div>
                          <div className="text-xs font-mono font-semibold text-slate-300">
                            {pctUnits.toFixed(1)}% del total
                          </div>
                        </div>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${isFba ? "bg-amber-400" : "bg-blue-400"}`}
                          style={{ width: `${Math.min(100, Math.max(0, pctUnits))}%` }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </SectionCard>
          </div>

          {/* Motivos de Devolución Section (Returns by Reason) */}
          {summary.returnsByReason && summary.returnsByReason.length > 0 && (
            <SectionCard
              title="Motivos de Devolución de Clientes"
              subtitle={`Total de ${summary.returnsCount ?? 0} devoluciones registradas en este periodo (${currencyFull(returnedRevenue)}). Haz clic en cualquier motivo para ver los productos y pedidos afectados.`}
            >
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {summary.returnsByReason.map((item) => {
                  const pct = returnedUnits > 0 ? ((item.units / returnedUnits) * 100).toFixed(1) : "0";

                  return (
                    <button
                      key={item.reason}
                      type="button"
                      onClick={() => setSelectedReason(item)}
                      className="group text-left rounded-lg border border-slate-800 bg-slate-950/60 p-3.5 flex flex-col justify-between hover:border-rose-500/50 hover:bg-slate-900/80 hover:shadow-lg hover:shadow-rose-950/20 transition-all cursor-pointer relative"
                    >
                      <div className="w-full">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-xs text-slate-200 group-hover:text-rose-300 transition-colors">
                            {item.label}
                          </span>
                          <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-400 border border-rose-500/20 font-mono">
                            {item.units} uds
                          </span>
                        </div>
                        <div className="flex items-center justify-between mt-0.5">
                          <div className="text-[10px] text-slate-500 font-mono">{item.reason}</div>
                          <span className="text-[10px] text-slate-500 group-hover:text-rose-400 transition-colors flex items-center gap-0.5">
                            Ver pedidos →
                          </span>
                        </div>
                      </div>

                      <div className="mt-3 pt-2 border-t border-slate-800/60 flex items-center justify-between text-xs w-full">
                        <span className="text-slate-400 font-mono text-[11px]">
                          {pct}% del total
                        </span>
                        <span className="font-semibold text-rose-400 font-mono">
                          -{currencyFull(item.revenue)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </SectionCard>
          )}

          {/* Return Reason Breakdown Modal */}
          {selectedReason && (
            <ReturnReasonDetailModal
              reasonSummary={selectedReason}
              returns={reasonReturns?.returns || []}
              periodLabel={currentPeriodLabel}
              channel={channel}
              loading={reasonLoading}
              error={reasonError}
              onClose={() => setSelectedReason(null)}
            />
          )}

          {/* Top 10 Productos Más Vendidos Section */}
          {summary.topProducts && summary.topProducts.length > 0 && (
            <SectionCard
              title="Top 10 productos más vendidos"
              subtitle={`Por facturación en el periodo seleccionado · El Top 10 representa el ${topProductsNetSharePct.toFixed(1)}% de la facturación neta total`}
            >
              <div className="overflow-x-auto rounded-lg border border-slate-800">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="border-b border-slate-800 bg-slate-950/80 text-slate-400 uppercase font-semibold">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">Producto / SKU</th>
                      <th className="py-2.5 px-4 font-medium text-right">Uds Brutas</th>
                      <th className="py-2.5 px-4 font-medium text-right">Devueltas</th>
                      <th className="py-2.5 px-4 font-medium text-right">Uds Netas</th>
                      <th className="py-2.5 px-4 font-medium text-right">Fact. Bruta</th>
                      <th className="py-2.5 px-4 font-medium text-right">Devoluciones</th>
                      <th className="py-2.5 px-4 font-medium text-right">Fact. Neta</th>
                      <th className="py-2.5 px-4 font-medium text-right">Peso Fact. %</th>
                      <th className="py-2.5 px-4 font-medium text-center">Tasa Dev.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {summary.topProducts.map((p, idx) => {
                      const displaySku = maskSku(p.sku);
                      const displayName = maskProductName(p.name, p.sku);
                      const pReturnedUnits = p.returnedUnits || 0;
                      const pNetUnits = p.netUnits ?? (p.units - pReturnedUnits);
                      const pReturnedRev = p.returnedRevenue || 0;
                      const pNetRev = p.netRevenue ?? (p.revenue - pReturnedRev);
                      const pWeightPct = netRevenue > 0 ? (pNetRev / netRevenue) * 100 : 0;
                      const pRate = p.returnRatePct ?? (p.units > 0 ? (pReturnedUnits / p.units) * 100 : 0);

                      return (
                        <tr key={p.sku} className="hover:bg-slate-800/30 transition-colors">
                          <td className="py-2.5 px-4 text-slate-300 max-w-sm">
                            <div className="flex items-center gap-3">
                              <span className="w-5 h-5 rounded-full bg-slate-800 text-slate-400 flex items-center justify-center text-[11px] font-bold shrink-0">
                                {idx + 1}
                              </span>
                              <div className="min-w-0">
                                <div className="font-medium text-slate-200 truncate">{displayName}</div>
                                <div className="text-[11px] text-slate-500 font-mono">{displaySku}</div>
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 px-4 text-right text-slate-300 font-medium">
                            {number(p.units)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-medium">
                            {pReturnedUnits > 0 ? (
                              <span className="text-rose-400">-{number(pReturnedUnits)}</span>
                            ) : (
                              <span className="text-slate-600">0</span>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-right font-semibold text-blue-400">
                            {number(pNetUnits)}
                          </td>
                          <td className="py-2.5 px-4 text-right text-slate-400 font-mono">
                            {currencyFull(p.revenue)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono">
                            {pReturnedRev > 0 ? (
                              <span className="text-rose-400">-{currencyFull(pReturnedRev)}</span>
                            ) : (
                              <span className="text-slate-600">-</span>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-right font-semibold text-emerald-400 font-mono">
                            {currencyFull(pNetRev)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1.5">
                              <div className="hidden sm:block w-10 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-indigo-400"
                                  style={{ width: `${Math.min(100, Math.max(2, pWeightPct * 3))}%` }}
                                />
                              </div>
                              <span className="text-slate-200 font-semibold text-xs">
                                {pWeightPct.toFixed(1)}%
                              </span>
                            </div>
                          </td>
                          <td className="py-2.5 px-4 text-center">
                            {pReturnedUnits > 0 ? (
                              <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold bg-rose-500/10 text-rose-400 border border-rose-500/20 font-mono">
                                {pRate.toFixed(1)}%
                              </span>
                            ) : (
                              <span className="text-slate-600 text-[10px]">0%</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </SectionCard>
          )}
        </>
      )}
    </main>
  );
}

