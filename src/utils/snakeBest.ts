const STORAGE_KEY = "snake-best";

export function readSnakeBest(): number {
  try {
    return Number(localStorage.getItem(STORAGE_KEY)) || 0;
  } catch {
    return 0;
  }
}

export function saveSnakeBest(score: number) {
  if (score <= readSnakeBest()) return;
  try {
    localStorage.setItem(STORAGE_KEY, String(score));
  } catch {}
}
