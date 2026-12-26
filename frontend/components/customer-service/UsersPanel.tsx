"use client";

import { type FormEvent, useCallback, useEffect, useState } from "react";
import type { CsUser } from "@/lib/customer-service/users";
import { call, messageOf } from "./api";
import { Button, Field, Notice } from "./ui";

export function UsersPanel({ currentUserId }: { currentUserId: string }) {
  const [users, setUsers] = useState<CsUser[]>([]);
  const [notice, setNotice] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [passwordFor, setPasswordFor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setUsers((await call<{ users: CsUser[] }>("/customer-service/users")).users);
    } catch (cause) {
      setNotice({ tone: "error", text: messageOf(cause) });
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function run(action: () => Promise<unknown>, done: string): Promise<boolean> {
    setBusy(true);
    setNotice(null);
    try {
      await action();
      setNotice({ tone: "success", text: done });
      await load();
      return true;
    } catch (cause) {
      setNotice({ tone: "error", text: messageOf(cause) });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const { admin, ...values } = Object.fromEntries(new FormData(form));
    if (await run(() => call("/customer-service/users", "POST", { ...values, role: admin ? "admin" : "agent" }), "Usuario creado.")) form.reset();
  }

  async function changePassword(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const password = new FormData(event.currentTarget).get("password");
    if (await run(() => call(`/customer-service/users/${id}`, "PATCH", { password }), "Contraseña cambiada. Esa persona tendrá que entrar de nuevo.")) setPasswordFor(null);
  }

  return (
    <section className="space-y-4 rounded-xl border border-slate-800 bg-slate-900 p-5">
      <h2 className="text-lg font-semibold text-slate-50">Usuarios</h2>
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      <ul className="divide-y divide-slate-800">
        {users.map((user) => (
          <li key={user.id} className="space-y-3 py-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-slate-100">
                <strong>{user.displayName}</strong> <span className="text-slate-400">{user.username}</span>
                <span className="block text-xs text-slate-400">
                  {user.role === "admin" ? "Administrador" : "Atención al cliente"}
                  {!user.active && " · Desactivado"}
                </span>
              </p>
              <div className="flex flex-wrap gap-2">
                <Button disabled={busy} onClick={() => setPasswordFor(passwordFor === user.id ? null : user.id)}>
                  Cambiar contraseña
                </Button>
                {user.id !== currentUserId && (
                  <Button
                    disabled={busy}
                    onClick={() => void run(() => call(`/customer-service/users/${user.id}`, "PATCH", { active: !user.active }), user.active ? "Usuario desactivado." : "Usuario activado.")}
                  >
                    {user.active ? "Desactivar" : "Activar"}
                  </Button>
                )}
              </div>
            </div>
            {passwordFor === user.id && (
              <form onSubmit={(event) => void changePassword(event, user.id)} className="flex max-w-md flex-wrap items-end gap-2">
                <div className="min-w-48 flex-1">
                  <Field label={`Contraseña nueva de ${user.displayName}`} name="password" type="password" autoComplete="new-password" minLength={10} required />
                </div>
                <Button type="submit" variant="primary" disabled={busy}>
                  Guardar
                </Button>
              </form>
            )}
          </li>
        ))}
      </ul>
      <form onSubmit={(event) => void create(event)} className="grid gap-4 border-t border-slate-800 pt-4 sm:grid-cols-2">
        <h3 className="font-semibold text-slate-100 sm:col-span-2">Añadir persona</h3>
        <Field label="Nombre" name="displayName" autoComplete="off" required maxLength={60} />
        <Field label="Usuario" name="username" autoComplete="off" autoCapitalize="none" required />
        <Field label="Contraseña inicial" name="password" type="password" autoComplete="new-password" minLength={10} required hint="Al menos 10 caracteres." />
        <label className="flex items-center gap-2 self-center text-sm text-slate-200">
          <input type="checkbox" name="admin" className="h-5 w-5" /> También puede administrar
        </label>
        <Button type="submit" variant="primary" disabled={busy} className="sm:col-span-2 sm:justify-self-start">
          Crear usuario
        </Button>
      </form>
    </section>
  );
}
