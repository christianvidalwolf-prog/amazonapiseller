"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ApiError, call, type ListedConversation, messageOf, type ReadyStatus } from "./api";
import { ConversationList, type Filter } from "./ConversationList";
import { ConversationView } from "./ConversationView";
import { Notice } from "./ui";

const REFRESH_MS = 2 * 60 * 1000;

interface Listing {
  conversations: ListedConversation[];
  truncated: boolean;
}

export function Inbox({ status, reloadStatus }: { status: ReadyStatus; reloadStatus: () => Promise<void> }) {
  const [listing, setListing] = useState<Listing | null>(null);
  const [error, setError] = useState<{ message: string; code: string } | null>(null);
  const [filter, setFilter] = useState<Filter>("pending");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async () => {
    try {
      setListing(await call<Listing>("/customer-service/conversations"));
      setError(null);
      setNow(Date.now());
    } catch (cause) {
      setError({ message: messageOf(cause), code: cause instanceof ApiError ? cause.code : "error" });
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  if (error && !listing) {
    return (
      <Notice tone={error.code === "gmail_not_connected" ? "warning" : "error"}>
        {error.message}{" "}
        {error.code === "gmail_not_connected" && status.user.role === "admin" && (
          <Link href="/dashboard/customer-service/ajustes" className="font-medium underline underline-offset-2">
            Ir a Ajustes
          </Link>
        )}
      </Notice>
    );
  }
  if (!listing) return <p className="text-sm text-slate-400">Leyendo los mensajes de Gmail…</p>;

  return (
    <div className="space-y-3">
      {error && <Notice tone="error">No se han podido actualizar los mensajes: {error.message}</Notice>}
      {listing.truncated && <Notice tone="warning">Hay más de 500 correos en 30 días. Solo se muestran los más recientes.</Notice>}
      <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900 lg:grid lg:h-[calc(100dvh-9.5rem)] lg:min-h-[36rem] lg:grid-cols-[22rem_minmax(0,1fr)]">
        <div className={`min-h-0 flex-col border-slate-800 lg:flex lg:border-r ${selectedId ? "hidden" : "flex"}`}>
          <ConversationList
            conversations={listing.conversations}
            filter={filter}
            onFilter={setFilter}
            search={search}
            onSearch={setSearch}
            selectedId={selectedId}
            onSelect={setSelectedId}
            now={now}
          />
        </div>
        <div className={`min-h-0 min-w-0 flex-col lg:flex ${selectedId ? "flex" : "hidden"}`}>
          {selectedId ? (
            <ConversationView
              key={selectedId}
              caseId={selectedId}
              status={status}
              onBack={() => setSelectedId(null)}
              onChange={() => {
                void load();
                void reloadStatus();
              }}
            />
          ) : (
            <p className="m-auto p-6 text-sm text-slate-400">Elige una conversación para leerla.</p>
          )}
        </div>
      </div>
    </div>
  );
}
