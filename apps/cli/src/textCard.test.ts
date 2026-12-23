import { describe, expect, it } from "vitest";
import type { SnapshotPayload } from "@aieracard/schema";
import { renderTextCard } from "./textCard.js";
import { renderCastle } from "./castleAnsi.js";

const payload: SnapshotPayload = {
  schemaVersion: 1,
  generatedAt: "2026-07-23",
  cliVersion: "0.1.7",
  sources: {
    claudeCode: {
      tokensIn: 900_000_000,
      tokensOut: 300_000_000,
      cacheReadTokens: 500_000_000,
      cacheCreationTokens: 100_000_000,
      totalTokens: 1_800_000_000,
      estimatedCostUsd: 420,
      costConfidence: "estimated",
      sessionCount: 12,
      projectCount: 2,
      activeDays: 38,
      longestStreakDays: 9,
      firstActivityDate: "2026-06-01",
      lastActivityDate: "2026-07-23",
      models: ["claude-sonnet-4"],
    },
  },
  aggregate: {
    totalTokens: 1_800_000_000,
    totalCostUsd: 420,
    totalActiveDays: 38,
    longestStreakDays: 9,
    distinctModels: ["claude-sonnet-4", "gpt-5"],
    sourceCount: 1,
    firstActivityDate: "2026-06-01",
    lastActivityDate: "2026-07-23",
  },
  display: { handle: "SinSmile" },
};

describe("renderTextCard", () => {
  it("draws the same castle for the same owner, in colour or without", () => {
    const mine = { ...payload, castleSeed: 7 };
    const plain = renderCastle(mine, false, 100);
    expect(renderCastle(mine, false, 100)).toEqual(plain);
    expect(plain.every((row) => [...row].length === 74)).toBe(true);
    expect(plain.join("")).not.toContain("\x1b");
    expect(renderCastle(mine, true, 100).join("")).toContain("\x1b[38;2;");
  });

  it("keeps every boxed line at a stable terminal width", () => {
    const card = renderTextCard(payload, false);
    const lines = card.split("\n").filter((line) => /^[┌│└]/.test(line));

    expect(lines).toHaveLength(10);
    expect(lines.every((line) => line.length === 66)).toBe(true);
    expect(card).toContain("AI ERA CARD · SinSmile");
    expect(card).toContain("LVL 18 · TIMBER TOWN");
  });

  it("does not compare OpenRouter's 30-day token window to all-time sources", () => {
    const card = renderTextCard({
      ...payload,
      sources: {
        ...payload.sources,
        openrouter: {
          totalTokens: 1,
          totalCostUsd: 10,
          requestCount: 1,
          activeDays: 1,
          windowDays: 30,
          models: ["openai/gpt-5"],
        },
      },
    });

    expect(card).toContain("Usage: share unavailable");
    expect(card).not.toContain("OpenRouter 0%");
  });
});
