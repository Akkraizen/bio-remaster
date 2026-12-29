export type Hall = "sanctum" | "core" | "gym" | "chess" | "artists" | "music";

const hallPaths: Record<string, Hall> = {
  "/": "sanctum",
  "/squat/5x5": "gym",
  "/e4/e5/Nf3": "chess",
  "/after": "artists",
  "/side-a/01": "music"
};

export const hallAt = (path: string): Hall => hallPaths[path.replace(/(.)\/+$/, "$1")] ?? "core";
