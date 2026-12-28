import { createHash } from "node:crypto";
import { cleanText, fail, json, limited, readJson } from "./_lib/http.js";
import { getStore } from "./_lib/store.js";
import { escapeHtml, sendTelegram } from "./_lib/telegram.js";

const HOUR = 3600;
const REPORTS_PER_HOUR = 20;

const clip = (value: unknown, max: number) => (typeof value === "string" ? (cleanText(value.slice(0, max), max) ?? "") : "");

export async function POST(request: Request): Promise<Response> {
  const body = await readJson(request);
  const message = clip(body?.message, 300);
  if (!body || !message) return fail("invalid");
  const store = getStore();
  if (!store) return fail("unavailable");
  if (await limited(store, "error", request, 5, 600)) return fail("rate_limited");

  const version = clip(body.version, 20);
  const stack = clip(body.stack, 1500);
  const fingerprint = createHash("sha256").update(`${version}:${message}:${stack.split("\n")[1] ?? ""}`).digest("hex").slice(0, 24);
  if ((await store.hit(`err:seen:${fingerprint}`, HOUR)) > 1) return json({ ok: true });
  if ((await store.hit("err:total", HOUR)) > REPORTS_PER_HOUR) return json({ ok: true });

  const delivered = await sendTelegram(
    [
      "<b>🔥 CLIENT ERROR</b>",
      `<b>Page:</b> ${escapeHtml(clip(body.path, 120) || "?")}`,
      `<b>Version:</b> ${escapeHtml(version || "?")}`,
      `<b>Browser:</b> ${escapeHtml(clip(request.headers.get("user-agent"), 200) || "?")}`,
      "",
      escapeHtml(message),
      ...(stack ? [`<pre>${escapeHtml(stack)}</pre>`] : [])
    ].join("\n")
  ).catch(() => null);
  return delivered ? json({ ok: true }) : fail("unavailable");
}
