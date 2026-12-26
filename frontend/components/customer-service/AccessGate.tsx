"use client";

import { type FormEvent, type ReactNode, useCallback, useEffect, useState } from "react";
import { call, messageOf, type ReadyStatus, type Status } from "./api";
import { Button, Field, Notice } from "./ui";

function PersonalForm({ first, onDone }: { first: boolean; onDone: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError(null);
    try {
      await call(first ? "/customer-service/setup" : "/login", "POST", form);
      onDone();
    } catch (cause) {
      setError(messageOf(cause));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mx-auto mt-10 max-w-sm space-y-4 rounded-xl border border-slate-800 bg-slate-900 p-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-50">{first ? "Crea el administrador" : "Entra con tu usuario"}</h2>
        <p className="mt-1 text-sm text-slate-400">
          {first
            ? "Aquí se ven datos de clientes, así que cada persona entra con su propio usuario. Este será el tuyo; después podrás crear los demás."
            : "Aquí se ven datos de clientes: hace falta tu usuario personal, no la contraseña compartida."}
        </p>
      </div>
      {first && <Field label="Tu nombre" name="displayName" autoComplete="name" required maxLength={60} />}
      <Field label="Usuario" name="username" autoComplete="username" autoCapitalize="none" required hint={first ? "Solo letras, números, puntos o guiones." : undefined} />
      <Field
        label="Contraseña"
        name="password"
        type="password"
        autoComplete={first ? "new-password" : "current-password"}
        required
        minLength={first ? 10 : undefined}
        hint={first ? "Al menos 10 caracteres." : undefined}
      />
      {error && <Notice tone="error">{error}</Notice>}
      <Button type="submit" variant="primary" disabled={busy} className="w-full">
        {busy ? "Un momento…" : first ? "Crear y entrar" : "Entrar"}
      </Button>
    </form>
  );
}

/** Shows the section only to personal users; otherwise, the step that is missing. */
export function AccessGate({ children }: { children: (status: ReadyStatus, reload: () => Promise<void>) => ReactNode }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setError(null);
      setStatus(await call<Status>("/customer-service/status"));
    } catch (cause) {
      setError(messageOf(cause));
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  if (error) {
    return (
      <div className="space-y-3">
        <Notice tone="error">{error}</Notice>
        <Button onClick={() => void reload()}>Reintentar</Button>
      </div>
    );
  }
  if (!status) return <p className="text-sm text-slate-400">Cargando…</p>;
  if (status.step === "tables") {
    return (
      <Notice tone="warning">
        Falta crear las tablas en Supabase. Abre Supabase → SQL Editor, pega el contenido de <strong>supabase/customer-service.sql</strong> y pulsa Run. Después recarga esta página.
      </Notice>
    );
  }
  if (status.step !== "ready") return <PersonalForm key={status.step} first={status.step === "first_admin"} onDone={() => void reload()} />;
  return children(status, reload);
}
