export const achievementIds = [
  "konami",
  "sudo",
  "rmrf",
  "hisoka",
  "matrix",
  "teapot",
  "cat",
  "vim",
  "overclock",
  "screensaver",
  "explorer",
  "archivist",
  "lost",
  "chameleon",
  "polyglot",
  "nightowl",
  "snake",
  "signal"
] as const;

export type AchievementId = (typeof achievementIds)[number];
