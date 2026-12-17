"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ALLOWED_MANUAL_CLAIM_STATUSES,
  exportDiscrepanciesCsv,
  type FbaClaimChecklist,
  type FbaClaimStatus,
  type FbaManualClaimStatus,
  type FbaShipmentRecord,
  type FbaShipmentsDashboardResponse,
  isActiveInboundStatus,
  mergeClaimsIntoDashboard,
} from "@/lib/fbaShipments";

type QuickFilter = "ALL" | "DISCREPANCIES" | "ELIGIBLE" | "ACTIVE" | "CASE_OPENED" | "REIMBURSED";

const SHIPMENT_STATUS_META: Record<string, { label: string; cls: string }> = {
  WORKING: { label: "En preparación", cls: "bg-slate-800 text-slate-300 border-slate-700" },
  READY_TO_SHIP: { label: "Listo envío", cls: "bg-sky-950/70 text-sky-300 border-sky-800/70" },
  SHIPPED: { label: "Enviado", cls: "bg-indigo-950/70 text-indigo-300 border-indigo-800/70" },
  IN_TRANSIT: { label: "En tránsito", cls: "bg-indigo-950/70 text-indigo-300 border-indigo-800/70" },
  DELIVERED: { label: "Entregado FC", cls: "bg-cyan-950/70 text-cyan-300 border-cyan-800/70" },
  CHECKED_IN: { label: "Check-in FC", cls: "bg-amber-950/70 text-amber-300 border-amber-800/70" },
  RECEIVING: { label: "Recibiendo", cls: "bg-amber-950/70 text-amber-300 border-amber-800/70" },
  CLOSED: { label: "Cerrado", cls: "bg-emerald-950/60 text-emerald-300 border-emerald-800/60" },
  CANCELLED: { label: "Cancelado", cls: "bg-slate-900 text-slate-500 border-slate-800" },
  ERROR: { label: "Con error", cls: "bg-rose-950/70 text-rose-300 border-rose-800/70" },
};

const CLAIM_STATUS_META: Record<FbaClaimStatus, { label: string; cls: string }> = {
  NO_DISCREPANCY: { label: "Cuadrado", cls: "bg-emerald-950/40 text-emerald-400 border-emerald-800/50" },
  PENDING_RECEIVING: { label: "En recepción", cls: "bg-sky-950/50 text-sky-300 border-sky-800/60" },
  DETECTED: { label: "Detectado (<14d)", cls: "bg-amber-950/50 text-amber-300 border-amber-800/60" },
  ELIGIBLE: { label: "Listo para reclamar", cls: "bg-rose-950/70 text-rose-300 border-rose-700/80" },
  EXPIRED: { label: "Fuera de plazo", cls: "bg-slate-900 text-slate-500 border-slate-700" },
  CASE_OPENED: { label: "Caso abierto", cls: "bg-indigo-950/70 text-indigo-300 border-indigo-700/70" },
  REIMBURSED: { label: "Reembolsado", cls: "bg-emerald-950/70 text-emerald-300 border-emerald-700/70" },
  REJECTED: { label: "Rechazado", cls: "bg-orange-950/70 text-orange-300 border-orange-800/70" },
  CLOSED_NO_ACTION: { label: "Cerrado s/acción", cls: "bg-slate-900 text-slate-400 border-slate-700" },
};

const MANUAL_STATUS_LABELS: Record<FbaManualClaimStatus, string> = {
  DETECTED: "Detectado (en espera)",
  ELIGIBLE: "Listo para reclamar",
  CASE_OPENED: "Caso abierto en Seller Central",
  REIMBURSED: "Reembolsado",
  REJECTED: "Rechazado por Amazon",
  CLOSED_NO_ACTION: "Cerrado sin acción",
};

const eur = (val: number) => val.toLocaleString("es-ES", { style: "currency", currency: "EUR" });
const int = (val: number) => val.toLocaleString("es-ES");
const fmtDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit", year: "numeric" }) : "—";

function StatusBadge({ status }: { status: string }) {
  const meta = SHIPMENT_STATUS_META[status.toUpperCase()] ?? {
    label: status,
    cls: "bg-slate-800 text-slate-300 border-slate-700",
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-medium ${meta.cls}`}>
      {meta.label}
    </span>
  );
}

function ClaimBadge({ status }: { status: FbaClaimStatus }) {
  const meta = CLAIM_STATUS_META[status];
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-semibold ${meta.cls}`}>
      {meta.label}
    </span>
  );
}

const SHORT_TITLE_CHARS = 75;
/** Product name cut to 75 characters; the full name stays in the cell's tooltip. */
const shortTitle = (name: string | null | undefined) => {
  if (!name) return "—";
  const clean = name.replace(/\s+/g, " ").trim();
  return clean.length > SHORT_TITLE_CHARS ? `${clean.slice(0, SHORT_TITLE_CHARS - 1).trimEnd()}…` : clean;
};

export default function FbaShipmentsPage() {
  const [data, setData] = useState<FbaShipmentsDashboardResponse | null>(null);
  const [snapshotUpdatedAt, setSnapshotUpdatedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [quickFilter, setQuickFilter] = useState<QuickFilter>("ALL");
  const [shipmentStatusFilter, setShipmentStatusFilter] = useState<string>("ALL");
  const [search, setSearch] = useState("");

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [packLang, setPackLang] = useState<"es" | "en">("es");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Claim tracker form state for selected shipment
  const [claimStatusInput, setClaimStatusInput] = useState<FbaManualClaimStatus>("ELIGIBLE");
  const [caseIdInput, setCaseIdInput] = useState("");
  const [reimbursedManualInput, setReimbursedManualInput] = useState("");
  const [notesInput, setNotesInput] = useState("");
  const [checklistInput, setChecklistInput] = useState<FbaClaimChecklist>({
    invoice: false,
    pod: false,
    boxLabels: false,
  });
  const [savingClaim, setSavingClaim] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/fba-shipments?days=365", { cache: "no-store" });
      const headerUpdated = res.headers.get("x-snapshot-updated-at");
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.message || `Error HTTP ${res.status}`);
      }
      setData(json as FbaShipmentsDashboardResponse);
      setSnapshotUpdatedAt(headerUpdated || (json as FbaShipmentsDashboardResponse).updatedAt);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const selectedShipment = useMemo(
    () => data?.shipments.find((s) => s.shipmentId === selectedId) ?? null,
    [data, selectedId]
  );

  // Sync drawer form inputs when selecting a shipment
  useEffect(() => {
    if (!selectedShipment) return;
    setSaveFeedback(null);
    const manual = selectedShipment.manualClaim;
    const defaultStatus: FbaManualClaimStatus =
      manual?.status ??
      (ALLOWED_MANUAL_CLAIM_STATUSES.includes(selectedShipment.claimStatus as FbaManualClaimStatus)
        ? (selectedShipment.claimStatus as FbaManualClaimStatus)
        : "DETECTED");
    setClaimStatusInput(defaultStatus);
    setCaseIdInput(manual?.caseId ?? "");
    setNotesInput(manual?.notes ?? "");
    setReimbursedManualInput(
      manual?.reimbursedAmountManual !== null && manual?.reimbursedAmountManual !== undefined
        ? String(manual.reimbursedAmountManual)
        : ""
    );
    setChecklistInput(manual?.checklist ?? { invoice: false, pod: false, boxLabels: false });
  }, [selectedShipment]);

  const copyText = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2200);
  };

  const handleSync = async () => {
    setSyncing(true);
    setNotice(null);
    setError(null);
    try {
      const res = await fetch("/api/fba-shipments/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ days: 365 }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 501) {
        setNotice(
          "En producción (Vercel) los envíos se sincronizan automáticamente vía GitHub Actions. Recargando el último snapshot publicado..."
        );
        await loadData();
        return;
      }
      if (!res.ok) {
        throw new Error(json?.message || `Error HTTP ${res.status}`);
      }
      setData(json as FbaShipmentsDashboardResponse);
      setSnapshotUpdatedAt((json as FbaShipmentsDashboardResponse).updatedAt);
      setNotice("Sincronización en vivo completada desde Amazon SP-API.");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSyncing(false);
    }
  };

  const handleSaveClaim = async () => {
    if (!selectedShipment) return;
    setSavingClaim(true);
    setSaveFeedback(null);
    try {
      const parsedManualAmount =
        reimbursedManualInput.trim() === "" ? null : Number(reimbursedManualInput.replace(",", "."));
      if (parsedManualAmount !== null && !Number.isFinite(parsedManualAmount)) {
        setSaveFeedback({ ok: false, text: "El importe reembolsado manual debe ser un número válido." });
        setSavingClaim(false);
        return;
      }

      const res = await fetch(
        `/api/fba-shipments/${encodeURIComponent(selectedShipment.shipmentId)}/claim`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: claimStatusInput,
            caseId: caseIdInput.trim(),
            notes: notesInput,
            checklist: checklistInput,
            reimbursedAmountManual: parsedManualAmount,
          }),
        }
      );
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.message || `Error HTTP ${res.status}`);
      }

      if (data && json.claim) {
        setData(mergeClaimsIntoDashboard(data, { [selectedShipment.shipmentId]: json.claim }));
      }
      setSaveFeedback({ ok: true, text: "Seguimiento guardado correctamente." });
    } catch (err) {
      setSaveFeedback({
        ok: false,
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setSavingClaim(false);
    }
  };

  const handleExportCsv = () => {
    if (!data) return;
    const csv = exportDiscrepanciesCsv(filteredShipments);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `envios-fba-discrepancias-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const availableStatuses = useMemo(() => {
    const set = new Set<string>();
    for (const s of data?.shipments ?? []) {
      set.add(s.shipmentStatus.toUpperCase());
    }
    return Array.from(set).sort();
  }, [data]);

  const filteredShipments = useMemo(() => {
    const list = data?.shipments ?? [];
    const q = search.trim().toLowerCase();

    return list.filter((s) => {
      if (quickFilter === "DISCREPANCIES" && s.totalMissingUnits === 0 && s.totalOverageUnits === 0) {
        return false;
      }
      if (quickFilter === "ELIGIBLE" && s.claimStatus !== "ELIGIBLE") return false;
      if (quickFilter === "ACTIVE" && !isActiveInboundStatus(s.shipmentStatus)) return false;
      if (quickFilter === "CASE_OPENED" && s.claimStatus !== "CASE_OPENED") return false;
      if (quickFilter === "REIMBURSED" && s.claimStatus !== "REIMBURSED") return false;

      if (shipmentStatusFilter !== "ALL" && s.shipmentStatus.toUpperCase() !== shipmentStatusFilter) {
        return false;
      }

      if (q) {
        const headerMatch =
          s.shipmentId.toLowerCase().includes(q) ||
          s.shipmentName.toLowerCase().includes(q) ||
          s.destinationFc.toLowerCase().includes(q) ||
          (s.manualClaim?.caseId.toLowerCase().includes(q) ?? false);
        if (headerMatch) return true;
        return s.items.some(
          (it) =>
            it.sellerSku.toLowerCase().includes(q) ||
            it.fnsku.toLowerCase().includes(q) ||
            (it.asin?.toLowerCase().includes(q) ?? false) ||
            (it.productName?.toLowerCase().includes(q) ?? false)
        );
      }

      return true;
    });
  }, [data, quickFilter, shipmentStatusFilter, search]);

  const kpis = data?.kpis;

  return (
    <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* HEADER */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 border border-amber-500/30 font-mono text-xs font-semibold">
              FBA INBOUND
            </span>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-100">
              Envíos FBA y Control de Discrepancias
            </h1>
          </div>
          <p className="text-sm text-slate-400 mt-1">
            Seguimiento de envíos hacia centros logísticos FBA, enviado vs. recibido, valoración de faltantes y Claim Pack para reclamar en Seller Central.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {snapshotUpdatedAt && (
            <span className="text-xs text-slate-400 bg-slate-900 border border-slate-800 px-3 py-1.5 rounded-lg">
              Última sincro: {new Date(snapshotUpdatedAt).toLocaleString("es-ES")}
            </span>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!data || filteredShipments.length === 0}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 disabled:opacity-40 transition"
          >
            Exportar discrepancias CSV
          </button>
          <button
            type="button"
            onClick={handleSync}
            disabled={syncing}
            className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-50 transition shadow-sm"
          >
            {syncing ? "Sincronizando..." : "Sincronizar ahora"}
          </button>
        </div>
      </div>

      {/* NOTICES / ERRORS */}
      {notice && (
        <div className="p-3.5 rounded-xl bg-sky-950/40 border border-sky-800/60 text-sky-200 text-xs flex items-center justify-between gap-4">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-sky-300 hover:text-white font-semibold"
          >
            Cerrar
          </button>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl bg-red-950/40 border border-red-800/60 text-red-200 text-sm flex items-center justify-between gap-4">
          <span>{error}</span>
          <button
            type="button"
            onClick={loadData}
            className="px-3 py-1 bg-red-900/70 hover:bg-red-800 text-red-100 text-xs rounded-md transition shrink-0"
          >
            Reintentar
          </button>
        </div>
      )}

      {/* KPI CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-gradient-to-br from-slate-900 to-slate-950 border border-slate-800">
          <div className="text-xs text-slate-400 font-medium">ENVÍOS ACTIVOS / EN RECEPCIÓN</div>
          <div className="mt-2 text-3xl font-extrabold text-sky-300">
            {kpis ? int(kpis.activeShipments) : "—"}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            {kpis ? `${int(kpis.totalShipments)} envíos totales (${data?.windowDays ?? 365}d)` : "Cargando..."}
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-gradient-to-br from-slate-900 to-slate-950 border border-rose-500/30">
          <div className="text-xs text-slate-400 font-medium">ENVÍOS CON DISCREPANCIAS</div>
          <div className="mt-2 text-3xl font-extrabold text-rose-400">
            {kpis ? int(kpis.shipmentsWithDiscrepancies) : "—"}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            {kpis ? `${int(kpis.eligibleShipments)} listos para reclamar ahora` : "Cargando..."}
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-gradient-to-br from-slate-900 to-slate-950 border border-amber-500/30">
          <div className="text-xs text-slate-400 font-medium">VALOR RECLAMABLE ESTIMADO (COGS)</div>
          <div className="mt-2 text-3xl font-extrabold text-amber-300">
            {kpis ? eur(kpis.estimatedClaimableEur) : "—"}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            {kpis
              ? `${int(kpis.totalMissingUnits)} uds faltantes${kpis.cogsMissingSkus > 0 ? ` · ${kpis.cogsMissingSkus} SKUs sin COGS` : ""}`
              : "Cargando..."}
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-gradient-to-br from-slate-900 to-slate-950 border border-emerald-500/30">
          <div className="text-xs text-slate-400 font-medium">RECUPERADO / REEMBOLSADO</div>
          <div className="mt-2 text-3xl font-extrabold text-emerald-400">
            {kpis ? eur(kpis.totalReimbursedEur) : "—"}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            {kpis
              ? `${int(kpis.reimbursedShipmentsCount)} reembolsados · ${int(kpis.openCasesCount)} casos abiertos`
              : "Cargando..."}
          </div>
        </div>
      </div>

      {/* FILTER BAR */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-slate-900/60 border border-slate-800 rounded-xl p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ["ALL", "Todos"],
              ["DISCREPANCIES", "Con discrepancias"],
              ["ELIGIBLE", "Listos para reclamar"],
              ["ACTIVE", "Activos / En tránsito"],
              ["CASE_OPENED", "Casos abiertos"],
              ["REIMBURSED", "Reembolsados"],
            ] as Array<[QuickFilter, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setQuickFilter(key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                quickFilter === key
                  ? "bg-slate-100 text-slate-900 font-semibold"
                  : "bg-slate-950/70 text-slate-400 hover:text-slate-100 border border-slate-800"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={shipmentStatusFilter}
            onChange={(e) => setShipmentStatusFilter(e.target.value)}
            aria-label="Filtrar por estado de envío"
            className="bg-slate-950 border border-slate-800 text-slate-300 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
          >
            <option value="ALL">Estado envío: Todos</option>
            {availableStatuses.map((st) => (
              <option key={st} value={st}>
                {SHIPMENT_STATUS_META[st]?.label ?? st} ({st})
              </option>
            ))}
          </select>

          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar Shipment ID, SKU, FNSKU, FC, Case ID..."
            className="bg-slate-950 border border-slate-800 text-slate-200 rounded-lg px-3 py-1.5 text-xs w-64 sm:w-72 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        </div>
      </div>

      {/* SHIPMENTS TABLE */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/50 overflow-hidden shadow-xl">
        {loading ? (
          <div className="p-12 text-center text-slate-400 text-sm flex flex-col items-center gap-3">
            <div className="w-8 h-8 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin" />
            <span>Cargando envíos FBA y calculando discrepancias...</span>
          </div>
        ) : filteredShipments.length === 0 ? (
          <div className="p-12 text-center text-slate-400 text-sm">
            No hay envíos FBA que coincidan con los filtros seleccionados.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-300 border-collapse">
              <thead className="bg-slate-950/90 text-slate-400 font-semibold border-b border-slate-800">
                <tr>
                  <th className="p-3.5">SHIPMENT ID / FECHA</th>
                  <th className="p-3.5">NOMBRE ENVÍO / DESTINO</th>
                  <th className="p-3.5">ESTADO ENVÍO</th>
                  <th className="p-3.5 text-right">ENVIADO / RECIBIDO</th>
                  <th className="p-3.5 text-right">DISCREPANCIA</th>
                  <th className="p-3.5 text-right">IMPACTO COGS</th>
                  <th className="p-3.5">RECLAMACIÓN / CASO</th>
                  <th className="p-3.5 text-center">ACCIÓN</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filteredShipments.map((s) => {
                  const pct =
                    s.totalUnitsShipped > 0
                      ? Math.min(100, Math.round((s.totalUnitsReceived / s.totalUnitsShipped) * 100))
                      : 100;
                  return (
                    <tr
                      key={s.shipmentId}
                      onClick={() => setSelectedId(s.shipmentId)}
                      className="hover:bg-slate-800/40 cursor-pointer transition"
                    >
                      <td className="p-3.5 whitespace-nowrap">
                        <div className="flex items-center gap-1.5 font-mono font-bold text-slate-100">
                          <span>{s.shipmentId}</span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              copyText(s.shipmentId, s.shipmentId);
                            }}
                            title="Copiar Shipment ID"
                            className="text-slate-500 hover:text-slate-200 px-1"
                          >
                            {copiedKey === s.shipmentId ? "✓" : "⧉"}
                          </button>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {fmtDate(s.createdAt)}
                          {s.daysSinceCreated !== null ? ` · hace ${s.daysSinceCreated}d` : ""}
                        </div>
                      </td>

                      <td className="p-3.5">
                        <div className="font-medium text-slate-200 truncate max-w-xs" title={s.shipmentName}>
                          {s.shipmentName}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          FC: <span className="font-mono text-slate-300">{s.destinationFc || "—"}</span> · {s.items.length} SKUs
                        </div>
                      </td>

                      <td className="p-3.5 whitespace-nowrap">
                        <StatusBadge status={s.shipmentStatus} />
                      </td>

                      <td className="p-3.5 text-right whitespace-nowrap">
                        <div className="font-mono font-semibold text-slate-200">
                          {int(s.totalUnitsShipped)} / {int(s.totalUnitsReceived)}
                        </div>
                        <div className="w-24 ml-auto mt-1 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full ${
                              s.totalMissingUnits > 0 ? "bg-amber-400" : "bg-emerald-400"
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </td>

                      <td className="p-3.5 text-right whitespace-nowrap font-mono">
                        {s.totalMissingUnits > 0 ? (
                          <span className="text-rose-400 font-bold">-{int(s.totalMissingUnits)} uds</span>
                        ) : s.totalOverageUnits > 0 ? (
                          <span className="text-sky-400 font-bold">+{int(s.totalOverageUnits)} uds</span>
                        ) : (
                          <span className="text-emerald-400">0</span>
                        )}
                      </td>

                      <td className="p-3.5 text-right whitespace-nowrap font-mono">
                        {s.totalMissingUnits > 0 ? (
                          <div>
                            <div className="font-bold text-amber-300">{eur(s.estimatedClaimableEur)}</div>
                            {s.cogsMissingSkus > 0 && (
                              <div className="text-[10px] text-slate-500">
                                {s.cogsMissingSkus} SKU sin COGS
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-600">—</span>
                        )}
                      </td>

                      <td className="p-3.5 whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          <ClaimBadge status={s.claimStatus} />
                          {s.manualClaim?.caseId && (
                            <span className="text-[10px] font-mono text-indigo-300">
                              Caso: {s.manualClaim.caseId}
                            </span>
                          )}
                          {s.reimbursedAmountEur > 0 && (
                            <span className="text-[10px] font-mono text-emerald-400">
                              Abonado: {eur(s.reimbursedAmountEur)}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="p-3.5 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedId(s.shipmentId);
                          }}
                          className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold transition ${
                            s.totalMissingUnits > 0 && s.claimStatus !== "REIMBURSED"
                              ? "bg-indigo-600 hover:bg-indigo-500 text-white"
                              : "bg-slate-800 hover:bg-slate-700 text-slate-200"
                          }`}
                        >
                          {s.totalMissingUnits > 0 ? "Reclamar / Detalle" : "Ver detalle"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* DETAIL + CLAIM PACK DRAWER */}
      {selectedShipment && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <button
            type="button"
            aria-label="Cerrar panel de detalle"
            onClick={() => setSelectedId(null)}
            className="fixed inset-0 bg-black/75 backdrop-blur-sm cursor-default"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Detalle del envío ${selectedShipment.shipmentId}`}
            className="relative z-10 w-full max-w-4xl bg-slate-950 border-l border-slate-800 h-full overflow-y-auto p-6 space-y-6 shadow-2xl"
          >
            {/* DRAWER HEADER */}
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-800 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-lg font-extrabold text-slate-100">
                    {selectedShipment.shipmentId}
                  </span>
                  <StatusBadge status={selectedShipment.shipmentStatus} />
                  <ClaimBadge status={selectedShipment.claimStatus} />
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  {selectedShipment.shipmentName} · FC destino: <strong>{selectedShipment.destinationFc || "—"}</strong> · Creado: {fmtDate(selectedShipment.createdAt)}
                </p>
                {selectedShipment.claimDeadlineAt && selectedShipment.totalMissingUnits > 0 && (
                  <p className="text-[11px] text-slate-400 mt-1">
                    Ventana límite estimada de reclamación: <strong>{fmtDate(selectedShipment.claimDeadlineAt)}</strong>{" "}
                    {selectedShipment.daysUntilDeadline !== null &&
                      (selectedShipment.daysUntilDeadline >= 0
                        ? `(${selectedShipment.daysUntilDeadline} días restantes)`
                        : "(plazo vencido)")}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={`https://sellercentral.amazon.es/fba/inbound-shipment/summary/${encodeURIComponent(
                    selectedShipment.shipmentId
                  )}/reconcile`}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 transition"
                >
                  Abrir Reconcile en Seller Central ↗
                </a>
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700"
                >
                  Cerrar
                </button>
              </div>
            </div>

            {/* ITEMS TABLE */}
            <div className="space-y-2">
              <h2 className="text-sm font-bold text-slate-200">
                Desglose por SKU ({selectedShipment.items.length} líneas)
              </h2>
              <div className="rounded-xl border border-slate-800 overflow-x-auto bg-slate-900/40">
                <table className="w-full text-left text-xs text-slate-300 border-collapse">
                  <thead className="bg-slate-900 text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="p-2.5">SKU / FNSKU / ASIN</th>
                      <th className="p-2.5">PRODUCTO</th>
                      <th className="p-2.5 text-right">ENVIADO</th>
                      <th className="p-2.5 text-right">RECIBIDO</th>
                      <th className="p-2.5 text-right">DIF.</th>
                      <th className="p-2.5 text-right">COGS</th>
                      <th className="p-2.5 text-right">IMPACTO</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {selectedShipment.items.map((it) => (
                      <tr key={`${it.sellerSku}-${it.fnsku}`}>
                        <td className="p-2.5 font-mono text-[11px] whitespace-nowrap">
                          <div className="font-bold text-slate-100">{it.sellerSku}</div>
                          <div className="text-slate-500">
                            {it.fnsku} {it.asin ? `· ${it.asin}` : ""}
                          </div>
                        </td>
                        <td className="p-2.5 max-w-md text-slate-300" title={it.productName ?? ""}>
                          {shortTitle(it.productName)}
                        </td>
                        <td className="p-2.5 text-right font-mono">{int(it.quantityShipped)}</td>
                        <td className="p-2.5 text-right font-mono">{int(it.quantityReceived)}</td>
                        <td className="p-2.5 text-right font-mono font-bold">
                          {it.discrepancyUnits < 0 ? (
                            <span className="text-rose-400">{it.discrepancyUnits}</span>
                          ) : it.discrepancyUnits > 0 ? (
                            <span className="text-sky-400">+{it.discrepancyUnits}</span>
                          ) : (
                            <span className="text-emerald-400">0</span>
                          )}
                        </td>
                        <td className="p-2.5 text-right font-mono">
                          {it.unitCost !== null ? eur(it.unitCost) : <span className="text-slate-500">N/D</span>}
                        </td>
                        <td className="p-2.5 text-right font-mono font-semibold text-amber-300">
                          {it.estimatedLossEur !== null ? eur(it.estimatedLossEur) : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* MATCHED REIMBURSEMENTS */}
            {selectedShipment.matchedReimbursements.length > 0 && (
              <div className="space-y-2">
                <h2 className="text-sm font-bold text-emerald-300">
                  Reembolsos de Amazon conciliados ({selectedShipment.matchedReimbursements.length})
                </h2>
                <div className="rounded-xl border border-emerald-800/50 bg-emerald-950/20 p-3 space-y-1.5 text-xs">
                  {selectedShipment.matchedReimbursements.map((r) => (
                    <div
                      key={r.reimbursementId}
                      className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-900/40 last:border-0 pb-1.5 last:pb-0"
                    >
                      <div className="font-mono text-slate-200">
                        ID {r.reimbursementId} · {r.sku} · {r.reason} ·{" "}
                        <span className="text-emerald-400">Match {r.matchType}</span>
                        {r.caseId ? ` (Caso ${r.caseId})` : ""}
                      </div>
                      <div className="font-mono font-bold text-emerald-300">
                        {r.quantityTotal} uds · {eur(r.amountTotal)} ({fmtDate(r.approvalDate)})
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* CLAIM PACK GENERATOR */}
            {selectedShipment.claimPack && (
              <div className="rounded-2xl border border-indigo-500/30 bg-slate-900/60 p-4 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-indigo-300">
                      Claim Pack — Reclamación en 1 clic
                    </h2>
                    <p className="text-[11px] text-slate-400">
                      Amazon SP-API no permite abrir casos vía API. Copia el texto generado, ábrelo en Reconcile y registra abajo el Case ID para seguimiento automático.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPackLang("es")}
                      className={`px-2.5 py-1 rounded text-xs font-semibold ${
                        packLang === "es"
                          ? "bg-indigo-600 text-white"
                          : "bg-slate-800 text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      Español
                    </button>
                    <button
                      type="button"
                      onClick={() => setPackLang("en")}
                      className={`px-2.5 py-1 rounded text-xs font-semibold ${
                        packLang === "en"
                          ? "bg-indigo-600 text-white"
                          : "bg-slate-800 text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      English
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs">
                    <span className="text-slate-200 font-medium truncate">
                      <strong>Asunto:</strong> {selectedShipment.claimPack[packLang].subject}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        copyText(
                          selectedShipment.claimPack![packLang].subject,
                          `subj-${selectedShipment.shipmentId}`
                        )
                      }
                      className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] shrink-0"
                    >
                      {copiedKey === `subj-${selectedShipment.shipmentId}` ? "✓ Copiado" : "Copiar asunto"}
                    </button>
                  </div>

                  <textarea
                    readOnly
                    rows={10}
                    value={selectedShipment.claimPack[packLang].body}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs font-mono text-slate-200 leading-relaxed focus:outline-none"
                  />

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        copyText(
                          selectedShipment.claimPack![packLang].body,
                          `body-${selectedShipment.shipmentId}`
                        )
                      }
                      className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition"
                    >
                      {copiedKey === `body-${selectedShipment.shipmentId}`
                        ? "✓ Mensaje copiado"
                        : "Copiar mensaje completo"}
                    </button>
                    <a
                      href={selectedShipment.claimPack.reconcileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 text-xs font-semibold transition"
                    >
                      Ir a Reconcile en Seller Central ↗
                    </a>
                  </div>
                </div>
              </div>
            )}

            {/* CASE TRACKER FORM */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-4 space-y-4">
              <h2 className="text-sm font-bold text-slate-200">
                Seguimiento del Caso y Evidencias
              </h2>

              <div className="flex flex-wrap gap-4 text-xs text-slate-300">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={checklistInput.invoice}
                    onChange={(e) =>
                      setChecklistInput((prev) => ({ ...prev, invoice: e.target.checked }))
                    }
                    className="rounded border-slate-700 bg-slate-950"
                  />
                  Factura comercial lista
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={checklistInput.pod}
                    onChange={(e) =>
                      setChecklistInput((prev) => ({ ...prev, pod: e.target.checked }))
                    }
                    className="rounded border-slate-700 bg-slate-950"
                  />
                  POD / Albarán de entrega listo
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={checklistInput.boxLabels}
                    onChange={(e) =>
                      setChecklistInput((prev) => ({ ...prev, boxLabels: e.target.checked }))
                    }
                    className="rounded border-slate-700 bg-slate-950"
                  />
                  Etiquetas / contenido de cajas verificado
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="claim-status" className="block text-[11px] text-slate-400 mb-1">
                    Estado reclamación
                  </label>
                  <select
                    id="claim-status"
                    value={claimStatusInput}
                    onChange={(e) => setClaimStatusInput(e.target.value as FbaManualClaimStatus)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200"
                  >
                    {ALLOWED_MANUAL_CLAIM_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {MANUAL_STATUS_LABELS[st]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="claim-case-id" className="block text-[11px] text-slate-400 mb-1">
                    Case ID de Amazon
                  </label>
                  <input
                    id="claim-case-id"
                    type="text"
                    value={caseIdInput}
                    onChange={(e) => setCaseIdInput(e.target.value)}
                    placeholder="Ej: 10928374651"
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono text-slate-200"
                  />
                </div>

                <div>
                  <label htmlFor="claim-reimbursed-manual" className="block text-[11px] text-slate-400 mb-1">
                    Reembolso manual (€, opcional)
                  </label>
                  <input
                    id="claim-reimbursed-manual"
                    type="text"
                    value={reimbursedManualInput}
                    onChange={(e) => setReimbursedManualInput(e.target.value)}
                    placeholder="Ej: 45.90"
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono text-slate-200"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="claim-notes" className="block text-[11px] text-slate-400 mb-1">
                  Notas de seguimiento
                </label>
                <textarea
                  id="claim-notes"
                  rows={2}
                  value={notesInput}
                  onChange={(e) => setNotesInput(e.target.value)}
                  placeholder="Respuesta de Seller Support, número de seguimiento, fecha prevista..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200"
                />
              </div>

              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={handleSaveClaim}
                  disabled={savingClaim}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold disabled:opacity-50 transition"
                >
                  {savingClaim ? "Guardando..." : "Guardar seguimiento"}
                </button>

                {saveFeedback && (
                  <span
                    className={`text-xs font-medium ${
                      saveFeedback.ok ? "text-emerald-400" : "text-rose-400"
                    }`}
                  >
                    {saveFeedback.text}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
