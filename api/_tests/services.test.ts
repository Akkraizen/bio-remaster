// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  SNAKE_HEIGHT,
  SNAKE_WIDTH,
  createRandom,
  createSnake,
  encodeMoves,
  replay,
  decodeMoves,
  step,
  turn,
  type Direction,
  type Move
} from "../../src/utils/snake.ts";

const ORIGIN = "http://localhost:5173";
const OWNER = 777;
let ip = 0;

const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`${ORIGIN}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": `10.1.0.${ip}`, ...headers },
    body: JSON.stringify(body)
  });

async function load() {
  vi.resetModules();
  delete (globalThis as { __uplinkMemory?: unknown }).__uplinkMemory;
  return {
    guestbook: await import("../guestbook.ts"),
    telegram: await import("../telegram.ts"),
    snake: await import("../snake.ts"),
    achievements: await import("../achievements.ts"),
    error: await import("../error.ts"),
    helpers: await import("../_lib/telegram.ts")
  };
}

beforeEach(() => {
  ip++;
  for (const key of ["VERCEL", "TELEGRAM_BOT_TOKEN", "TELEGRAM_CHAT_ID", "TELEGRAM_OWNER_ID", "KV_REST_API_URL", "UPSTASH_REDIS_REST_URL"])
    delete process.env[key];
  vi.spyOn(console, "info").mockImplementation(() => {});
});

function play(seed: number, goal: number) {
  const random = createRandom(seed);
  let state = createSnake(SNAKE_WIDTH, SNAKE_HEIGHT, random);
  const moves: Move[] = [];
  let ticks = 0;
  const steer = (direction: Direction) => {
    const before = state.queue.length;
    turn(state, direction);
    if (state.queue.length > before) moves.push({ tick: ticks, direction });
  };
  while (state.score < goal && !state.over && ticks < 2000) {
    const [head] = state.body;
    const { food } = state;
    if (food.y !== head.y) steer(food.y < head.y ? "up" : "down");
    else if (food.x !== head.x) {
      const wanted = food.x < head.x ? "left" : "right";
      if ((wanted === "left" && state.direction === "right") || (wanted === "right" && state.direction === "left"))
        steer(head.y > 0 ? "up" : "down");
      else steer(wanted);
    }
    state = step(state, random);
    ticks++;
  }
  return { moves, ticks, score: state.score };
}

describe("snake leaderboard", () => {
  it("replays a run exactly", () => {
    const run = play(12345, 4);
    expect(run.score).toBeGreaterThan(0);
    expect(decodeMoves(encodeMoves(run.moves))).toEqual(run.moves);
    expect(replay(12345, run.moves, run.ticks).score).toBe(run.score);
  });

  it("accepts an honest run once and rejects forged ones", async () => {
    const { snake } = await load();
    const session = (await (await snake.POST(post("/api/snake", { action: "start" }))).json()) as { seed: number; token: string };
    const run = play(session.seed, 3);
    const body = { action: "submit", name: "neo", token: session.token, moves: encodeMoves(run.moves), ticks: run.ticks };

    expect((await snake.POST(post("/api/snake", body))).status).toBe(403);

    const now = Date.now();
    vi.spyOn(Date, "now").mockReturnValue(now + run.ticks * 140 + 1000);
    expect((await snake.POST(post("/api/snake", { ...body, name: "<b>" }))).status).toBe(400);
    expect((await snake.POST(post("/api/snake", { ...body, token: body.token.replace(/^\d+/, "1") }))).status).toBe(403);
    expect((await snake.POST(post("/api/snake", { ...body, ticks: 1 }))).status).toBe(400);

    const accepted = await snake.POST(post("/api/snake", { ...body, score: 9999 }));
    expect(await accepted.json()).toMatchObject({ ok: true, score: run.score, place: 1, top: [{ name: "NEO", score: run.score }] });
    expect((await snake.POST(post("/api/snake", body))).status).toBe(403);
  });
});

describe("telegram webhook", () => {
  async function connected() {
    process.env.TELEGRAM_BOT_TOKEN = "test";
    process.env.TELEGRAM_CHAT_ID = String(OWNER);
    const calls: { method: string; body: Record<string, any> }[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      calls.push({ method: url.split("/").pop()!, body: JSON.parse(String(init.body)) });
      return Response.json({ ok: true, result: { message_id: 500 + calls.length } });
    });
    const api = await load();
    const update = (body: unknown, token = api.helpers.webhookSecret()) =>
      api.telegram.POST(post("/api/telegram", body, { "x-telegram-bot-api-secret-token": token }));
    const message = (text: string, extra = {}, from = OWNER) =>
      update({ message: { message_id: 1, chat: { id: from }, from: { id: from }, text, ...extra } });
    const press = (data: string, from = OWNER) =>
      update({ callback_query: { id: "q", from: { id: from }, data, message: { message_id: 5, chat: { id: from }, text: "entry" } } });
    const entries = async () => ((await (await api.guestbook.GET()).json()) as { entries: unknown[] }).entries;
    return { ...api, calls, update, message, press, entries };
  }

  it("lets only the owner moderate and reply", async () => {
    const { guestbook, calls, update, message, press, entries } = await connected();
    expect((await update({}, "wrong")).status).toBe(403);
    await message("/start");

    await guestbook.POST(post("/api/guestbook", { name: "Trinity", message: "was here", elapsed: 9000 }));
    const sent = calls.filter((call) => call.body.text?.includes("GUESTBOOK")).pop()!;
    const [approve, reject] = sent.body.reply_markup.inline_keyboard[0];
    const messageId = 500 + calls.indexOf(sent) + 1;

    await press(approve.callback_data, 666);
    await message("evil", { reply_to_message: { message_id: messageId } }, 666);
    expect(await entries()).toEqual([]);

    await message("welcome!", { reply_to_message: { message_id: messageId } });
    expect(await entries()).toMatchObject([{ name: "Trinity", reply: { message: "welcome!" } }]);

    await press(reject.callback_data);
    expect(await entries()).toHaveLength(1);
    await press(approve.callback_data.replace("a:", "d:"));
    expect(await entries()).toEqual([]);
  });

  it("offers inline buttons only after the webhook is connected", async () => {
    const { guestbook, calls } = await connected();
    await guestbook.POST(post("/api/guestbook", { name: "Tank", message: "operator", elapsed: 9000 }));
    expect(JSON.stringify(calls.pop()!.body)).not.toContain("callback_data");
  });
});

describe("achievement rarity", () => {
  it("counts every visitor once", async () => {
    const { achievements } = await load();
    const report = (visitor: string, unlocked: string[]) => achievements.POST(post("/api/achievements", { visitor, unlocked }));
    const a = crypto.randomUUID();
    await report(a, []);
    await report(a, ["cat", "made-up"]);
    await report(a, ["cat"]);
    await report(crypto.randomUUID(), []);
    expect((await report("nope", [])).status).toBe(400);
    const stats = (await (await achievements.GET()).json()) as { counts: Record<string, number> };
    expect(stats).toMatchObject({ visitors: 2, counts: { cat: 1, vim: 0 } });
    expect(stats.counts).not.toHaveProperty("made-up");
  });
});

describe("error reports", () => {
  it("escapes, deduplicates and limits", async () => {
    const { error } = await load();
    const send = (message: string) => error.POST(post("/api/error", { message, stack: "Error\n at x", path: "/core/file", version: "1" }));
    expect((await send("<img> broke")).status).toBe(200);
    await send("<img> broke");
    expect(vi.mocked(console.info).mock.calls).toHaveLength(1);
    expect(vi.mocked(console.info).mock.calls[0][0]).toContain("&lt;img&gt; broke");
    for (let i = 0; i < 3; i++) await send(`other ${i}`);
    expect((await send("one more")).status).toBe(429);
  });
});
