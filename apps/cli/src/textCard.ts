import { renderCastle } from "./castleAnsi.js";
import {
  eraRankTitle,
  type SnapshotPayload,
} from "@aieracard/schema";

function fmtTokens(n: number): string {
  if (n >= 1_000_000_000) return (n / 1_000_000_000).toFixed(1) + "B";
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + "M";
  if (n >= 1_000) return (n / 1_000).toFixed(1) + "K";
  return String(n);
}

function fmtUsd(n: number): string {
  return "$" + Math.round(n).toLocaleString("en-US");
}

/** Tier label for a token total, e.g. "TIER4 · TOWER" — delegates to the
 * canonical ladder in @aieracard/schema. */
export const rankTitleFor = eraRankTitle;

// Colour only for a real terminal that has not asked for none.
const useColor = () => Boolean(process.stdout.isTTY) && !process.env.NO_COLOR;

export function renderTextCard(payload: SnapshotPayload, color = useColor()): string {
  const { aggregate, display, sources } = payload;
  const sourceNames = {
    claudeCode: "Claude Code",
    codex: "Codex",
    cursor: "Cursor",
    openrouter: "OpenRouter",
  };
  const sourceEntries = Object.entries(sources).map(([source, stats]) => ({
    name: sourceNames[source as keyof typeof sourceNames],
    tokens: stats.totalTokens ?? 0,
  }));
  const totalSourceTokens = sourceEntries.reduce((sum, source) => sum + source.tokens, 0);
  const primarySource = [...sourceEntries].sort((a, b) => b.tokens - a.tokens)[0];
  const primaryShare =
    totalSourceTokens > 0 && primarySource ? primarySource.tokens / totalSourceTokens : 0;
  // OpenRouter only reports a trailing 30-day window while the other sources
  // report all-time usage. Do not present their combined token totals as a share.
  const hasMixedUsageWindows = sources.openrouter != null && sourceEntries.length > 1;
  const barWidth = 20;
  const filled = Math.round(primaryShare * barWidth);
  const sourceBar = `${"█".repeat(filled)}${"░".repeat(barWidth - filled)}`;
  const compute =
    aggregate.totalCostUsd != null
      ? `${fmtUsd(aggregate.totalCostUsd)} compute`
      : "compute not reported";
  const innerWidth = 62;
  const textWidth = 62;
  const stats = [
    `AI ERA CARD · ${display.handle || "anonymous"}`,
    eraRankTitle(aggregate.totalTokens),
    `${fmtTokens(aggregate.totalTokens)} tokens`,
    `${compute} · ${aggregate.distinctModels.length} models`,
    `${aggregate.totalActiveDays} active days · ${aggregate.longestStreakDays}-day streak`,
    `Sources: ${sourceEntries.map((source) => source.name).join(" · ")}`,
    hasMixedUsageWindows
      ? "Usage: share unavailable (OpenRouter: last 30 days)"
      : `Usage: ${sourceBar}${primarySource ? ` ${primarySource.name} ${Math.round(primaryShare * 100)}%` : ""}`,
    "Self-reported · not a game score",
  ];
  const line = (text: string) => `│ ${text.slice(0, textWidth).padEnd(textWidth)} │`;

  return [
    ...renderCastle(payload, color).map((row) => ` ${row}`),
    `┌${"─".repeat(innerWidth + 2)}┐`,
    ...stats.map(line),
    `└${"─".repeat(innerWidth + 2)}┘`,
  ].join("\n");
}
