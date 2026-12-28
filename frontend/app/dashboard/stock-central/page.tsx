"use client";
import { useEffect, useMemo, useState } from "react";
import { usePrivacy } from "@/lib/PrivacyContext";

type Price = [
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
];
type Row = [
  string,
  number,
  number | null,
  number | null,
  number | null,
  number | null,
  string,
  string,
  number | null,
  Price?,
  Price?,
  Price?,
  Price?,
];
type Diff = [
  string,
  number,
  (string | number | null)[] | null,
  (string | number | null)[] | null,
];
type Report = {
  time: string;
  day: string;
  eligible: number;
  central?: boolean;
  streak: number;
  warnings: string[];
  channels: Record<
    string,
    { rows: number; distinct: number; positive: number; diff: Diff[] }
  >;
  suppliers: [string, string, number, string][];
  details: Record<string, Row[]>;
  history: Record<string, { equal: boolean; differences: number }>;
  log: {
    errors: string[];
    reconciliation: Record<
      string,
      { descuadradas: number; ok: number; fallos: number }
    >;
  };
};
const providers: Record<string, string> = {
  DC: "DC Casa",
  VC: "Vives de la Cortada",
  SG: "Signes Grimalt",
  MD: "Trediser",
};
const button =
  "rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm disabled:opacity-40 hover:border-cyan-500";
const fmt = (n: number) => n.toLocaleString("es-ES", { useGrouping: true });
const eur = (n: number | null | undefined) =>
  n == null
    ? "—"
    : n.toLocaleString("es-ES", { style: "currency", currency: "EUR" });
const date = (s: string) => s.slice(0, 10).split("-").reverse().join("/");
const countries = ["ES", "DE", "FR", "IT"];
const tabs = [
  "Amazon",
  "PrestaShop",
  "Cdiscount",
  "Diferencias",
  "Ejecuciones",
];
export default function Central() {
  const [report, setReport] = useState<Report>(),
    [error, setError] = useState(false),
    [revision, reload] = useState(0),
    [day, setDay] = useState("latest"),
    [days, setDays] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    setReport(undefined);
    setError(false);
    async function get() {
      const res = await fetch("/api/stock-central?day=" + day, {
        cache: "no-store",
      });
      if (!res.ok || !res.body) throw Error();
      const data: Report = await new Response(
        res.body.pipeThrough(new DecompressionStream("gzip")),
      ).json();
      if (live) {
        setReport(data);
        if (day === "latest") setDays(Object.keys(data.history).reverse());
      }
    }
    get().catch(() => {
      if (live) setError(true);
    });
    return () => {
      live = false;
    };
  }, [day, revision]);
  return (
    <div className="space-y-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-widest text-cyan-300">
            Catálogo · FBM
          </p>
          <h1 className="text-2xl font-semibold">Stock y precios</h1>
        </div>
        <div className="flex gap-2">
          <select
            className={button}
            aria-label="Informe"
            value={day}
            onChange={(e) => setDay(e.target.value)}
          >
            <option value="latest">Último informe</option>
            {days.map((d) => (
              <option key={d} value={d}>
                {date(d)}
              </option>
            ))}
          </select>
          <button className={button} onClick={() => reload((v) => v + 1)}>
            Actualizar vista
          </button>
        </div>
      </div>
      {report ? (
        <Panel data={report} latest={day === "latest"} />
      ) : (
        <p role="status">
          {error
            ? "No se pudo leer el informe privado. Comprueba tu sesión y vuelve a intentarlo."
            : "Leyendo el informe de Supabase…"}
        </p>
      )}
    </div>
  );
}
function Panel({ data, latest }: { data: Report; latest: boolean }) {
  const { maskSku, isPrivacyMode } = usePrivacy();
  const [tab, setTab] = useState("Amazon"),
    [q, setQ] = useState(""),
    [page, setPage] = useState(0),
    [provider, setProvider] = useState(""),
    [filter, setFilter] = useState(""),
    [country, setCountry] = useState(0);
  const amazon = tab === "Amazon",
    web = tab === "PrestaShop";
  const diffs = Object.entries(data.channels).flatMap(([k, v]) =>
    v.diff.map((d) => [k, ...d] as [string, ...Diff]),
  );
  const rows = useMemo(
    () =>
      (data.details[tab] || []).filter(
        (r) =>
          (!q || r[0].toLowerCase().includes(q.trim().toLowerCase())) &&
          (!provider || r[6] === provider) &&
          (!filter ||
            (filter === "positive"
              ? Number(r[2]) > 0
              : filter === "zero"
                ? r[2] === 0
                : filter === "protected"
                  ? r[8] == null
                  : r[2] == null)),
      ),
    [data, tab, provider, filter, q],
  );
  const warnings = [...data.warnings];
  if (latest && Date.now() - Date.parse(data.time) > 26 * 3600000)
    warnings.push("El último informe tiene más de 26 horas.");
  function open(t: string) {
    setTab(t);
    setPage(0);
    setFilter("");
    setQ("");
    setProvider("");
  }
  const headers = amazon
    ? [
        "SKU",
        "Proveedor",
        "Uds. base",
        "Uds. envío",
        "Base ES",
        "Precio " + countries[country],
        "Mín.",
        "Máx.",
        "Oferta",
        "Regla",
      ]
    : web
      ? ["SKU", "Stock web"]
      : ["SKU", "Stock", "Precio del fichero"];
  function cells(r: Row) {
    const sku = maskSku(r[0]);
    if (!amazon)
      return web ? [sku, r[2] ?? "—"] : [sku, r[2] ?? "—", eur(r[3])];
    const p = r[9 + country] as Price | undefined;
    return [
      sku,
      providers[r[6]] || r[6] || "Sin asignar",
      r[2] ?? "—",
      r[8] ?? "—",
      eur(r[3]),
      eur(p?.[0] ?? p?.[2]),
      eur(p?.[3]),
      eur(p?.[4]),
      eur(p?.[1]),
      !p
        ? "Excluido"
        : p[2] != null
          ? "Fijo / panel"
          : p[0] == null
            ? "Solo stock"
            : "Feed",
    ];
  }
  function csv() {
    const text = [headers, ...rows.map(cells)]
      .map((row) =>
        row
          .map(
            (v) =>
              '"' +
              String(v)
                .replace(/^[\s=+@-]/, "'$&")
                .replaceAll('"', '""') +
              '"',
          )
          .join(";"),
      )
      .join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(["\ufeff" + text], { type: "text/csv" }),
    );
    a.download = "Stock-" + tab + "-" + data.day + ".csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  return (
    <>
      <p className="text-sm text-slate-400">
        {date(data.day)} · {data.time.slice(11, 16)} Madrid · {data.central ? "Motor central activo · Control de reproducción" : <>Comparación sin envío · {data.streak}/7 días consecutivos sin incidencias de cálculo</>} · Precios y exclusiones estimados según las reglas del panel
      </p>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Object.entries(data.channels).map(([k, v]) => (
          <button
            key={k}
            className="rounded-xl border border-slate-700 bg-slate-900 p-4 text-left hover:border-cyan-400"
            onClick={() => open(k)}
          >
            <span className="text-sm text-slate-300">{k}</span>
            <b className="my-1 block text-2xl">{fmt(v.distinct)} SKU</b>
            <span className="text-xs text-slate-400">
              {fmt(v.positive)} filas con stock de {fmt(v.rows)}
            </span>
          </button>
        ))}
        <button
          className="rounded-xl border border-slate-700 bg-slate-900 p-4 text-left"
          onClick={() => open("Diferencias")}
        >
          <span className="text-sm">Diferencias de cálculo</span>
          <b className="my-1 block text-2xl text-amber-300">
            {fmt(diffs.length)}
          </b>
          <span className="text-xs text-slate-400">
            Respecto a los archivos del día
          </span>
        </button>
      </div>
      {!!(warnings.length || data.log.errors.length) && (
        <div className="rounded-lg border border-amber-800 bg-amber-950/30 p-3 text-sm text-amber-200">
          {warnings.map((w) => (
            <p key={w}>{w.replace(/^[A-Z]{2}/, (c) => providers[c] || c)}</p>
          ))}
          {data.log.errors.length > 0 && (
            <button className="underline" onClick={() => open("Ejecuciones")}>
              {data.log.errors.length} errores registrados en la subida. Ver
              detalle
            </button>
          )}
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {data.suppliers.map(([k, f, n, t]) => (
          <button
            key={k}
            title={f}
            onClick={() => {
              open("Amazon");
              setProvider(k);
            }}
            className="rounded-lg bg-slate-900 p-3 text-left text-sm hover:bg-slate-800"
          >
            {providers[k]} · {fmt(n)}
            <span className="mt-1 block text-xs text-slate-400">
              Fichero del {date(t)} · {t.slice(11)}
            </span>
          </button>
        ))}
      </div>
      <nav className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t}
            className={
              button + (t === tab ? " border-cyan-400 text-cyan-300" : "")
            }
            onClick={() => open(t)}
          >
            {t}
          </button>
        ))}
      </nav>
      {tab === "Ejecuciones" ? (
        <div className="space-y-3 text-sm">
          <h2 className="font-bold">Registro de la subida de las 09:00</h2>
          {data.log.errors.map((e, i) => (
            <div key={i} className="text-amber-300">
              {isPrivacyMode && e.includes("Precio") ? "Error de precio" : e}
            </div>
          ))}
          <h2 className="font-bold">Conciliación de stock FBM</h2>
          {Object.keys(data.log.reconciliation).length === 0 && (
            <p>No hay resultado registrado para este día.</p>
          )}
          {Object.entries(data.log.reconciliation).map(([c, v]) => (
            <div key={c}>
              {c} · {v.descuadradas} diferencias · {v.ok} corregidas ·{" "}
              {v.fallos} fallos
            </div>
          ))}
          <p>
            La conciliación de cantidades no confirma que se aplicaran todos los
            precios.
          </p>
        </div>
      ) : tab === "Diferencias" ? (
        <div className="space-y-3 text-sm">
          <p>
            Comparación por SKU y número de fila repetida. Se muestran las
            cantidades, el precio y los límites disponibles.
          </p>
          {!diffs.length && <p>Los tres archivos coinciden.</p>}
          {diffs.slice(page * 50, page * 50 + 50).map(([c, s, n, a, b]) => (
            <div key={c + s + n} className="rounded-lg bg-slate-900 p-4">
              <b>
                {c} · {maskSku(s)} · #{n}
              </b>
              {[a, b].map((r, i) => (
                <p key={i}>
                  {i ? "Cálculo nuevo" : "Archivo original"} ·{" "}
                  {r ? r.map((x) => x ?? "—").join(" / ") : "Sin fila"}
                </p>
              ))}
            </div>
          ))}
          <Pager {...{ page, setPage, total: diffs.length }} />
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            <input
              className={button}
              type="search"
              placeholder="Buscar por SKU"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(0);
              }}
            />
            {amazon && (
              <>
                <select
                  className={button}
                  aria-label="Proveedor"
                  value={provider}
                  onChange={(e) => {
                    setProvider(e.target.value);
                    setPage(0);
                  }}
                >
                  <option value="">Todos los proveedores</option>
                  {Object.entries(providers).map(([k, v]) => (
                    <option value={k} key={k}>
                      {v}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="País"
                  className={button}
                  value={country}
                  onChange={(e) => setCountry(Number(e.target.value))}
                >
                  {countries.map((c, i) => (
                    <option key={c} value={i}>
                      {c}
                    </option>
                  ))}
                </select>
              </>
            )}
            <select
              className={button}
              aria-label="Disponibilidad"
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value);
                setPage(0);
              }}
            >
              <option value="">Todo el stock</option>
              <option value="positive">Con stock</option>
              <option value="zero">Agotados</option>
              <option value="missing">Sin cantidad</option>
              {amazon && <option value="protected">Excluidos del envío</option>}
            </select>
            <button
              className={button}
              disabled={isPrivacyMode || !rows.length}
              onClick={csv}
            >
              Exportar CSV
            </button>
          </div>
          <p className="text-xs text-slate-400">
            {amazon
              ? fmt(data.eligible) +
                " SKU previstos tras aplicar las protecciones. Precios calculados, no verificados en Amazon. Los precios fijos o del panel se gestionan aparte."
              : "Vista del cálculo local. Las cantidades publicadas pueden diferir."}
          </p>
          <div className="max-h-[55vh] overflow-auto rounded-lg border border-slate-800">
            <table className="w-full whitespace-nowrap text-left text-sm tabular-nums">
              <thead className="sticky top-0 bg-slate-800">
                <tr>
                  {headers.map((h) => (
                    <th className="px-3 py-3" key={h}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.slice(page * 50, page * 50 + 50).map((r) => (
                  <tr
                    key={r[0] + ":" + r[1]}
                    className="border-t border-slate-800 hover:bg-slate-900"
                  >
                    {cells(r).map((v, i) => (
                      <td key={i} className="px-3 py-2">
                        {v}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager {...{ page, setPage, total: rows.length }} />
        </>
      )}
    </>
  );
}
function Pager({
  page,
  setPage,
  total,
}: {
  page: number;
  setPage: (v: number) => void;
  total: number;
}) {
  return (
    <div className="flex items-center gap-3 text-sm">
      <button
        className={button}
        disabled={!page}
        onClick={() => setPage(page - 1)}
      >
        Anterior
      </button>
      {fmt(total)} filas · {page + 1} / {Math.max(1, Math.ceil(total / 50))}
      <button
        className={button}
        disabled={(page + 1) * 50 >= total}
        onClick={() => setPage(page + 1)}
      >
        Siguiente
      </button>
    </div>
  );
}
