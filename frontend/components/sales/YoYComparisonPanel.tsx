"use client";

import { useMemo, useState } from "react";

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
  onMetricChange: (metric: "net" | "gross") => void;
  periodLabel: string;
}

type SortKey = "rev2026" | "revDiff" | "revPct" | "units2026" | "unitsDiff" | "unitsPct" | "share";
type ViewMode = "both" | "channels" | "countries";

interface YoYRow {
  key: string;
  label: string;
  flag: string;
  dotColor: string;
  isTotal?: boolean;
  rev2026: number;
  rev2025: number;
  revDiff: number;
  revPct: number | null;
  units2026: number;
  units2025: number;
  unitsDiff: number;
  unitsPct: number | null;
  returnRate2026: number | null;
  returnRate2025: number | null;
  share2026: number;
  share2025: number;
  shareDiffPp: number;
  globalShare2026: number;
  globalShareDiffPp: number;
  unitsShare2026: number;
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
  { key: "ALL", label: "Total Global", flag: "🌐", dotColor: "#6366f1", isTotal: true },
  { key: "AMAZON_ALL", label: "Amazon (Todos los países)", flag: "🛒", dotColor: "#f59e0b" },
  { key: "PrestaShop", label: "PrestaShop (vidalregals.com)", flag: "🛍️", dotColor: "#10b981" },
  { key: "Cdiscount", label: "Cdiscount (Francia)", flag: "🏷️", dotColor: "#f43f5e" },
  { key: "Temu", label: "Temu (Europa)", flag: "🧡", dotColor: "#f97316" },
];

export function calcPctChange(curr: number, prev: number): number | null {
  if (prev > 0) return ((curr - prev) / prev) * 100;
  return null;
}

const eur = (v: number) =>
  v.toLocaleString("es-ES", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const eurSigned = (v: number) => `${v > 0 ? "+" : ""}${eur(v)}`;
const int = (v: number) => Math.round(v).toLocaleString("es-ES");
const intSigned = (v: number) => `${v > 0 ? "+" : ""}${int(v)}`;

export function DeltaBadge({
  pct,
  invertColors = false,
  compact = false,
}: {
  pct: number | null;
  invertColors?: boolean;
  compact?: boolean;
}) {
  if (pct === null || !Number.isFinite(pct)) {
    return (
      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-800/80 text-slate-500">
        N/D
      </span>
    );
  }
  const isUp = pct > 0.05;
  const isDown = pct < -0.05;
  const isGood = invertColors ? isDown : isUp;
  const isBad = invertColors ? isUp : isDown;

  const colorClass = isGood
    ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
    : isBad
    ? "bg-rose-500/15 text-rose-400 border-rose-500/30"
    : "bg-slate-800 text-slate-400 border-slate-700";

  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded border font-mono font-semibold tabular-nums ${
        compact ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-0.5 text-[11px]"
      } ${colorClass}`}
    >
      {isUp ? "▲" : isDown ? "▼" : "•"} {pct > 0 ? "+" : ""}
      {pct.toFixed(1)}%
    </span>
  );
}

function buildRow(
  meta: { key: string; label: string; flag: string; dotColor: string; isTotal?: boolean },
  s: YoYSalesSummaryLike,
  metric: "net" | "gross",
  baseRev2026: number,
  baseRev2025: number,
  globalRev2026: number,
  globalRev2025: number,
  baseUnits2026: number
): YoYRow {
  const rev2026 = metric === "net" ? (s.netRevenue ?? s.totalRevenue - (s.returnedRevenue || 0)) : s.totalRevenue;
  const rev2025 =
    metric === "net"
      ? (s.prevYearNetRevenue ?? (s.prevYearTotalRevenue ?? 0) - (s.prevYearReturnedRevenue || 0))
      : (s.prevYearTotalRevenue ?? 0);
  const revDiff = rev2026 - rev2025;
  const revPct = calcPctChange(rev2026, rev2025);

  const units2026 = metric === "net" ? (s.netUnits ?? s.totalUnits - (s.returnedUnits || 0)) : s.totalUnits;
  const units2025 =
    metric === "net"
      ? (s.prevYearNetUnits ?? (s.prevYearTotalUnits ?? 0) - (s.prevYearReturnedUnits || 0))
      : (s.prevYearTotalUnits ?? 0);
  const unitsDiff = units2026 - units2025;
  const unitsPct = calcPctChange(units2026, units2025);

  const returnRate2026 = s.totalUnits > 0 ? ((s.returnedUnits || 0) / s.totalUnits) * 100 : null;
  const prevTotalUnits = s.prevYearTotalUnits ?? 0;
  const returnRate2025 = prevTotalUnits > 0 ? ((s.prevYearReturnedUnits || 0) / prevTotalUnits) * 100 : null;

  const share2026 = baseRev2026 > 0 ? (rev2026 / baseRev2026) * 100 : 0;
  const share2025 = baseRev2025 > 0 ? (rev2025 / baseRev2025) * 100 : 0;
  const globalShare2026 = globalRev2026 > 0 ? (rev2026 / globalRev2026) * 100 : 0;
  const globalShare2025 = globalRev2025 > 0 ? (rev2025 / globalRev2025) * 100 : 0;
  const unitsShare2026 = baseUnits2026 > 0 ? (units2026 / baseUnits2026) * 100 : 0;

  return {
    ...meta,
    rev2026,
    rev2025,
    revDiff,
    revPct,
    units2026,
    units2025,
    unitsDiff,
    unitsPct,
    returnRate2026,
    returnRate2025,
    share2026,
    share2025,
    shareDiffPp: share2026 - share2025,
    globalShare2026,
    globalShareDiffPp: globalShare2026 - globalShare2025,
    unitsShare2026,
  };
}

function YoYTable({
  title,
  subtitle,
  rows,
  footerRow,
  selectedChannel,
  onSelectChannel,
  sortKey,
  sortDir,
  onSort,
  maxAbsPct,
  showGlobalSubShare = false,
}: {
  title: string;
  subtitle: string;
  rows: YoYRow[];
  footerRow?: YoYRow | null;
  selectedChannel: string;
  onSelectChannel: (channel: string) => void;
  sortKey: SortKey;
  sortDir: "asc" | "desc";
  onSort: (key: SortKey) => void;
  maxAbsPct: number;
  showGlobalSubShare?: boolean;
}) {
  const sortArrow = (k: SortKey) => (sortKey === k ? (sortDir === "desc" ? " ↓" : " ↑") : "");

  const renderRow = (row: YoYRow, isFooter = false) => {
    const isSelected = selectedChannel === row.key;
    const barWidth =
      row.revPct !== null && maxAbsPct > 0
        ? Math.min(100, Math.max(4, (Math.abs(row.revPct) / maxAbsPct) * 100))
        : 0;
    const isUp = (row.revPct ?? 0) >= 0;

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
            <span className="text-sm leading-none">{row.flag}</span>
            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: row.dotColor }} />
            <span className={`font-medium ${isSelected ? "text-indigo-200 font-semibold" : "text-slate-200"}`}>
              {row.label}
            </span>
          </div>
        </td>

        <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-100 whitespace-nowrap">
          {eur(row.rev2026)}
        </td>

        <td className="py-2.5 px-3 text-right font-mono text-slate-400 whitespace-nowrap">
          {row.rev2025 > 0 ? eur(row.rev2025) : "—"}
        </td>

        <td
          className={`py-2.5 px-3 text-right font-mono font-semibold whitespace-nowrap ${
            row.revDiff > 0 ? "text-emerald-400" : row.revDiff < 0 ? "text-rose-400" : "text-slate-400"
          }`}
        >
          {row.rev2025 > 0 || row.rev2026 > 0 ? eurSigned(row.revDiff) : "—"}
        </td>

        <td className="py-2.5 px-3 whitespace-nowrap">
          <div className="flex items-center justify-end gap-2">
            {row.revPct !== null && (
              <div className="hidden sm:flex w-16 h-1.5 rounded-full bg-slate-800 overflow-hidden items-center">
                <div
                  className={`h-full rounded-full ${isUp ? "bg-emerald-500" : "bg-rose-500"}`}
                  style={{ width: `${barWidth}%` }}
                />
              </div>
            )}
            <DeltaBadge pct={row.revPct} />
          </div>
        </td>

        <td className="py-2.5 px-3 text-right font-mono font-semibold text-blue-300 whitespace-nowrap">
          <div>{int(row.units2026)}</div>
          {!row.isTotal && (
            <div className="text-[10px] font-normal text-slate-500">
              {row.unitsShare2026.toFixed(1)}% uds
            </div>
          )}
        </td>

        <td className="py-2.5 px-3 text-right font-mono text-slate-400 whitespace-nowrap">
          {row.units2025 > 0 ? int(row.units2025) : "—"}
        </td>

        <td
          className={`py-2.5 px-3 text-right font-mono font-medium whitespace-nowrap ${
            row.unitsDiff > 0 ? "text-emerald-400" : row.unitsDiff < 0 ? "text-rose-400" : "text-slate-400"
          }`}
        >
          {row.units2025 > 0 || row.units2026 > 0 ? intSigned(row.unitsDiff) : "—"}
        </td>

        <td className="py-2.5 px-3 text-right whitespace-nowrap">
          <DeltaBadge pct={row.unitsPct} />
        </td>

        <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap">
          <div className="flex items-center justify-end gap-2">
            <div className="hidden md:block w-14 h-1.5 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-indigo-400"
                style={{ width: `${Math.min(100, Math.max(2, row.globalShare2026))}%` }}
              />
            </div>
            <span className="text-slate-100 font-semibold">{row.globalShare2026.toFixed(1)}%</span>
          </div>
          <div className="flex items-center justify-end gap-1.5 text-[10px] mt-0.5">
            {showGlobalSubShare && !row.isTotal && (
              <span className="text-amber-400/80">{row.share2026.toFixed(1)}% AMZ</span>
            )}
            {row.rev2025 > 0 && !row.isTotal && (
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
                {row.globalShareDiffPp.toFixed(1)} pp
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
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">{title}</h3>
          <p className="text-[11px] text-slate-500">{subtitle}</p>
        </div>
        <span className="text-[11px] text-slate-500">Haz clic en cualquier fila para filtrar el panel</span>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/60">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="bg-slate-950 text-[11px] uppercase tracking-wider text-slate-400 border-b border-slate-800">
            <tr>
              <th className="py-2.5 px-3.5">Canal / País</th>
              <th className="py-2.5 px-3 text-right">
                <button type="button" onClick={() => onSort("rev2026")} className="hover:text-slate-200">
                  Ventas 2026{sortArrow("rev2026")}
                </button>
              </th>
              <th className="py-2.5 px-3 text-right">Ventas 2025</th>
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
                <button type="button" onClick={() => onSort("units2026")} className="hover:text-slate-200">
                  Uds 2026{sortArrow("units2026")}
                </button>
              </th>
              <th className="py-2.5 px-3 text-right">Uds 2025</th>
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
  onMetricChange,
  periodLabel,
}: YoYComparisonPanelProps) {
  const [viewMode, setViewMode] = useState<ViewMode>("both");
  const [sortKey, setSortKey] = useState<SortKey>("rev2026");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === "desc" ? "asc" : "desc"));
    } else {
      setSortKey(key);
      setSortDir("desc");
    }
  };

  const { globalRow, channelRows, countryRows, amazonFooterRow, maxChannelPct, maxCountryPct } = useMemo(() => {
    const allSummary = summaries.ALL;
    const baseGlobal2026 = allSummary
      ? metric === "net"
        ? (allSummary.netRevenue ?? allSummary.totalRevenue - (allSummary.returnedRevenue || 0))
        : allSummary.totalRevenue
      : 0;
    const baseGlobal2025 = allSummary
      ? metric === "net"
        ? (allSummary.prevYearNetRevenue ?? (allSummary.prevYearTotalRevenue ?? 0) - (allSummary.prevYearReturnedRevenue || 0))
        : (allSummary.prevYearTotalRevenue ?? 0)
      : 0;
    const baseGlobalUnits2026 = allSummary
      ? metric === "net"
        ? (allSummary.netUnits ?? allSummary.totalUnits - (allSummary.returnedUnits || 0))
        : allSummary.totalUnits
      : 0;

    const gRow = allSummary
      ? buildRow(
          MACRO_CHANNELS[0],
          allSummary,
          metric,
          baseGlobal2026,
          baseGlobal2025,
          baseGlobal2026,
          baseGlobal2025,
          baseGlobalUnits2026
        )
      : null;

    const cRows = MACRO_CHANNELS.slice(1)
      .filter((def) => Boolean(summaries[def.key]))
      .map((def) =>
        buildRow(
          def,
          summaries[def.key],
          metric,
          baseGlobal2026,
          baseGlobal2025,
          baseGlobal2026,
          baseGlobal2025,
          baseGlobalUnits2026
        )
      );

    const amzSummary = summaries.AMAZON_ALL;
    const baseAmz2026 = amzSummary
      ? metric === "net"
        ? (amzSummary.netRevenue ?? amzSummary.totalRevenue - (amzSummary.returnedRevenue || 0))
        : amzSummary.totalRevenue
      : baseGlobal2026;
    const baseAmz2025 = amzSummary
      ? metric === "net"
        ? (amzSummary.prevYearNetRevenue ?? (amzSummary.prevYearTotalRevenue ?? 0) - (amzSummary.prevYearReturnedRevenue || 0))
        : (amzSummary.prevYearTotalRevenue ?? 0)
      : baseGlobal2025;
    const baseAmzUnits2026 = amzSummary
      ? metric === "net"
        ? (amzSummary.netUnits ?? amzSummary.totalUnits - (amzSummary.returnedUnits || 0))
        : amzSummary.totalUnits
      : baseGlobalUnits2026;

    const amzFooter = amzSummary
      ? buildRow(
          { key: "AMAZON_ALL", label: "Total Amazon EU", flag: "🌍", dotColor: "#f59e0b", isTotal: true },
          amzSummary,
          metric,
          baseAmz2026,
          baseAmz2025,
          baseGlobal2026,
          baseGlobal2025,
          baseAmzUnits2026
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
          baseAmz2026,
          baseAmz2025,
          baseGlobal2026,
          baseGlobal2025,
          baseAmzUnits2026
        );
      });

    const sortFn = (a: YoYRow, b: YoYRow) => {
      const val = (r: YoYRow): number => {
        switch (sortKey) {
          case "rev2026":
            return r.rev2026;
          case "revDiff":
            return r.revDiff;
          case "revPct":
            return r.revPct ?? -999999;
          case "units2026":
            return r.units2026;
          case "unitsDiff":
            return r.unitsDiff;
          case "unitsPct":
            return r.unitsPct ?? -999999;
          case "share":
            return r.share2026;
        }
      };
      return sortDir === "desc" ? val(b) - val(a) : val(a) - val(b);
    };

    const sortedChannels = [...cRows].sort(sortFn);
    const sortedCountries = [...rawCountries].sort(sortFn);

    const maxCh = Math.max(
      20,
      ...sortedChannels.map((r) => Math.abs(r.revPct ?? 0)),
      Math.abs(gRow?.revPct ?? 0)
    );
    const maxCo = Math.max(
      20,
      ...sortedCountries.map((r) => Math.abs(r.revPct ?? 0)),
      Math.abs(amzFooter?.revPct ?? 0)
    );

    return {
      globalRow: gRow,
      channelRows: sortedChannels,
      countryRows: sortedCountries,
      amazonFooterRow: amzFooter,
      maxChannelPct: maxCh,
      maxCountryPct: maxCo,
    };
  }, [summaries, availableChannels, metric, sortKey, sortDir]);

  if (!globalRow && channelRows.length === 0 && countryRows.length === 0) return null;

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-6 shadow-sm space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between border-b border-slate-800 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-100">
              Comparativa 2026 vs 2025 — Global, Canales y Países
            </h2>
            <span className="px-2 py-0.5 rounded text-[11px] font-mono bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
              {periodLabel}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Subidas y bajadas en facturación ({metric === "net" ? "neta" : "bruta"}), unidades y cuota frente al mismo periodo de 2025.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-800 bg-slate-950 p-1 text-xs">
            {(
              [
                ["both", "Todo"],
                ["channels", "Canales"],
                ["countries", "Países Amazon"],
              ] as Array<[ViewMode, string]>
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                  viewMode === mode ? "bg-indigo-600 text-white shadow-sm" : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-lg border border-slate-800 bg-slate-950 p-1 text-xs">
            <button
              type="button"
              onClick={() => onMetricChange("net")}
              className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                metric === "net" ? "bg-emerald-600 text-white shadow-sm" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Neta
            </button>
            <button
              type="button"
              onClick={() => onMetricChange("gross")}
              className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                metric === "gross" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Bruta
            </button>
          </div>
        </div>
      </div>

      {(viewMode === "both" || viewMode === "channels") && channelRows.length > 0 && (
        <YoYTable
          title="1. Comparativa Global y por Canal"
          subtitle="Desglose de Amazon, PrestaShop, Cdiscount y Temu respecto a 2025 (cuota sobre el total global)"
          rows={channelRows}
          footerRow={globalRow}
          selectedChannel={selectedChannel}
          onSelectChannel={onSelectChannel}
          sortKey={sortKey}
          sortDir={sortDir}
          onSort={handleSort}
          maxAbsPct={maxChannelPct}
        />
      )}

      {(viewMode === "both" || viewMode === "countries") && countryRows.length > 0 && (
        <YoYTable
          title="2. Comparativa por País (Amazon EU)"
          subtitle="Rendimiento 2026 vs 2025 por país — peso sobre el total global y % dentro de Amazon EU"
          rows={countryRows}
          footerRow={amazonFooterRow}
          selectedChannel={selectedChannel}
          onSelectChannel={onSelectChannel}
          sortKey={sortKey}
          sortDir={sortDir}
          onSort={handleSort}
          maxAbsPct={maxCountryPct}
          showGlobalSubShare
        />
      )}
    </div>
  );
}
