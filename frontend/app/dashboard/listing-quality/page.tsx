"use client";

import { useEffect, useMemo, useState } from "react";
import { API_ORIGIN } from "@/lib/apiBase";

interface QualityFinding {
  sku: string;
  pais: string;
  asin: string | null;
  codigo: string;
  severidad: "P0" | "P1" | "P2";
  campo: string | null;
  detalle: string;
  confianza: string;
  comprable?: boolean;
  propuesta?: { tituloNuevo: string; highlightNuevo: string | null };
}

interface QualityReport {
  at: string;
  parcial: boolean;
  paises: string[];
  universo: number;
  revisados: number;
  sinFicha: number;
  ignorados: number;
  totales: {
    severidades: Record<string, number>;
    porCodigo: Record<string, number>;
    porPais: Record<string, number>;
    hallazgos: number;
  };
  nuevos: number;
  resueltos: number;
  email: string;
  items: QualityFinding[];
}

const DOMAIN: Record<string, string> = { ES: "es", DE: "de", FR: "fr", IT: "it" };
const AUTO_FIXABLE = new Set([
  "LANG_IDENTICAL_ES",
  "LANG_MISMATCH",
  "LANG_TAG_MISMATCH",
  "NO_BULLETS",
  "FEW_BULLETS",
  "NO_DESCRIPTION",
  "SHORT_DESCRIPTION",
  "TITLE_TOO_LONG",
]);
const SEV_STYLE: Record<string, string> = {
  P0: "bg-red-500/20 text-red-300 ring-red-500/40",
  P1: "bg-amber-500/20 text-amber-300 ring-amber-500/40",
  P2: "bg-slate-500/20 text-slate-300 ring-slate-500/40",
};

export default function ListingQualityPage() {
  const [data, setData] = useState<QualityReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sevFilter, setSevFilter] = useState<string>("ALL");
  const [countryFilter, setCountryFilter] = useState<string>("ALL");
  const [search, setSearch] = useState("");
  const [approved, setApproved] = useState<Set<string>>(new Set());

  useEffect(() => {
    fetch(`${API_ORIGIN}/api/listing-quality/approvals`)
      .then(async (res) => {
        if (!res.ok) return [];
        const keys = (await res.json()) as string[];
        return keys
          .filter((k) => k.startsWith("rules:quality-fix:"))
          .map((k) => k.slice("rules:quality-fix:".length).replaceAll(":", "|"));
      })
      .then((list) => setApproved(new Set(list)))
      .catch(() => {});
  }, []);

  const toggleApprove = async (f: QualityFinding) => {
    const key = `${f.sku}|${f.pais}|${f.codigo}`;
    const nextStatus = approved.has(key) ? "cancelled" : "approved";
    const prev = new Set(approved);
    setApproved((s) => {
      const n = new Set(s);
      if (nextStatus === "approved") n.add(key);
      else n.delete(key);
      return n;
    });
    try {
      const res = await fetch(`${API_ORIGIN}/api/listing-quality/approvals`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sku: f.sku, pais: f.pais, codigo: f.codigo, status: nextStatus }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
    } catch {
      setApproved(prev);
    }
  };

  useEffect(() => {
    fetch(`${API_ORIGIN}/api/listing-quality`)
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as QualityReport;
      })
      .then(setData)
      .catch((err: unknown) =>
        setError(
          err instanceof Error && err.message.includes("503")
            ? "Aún sin datos: el agente todavía no ha publicado su primer informe."
            : err instanceof Error
              ? err.message
              : String(err),
        ),
      )
      .finally(() => setLoading(false));
  }, []);

  const items = useMemo(() => {
    const all = data?.items ?? [];
    return all.filter(
      (f) =>
        (sevFilter === "ALL" || f.severidad === sevFilter) &&
        (countryFilter === "ALL" || f.pais === countryFilter) &&
        (!search.trim() || f.sku.toLowerCase().includes(search.trim().toLowerCase())),
    );
  }, [data, sevFilter, countryFilter, search]);

  const [bulkBusy, setBulkBusy] = useState(false);
  const pendingKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const f of items) {
      if (!AUTO_FIXABLE.has(f.codigo)) continue;
      if (f.codigo === "TITLE_TOO_LONG" && !f.propuesta) continue;
      const k = `${f.sku}|${f.pais}|${f.codigo}`;
      if (!approved.has(k)) keys.add(k);
    }
    return [...keys];
  }, [items, approved]);

  const approveAll = async () => {
    if (!pendingKeys.length || bulkBusy) return;
    if (!window.confirm(`¿Aprobar ${pendingKeys.length} arreglo(s)? Se aplicarán en la próxima corrida de arreglos (con preview y topes).`)) return;
    setBulkBusy(true);
    const prev = new Set(approved);
    try {
      const res = await fetch(`${API_ORIGIN}/api/listing-quality/approvals`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: pendingKeys.map((k) => {
            const [sku, pais, codigo] = k.split("|");
            return { sku, pais, codigo };
          }),
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { keys?: string[]; count?: number };
      if (!res.ok && !json.keys?.length) throw new Error(`HTTP ${res.status}`);
      const written = (json.keys ?? []).map((k) => k.replace("rules:quality-fix:", "").replaceAll(":", "|"));
      setApproved((s) => new Set([...s, ...written]));
    } catch {
      setApproved(prev);
    } finally {
      setBulkBusy(false);
    }
  };

  if (loading) return <main className="p-6 text-slate-300">Cargando calidad de listings…</main>;
  if (error || !data) {
    return (
      <main className="p-6">
        <h1 className="text-xl font-semibold text-slate-100">Calidad de listings</h1>
        <p className="mt-4 text-slate-400">{error ?? "Sin datos."}</p>
      </main>
    );
  }

  const sev = data.totales.severidades;
  const byCode = Object.entries(data.totales.porCodigo).sort((a, b) => b[1] - a[1]);

  return (
    <main className="mx-auto max-w-7xl p-6 text-slate-200">
      <div className="flex flex-wrap items-baseline gap-3">
        <h1 className="text-xl font-semibold text-slate-100">Calidad de listings</h1>
        <span className="text-xs text-slate-400">
          Última corrida: {new Date(data.at).toLocaleString("es-ES")}
          {data.parcial ? " · parcial" : ""} · {data.revisados.toLocaleString("es-ES")} revisados de {data.universo.toLocaleString("es-ES")} ·{" "}
          {data.nuevos} nuevos · {data.resueltos} resueltos · email: {data.email}
        </span>
      </div>

      <section className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(["P0", "P1", "P2"] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setSevFilter(sevFilter === s ? "ALL" : s)}
            className={`rounded-lg p-4 text-left ring-1 transition ${SEV_STYLE[s]} ${sevFilter === s ? "ring-2" : ""}`}
          >
            <div className="text-2xl font-bold">{sev[s] ?? 0}</div>
            <div className="text-xs">hallazgos {s}</div>
          </button>
        ))}
        <div className="rounded-lg bg-slate-800/60 p-4 ring-1 ring-slate-700">
          <div className="text-2xl font-bold text-slate-100">{data.totales.hallazgos.toLocaleString("es-ES")}</div>
          <div className="text-xs text-slate-400">total en catálogo (top {data.items.length} visibles)</div>
        </div>
      </section>

      <section className="mt-5 grid gap-3 lg:grid-cols-2">
        <div className="rounded-lg bg-slate-900/70 p-4 ring-1 ring-slate-800">
          <h2 className="text-sm font-semibold text-slate-300">Por código</h2>
          <ul className="mt-2 space-y-1 text-sm">
            {byCode.map(([code, n]) => (
              <li key={code} className="flex justify-between gap-4">
                <span className="font-mono text-xs text-slate-300">{code}</span>
                <span className="text-slate-400">{n.toLocaleString("es-ES")}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-lg bg-slate-900/70 p-4 ring-1 ring-slate-800">
          <h2 className="text-sm font-semibold text-slate-300">Por país</h2>
          <ul className="mt-2 space-y-1 text-sm">
            {Object.entries(data.totales.porPais).map(([cc, n]) => (
              <li key={cc} className="flex justify-between gap-4">
                <span>{cc}</span>
                <span className="text-slate-400">{n.toLocaleString("es-ES")}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-slate-500">
            Detecta a diario. Los arreglos de idioma/huecos se aplican solo tras aprobarlos aquí (botón por hallazgo):
            se ejecutan en la corrida de arreglos —manual desde GitHub Actions o automática si se activa
            QUALITY_FIX_MODE=approved—. Medidas y términos prohibidos requieren arreglo manual. Ignorados por lista: {data.ignorados}.
          </p>
        </div>
      </section>

      <section className="mt-6 flex flex-wrap items-center gap-2">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar SKU…"
          className="rounded-md bg-slate-900 px-3 py-1.5 text-sm ring-1 ring-slate-700 placeholder:text-slate-500"
        />
        {["ALL", "ES", "DE", "FR", "IT"].map((cc) => (
          <button
            key={cc}
            type="button"
            onClick={() => setCountryFilter(cc)}
            className={`rounded-md px-2.5 py-1.5 text-xs ring-1 ${
              countryFilter === cc ? "bg-slate-100 text-slate-900 ring-slate-100" : "bg-slate-900 text-slate-300 ring-slate-700"
            }`}
          >
            {cc === "ALL" ? "Todos" : cc}
          </button>
        ))}
        <span className="text-xs text-slate-500">{items.length} visibles</span>
        <button
          type="button"
          disabled={!pendingKeys.length || bulkBusy}
          onClick={() => void approveAll()}
          className="ml-auto rounded-md bg-emerald-500/20 px-3 py-1.5 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-500/40 transition enabled:hover:bg-emerald-500/30 disabled:opacity-40"
        >
          {bulkBusy
            ? "Aprobando…"
            : pendingKeys.length
              ? `Aprobar todo (${pendingKeys.length})`
              : "Todo aprobado ✓"}
        </button>
      </section>

      <div className="mt-3 overflow-x-auto rounded-lg ring-1 ring-slate-800">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-900 text-xs uppercase text-slate-400">
            <tr>
              <th className="px-3 py-2">Sev</th>
              <th className="px-3 py-2">SKU</th>
              <th className="px-3 py-2">País</th>
              <th className="px-3 py-2">ASIN</th>
              <th className="px-3 py-2">Código</th>
              <th className="px-3 py-2">Campo</th>
              <th className="px-3 py-2">Detalle</th>
              <th className="px-3 py-2">Arreglo</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800 bg-slate-950/60">
            {items.slice(0, 300).map((f, i) => (
              <tr key={`${f.sku}-${f.pais}-${f.codigo}-${i}`} className="align-top">
                <td className="px-3 py-2">
                  <span className={`rounded px-1.5 py-0.5 text-xs font-semibold ring-1 ${SEV_STYLE[f.severidad] ?? ""}`}>{f.severidad}</span>
                </td>
                <td className="px-3 py-2 font-mono text-xs">{f.sku}</td>
                <td className="px-3 py-2">{f.pais}</td>
                <td className="px-3 py-2">
                  {f.asin ? (
                    <a
                      className="text-sky-400 underline"
                      href={`https://www.amazon.${DOMAIN[f.pais] ?? "es"}/dp/${f.asin}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {f.asin}
                    </a>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="px-3 py-2 font-mono text-xs">{f.codigo}</td>
                <td className="px-3 py-2 text-xs text-slate-400">{f.campo ?? "—"}</td>
                <td className="max-w-xl px-3 py-2 text-xs text-slate-300">
                  {f.detalle}
                  {f.propuesta && (
                    <span className="mt-1 block text-slate-400">
                      Propuesta: «{f.propuesta.tituloNuevo}»
                      {f.propuesta.highlightNuevo && (
                        <>
                          <br />
                          Highlight nuevo: «{f.propuesta.highlightNuevo}»
                        </>
                      )}
                    </span>
                  )}
                </td>
                <td className="px-3 py-2">
                  {AUTO_FIXABLE.has(f.codigo) && (f.codigo !== "TITLE_TOO_LONG" || f.propuesta) ? (
                    <button
                      type="button"
                      onClick={() => void toggleApprove(f)}
                      className={`whitespace-nowrap rounded px-2 py-1 text-xs font-medium ring-1 ${
                        approved.has(`${f.sku}|${f.pais}|${f.codigo}`)
                          ? "bg-emerald-500/20 text-emerald-300 ring-emerald-500/40"
                          : "bg-sky-500/15 text-sky-300 ring-sky-500/40 hover:bg-sky-500/25"
                      }`}
                    >
                      {approved.has(`${f.sku}|${f.pais}|${f.codigo}`) ? "Aprobado ✓ (quitar)" : "Aprobar arreglo"}
                    </button>
                  ) : (
                    <span className="text-xs text-slate-500" title="Requiere arreglo manual">
                      manual
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {items.length === 0 && <p className="p-4 text-sm text-slate-500">Sin hallazgos con estos filtros.</p>}
      </div>
    </main>
  );
}
