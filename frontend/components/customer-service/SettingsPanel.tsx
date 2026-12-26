"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { SendMode } from "@/lib/customer-service/inbox";
import { call, messageOf, type ReadyStatus } from "./api";
import { dateTime } from "./format";
import { UsersPanel } from "./UsersPanel";
import { Button, Notice } from "./ui";

const MODES: { id: SendMode; label: string; detail: string }[] = [
  { id: "off", label: "Desactivado", detail: "Se puede leer y escribir, pero no sale ningún mensaje." },
  { id: "test", label: "Un envío de prueba", detail: "Permite enviar una sola respuesta real y se desactiva solo." },
  { id: "on", label: "Activado", detail: "Cualquier usuario puede responder a clientes." },
];
const CARD = "space-y-4 rounded-xl border border-slate-800 bg-slate-900 p-5";

export function SettingsPanel({ status, reload }: { status: ReadyStatus; reload: () => Promise<void> }) {
  const params = useSearchParams();
  const [error, setError] = useState<string | null>(params.get("error"));
  const [callback, setCallback] = useState("");
  const { gmail, sendMode, user } = status;
  useEffect(() => setCallback(`${window.location.origin}/api/customer-service/gmail/callback`), []);

  if (user.role !== "admin") return <Notice>Solo un administrador puede ver los ajustes.</Notice>;

  async function connect() {
    try {
      window.location.href = (await call<{ url: string }>("/customer-service/gmail/connect", "POST")).url;
    } catch (cause) {
      setError(messageOf(cause));
    }
  }

  async function changeMode(mode: SendMode) {
    setError(null);
    try {
      await call("/customer-service/send-mode", "PUT", { mode });
      await reload();
    } catch (cause) {
      setError(messageOf(cause));
    }
  }

  return (
    <div className="max-w-3xl space-y-4">
      {error && <Notice tone="error">{error}</Notice>}
      {params.get("connected") && !error && <Notice tone="success">Gmail conectado.</Notice>}
      <section className={CARD}>
        <h2 className="text-lg font-semibold text-slate-50">Gmail</h2>
        <p className="text-sm text-slate-300">
          {gmail.address ? (
            <>
              Conectado a <strong>{gmail.address}</strong>
              {gmail.connectedAt && ` desde el ${dateTime(gmail.connectedAt)}`}. Solo se muestran los mensajes de compradores de Amazon.
            </>
          ) : (
            "Sin conectar. Elige la cuenta donde Amazon envía los mensajes de los clientes."
          )}
        </p>
        {!gmail.configured && (
          <Notice tone="warning">
            Faltan <strong>GOOGLE_CLIENT_ID</strong> y <strong>GOOGLE_CLIENT_SECRET</strong> en Vercel. Al crearlos en Google, usa esta dirección de redirección:{" "}
            <span className="[overflow-wrap:anywhere]">{callback}</span>
          </Notice>
        )}
        <Button variant={gmail.address ? "secondary" : "primary"} disabled={!gmail.configured} onClick={() => void connect()}>
          {gmail.address ? "Volver a conectar" : "Conectar Gmail"}
        </Button>
      </section>
      <section className={CARD}>
        <h2 className="text-lg font-semibold text-slate-50">Envío de respuestas</h2>
        <fieldset className="space-y-2">
          <legend className="sr-only">Modo de envío</legend>
          {MODES.map(({ id, label, detail }) => (
            <label key={id} className="flex cursor-pointer gap-3 rounded-lg border border-slate-800 p-3 text-sm has-[:checked]:border-slate-100">
              <input type="radio" name="mode" checked={sendMode === id} onChange={() => void changeMode(id)} className="mt-0.5 h-4 w-4" />
              <span>
                <span className="font-medium text-slate-100">{label}</span>
                <span className="block text-slate-400">{detail}</span>
              </span>
            </label>
          ))}
        </fieldset>
      </section>
      <UsersPanel currentUserId={user.id} />
    </div>
  );
}
