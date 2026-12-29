import { describe, expect, it } from "vitest";
import { hallAt } from "@/sanctum/paths.ts";

describe("hallAt", () => {
  it("opens the entrance and halls by their own paths", () => {
    expect(hallAt("/")).toBe("sanctum");
    expect(hallAt("/squat/5x5")).toBe("gym");
    expect(hallAt("/e4/e5/Nf3/")).toBe("chess");
    expect(hallAt("/after")).toBe("artists");
    expect(hallAt("/side-a/01")).toBe("music");
  });

  it("leaves every other path to the engineer site", () => {
    for (const path of ["/core/entrypoint", "/core/projects/002", "/missing", "/squat"]) expect(hallAt(path)).toBe("core");
  });
});
