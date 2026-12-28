import { timingSafeEqual } from "node:crypto";
import { canSign, cleanText, fail, json, readJson } from "./_lib/http.js";
import { REPLY_LIMIT, discard, findEntry, messageKey, publish } from "./_lib/guestbook.js";
import { BOARD_KEY, NAME_PATTERN } from "./_lib/snake.js";
import { getStore, type Store } from "./_lib/store.js";
import { callTelegram, markWebhookConnected, ownerId, webhookSecret } from "./_lib/telegram.js";

interface Message {
  message_id: number;
  chat: { id: number };
  from?: { id: number };
  text?: string;
  entities?: unknown[];
  reply_to_message?: { message_id: number };
}

interface CallbackQuery {
  id: string;
  from: { id: number };
  data?: string;
  message?: Message;
}

function authentic(request: Request) {
  const expected = Buffer.from(webhookSecret());
  const actual = Buffer.from(request.headers.get("x-telegram-bot-api-secret-token") ?? "");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

async function moderate(store: Store, data: string): Promise<{ status: string; removable?: string }> {
  const separator = data.indexOf(":");
  const action = data.slice(0, separator);
  const id = data.slice(separator + 1);

  if (action === "s") {
    if (!NAME_PATTERN.test(id)) return { status: "Unknown action" };
    await store.dropScore(BOARD_KEY, id);
    return { status: "🗑 Removed from the leaderboard" };
  }

  const found = await findEntry(store, id);
  if (!found) return { status: "Entry not found, it may be handled already" };
  if (action === "a") {
    await publish(store, found);
    return { status: "✅ Published", removable: id };
  }
  if (action === "r" && found.state === "published") return { status: "✅ Already published", removable: id };
  if (action === "r" || action === "d") {
    await discard(store, found);
    return { status: action === "r" ? "🗑 Rejected" : "🗑 Deleted" };
  }
  return { status: "Unknown action" };
}

async function onCallback(store: Store, query: CallbackQuery) {
  const { status, removable } = await moderate(store, query.data ?? "");
  await callTelegram("answerCallbackQuery", { callback_query_id: query.id, text: status });
  if (!query.message?.text) return;
  await callTelegram("editMessageText", {
    chat_id: query.message.chat.id,
    message_id: query.message.message_id,
    text: `${query.message.text}\n\n${status}`,
    entities: query.message.entities ?? [],
    link_preview_options: { is_disabled: true },
    reply_markup: { inline_keyboard: removable ? [[{ text: "🗑 Delete", callback_data: `d:${removable}` }]] : [] }
  });
}

async function onMessage(store: Store, message: Message) {
  const say = (text: string) =>
    callTelegram("sendMessage", { chat_id: message.chat.id, text, reply_parameters: { message_id: message.message_id } });

  if (message.text?.startsWith("/start")) {
    await markWebhookConnected(store);
    return say("UPLINK // connected. Moderate with the buttons, reply to a guestbook message to answer it publicly.");
  }
  if (!message.reply_to_message) return;

  const id = await store.get(messageKey(message.reply_to_message.message_id));
  if (!id) return say("This message is not a guestbook entry, nothing was published.");
  const text = cleanText(message.text, REPLY_LIMIT);
  if (!text) return say(`Only text up to ${REPLY_LIMIT} characters can be published.`);
  const found = await findEntry(store, id);
  if (!found) return say("The entry no longer exists.");
  await publish(store, found, { message: text, createdAt: new Date().toISOString() });
  return say(found.state === "pending" ? "✅ Entry published with your reply" : "✅ Reply published");
}

export async function POST(request: Request): Promise<Response> {
  if (!canSign() || !authentic(request)) return fail("forbidden");
  const update = (await readJson(request, 100_000)) as { message?: Message; callback_query?: CallbackQuery } | null;
  if (!update) return fail("invalid");
  const store = getStore();
  if (!store) return fail("unavailable");

  const sender = update.callback_query?.from.id ?? update.message?.from?.id;
  if (!ownerId() || String(sender) !== ownerId()) return json({ ok: true });
  if (update.callback_query) await onCallback(store, update.callback_query);
  else if (update.message) await onMessage(store, update.message);
  return json({ ok: true });
}
