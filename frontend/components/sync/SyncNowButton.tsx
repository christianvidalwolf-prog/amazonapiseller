"use client";

import { useCallback, useEffect, useState } from "react";
import type { SyncRun } from "@/lib/githubSync";

const ENDPOINT = "/api/sync/trigger";
const POLL_MS = 60_000;
/** GitHub takes a few seconds to list a run it has just accepted. */
const LIST_DELAY_MS = 6_000;

type State = { configured: boolean; run: SyncRun | null };

const time = (iso: string) => new Date(iso).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });

export function SyncNowButton() {
  const [state, setState] = useState<State | null>(null);
  const [sending, setSending] = useState(false);
  const [requested, setRequested] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(ENDPOINT, { cache: "no-store" });
      const body = await res.json();
      if (!res.ok) throw new Error(body.message);
      setState(body as State);
      if ((body as State).run) setRequested(false);
      setError(null);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "No se pudo consultar GitHub.");
    }
  }, []);

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, POLL_MS);
    return () => clearInterval(timer);
  }, [refresh]);

  const start = async () => {
    setSending(true);
    setError(null);
    try {
      const res = await fetch(ENDPOINT, { method: "POST" });
      const body = await res.json();
      if (!res.ok && res.status !== 409) throw new Error(body.message);
      setRequested(true);
      setTimeout(refresh, LIST_DELAY_MS);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "No se pudo iniciar la actualización.");
    } finally {
      setSending(false);
    }
  };

  const run = state?.run ?? null;
  const busy = sending || requested || run !== null;
  const label = sending ? "Solicitando…" : run?.status === "running" ? "Actualizando…" : busy ? "En cola…" : "Actualizar datos ahora";

  let note = "Pide datos nuevos a Amazon y aplica las reglas de precios, como cada noche. Tarda entre 2 y 4 horas.";
  if (state && !state.configured) note = "Para usar este botón falta añadir la clave de GitHub en Vercel.";
  else if (run?.status === "running") note = `En marcha desde las ${time(run.startedAt)}. Tarda entre 2 y 4 horas.`;
  else if (busy) note = "Solicitada. Empezará cuando termine la actualización anterior, si hay una.";

  return (
    <div className="flex flex-col gap-1.5 md:items-end">
      <button
        type="button"
        onClick={start}
        disabled={busy || !state?.configured}
        className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {label}
      </button>
      <p aria-live="polite" className={`max-w-xs text-xs md:text-right ${error ? "text-rose-400" : "text-slate-400"}`}>
        {error ?? note}
      </p>
    </div>
  );
}
