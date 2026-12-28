export interface Store {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSeconds?: number): Promise<void>;
  del(key: string): Promise<void>;
  hit(key: string, windowSeconds: number): Promise<number>;
  push(key: string, value: string, keep: number): Promise<void>;
  range(key: string, count: number): Promise<string[]>;
  remove(key: string, value: string): Promise<void>;
  replace(key: string, value: string, next: string): Promise<void>;
  addUnique(keys: string[], member: string): Promise<void>;
  countUnique(keys: string[]): Promise<number[]>;
  submitScore(key: string, name: string, score: number, keep: number): Promise<void>;
  top(key: string, count: number): Promise<ScoreRow[]>;
  dropScore(key: string, name: string): Promise<void>;
}

export interface ScoreRow {
  name: string;
  score: number;
}

type Command = (string | number)[];

function redisConfig() {
  const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url: url.replace(/\/$/, ""), token } : null;
}

function redisStore(url: string, token: string): Store {
  const call = async (path: string, body: unknown) => {
    const response = await fetch(`${url}${path}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000)
    });
    if (!response.ok) throw new Error(`redis ${response.status}`);
    return response.json();
  };
  const run = async <T>(command: Command): Promise<T> => ((await call("", command)) as { result: T }).result;
  const pipeline = async (commands: Command[]) => (await call("/pipeline", commands)) as { result: unknown }[];

  return {
    get: (key) => run<string | null>(["GET", key]),
    async set(key, value, ttlSeconds) {
      await run(ttlSeconds ? ["SET", key, value, "EX", ttlSeconds] : ["SET", key, value]);
    },
    async del(key) {
      await run(["DEL", key]);
    },
    async hit(key, windowSeconds) {
      const [count] = await pipeline([
        ["INCR", key],
        ["EXPIRE", key, windowSeconds, "NX"]
      ]);
      return Number(count.result);
    },
    async push(key, value, keep) {
      await pipeline([
        ["LPUSH", key, value],
        ["LTRIM", key, 0, keep - 1]
      ]);
    },
    range: (key, count) => run<string[]>(["LRANGE", key, 0, count - 1]),
    async remove(key, value) {
      await run(["LREM", key, 0, value]);
    },
    async replace(key, value, next) {
      await pipeline([
        ["LINSERT", key, "BEFORE", value, next],
        ["LREM", key, 0, value]
      ]);
    },
    async addUnique(keys, member) {
      await pipeline(keys.map((key) => ["PFADD", key, member]));
    },
    async countUnique(keys) {
      return (await pipeline(keys.map((key) => ["PFCOUNT", key]))).map(({ result }) => Number(result));
    },
    async submitScore(key, name, score, keep) {
      await pipeline([
        ["ZADD", key, "GT", score, name],
        ["ZREMRANGEBYRANK", key, 0, -keep - 1]
      ]);
    },
    async top(key, count) {
      const flat = await run<(string | number)[]>(["ZREVRANGE", key, 0, count - 1, "WITHSCORES"]);
      return Array.from({ length: flat.length / 2 }, (_, index) => ({
        name: String(flat[index * 2]),
        score: Number(flat[index * 2 + 1])
      }));
    },
    async dropScore(key, name) {
      await run(["ZREM", key, name]);
    }
  };
}

interface MemoryState {
  values: Map<string, { value: string; expires: number }>;
  lists: Map<string, string[]>;
  sets: Map<string, Set<string>>;
  scores: Map<string, Map<string, number>>;
}

function memoryStore(): Store {
  const global = globalThis as { __uplinkMemory?: MemoryState };
  const state = (global.__uplinkMemory ??= {
    values: new Map(),
    lists: new Map(),
    sets: new Map(),
    scores: new Map()
  });
  const read = (key: string) => {
    const entry = state.values.get(key);
    if (entry && entry.expires < Date.now()) state.values.delete(key);
    return state.values.get(key)?.value ?? null;
  };
  const list = (key: string): string[] => state.lists.get(key) ?? [];
  const board = (key: string, count: number): ScoreRow[] =>
    [...(state.scores.get(key) ?? [])]
      .map(([name, score]) => ({ name, score }))
      .sort((a, b) => b.score - a.score || (a.name < b.name ? 1 : -1))
      .slice(0, count);

  return {
    get: async (key) => read(key),
    async set(key, value, ttlSeconds) {
      state.values.set(key, { value, expires: ttlSeconds ? Date.now() + ttlSeconds * 1000 : Infinity });
    },
    async del(key) {
      state.values.delete(key);
    },
    async hit(key, windowSeconds) {
      const count = Number(read(key) ?? 0) + 1;
      const expires = state.values.get(key)?.expires ?? Date.now() + windowSeconds * 1000;
      state.values.set(key, { value: String(count), expires });
      return count;
    },
    async push(key, value, keep) {
      state.lists.set(key, [value, ...list(key)].slice(0, keep));
    },
    range: async (key, count) => list(key).slice(0, count),
    async remove(key, value) {
      state.lists.set(
        key,
        list(key).filter((item) => item !== value)
      );
    },
    async replace(key, value, next) {
      state.lists.set(
        key,
        list(key).map((item) => (item === value ? next : item))
      );
    },
    async addUnique(keys, member) {
      for (const key of keys) state.sets.set(key, (state.sets.get(key) ?? new Set<string>()).add(member));
    },
    countUnique: async (keys) => keys.map((key) => state.sets.get(key)?.size ?? 0),
    async submitScore(key, name, score, keep) {
      const scores = state.scores.get(key) ?? new Map<string, number>();
      scores.set(name, Math.max(score, scores.get(name) ?? 0));
      state.scores.set(key, scores);
      state.scores.set(key, new Map(board(key, keep).map((row) => [row.name, row.score])));
    },
    top: async (key, count) => board(key, count),
    async dropScore(key, name) {
      state.scores.get(key)?.delete(name);
    }
  };
}

export function getStore(): Store | null {
  const config = redisConfig();
  if (config) return redisStore(config.url, config.token);
  return process.env.VERCEL ? null : memoryStore();
}
