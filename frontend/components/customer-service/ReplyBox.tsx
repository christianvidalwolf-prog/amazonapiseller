"use client";

import { useId, useState } from "react";
import type { Draft } from "@/lib/customer-service/draft";
import { checkReply, MAX_REPLY_LENGTH } from "@/lib/customer-service/replyRules";
import { ApiError, call, messageOf, type ReadyStatus } from "./api";
import { Button, Notice } from "./ui";

interface ReplyBoxProps {
  caseId: string;
  lastBuyerMessageId: string;
  status: ReadyStatus;
  onSent: () => void;
  onStale: () => void;
}

export function ReplyBox({ caseId, lastBuyerMessageId, status, onSent, onStale }: ReplyBoxProps) {
  const id = useId();
  const [text, setText] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState<"draft" | "send" | null>(null);
  const [error, setError] = useState<string | null>(null);
  // One per reply: repeating the same click cannot write twice to the customer.
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const { errors, warnings } = checkReply(text);
  const path = `/customer-service/conversations/${caseId}`;

  async function prepareDraft() {
    setBusy("draft");
    setError(null);
    try {
      const next = await call<Draft>(`${path}/draft`, "POST");
      setDraft(next);
      setText(next.reply);
    } catch (cause) {
      setError(messageOf(cause));
    }
    setBusy(null);
  }

  async function send() {
    setBusy("send");
    setError(null);
    try {
      await call(`${path}/reply`, "POST", { text, requestId, lastBuyerMessageId });
      setText("");
      setDraft(null);
      setRequestId(crypto.randomUUID());
      onSent();
    } catch (cause) {
      setError(messageOf(cause));
      const code = cause instanceof ApiError ? cause.code : "";
      // Nothing left the mailbox, so a new attempt is a new reply. In any other case the same id keeps blocking repeats.
      if (code === "not_sent" || code === "sending_off") setRequestId(crypto.randomUUID());
      if (code === "new_message") onStale();
    }
    setBusy(null);
  }

  return (
    <section aria-label="Responder" className="space-y-3 border-t border-slate-800 p-4">
      {draft && (
        <div className="space-y-1 rounded-lg bg-slate-950 p-3 text-sm text-slate-300">
          <p>
            <strong className="text-slate-100">Qué pide:</strong> {draft.summary}
          </p>
          {draft.replySpanish && (
            <details>
              <summary className="cursor-pointer font-medium text-slate-100">Ver el mensaje y el borrador en español</summary>
              <p className="mt-2 whitespace-pre-wrap">{draft.translation}</p>
              <p className="mt-2 whitespace-pre-wrap border-t border-slate-800 pt-2">{draft.replySpanish}</p>
            </details>
          )}
        </div>
      )}
      <label htmlFor={id} className="block text-sm font-medium text-slate-200">
        Tu respuesta
      </label>
      <textarea
        id={id}
        value={text}
        onChange={(event) => setText(event.target.value)}
        rows={4}
        maxLength={MAX_REPLY_LENGTH}
        className="min-h-24 w-full resize-y rounded-lg border border-slate-700 bg-slate-900 p-3 text-base text-slate-100 sm:text-sm"
      />
      {text && [...errors, ...warnings].map((message) => <Notice key={message} tone="warning">{message}</Notice>)}
      {error && <Notice tone="error">{error}</Notice>}
      {status.sendMode === "off" && <p className="text-sm text-slate-400">El envío está desactivado: puedes escribir, pero no saldrá ningún mensaje.</p>}
      {status.sendMode === "test" && <Notice tone="warning">Modo prueba: la próxima respuesta que envíes le llegará de verdad al cliente. Después el envío se desactiva solo.</Notice>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button onClick={() => void prepareDraft()} disabled={!status.ai || busy !== null} title={status.ai ? undefined : "Falta la clave de Claude en Vercel"}>
          {busy === "draft" ? "Preparando…" : "Preparar borrador"}
        </Button>
        <Button variant="primary" onClick={() => void send()} disabled={status.sendMode === "off" || errors.length > 0 || busy !== null}>
          {busy === "send" ? "Enviando…" : "Enviar al cliente"}
        </Button>
      </div>
    </section>
  );
}
