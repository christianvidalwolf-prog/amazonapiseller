import type { ConversationState } from "@/lib/customer-service/conversations";
import type { ListedConversation } from "./api";
import { dateTime, deadline, STATE_LABEL } from "./format";

export type Filter = ConversationState | "all";
const FILTERS: { id: Filter; label: string }[] = [
  { id: "pending", label: "Pendientes" },
  { id: "answered", label: "Respondidas" },
  { id: "done", label: "Resueltas" },
  { id: "previous", label: "Anteriores" },
  { id: "all", label: "Todas" },
];

const matches = (conversation: ListedConversation, search: string): boolean =>
  [conversation.buyerName, conversation.orderId, conversation.asin, conversation.topic].some((value) => value?.toLowerCase().includes(search));

/** Pending first by deadline (oldest on top); the rest, newest on top. */
export function visible(conversations: ListedConversation[], filter: Filter, search: string): ListedConversation[] {
  const text = search.trim().toLowerCase();
  const found = conversations.filter((conversation) => (filter === "all" || conversation.state === filter) && (!text || matches(conversation, text)));
  return filter === "pending" ? found.toReversed() : found;
}

function Row({ conversation, selected, now, onSelect }: { conversation: ListedConversation; selected: boolean; now: number; onSelect: () => void }) {
  const limit = conversation.state === "pending" ? deadline(conversation.lastBuyerAt, now) : null;
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={selected ? "true" : undefined}
      className={`block w-full px-4 py-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-slate-100 ${selected ? "bg-slate-800" : "hover:bg-slate-950"}`}
    >
      <span className="flex items-baseline justify-between gap-3">
        <span className="truncate text-sm font-semibold text-slate-50">{conversation.buyerName}</span>
        <span className="shrink-0 text-xs text-slate-400">{dateTime(conversation.lastBuyerAt)}</span>
      </span>
      <span className="mt-0.5 line-clamp-2 text-sm text-slate-300">{conversation.topic}</span>
      <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
        <span className="font-medium uppercase">{conversation.country}</span>
        <span>{conversation.orderId ?? "Sin pedido"}</span>
        {conversation.messages > 1 && <span>{conversation.messages} mensajes</span>}
        <span className={`ml-auto font-medium ${limit?.late ? "text-red-300" : limit ? "text-amber-300" : ""}`}>{limit?.text ?? STATE_LABEL[conversation.state]}</span>
      </span>
    </button>
  );
}

interface ListProps {
  conversations: ListedConversation[];
  filter: Filter;
  onFilter: (filter: Filter) => void;
  search: string;
  onSearch: (search: string) => void;
  selectedId: string | null;
  onSelect: (caseId: string) => void;
  now: number;
}

export function ConversationList({ conversations, filter, onFilter, search, onSearch, selectedId, onSelect, now }: ListProps) {
  const rows = visible(conversations, filter, search);
  const count = (id: Filter) => (id === "all" ? conversations.length : conversations.filter((conversation) => conversation.state === id).length);
  return (
    <>
      <div className="space-y-3 border-b border-slate-800 p-3">
        <input
          type="search"
          value={search}
          onChange={(event) => onSearch(event.target.value)}
          aria-label="Buscar conversación"
          placeholder="Buscar cliente, pedido o ASIN"
          className="h-10 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 text-base text-slate-100 placeholder-slate-400 sm:text-sm"
        />
        <fieldset className="flex flex-wrap gap-1">
          <legend className="sr-only">Estado</legend>
          {FILTERS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={filter === id}
              onClick={() => onFilter(id)}
              className={`min-h-8 rounded-md px-2.5 text-xs font-medium ${filter === id ? "bg-slate-50 text-slate-900" : "text-slate-300 hover:bg-slate-800"}`}
            >
              {label} {count(id)}
            </button>
          ))}
        </fieldset>
      </div>
      {rows.length === 0 ? (
        <p className="p-6 text-center text-sm text-slate-400">{filter === "pending" && !search ? "No hay mensajes pendientes." : "No hay conversaciones."}</p>
      ) : (
        <ul className="min-h-0 flex-1 divide-y divide-slate-800 lg:overflow-y-auto">
          {rows.map((conversation) => (
            <li key={conversation.caseId}>
              <Row conversation={conversation} selected={conversation.caseId === selectedId} now={now} onSelect={() => onSelect(conversation.caseId)} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
