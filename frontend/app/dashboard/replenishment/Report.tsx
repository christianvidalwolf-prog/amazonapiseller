"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { usePrivacy } from "@/lib/PrivacyContext";

const periods = [7, 30, 60, 365] as const;
type Period = (typeof periods)[number];
type Snapshot = Awaited<
  ReturnType<typeof import("@/lib/replenishment").report>
>;
type Row = Snapshot["products"][number];
const views = [
  "Reponer ahora",
  "Más vendidos",
  "Roturas FBA",
  "Sin proveedor",
  "Stock recuperado",
  "Baja rotación",
  "Revisar SKU",
  "Todos",
] as const;
type View = (typeof views)[number];
const control =
  "rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm";
const size = 50;
const available = (units: number | null, filter: string) =>
  filter === "unknown"
    ? units === null
    : !filter ||
      (units !== null && (filter === "yes" ? units > 0 : units === 0));

export default function Report({ initial }: { initial: Snapshot }) {
  const [data, setData] = useState(initial);
  const { products, asOf, source, at, useSales } = data;
  const stale = Date.now() - Date.parse(asOf) > 30 * 3600000;
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const busy = useRef(false);
  const update = useCallback(async (auto = false) => {
    if (busy.current) return;
    busy.current = true;
    setLoading(true);
    try {
      const res = await fetch("/api/replenishment" + (auto ? "?auto=1" : ""), {
        method: "POST",
      });
      if (!res.ok) throw Error();
      setData(await res.json());
      go(0);
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    const timer = setInterval(() => update(true), 900000);
    return () => clearInterval(timer);
  }, [update]);
  const { maskSku, maskProductName, maskAsin, isPrivacyMode } = usePrivacy();
  const [view, setView] = useState<View>(views[0]);
  const [period, setPeriod] = useState<Period>(30);
  const [query, search] = useState("");
  const [provider, choose] = useState("");
  const [amazon, setAmazon] = useState("");
  const [supplier, setSupplier] = useState("");
  const [page, go] = useState(0);
  const sales = (p: Row) => p[`sales_${period}`];
  const filters: Record<View, (p: Row) => boolean> = {
    "Reponer ahora": (p) => p.final_rec > 0,
    "Más vendidos": (p) => sales(p) > 0 && !p.review,
    "Roturas FBA": (p) => p.stock_amz === 0 && sales(p) > 0,
    "Sin proveedor": (p) => !p.supp_stock && sales(p) > 0,
    "Stock recuperado": (p) => p.is_back_in_stock && p.supp_stock > 0,
    "Baja rotación": (p) => p.is_slow_moving,
    "Revisar SKU": (p) => p.review,
    Todos: () => true,
  };
  const providers = Array.from(new Set(products.map((p) => p.provider))).sort();
  const subset = products.filter(
    (p) =>
      (!provider || p.provider === provider) &&
      available(p.stock_amz, amazon) &&
      available(p.supp_stock, supplier) &&
      [p.title, p.sku, p.asin]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const rows = subset
    .filter(filters[view])
    .sort(
      (a, b) =>
        (view === views[0]
          ? (a.days_left ?? Infinity) - (b.days_left ?? Infinity)
          : 0) ||
        sales(b) - sales(a) ||
        b.final_rec - a.final_rec,
    );
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const selectView = (v: View) => {
    setView(v);
    go(0);
  };
  const stockFilter = (
    label: string,
    value: string,
    set: (v: string) => void,
  ) => (
    <select
      aria-label={label}
      className={control}
      value={value}
      onChange={(e) => {
        set(e.target.value);
        go(0);
      }}
    >
      <option value="">{label} · Todo</option>
      {label === "Amazon" && (
        <option value="unknown">Amazon · Sin verificar</option>
      )}
      <option value="yes">{label} · Con stock</option>
      <option value="no">{label} · Sin stock</option>
    </select>
  );
  return (
    <main className="mx-auto max-w-[1600px] space-y-5 p-4 text-slate-100 md:p-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Reposición FBA</h1>
          <p className="text-sm text-slate-400">
            Proveedores y ventas de 365 d · FbaStock ·{" "}
            {new Date(asOf).toLocaleString("es-ES", {
              timeZone: "Europe/Madrid",
              dateStyle: "medium",
              timeStyle: "short",
            })}{" "}
            · Madrid
          </p>
        </div>
        <button disabled={loading} className={control} onClick={() => update()}>
          {loading ? "Consultando Amazon…" : "Actualizar desde Amazon"}
        </button>
      </header>
      <div className="rounded-xl border border-slate-700 bg-slate-900 p-4 text-sm">
        <strong
          className={
            failed || source.includes("Respaldo") || !at
              ? "text-amber-300"
              : "text-teal-300"
          }
        >
          {failed ? "Error al actualizar · datos anteriores" : source}{" "}
          {at &&
            " · " +
              new Date(at).toLocaleString("es-ES", {
                timeZone: "Europe/Madrid",
              }) +
              " Madrid"}
        </strong>
        <p className="mt-1 text-slate-300">
          Ventas 7/30/60 d ·{" "}
          {useSales
            ? "Amazon FBA · pedidos enviados · días completos"
            : "Respaldo FbaStock"}{" "}
          · {products.filter((p) => p.stock_amz === null).length} filas sin
          stock verificable (—), excluidas de las propuestas.
        </p>
      </div>
      {stale && (
        <p role="alert" className="rounded-lg bg-amber-950 p-3 text-amber-200">
          El informe tiene más de 30 horas. Confirma existencias antes de
          comprar.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <input
          type="search"
          className={control + " grow"}
          placeholder="Buscar por producto, SKU o ASIN"
          aria-label="Buscar producto"
          value={query}
          onChange={(e) => {
            search(e.target.value);
            go(0);
          }}
        />
        <select
          className={control}
          aria-label="Proveedor"
          value={provider}
          onChange={(e) => {
            choose(e.target.value);
            go(0);
          }}
        >
          <option value="">Todos los proveedores</option>
          {providers.map((p, index) => (
            <option key={p} value={p}>
              {isPrivacyMode ? "Proveedor " + (index + 1) : p}
            </option>
          ))}
        </select>
        {stockFilter("Amazon", amazon, setAmazon)}
        {stockFilter("Proveedor", supplier, setSupplier)}
        <button
          className={control}
          onClick={() => {
            search("");
            choose("");
            setAmazon("");
            setSupplier("");
            go(0);
          }}
        >
          Limpiar filtros
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-8">
        {views.map((v) => (
          <button
            key={v}
            aria-pressed={view === v}
            onClick={() => selectView(v)}
            className={
              "rounded-xl border p-3 text-left " +
              (view === v
                ? "border-teal-400 bg-teal-950 text-teal-200"
                : "border-slate-800 bg-slate-900 hover:border-slate-500")
            }
          >
            <span className="block text-xs">{v}</span>
            <strong className="text-xl tabular-nums">
              {subset.filter(filters[v]).length}
            </strong>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">
          {view} · {rows.length} filas ·{" "}
          {rows.reduce((n, p) => n + p.final_rec, 0).toLocaleString("es-ES")}{" "}
          uds. sugeridas
        </h2>
        <div className="flex items-center gap-1 text-sm">
          Ventas
          {periods.map((d) => (
            <button
              key={d}
              aria-pressed={period === d}
              className={control + (period === d ? " !bg-indigo-600" : "")}
              onClick={() => {
                setPeriod(d);
                go(0);
              }}
            >
              {d} d
            </button>
          ))}
        </div>
      </div>
      <p className="text-xs text-slate-400">
        Objetivo de 30 días según ventas diarias de 7, 30 y 60 días (50 %, 30 %
        y 20 %). Se descuentan las unidades disponibles, enviadas y en
        recepción. Las reservas y la preparación se muestran aparte. El periodo
        seleccionado solo cambia el ranking y los filtros de ventas.
      </p>
      <div
        key={[page, view, period, query, provider, amazon, supplier].join("|")}
        className="max-h-[65vh] overflow-auto rounded-xl border border-slate-800"
      >
        <table className="w-full whitespace-nowrap text-right text-sm tabular-nums">
          <thead className="sticky top-0 bg-slate-800 text-xs text-slate-300">
            <tr>
              <th className="p-3 text-left">Producto</th>
              <th className="p-3 text-left">Proveedor</th>
              {periods.map((d) => (
                <th key={d} className="p-3">
                  <button
                    className={period === d ? "text-teal-300" : "underline"}
                    onClick={() => {
                      setPeriod(d);
                      selectView("Más vendidos");
                    }}
                  >
                    {d} d{period === d && view === "Más vendidos" ? " ↓" : ""}
                  </button>
                </th>
              ))}
              {[
                "Disponible FBA",
                "Preparación",
                "Enviado",
                "Recepción",
                "Reservado",
                "Stock prov.",
                "Cobertura",
                "Pedir",
              ].map((t) => (
                <th key={t} className="p-3">
                  {t}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800 bg-slate-900/50">
            {rows.slice(page * size, (page + 1) * size).map((p, i) => (
              <tr key={p.sku + p.asin + i} className="hover:bg-slate-800/70">
                <td className="min-w-64 max-w-sm whitespace-normal p-3 text-left">
                  <div className="line-clamp-2">
                    {maskProductName(p.title, p.sku)}
                  </div>
                  <span className="text-xs text-slate-400">
                    {maskSku(p.sku)} ·{" "}
                    {isPrivacyMode ? (
                      maskAsin(p.asin)
                    ) : (
                      <a
                        href={
                          "https://www.amazon.es/dp/" +
                          encodeURIComponent(p.asin)
                        }
                        target="_blank"
                        rel="noreferrer"
                        className="text-indigo-300"
                      >
                        {p.asin} ↗
                      </a>
                    )}
                  </span>
                  {(p.review || p.blocked) && (
                    <div className="text-xs text-amber-300">
                      {p.blocked ? "Retirado" : "Revisar SKU duplicado"}
                    </div>
                  )}
                </td>
                <td className="p-3 text-left">
                  {isPrivacyMode
                    ? "Proveedor " + (providers.indexOf(p.provider) + 1)
                    : p.provider}
                </td>
                {periods.map((d) => (
                  <td
                    key={d}
                    className={
                      "p-3 " +
                      (d === period ? "bg-indigo-500/10 text-indigo-200" : "")
                    }
                  >
                    {p[`sales_${d}`]}
                  </td>
                ))}
                {[
                  p.stock_amz,
                  p.working,
                  p.sent_to_fba,
                  p.receiving,
                  p.reserved,
                  p.supp_stock,
                ].map((n, j) => (
                  <td
                    key={j}
                    className={
                      "p-3 " +
                      (n === 0 && (j === 0 || j === 5) ? "text-rose-300" : "")
                    }
                  >
                    {n ?? "—"}
                  </td>
                ))}
                <td
                  className={
                    "p-3 " +
                    (p.days_left !== null && p.days_left < 14
                      ? "text-amber-300"
                      : "")
                  }
                >
                  {p.days_left === null ? "—" : p.days_left + " d"}
                </td>
                <td className="p-3 font-semibold text-teal-300">
                  {p.final_rec || "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && (
          <p className="p-8 text-center">Sin resultados para estos filtros.</p>
        )}
      </div>
      <footer className="flex items-center justify-end gap-3 text-sm">
        <button
          className={control}
          disabled={!page}
          onClick={() => go(page - 1)}
        >
          Anterior
        </button>
        {page + 1} / {pages}
        <button
          className={control}
          disabled={page + 1 >= pages}
          onClick={() => go(page + 1)}
        >
          Siguiente
        </button>
      </footer>
    </main>
  );
}
