import { describe, expect, it } from "vitest";
import { achievementIds } from "@/config/achievementIds.ts";
import { decodeProgress, encodeProgress } from "@/utils/progressCode.ts";

describe("progress code", () => {
  it("round-trips achievements and the snake record", () => {
    for (const achievements of [[], ["konami", "cat", "signal"] as const, achievementIds]) {
      const progress = { achievements: [...achievements], snakeBest: 42 };
      const code = encodeProgress(progress);
      expect(code).toMatch(/^[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/);
      expect(decodeProgress(code)).toEqual(progress);
    }
  });

  it("forgives formatting and look-alike characters", () => {
    const code = encodeProgress({ achievements: ["vim"], snakeBest: 1 });
    const sloppy = code.toLowerCase().replace(/-/g, " ").replace(/0/g, "o").replace(/1/g, "l");
    expect(decodeProgress(sloppy)).toEqual({ achievements: ["vim"], snakeBest: 1 });
  });

  it("rejects typos and garbage", () => {
    const code = encodeProgress({ achievements: ["cat"], snakeBest: 7 });
    for (let index = 0; index < code.length; index++) {
      if (code[index] === "-") continue;
      const typo = code.slice(0, index) + (code[index] === "7" ? "8" : "7") + code.slice(index + 1);
      expect(decodeProgress(typo)).toBeNull();
    }
    expect(decodeProgress("")).toBeNull();
    expect(decodeProgress("UUUU-UUUU-UUUU")).toBeNull();
  });

  it("keeps the published order of ids", () => {
    expect(achievementIds.slice(0, 18).join()).toBe(
      "konami,sudo,rmrf,hisoka,matrix,teapot,cat,vim,overclock,screensaver,explorer,archivist,lost,chameleon,polyglot,nightowl,snake,signal"
    );
  });
});
