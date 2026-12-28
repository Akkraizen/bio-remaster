import { sign } from "./http.js";
import type { Store } from "./store.js";

export type TelegramButton = { text: string; url: string } | { text: string; callback_data: string };

export interface TelegramResult {
  messageId: number | null;
}

const WEBHOOK_KEY = "tg:webhook";

export const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const webhookSecret = () => sign("telegram-webhook");

export const ownerId = () => process.env.TELEGRAM_OWNER_ID ?? process.env.TELEGRAM_CHAT_ID ?? "";

export const webhookConnected = async (store: Store) => (await store.get(WEBHOOK_KEY)) === "1";

export const markWebhookConnected = (store: Store) => store.set(WEBHOOK_KEY, "1");

export async function callTelegram<T>(method: string, body: Record<string, unknown>): Promise<T | null> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return null;
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(6000)
  });
  if (!response.ok) return null;
  return ((await response.json()) as { result: T }).result;
}

export async function sendTelegram(html: string, keyboard: TelegramButton[][] = []): Promise<TelegramResult | null> {
  const chatId = process.env.TELEGRAM_CHAT_ID;
  const links = keyboard.flat().filter((button): button is { text: string; url: string } => "url" in button);
  if (!process.env.TELEGRAM_BOT_TOKEN || !chatId) {
    if (process.env.VERCEL) return null;
    console.info(`[uplink] telegram is not configured, message:\n${html}`);
    links.forEach((button) => console.info(`[uplink] ${button.text}: ${button.url}`));
    return { messageId: null };
  }

  const insecure = links.filter((button) => !button.url.startsWith("https://"));
  const text = insecure.length
    ? `${html}\n\n${insecure.map((button) => `${escapeHtml(button.text)}: ${escapeHtml(button.url)}`).join("\n")}`
    : html;
  const rows = keyboard
    .map((row) => row.filter((button) => !("url" in button) || button.url.startsWith("https://")))
    .filter((row) => row.length);

  const message = await callTelegram<{ message_id: number }>("sendMessage", {
    chat_id: chatId,
    text,
    parse_mode: "HTML",
    link_preview_options: { is_disabled: true },
    ...(rows.length ? { reply_markup: { inline_keyboard: rows } } : {})
  });
  return message ? { messageId: message.message_id } : null;
}
