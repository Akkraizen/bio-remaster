import { encodeMoves, type Move } from "@/utils/snake.ts";

export interface SnakeSession {
  seed: number;
  token: string;
}

export interface SnakeRun {
  token: string;
  moves: Move[];
  ticks: number;
  score: number;
}

export interface ScoreRow {
  name: string;
  score: number;
}

export type SubmitError = "invalid" | "rate_limited" | "forbidden" | "unavailable";

const START_TIMEOUT_MS = 1500;

let lastRun: SnakeRun | null = null;

export const publishableRun = () => lastRun;

export function rememberRun(run: SnakeRun | null) {
  lastRun = run;
}

const post = (body: Record<string, unknown>, signal?: AbortSignal) =>
  fetch("/api/snake", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal
  });

export async function startSnakeSession(): Promise<SnakeSession | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), START_TIMEOUT_MS);
  try {
    const response = await post({ action: "start" }, controller.signal);
    if (!response.ok) return null;
    const data = (await response.json()) as Partial<SnakeSession>;
    return typeof data.seed === "number" && typeof data.token === "string" ? { seed: data.seed, token: data.token } : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchLeaderboard(): Promise<ScoreRow[] | null> {
  try {
    const response = await fetch("/api/snake", { headers: { Accept: "application/json" } });
    if (!response.ok) return null;
    const data = (await response.json()) as { top?: ScoreRow[] };
    return Array.isArray(data.top) ? data.top : null;
  } catch {
    return null;
  }
}

export async function submitRun(
  run: SnakeRun,
  name: string
): Promise<{ score: number; place: number | null; top: ScoreRow[] } | { error: SubmitError }> {
  try {
    const response = await post({ action: "submit", name, token: run.token, moves: encodeMoves(run.moves), ticks: run.ticks });
    const data = await response.json();
    if (!response.ok) return { error: data.error ?? "unavailable" };
    if (lastRun === run) lastRun = null;
    return { score: data.score, place: data.place, top: data.top };
  } catch {
    return { error: "unavailable" };
  }
}
