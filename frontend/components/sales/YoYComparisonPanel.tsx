"use client";

import { useMemo, useState } from "react";
import { DeltaBadge } from "@/components/sales/DeltaBadge";
import { SegmentedControl } from "@/components/sales/SegmentedControl";
import {
  formatEur as eur,
  formatEurSigned as eurSigned,
  formatDecimal,
  formatPct,
  formatInt as int,
  formatIntSigned as intSigned,
} from "@/lib/salesFormat";
import { calcPctChange } from "@/lib/salesMetrics";
import type { YearLabels } from "@/lib/salesYears";

export interface YoYSalesSummaryLike {
  totalRevenue: number;
  returnedRevenue?: number;
  netRevenue?: number;
  totalUnits: number;
  returnedUnits?: number;
  netUnits?: number;
  uniqueOrders: number;
  prevYearTotalRevenue?: number;
  prevYearReturnedRevenue?: number;
  prevYearNetRevenue?: number;
  prevYearTotalUnits?: number;
  prevYearReturnedUnits?: number;
  prevYearNetUnits?: number;
  revenueGrowthYoY?: number | null;
  unitsGrowthYoY?: number | null;
  hasPreviousYearData?: boolean;
}

export interface YoYComparisonPanelProps {
  summaries: Record<string, YoYSalesSummaryLike>;
  availableChannels: string[];
  selectedChannel: string;
  onSelectChannel: (channel: string) => void;
  metric: "net" | "gross";
  years: YearLabels;
  periodLabel: string;
}

type SortKey = "revCurrent" | "revDiff" | "revPct" | "unitsCurrent" | "unitsDiff" | "unitsPct" | "share";
type ViewMode = "both" | "channels" | "countries";
const VIEW_OPTIONS = [["both", "Todo"], ["channels", "Canales"], ["countries", "Países de Amazon"]] as const;

interface YoYRow {
  key: string;
  label: string;
  flag: string;
  dotColor: string;
  isTotal?: boolean;
  revCurrent: number;
  revPrevious: number;
  revDiff: number;
  revPct: number | null;
  unitsCurrent: number;
  unitsPrevious: number;
  unitsDiff: number;
  unitsPct: number | null;
  returnRateCurrent: number | null;
  returnRatePrevious: number | null;
  shareCurrent: number;
  sharePrevious: number;
  shareDiffPp: number;
  globalShareCurrent: number;
  globalShareDiffPp: number;
  unitsShareCurrent: number;
}

const COUNTRY_META: Record<string, { label: string; flag: string }> = {
  "Amazon.es": { label: "España", flag: "🇪🇸" },
  "Amazon.de": { label: "Alemania", flag: "🇩🇪" },
  "Amazon.fr": { label: "Francia", flag: "🇫🇷" },
  "Amazon.it": { label: "Italia", flag: "🇮🇹" },
  "Amazon.nl": { label: "Países Bajos", flag: "🇳🇱" },
  "Amazon.com.be": { label: "Bélgica", flag: "🇧🇪" },
  "Amazon.pl": { label: "Polonia", flag: "🇵🇱" },
  "Amazon.se": { label: "Suecia", flag: "🇸🇪" },
  "Amazon.co.uk": { label: "Reino Unido", flag: "🇬🇧" },
};

const MACRO_CHANNELS: Array<{ key: string; label: string; flag: string; dotColor: string; isTotal?: boolean }> = [
  { key: "ALL", label: "Total Global", flag: "", dotColor: "#6366f1", isTotal: true },
  { key: "AMAZON_ALL", label: "Amazon (Todos los países)", flag: "", dotColor: "#f59e0b" },
  { key: "PrestaShop", label: "PrestaShop (vidalregals.com)", flag: "", dotColor: "#10b981" },
  { key: "Cdiscount", label: "Cdiscount (Francia)", flag: "", dotColor: "#f43f5e" },
  { key: "Temu", label: "Temu (Europa)", flag: "", dotColor: "#f97316" },
];

function buildRow(
  meta: { key: string; label: string; flag: string; dotColor: string; isTotal?: boolean },
  s: YoYSalesSummaryLike,
  metric: "net" | "gross",
  baseRevCurrent: number,
  baseRevPrevious: number,
  globalRevCurrent: number,
  globalRevPrevious: number,
  baseUnitsCurrent: number
): YoYRow {
  const revCurrent = metric === "net" ? (s.netRevenue ?? s.totalRevenue - (s.returnedRevenue || 0)) : s.totalRevenue;
  const revPrevious =
    metric === "net"
      ? (s.prevYearNetRevenue ?? (s.prevYearTotalRevenue ?? 0) - (s.prevYearReturnedRevenue || 0))
      : (s.prevYearTotalRevenue ?? 0);
  const revDiff = revCurrent - revPrevious;
  const revPct = calcPctChange(revCurrent, revPrevious);

  const unitsCurrent = metric === "net" ? (s.netUnits ?? s.totalUnits - (s.returnedUnits || 0)) : s.totalUnits;
  const unitsPrevious =
    metric === "net"
      ? (s.prevYearNetUnits ?? (s.prevYearTotalUnits ?? 0) - (s.prevYearReturnedUnits || 0))
      : (s.prevYearTotalUnits ?? 0);
  const unitsDiff = unitsCurrent - unitsPrevious;
  const unitsPct = calcPctChange(unitsCurrent, unitsPrevious);

  const returnRateCurrent = s.totalUnits > 0 ? ((s.returnedUnits || 0) / s.totalUnits) * 100 : null;
  const prevTotalUnits = s.prevYearTotalUnits ?? 0;
  const returnRatePrevious = prevTotalUnits > 0 ? ((s.prevYearReturnedUnits || 0) / prevTotalUnits) * 100 : null;

  const shareCurrent = baseRevCurrent > 0 ? (revCurrent / baseRevCurrent) * 100 : 0;
  const sharePrevious = baseRevPrevious > 0 ? (revPrevious / baseRevPrevious) * 100 : 0;
  const globalShareCurrent = globalRevCurrent > 0 ? (revCurrent / globalRevCurrent) * 100 : 0;
  const globalSharePrevious = globalRevPrevious > 0 ? (revPrevious / globalRevPrevious) * 100 : 0;
  const unitsShareCurrent = baseUnitsCurrent > 0 ? (unitsCurrent / baseUnitsCurrent) * 100 : 0;

  return {
    ...meta,
    revCurrent,
    revPrevious,
    revDiff,
    revPct,
    unitsCurrent,
    unitsPrevious,
    unitsDiff,
    unitsPct,
    returnRateCurrent,
    returnRatePrevious,
    shareCurrent,
    sharePrevious,
    shareDiffPp: shareCurrent - sharePrevious,
    globalShareCurrent,
    globalShareDiffPp: globalShareCurrent - globalSharePrevious,
    unitsShareCurrent,
  };
}

function YoYTable({
  years,
  title,
  subtitle,
  rows,
  footerRow,
  selectedChannel,
  onSelectChannel,
  sortKey,
  sortDir,
  onSort,
  showGlobalSubShare = false,
}: {
  years: YearLabels;
  title: string;
  subtitle: string;
  rows: YoYRow[];
  footerRow?: YoYRow | null;
  selectedChannel: string;
  onSelectChannel: (channel: string) => void;
  sortKey: SortKey;
  sortDir: "asc" | "desc";
  onSort: (key: SortKey) => void;
  showGlobalSubShare?: boolean;
}) {
  const sortArrow = (k: SortKey) => (sortKey === k ? (sortDir === "desc" ? " ↓" : " ↑") : "");

  const renderRow = (row: YoYRow, isFooter = false) => {
    const isSelected = selectedChannel === row.key;

    return (
      <tr
        key={`${isFooter ? "footer-" : ""}${row.key}`}
        onClick={() => onSelectChannel(row.key)}
        className={`cursor-pointer transition-colors ${
          isFooter
            ? "bg-slate-900/90 font-semibold border-t-2 border-slate-700"
            : isSelected
            ? "bg-indigo-950/50 border-l-2 border-indigo-400"
            : "hover:bg-slate-800/40"
        }`}
      >
        <td className="py-2.5 px-3.5 whitespace-nowrap">
          <div className="flex items-center gap-2">
            {row.flag ? (
              <span className="text-sm leading-none">{row.flag}</span>
            ) : (
              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: row.dotColor }} />
            )}
            <span className={`font-medium ${isSelected ? "text-indigo-200 font-semibold" : "text-slate-200"}`}>
              {row.label}
            </span>
          </div>
        </td>

        <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-100 whitespace-nowrap">
          {eur(row.revCurrent)}
        </td>

        <td className="py-2.5 px-3 text-right font-mono text-slate-400 whitespace-nowrap">
          {row.revPrevious > 0 ? eur(row.revPrevious) : "—"}
        </td>

        <td
          className={`py-2.5 px-3 text-right font-mono font-semibold whitespace-nowrap ${
            row.revDiff > 0 ? "text-emerald-400" : row.revDiff < 0 ? "text-rose-400" : "text-slate-400"
          }`}
        >
          {row.revPrevious > 0 || row.revCurrent > 0 ? eurSigned(row.revDiff) : "—"}
        </td>

        <td className="py-2.5 px-3 whitespace-nowrap">
          <div className="flex justify-end">
            <DeltaBadge pct={row.revPct} />
          </div>
        </td>

        <td className="py-2.5 px-3 text-right font-mono font-semibold text-blue-300 whitespace-nowrap">
          <div>{int(row.unitsCurrent)}</div>
          {!row.isTotal && (
            <div className="text-[10px] font-normal text-slate-500">
              {formatPct(row.unitsShareCurrent)} uds
            </div>
          )}
        </td>

        <td className="py-2.5 px-3 text-right font-mono text-slate-400 whitespace-nowrap">
          {row.unitsPrevious > 0 ? int(row.unitsPrevious) : "—"}
        </td>

        <td
          className={`py-2.5 px-3 text-right font-mono font-medium whitespace-nowrap ${
            row.unitsDiff > 0 ? "text-emerald-400" : row.unitsDiff < 0 ? "text-rose-400" : "text-slate-400"
          }`}
        >
          {row.unitsPrevious > 0 || row.unitsCurrent > 0 ? intSigned(row.unitsDiff) : "—"}
        </td>

        <td className="py-2.5 px-3 text-right whitespace-nowrap">
          <DeltaBadge pct={row.unitsPct} />
        </td>

        <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap">
          <div className="flex items-center justify-end gap-2">
            <div className="hidden md:block w-14 h-1.5 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-indigo-400"
                style={{ width: `${Math.min(100, Math.max(2, row.globalShareCurrent))}%` }}
              />
            </div>
            <span className="text-slate-100 font-semibold">{formatPct(row.globalShareCurrent)}</span>
          </div>
          <div className="flex items-center justify-end gap-1.5 text-[10px] mt-0.5">
            {showGlobalSubShare && !row.isTotal && (
              <span className="text-amber-400/80">{formatPct(row.shareCurrent)} de Amazon</span>
            )}
            {row.revPrevious > 0 && !row.isTotal && (
              <span
                className={
                  row.globalShareDiffPp > 0.05
                    ? "text-emerald-400"
                    : row.globalShareDiffPp < -0.05
                    ? "text-rose-400"
                    : "text-slate-500"
                }
              >
                {row.globalShareDiffPp > 0 ? "+" : ""}
                {formatDecimal(row.globalShareDiffPp)} pp
              </span>
            )}
          </div>
        </td>
      </tr>
    );
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-100">{title}</h3>
          <p className="text-[11px] text-slate-500">{subtitle}</p>
        </div>
        <span className="text-[11px] text-slate-500">Haz clic en cualquier fila para filtrar el panel</span>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/60">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="bg-slate-950 text-xs text-slate-400 border-b border-slate-800">
            <tr>
              <th className="py-2.5 px-3.5">Canal / País</th>
              <th className="py-2.5 px-3 text-right">
                <button type="button" onClick={() => onSort("revCurrent")} className="hover:text-slate-200">
                  Ventas {years.current}{sortArrow("revCurrent")}
                </button>
              </th>
              <th className="py-2.5 px-3 text-right">Ventas {years.previous}</th>
              <th className="py-2.5 px-3 text-right">
                <button type="button" onClick={() => onSort("revDiff")} className="hover:text-slate-200">
                  Dif. €{sortArrow("revDiff")}
                </button>
              </th>
              <th className="py-2.5 px-3 text-right">
                <button type="button" onClick={() => onSort("revPct")} className="hover:text-slate-200">
                  Var. % Ventas{sortArrow("revPct")}
                </button>
              </th>
              <th className="py-2.5 px-3 text-right">
                <button type="button" onClick={() => onSort("unitsCurrent")} className="hover:text-slate-200">
                  Uds {years.current}{sortArrow("unitsCurrent")}
                </button>
              </th>
              <th className="py-2.5 px-3 text-right">Uds {years.previous}</th>
              <th className="py-2.5 px-3 text-right">
                <button type="button" onClick={() => onSort("unitsDiff")} className="hover:text-slate-200">
                  Dif. Uds{sortArrow("unitsDiff")}
                </button>
              </th>
              <th className="py-2.5 px-3 text-right">
                <button type="button" onClick={() => onSort("unitsPct")} className="hover:text-slate-200">
                  Var. % Uds{sortArrow("unitsPct")}
                </button>
              </th>
              <th className="py-2.5 px-3 text-right">
                <button type="button" onClick={() => onSort("share")} className="hover:text-slate-200">
                  Peso Fact. %{sortArrow("share")}
                </button>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {rows.map((r) => renderRow(r, false))}
            {footerRow && renderRow(footerRow, true)}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function YoYComparisonPanel({
  summaries,
  availableChannels,
  selectedChannel,
  onSelectChannel,
  metric,
  years,
  periodLabel,
}: YoYComparisonPanelProps) {
  const [viewMode, setViewMode] = useState<ViewMode>("both");
  const [sortKey, setSortKey] = useState<SortKey>("revCurrent");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === "desc" ? "asc" : "desc"));
    } else {
      setSortKey(key);
      setSortDir("desc");
    }
  };

  const { globalRow, channelRows, countryRows, amazonFooterRow } = useMemo(() => {
    const allSummary = summaries.ALL;
    const baseGlobalCurrent = allSummary
      ? metric === "net"
        ? (allSummary.netRevenue ?? allSummary.totalRevenue - (allSummary.returnedRevenue || 0))
        : allSummary.totalRevenue
      : 0;
    const baseGlobalPrevious = allSummary
      ? metric === "net"
        ? (allSummary.prevYearNetRevenue ?? (allSummary.prevYearTotalRevenue ?? 0) - (allSummary.prevYearReturnedRevenue || 0))
        : (allSummary.prevYearTotalRevenue ?? 0)
      : 0;
    const baseGlobalUnitsCurrent = allSummary
      ? metric === "net"
        ? (allSummary.netUnits ?? allSummary.totalUnits - (allSummary.returnedUnits || 0))
        : allSummary.totalUnits
      : 0;

    const gRow = allSummary
      ? buildRow(
          MACRO_CHANNELS[0],
          allSummary,
          metric,
          baseGlobalCurrent,
          baseGlobalPrevious,
          baseGlobalCurrent,
          baseGlobalPrevious,
          baseGlobalUnitsCurrent
        )
      : null;

    const cRows = MACRO_CHANNELS.slice(1)
      .filter((def) => Boolean(summaries[def.key]))
      .map((def) =>
        buildRow(
          def,
          summaries[def.key],
          metric,
          baseGlobalCurrent,
          baseGlobalPrevious,
          baseGlobalCurrent,
          baseGlobalPrevious,
          baseGlobalUnitsCurrent
        )
      );

    const amzSummary = summaries.AMAZON_ALL;
    const baseAmzCurrent = amzSummary
      ? metric === "net"
        ? (amzSummary.netRevenue ?? amzSummary.totalRevenue - (amzSummary.returnedRevenue || 0))
        : amzSummary.totalRevenue
      : baseGlobalCurrent;
    const baseAmzPrevious = amzSummary
      ? metric === "net"
        ? (amzSummary.prevYearNetRevenue ?? (amzSummary.prevYearTotalRevenue ?? 0) - (amzSummary.prevYearReturnedRevenue || 0))
        : (amzSummary.prevYearTotalRevenue ?? 0)
      : baseGlobalPrevious;
    const baseAmzUnitsCurrent = amzSummary
      ? metric === "net"
        ? (amzSummary.netUnits ?? amzSummary.totalUnits - (amzSummary.returnedUnits || 0))
        : amzSummary.totalUnits
      : baseGlobalUnitsCurrent;

    const amzFooter = amzSummary
      ? buildRow(
          { key: "AMAZON_ALL", label: "Total Amazon EU", flag: "", dotColor: "#f59e0b", isTotal: true },
          amzSummary,
          metric,
          baseAmzCurrent,
          baseAmzPrevious,
          baseGlobalCurrent,
          baseGlobalPrevious,
          baseAmzUnitsCurrent
        )
      : null;

    const amazonKeys = availableChannels.filter((ch) => ch.startsWith("Amazon."));
    const rawCountries = amazonKeys
      .filter((ch) => Boolean(summaries[ch]))
      .map((ch) => {
        const meta = COUNTRY_META[ch] ?? { label: ch.replace("Amazon.", ""), flag: "🏳️" };
        return buildRow(
          { key: ch, label: meta.label, flag: meta.flag, dotColor: "#f59e0b" },
          summaries[ch],
          metric,
          baseAmzCurrent,
          baseAmzPrevious,
          baseGlobalCurrent,
          baseGlobalPrevious,
          baseAmzUnitsCurrent
        );
      });

    const sortFn = (a: YoYRow, b: YoYRow) => {
      const val = (r: YoYRow): number => {
        switch (sortKey) {
          case "revCurrent":
            return r.revCurrent;
          case "revDiff":
            return r.revDiff;
          case "revPct":
            return r.revPct ?? -999999;
          case "unitsCurrent":
            return r.unitsCurrent;
          case "unitsDiff":
            return r.unitsDiff;
          case "unitsPct":
            return r.unitsPct ?? -999999;
          case "share":
            return r.shareCurrent;
        }
      };
      return sortDir === "desc" ? val(b) - val(a) : val(a) - val(b);
    };

    const sortedChannels = [...cRows].sort(sortFn);
    const sortedCountries = [...rawCountries].sort(sortFn);

    return {
      globalRow: gRow,
      channelRows: sortedChannels,
      countryRows: sortedCountries,
      amazonFooterRow: amzFooter,
    };
  }, [summaries, availableChannels, metric, sortKey, sortDir]);

  if (!globalRow && channelRows.length === 0 && countryRows.length === 0) return null;

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900 p-5 sm:p-6 space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between border-b border-slate-800 pb-4">
        <div>
          <h2 className="text-base font-semibold text-slate-50">Comparativa {years.current} y {years.previous} por canal y país</h2>
          <p className="mt-1 text-xs text-slate-400">
            Facturación {metric === "net" ? "neta" : "bruta"}, unidades y peso. {periodLabel}.
          </p>
        </div>

        <SegmentedControl label="Tablas visibles" options={VIEW_OPTIONS} value={viewMode} onChange={setViewMode} />
      </div>

      {(viewMode === "both" || viewMode === "channels") && channelRows.length > 0 && (
        <YoYTable
          years={years}
          title="Por canal"
          subtitle="Peso sobre el total global"
          rows={channelRows}
          footerRow={globalRow}
          selectedChannel={selectedChannel}
          onSelectChannel={onSelectChannel}
          sortKey={sortKey}
          sortDir={sortDir}
          onSort={handleSort}
        />
      )}

      {(viewMode === "both" || viewMode === "countries") && countryRows.length > 0 && (
        <YoYTable
          years={years}
          title="Por país de Amazon"
          subtitle="Peso sobre el total global y dentro de Amazon"
          rows={countryRows}
          footerRow={amazonFooterRow}
          selectedChannel={selectedChannel}
          onSelectChannel={onSelectChannel}
          sortKey={sortKey}
          sortDir={sortDir}
          onSort={handleSort}
          showGlobalSubShare
        />
      )}
    </div>
  );
}
