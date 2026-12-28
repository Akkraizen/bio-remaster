import type { Store } from "./store.js";

export interface GuestbookReply {
  message: string;
  createdAt: string;
}

export interface GuestbookEntry {
  id: string;
  name: string;
  message: string;
  createdAt: string;
  reply?: GuestbookReply;
}

export const APPROVED_KEY = "gb:approved";
export const pendingKey = (id: string) => `gb:pending:${id}`;
export const messageKey = (messageId: number) => `gb:message:${messageId}`;
export const PENDING_TTL = 14 * 24 * 60 * 60;
export const MESSAGE_TTL = 365 * 24 * 60 * 60;
export const KEEP = 200;
export const PAGE = 60;
export const REPLY_LIMIT = 500;

export function parseEntry(raw: string): GuestbookEntry | null {
  try {
    const value = JSON.parse(raw) as GuestbookEntry;
    return typeof value.id === "string" && typeof value.name === "string" && typeof value.message === "string"
      ? value
      : null;
  } catch {
    return null;
  }
}

export interface FoundEntry {
  state: "pending" | "published";
  entry: GuestbookEntry;
  raw: string;
}

export async function findEntry(store: Store, id: string): Promise<FoundEntry | null> {
  const pending = await store.get(pendingKey(id));
  const waiting = pending ? parseEntry(pending) : null;
  if (pending && waiting) return { state: "pending", entry: waiting, raw: pending };
  for (const raw of await store.range(APPROVED_KEY, KEEP)) {
    const entry = parseEntry(raw);
    if (entry?.id === id) return { state: "published", entry, raw };
  }
  return null;
}

export async function publish(store: Store, found: FoundEntry, reply?: GuestbookReply) {
  const next = JSON.stringify(reply ? { ...found.entry, reply } : found.entry);
  if (found.state === "published") {
    if (next !== found.raw) await store.replace(APPROVED_KEY, found.raw, next);
    return;
  }
  await store.push(APPROVED_KEY, next, KEEP);
  await store.del(pendingKey(found.entry.id));
}

export async function discard(store: Store, found: FoundEntry) {
  if (found.state === "pending") await store.del(pendingKey(found.entry.id));
  else await store.remove(APPROVED_KEY, found.raw);
}
