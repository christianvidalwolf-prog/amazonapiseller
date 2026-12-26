import { formatPctSigned } from "@/lib/salesFormat";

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
      <span className="inline-flex items-center rounded bg-slate-800/80 px-1.5 py-0.5 text-[11px] font-medium text-slate-500">
        N/D
      </span>
    );
  }
  const isUp = pct > 0.05;
  const isDown = pct < -0.05;
  const isGood = invertColors ? isDown : isUp;
  const isBad = invertColors ? isUp : isDown;
  const colorClass = isGood
    ? "bg-emerald-950 text-emerald-200"
    : isBad
    ? "bg-rose-950 text-rose-200"
    : "bg-slate-800 text-slate-400";

  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded font-semibold tabular-nums ${
        compact ? "px-1.5 py-0.5 text-[11px]" : "px-2 py-0.5 text-xs"
      } ${colorClass}`}
    >
      <span aria-hidden="true" className="text-[8px]">{isUp ? "▲" : isDown ? "▼" : "•"}</span>
      {formatPctSigned(pct)}
    </span>
  );
}
