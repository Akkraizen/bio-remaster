import { ref } from "vue";
import type { Router } from "vue-router";
import { achievements, importAchievements } from "@/utils/achievements.ts";
import { decodeProgress, encodeProgress } from "@/utils/progressCode.ts";
import { readSnakeBest, saveSnakeBest } from "@/utils/snakeBest.ts";
import { staticPages } from "@/config/seo.ts";

const HASH_PREFIX = "#restore=";

export const pendingRestore = ref("");

export function consumeRestoreLink(router: Router) {
  const { hash } = router.currentRoute.value;
  if (!hash.startsWith(HASH_PREFIX)) return;
  pendingRestore.value = hash.slice(HASH_PREFIX.length, HASH_PREFIX.length + 20);
  void router.replace({ hash: "" });
}

export const exportProgress = () =>
  encodeProgress({
    achievements: achievements.value.filter((item) => item.unlocked).map((item) => item.id),
    snakeBest: readSnakeBest()
  });

export const restoreLink = (code: string) =>
  `${window.location.origin}${staticPages["Core.Entrypoint"].path}${HASH_PREFIX}${code}`;

export function importProgress(code: string): number | null {
  const progress = decodeProgress(code);
  if (!progress) return null;
  saveSnakeBest(progress.snakeBest);
  return importAchievements(progress.achievements);
}
