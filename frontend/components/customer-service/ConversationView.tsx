"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Attachment } from "@/lib/customer-service/gmail";
import type { ThreadMessage } from "@/lib/customer-service/inbox";
import { call, type Detail, messageOf, type ReadyStatus } from "./api";
import { dateTime, STATE_LABEL, sellerCentralCase } from "./format";
import { OrderCard } from "./OrderCard";
import { ReplyBox } from "./ReplyBox";
import { Button, Notice } from "./ui";

const ACTIONS: Record<string, string> = { case_done: "marcó como resuelta", case_reopened: "volvió a abrir" };
const REPLY_RESULT: Record<string, string> = { sent: "respondió", unknown: "intentó responder (sin confirmar)", sending: "intentó responder (sin confirmar)", not_sent: "no pudo enviar la respuesta" };
const SIZE = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 1 });

function AttachmentLink({ messageId, file }: { messageId: string; file: Attachment }) {
  const url = `/api/customer-service/attachments/${messageId}/${encodeURIComponent(file.partId)}`;
  const isPhoto = /^image\/(jpeg|png|gif|webp)$/.test(file.mimeType);
  return (
    <a href={url} target="_blank" rel="noreferrer" className="block max-w-48 rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-xs text-slate-300 hover:border-slate-500">
      {/* Private photo behind the session: next/image cannot fetch it. */}
      {isPhoto && <img src={url} alt="" loading="lazy" className="mb-1 h-28 w-full rounded object-cover" />}
      <span className="block truncate">{file.name}</span>
      <span className="text-slate-400">{SIZE.format(file.size / 1_048_576)} MB</span>
    </a>
  );
}

function Message({ message, buyerName }: { message: ThreadMessage; buyerName: string }) {
  const ours = message.from === "store";
  return (
    <li className={`max-w-[42rem] rounded-xl border border-slate-800 p-3.5 ${ours ? "ml-auto bg-slate-800" : "mr-auto bg-slate-900"}`}>
      <p className="text-xs text-slate-400">
        <span className="font-semibold text-slate-200">{ours ? "Nosotros" : buyerName}</span> · {dateTime(message.at)}
      </p>
      <p className="mt-1.5 whitespace-pre-wrap text-sm text-slate-100 [overflow-wrap:anywhere]">{message.text || "(Sin texto)"}</p>
      {!message.recognized && <p className="mt-2 text-xs text-slate-400">Amazon ha cambiado el formato de este correo, así que se muestra entero.</p>}
      {message.attachments.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {message.attachments.map((file) => (
            <AttachmentLink key={file.partId} messageId={message.id} file={file} />
          ))}
        </div>
      )}
    </li>
  );
}

interface ViewProps {
  caseId: string;
  status: ReadyStatus;
  onBack: () => void;
  /** Something changed: refresh the list and the send mode. */
  onChange: () => void;
}

export function ConversationView({ caseId, status, onBack, onChange }: ViewProps) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const active = useRef(true);
  const thread = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const next = await call<Detail>(`/customer-service/conversations/${caseId}`);
      if (active.current) setDetail(next);
    } catch (cause) {
      if (active.current) setError(messageOf(cause));
    }
  }, [caseId]);

  useEffect(() => {
    active.current = true;
    void load();
    return () => {
      active.current = false;
    };
  }, [load]);

  // Long conversations open at the last message.
  const messageCount = detail?.messages.length ?? 0;
  useEffect(() => {
    if (messageCount > 0) thread.current?.scrollTo({ top: thread.current.scrollHeight });
  }, [messageCount]);

  async function refresh() {
    await load();
    onChange();
  }

  async function mark(next: "open" | "done") {
    setBusy(true);
    setError(null);
    try {
      await call(`/customer-service/conversations/${caseId}/status`, "PUT", { status: next });
      await refresh();
    } catch (cause) {
      setError(messageOf(cause));
    }
    setBusy(false);
  }

  const back = (
    <Button onClick={onBack} className="lg:hidden">
      ← Volver a la lista
    </Button>
  );
  if (!detail) {
    return (
      <div className="space-y-3 p-4">
        {back}
        {error ? <Notice tone="error">{error}</Notice> : <p className="text-sm text-slate-400">Cargando conversación…</p>}
      </div>
    );
  }

  const { conversation, messages, history } = detail;
  const open = conversation.state === "pending" || conversation.state === "previous";
  return (
    <>
      <header className="space-y-3 border-b border-slate-800 p-4">
        {back}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-slate-50">{conversation.buyerName}</h2>
            <p className="text-sm text-slate-300">
              {conversation.topic} · {STATE_LABEL[conversation.state]}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href={sellerCentralCase(conversation.country, conversation.caseId)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-10 items-center rounded-lg border border-slate-700 px-4 text-sm font-medium text-slate-100 hover:bg-slate-950"
            >
              Abrir en Seller Central
            </a>
            <Button disabled={busy} onClick={() => void mark(open ? "done" : "open")}>
              {open ? "Marcar como resuelta" : "Volver a abrir"}
            </Button>
          </div>
        </div>
        <OrderCard detail={detail} />
      </header>
      <div ref={thread} className="min-h-0 flex-1 space-y-4 bg-slate-950 p-4 lg:overflow-y-auto">
        <ol className="space-y-3">
          {messages.map((message) => (
            <Message key={message.id} message={message} buyerName={conversation.buyerName} />
          ))}
        </ol>
        {history.length > 0 && (
          <ul className="space-y-0.5 text-xs text-slate-400">
            {history.map((event) => (
              <li key={`${event.at}-${event.action}`}>
                {dateTime(event.at)} · {event.user_name} {event.action === "reply" ? (REPLY_RESULT[event.result ?? ""] ?? "respondió") : (ACTIONS[event.action] ?? event.action)}
              </li>
            ))}
          </ul>
        )}
        {sent && <Notice tone="success">Respuesta enviada desde Gmail. Puede tardar un momento en aparecer aquí.</Notice>}
        {error && <Notice tone="error">{error}</Notice>}
      </div>
      <ReplyBox
        caseId={caseId}
        lastBuyerMessageId={conversation.lastBuyerMessageId}
        status={status}
        onStale={() => void refresh()}
        onSent={() => {
          setSent(true);
          void refresh();
        }}
      />
    </>
  );
}
