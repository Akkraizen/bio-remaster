import { ref } from "vue";
import type { AchievementId } from "@/config/achievementIds.ts";

const VISITOR_KEY = "visitor-id";
const MIN_VISITORS = 5;

interface Stats {
  visitors: number;
  counts: Partial<Record<AchievementId, number>>;
}

const stats = ref<Stats | null>(null);

export async function loadAchievementStats() {
  try {
    const response = await fetch("/api/achievements", { headers: { Accept: "application/json" } });
    if (!response.ok) return;
    const data = (await response.json()) as Partial<Stats>;
    if (typeof data.visitors === "number" && data.counts) stats.value = { visitors: data.visitors, counts: data.counts };
  } catch {}
}

export function rarityOf(id: AchievementId): string | null {
  if (!stats.value || stats.value.visitors < MIN_VISITORS) return null;
  const share = Math.min(100, ((stats.value.counts[id] ?? 0) / stats.value.visitors) * 100);
  if (share > 0 && share < 1) return "<1%";
  return `${Math.round(share)}%`;
}

function visitorId(): string | null {
  try {
    const saved = localStorage.getItem(VISITOR_KEY);
    if (saved) return saved;
    const created = crypto.randomUUID();
    localStorage.setItem(VISITOR_KEY, created);
    return created;
  } catch {
    return null;
  }
}

export function reportAchievements(unlocked: AchievementId[]) {
  if (navigator.doNotTrack === "1") return;
  const visitor = visitorId();
  if (!visitor) return;
  fetch("/api/achievements", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ visitor, unlocked }),
    keepalive: true
  }).catch(() => {});
}
