"use client";

import { useEffect, useState } from "react";
import { DeltaBadge } from "@/components/sales/DeltaBadge";
import { SegmentedControl } from "@/components/sales/SegmentedControl";
import { formatEur, formatPctSigned } from "@/lib/salesFormat";
import { type SalesMetric, type SalesTotalsLike, salesTotals } from "@/lib/salesMetrics";
import { panelYears } from "@/lib/salesYears";

const CHANNEL_CHIPS = [
  { key: "ALL", label: "Total", color: null },
  { key: "AMAZON_ALL", label: "Amazon", color: "#f59e0b" },
  { key: "PrestaShop", label: "PrestaShop", color: "#10b981" },
  { key: "Cdiscount", label: "Cdiscount", color: "#f43f5e" },
  { key: "Temu", label: "Temu", color: "#f97316" },
] as const;

const METRIC_OPTIONS = [["net", "Neta"], ["gross", "Bruta"]] as const;
const FIELD = "rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600";

interface SalesFilterBarProps {
  summaries: Record<string, SalesTotalsLike> | undefined;
  availableChannels: string[];
  channel: string;
  onChannelChange: (channel: string) => void;
  channelLabel: (channel: string) => string;
  metric: SalesMetric;
  onMetricChange: (metric: SalesMetric) => void;
  period: string;
  onPeriodChange: (period: string) => void;
  currentMonthName: string;
  months: Array<{ value: string; label: string }>;
}

/** The app header is sticky and wraps on narrow screens, so its height is measured instead of hardcoded. */
function useAppHeaderHeight(): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const header = document.querySelector("body > header");
    if (!header) return;
    const observer = new ResizeObserver(() => setHeight(header.getBoundingClientRect().height));
    observer.observe(header);
    return () => observer.disconnect();
  }, []);
  return height;
}

export function SalesFilterBar(props: SalesFilterBarProps) {
  const { summaries, availableChannels, channel, onChannelChange, channelLabel, metric } = props;
  const top = useAppHeaderHeight();
  const countries = availableChannels.filter((ch) => ch.startsWith("Amazon."));
  const isAmazonCountry = channel.startsWith("Amazon.");

  return (
    <div
      style={{ top }}
      className="z-40 -mx-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-950 px-4 py-3 sm:-mx-6 sm:px-6 lg:sticky lg:-mx-8 lg:px-8"
    >
      <fieldset className="flex min-w-0 flex-wrap items-center gap-1.5" aria-label="Canal de venta">
        {CHANNEL_CHIPS.filter((chip) => !summaries || summaries[chip.key]).map((chip) => {
          const totals = summaries?.[chip.key] ? salesTotals(summaries[chip.key], metric) : null;
          const active = channel === chip.key || (chip.key === "AMAZON_ALL" && isAmazonCountry);
          return (
            <button
              key={chip.key}
              type="button"
              aria-pressed={active}
              onClick={() => onChannelChange(chip.key)}
              className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? "border-indigo-600 bg-indigo-950 text-slate-50 ring-1 ring-indigo-600"
                  : "border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-600"
              }`}
            >
              {chip.color && <span className="h-2 w-2 rounded-full" style={{ backgroundColor: chip.color }} />}
              <span>{chip.label}</span>
              {totals && <span className="font-semibold tabular-nums">{formatEur(totals.revenue)}</span>}
              {totals && totals.revenuePct !== null && <DeltaBadge pct={totals.revenuePct} compact />}
            </button>
          );
        })}
        <select
          aria-label="País de Amazon"
          value={isAmazonCountry ? channel : ""}
          onChange={(e) => onChannelChange(e.target.value || "AMAZON_ALL")}
          disabled={!summaries}
          className={`${FIELD} w-36`}
        >
          <option value="">Todos los países</option>
          {countries.map((ch) => {
            const totals = summaries?.[ch] ? salesTotals(summaries[ch], metric) : null;
            const growth = totals && totals.revenuePct !== null ? `, ${formatPctSigned(totals.revenuePct)}` : "";
            return (
              <option key={ch} value={ch}>
                {channelLabel(ch)}
                {totals ? ` (${formatEur(totals.revenue)}${growth})` : ""}
              </option>
            );
          })}
        </select>
      </fieldset>

      <div className="flex flex-wrap items-center gap-2">
        <SegmentedControl label="Facturación neta o bruta" options={METRIC_OPTIONS} value={metric} onChange={props.onMetricChange} />
        <select
          aria-label="Periodo"
          value={props.period}
          onChange={(e) => props.onPeriodChange(e.target.value)}
          className={FIELD}
        >
          {panelYears().map((year) => (
            <option key={year} value={String(year)}>Todo el año {year}</option>
          ))}
          <option value="this_month">Mes actual ({props.currentMonthName})</option>
          <option value="last_30d">Últimos 30 días</option>
          <option value="custom_range">Rango de fechas…</option>
          <option value="multi_month">Varios meses…</option>
          <optgroup label="Un mes concreto">
            {props.months.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </optgroup>
        </select>
      </div>
    </div>
  );
}
