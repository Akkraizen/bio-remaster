import { randomInt } from "node:crypto";
import { MAX_TICKS, decodeMoves, replay } from "../src/utils/snake.js";
import { canSign, fail, json, limited, originOf, readJson, sign, verify } from "./_lib/http.js";
import { BOARD_KEEP, BOARD_KEY, BOARD_SIZE, NAME_PATTERN, SESSION_TTL, usedKey } from "./_lib/snake.js";
import { getStore, type Store } from "./_lib/store.js";
import { sendTelegram, webhookConnected } from "./_lib/telegram.js";

const TIMER_TOLERANCE = 0.9;

export async function GET(): Promise<Response> {
  const store = getStore();
  if (!store) return fail("unavailable");
  return json({ ok: true, top: await store.top(BOARD_KEY, BOARD_SIZE) });
}

async function start(store: Store, request: Request) {
  if (await limited(store, "snake-start", request, 40, 600)) return fail("rate_limited");
  const seed = randomInt(2 ** 32);
  const issuedAt = Date.now();
  return json({ ok: true, seed, token: `${seed}.${issuedAt}.${sign(`snake:${seed}:${issuedAt}`)}` });
}

async function submit(store: Store, request: Request, body: Record<string, unknown>) {
  const name = typeof body.name === "string" ? body.name.trim().toUpperCase() : "";
  if (!NAME_PATTERN.test(name)) return fail("invalid", "name");

  const [seed, issuedAt, signature] = String(body.token).split(".");
  if (!verify(`snake:${seed}:${issuedAt}`, signature)) return fail("forbidden");
  const moves = typeof body.moves === "string" ? decodeMoves(body.moves) : null;
  const ticks = body.ticks;
  if (!moves || typeof ticks !== "number" || !Number.isInteger(ticks) || ticks < 1 || ticks > MAX_TICKS)
    return fail("invalid", "run");
  if (await limited(store, "snake-submit", request, 10, 600)) return fail("rate_limited");

  const elapsed = Date.now() - Number(issuedAt);
  if (elapsed > SESSION_TTL * 1000) return fail("forbidden");
  const { score, duration } = replay(Number(seed), moves, ticks);
  if (score < 1) return fail("invalid", "run");
  if (elapsed < duration * TIMER_TOLERANCE) return fail("forbidden");
  if ((await store.hit(usedKey(signature), SESSION_TTL)) > 1) return fail("forbidden");

  await store.submitScore(BOARD_KEY, name, score, BOARD_KEEP);
  const top = await store.top(BOARD_KEY, BOARD_SIZE);
  const place = top.findIndex((row) => row.name === name && row.score === score) + 1;

  if (place) {
    const link = `${originOf(request)}/api/moderate?kind=snake&id=${name}&sig=${sign(`moderate:snake:${name}`)}`;
    await sendTelegram(`<b>🐍 SNAKE // #${place}</b>\n<b>${name}</b>: ${score}`, [
      (await webhookConnected(store))
        ? [{ text: "🗑 Remove", callback_data: `s:${name}` }]
        : [{ text: "🗑 Remove", url: link }]
    ]).catch(() => null);
  }
  return json({ ok: true, score, place: place || null, top });
}

export async function POST(request: Request): Promise<Response> {
  const body = await readJson(request, 100_000);
  if (!body) return fail("invalid");
  const store = getStore();
  if (!store || !canSign()) return fail("unavailable");
  if (body.action === "start") return start(store, request);
  if (body.action === "submit") return submit(store, request, body);
  return fail("invalid");
}
