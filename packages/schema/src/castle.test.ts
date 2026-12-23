import { describe, expect, it } from "vitest";
import { CASTLE_TONES, buildCastle, paletteIndex } from "./castle";
import type { SnapshotPayload } from "./index";

const payload = {
  castleSeed: 7,
  sources: {
    claudeCode: { totalTokens: 74, tokensOut: 1e8, sessionCount: 900, projectCount: 30 },
    codex: { totalTokens: 26, tokensOut: 0, sessionCount: 100, reasoningTokens: 2e8 },
  },
  aggregate: {
    totalTokens: 48e9,
    totalActiveDays: 130,
    longestStreakDays: 85,
    distinctModels: Array(20).fill("m"),
    firstActivityDate: "2026-07-17",
  },
  display: { handle: null },
} as unknown as SnapshotPayload;

const draw = (level: number, seed = 7) =>
  JSON.stringify(buildCastle({ ...payload, castleSeed: seed }, { level }));
const seeds = (count: number) =>
  Array.from({ length: count }, (_, i) => (i + 1) * 2_654_435_761 + i);

describe("buildCastle", () => {
  it("changes at every one of the 100 levels, for many owners", () => {
    for (const seed of seeds(60)) {
      let previous = draw(1, seed);
      for (let level = 2; level <= 100; level++) {
        const next = draw(level, seed);
        expect(next, `seed ${seed} level ${level}`).not.toBe(previous);
        previous = next;
      }
    }
  });

  it("gives 5,000 owners with identical numbers 5,000 different castles", () => {
    for (const level of [1, 74, 100])
      expect(new Set(seeds(5000).map((seed) => draw(level, seed))).size, `level ${level}`).toBe(5000);
  }, 60_000);

  it("varies how many buildings stand, by owner and by level", () => {
    const masses = (seed: number, level: number) => {
      const street = buildCastle({ ...payload, castleSeed: seed }, { level })[22];
      const built = (tone: number) => tone === 1 || tone > 2; // a door is part of its house
      return street.filter((tone, x) => built(tone) && !built(street[x - 1])).length;
    };
    expect(new Set(seeds(300).map((seed) => masses(seed, 74))).size).toBeGreaterThanOrEqual(4);
    const average = (level: number) => seeds(300).reduce((sum, seed) => sum + masses(seed, level), 0) / 300;
    expect(average(100)).toBeGreaterThan(average(1) + 1);
  });

  it("is stable for one owner", () => {
    expect(draw(74)).toBe(draw(74));
  });

  it("uses only palette tones, and marks the top 1%", () => {
    const tones = buildCastle(payload, { level: 100 }).flat();
    for (const tone of tones) expect(CASTLE_TONES[paletteIndex(payload)][tone]).toBeDefined();
    expect(JSON.stringify(buildCastle(payload, { prestige: 2 }))).not.toBe(JSON.stringify(buildCastle(payload)));
  });
});
