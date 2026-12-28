import { achievementIds } from "../src/config/achievementIds.js";
import { fail, json, limited, readJson } from "./_lib/http.js";
import { getStore } from "./_lib/store.js";

const VISITORS_KEY = "ach:visitors";
const achievementKey = (id: string) => `ach:id:${id}`;

export async function GET(): Promise<Response> {
  const store = getStore();
  if (!store) return fail("unavailable");
  const [visitors, ...counts] = await store.countUnique([VISITORS_KEY, ...achievementIds.map(achievementKey)]);
  return json(
    { ok: true, visitors, counts: Object.fromEntries(achievementIds.map((id, index) => [id, counts[index]])) },
    200,
    { "Cache-Control": "public, max-age=0, s-maxage=300, stale-while-revalidate=3600" }
  );
}

export async function POST(request: Request): Promise<Response> {
  const body = await readJson(request);
  if (!body || typeof body.visitor !== "string" || !/^[0-9a-f-]{36}$/.test(body.visitor) || !Array.isArray(body.unlocked))
    return fail("invalid");
  const store = getStore();
  if (!store) return fail("unavailable");
  if (await limited(store, "achievements", request, 60, 600)) return fail("rate_limited");

  const reported = body.unlocked;
  const unlocked = achievementIds.filter((id) => reported.includes(id));
  await store.addUnique([VISITORS_KEY, ...unlocked.map(achievementKey)], body.visitor);
  return json({ ok: true });
}
