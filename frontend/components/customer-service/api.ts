import type { Conversation } from "@/lib/customer-service/conversations";
import type { SendMode, ThreadMessage } from "@/lib/customer-service/inbox";
import type { OrderFacts } from "@/lib/customer-service/order";
import type { CsUser } from "@/lib/customer-service/users";

export type ListedConversation = Omit<Conversation, "messageIds" | "lastBuyerMessageId"> & { messages: number };

export type Status =
  | { step: "tables" | "first_admin" | "login" }
  | {
      step: "ready";
      user: CsUser;
      gmail: { configured: boolean; address: string | null; connectedAt: string | null };
      sendMode: SendMode;
      ai: boolean;
    };
export type ReadyStatus = Extract<Status, { step: "ready" }>;

export interface Detail {
  conversation: Conversation;
  messages: ThreadMessage[];
  product: { asin: string; title: string | null } | null;
  order: OrderFacts | null;
  history: { at: string; user_name: string; action: string; result: string | null }[];
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly code: string,
  ) {
    super(message);
  }
}

export async function call<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    });
  } catch {
    throw new ApiError("No hay conexión con el servidor.", "network");
  }
  const data = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
  if (!res.ok) throw new ApiError(data.message ?? data.error ?? `Error ${res.status}`, data.error ?? "error");
  return data as T;
}

export const messageOf = (error: unknown): string => (error instanceof Error ? error.message : "Error inesperado");
