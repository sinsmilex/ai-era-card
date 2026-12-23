import { z } from "zod";

// This file IS the privacy contract. Every field that can leave the user's
// machine is enumerated here: aggregate numbers, date-only strings, and
// canonical model ids. No file paths, no project names, no prompt or code
// content can be represented in this schema.

export const SCHEMA_VERSION = 1;

export const LIMITS = {
  maxTotalTokens: 1e13, // the largest public total is ~6.5T
  maxCostUsd: 10_000_000,
  maxModels: 50,
  maxModelNameLength: 80,
  maxHandleLength: 40,
  minDate: "2022-01-01",
} as const;

const dateOnly = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "date must be YYYY-MM-DD")
  .refine((d) => d >= LIMITS.minDate, "date too far in the past");

const tokens = z.number().int().nonnegative().max(LIMITS.maxTotalTokens);
const costUsd = z.number().nonnegative().max(LIMITS.maxCostUsd);
const count = z.number().int().nonnegative().max(10_000_000);

const modelName = z.string().min(1).max(LIMITS.maxModelNameLength);
const models = z.array(modelName).max(LIMITS.maxModels);

export const claudeCodeSourceSchema = z.object({
  tokensIn: tokens,
  tokensOut: tokens,
  cacheReadTokens: tokens,
  cacheCreationTokens: tokens,
  totalTokens: tokens,
  estimatedCostUsd: costUsd.nullable(),
  costConfidence: z.enum(["estimated", "partial"]),
  sessionCount: count,
  projectCount: count,
  activeDays: count,
  longestStreakDays: count,
  firstActivityDate: dateOnly,
  lastActivityDate: dateOnly,
  models,
});

export const openRouterSourceSchema = z.object({
  // Tokens/requests/models are last-30-day (/activity). totalCostUsd is
  // all-time spend from /credits — nullable if that endpoint fails.
  // Aggregate card totals intentionally omit this cost (mixed windows).
  totalTokens: tokens,
  totalCostUsd: costUsd.nullable(),
  requestCount: count,
  activeDays: count,
  windowDays: z.literal(30),
  models,
});

export const cursorSourceSchema = z.object({
  totalTokens: tokens.nullable(),
  totalCostUsd: costUsd.nullable(),
  requestCount: count,
  activeDays: count,
  dateRange: z.object({ from: dateOnly, to: dateOnly }),
  models,
});

// OpenAI Codex CLI — local ~/.codex/sessions JSONL. Same privacy shape as
// Claude Code: aggregates only, no prompts/paths.
export const codexSourceSchema = z.object({
  tokensIn: tokens,
  tokensOut: tokens,
  cacheReadTokens: tokens,
  reasoningTokens: tokens,
  totalTokens: tokens,
  estimatedCostUsd: costUsd.nullable(),
  costConfidence: z.enum(["estimated", "partial"]),
  sessionCount: count,
  activeDays: count,
  longestStreakDays: count,
  firstActivityDate: dateOnly,
  lastActivityDate: dateOnly,
  models,
});

export const aggregateSchema = z.object({
  totalTokens: tokens,
  totalCostUsd: costUsd.nullable(),
  totalActiveDays: count,
  longestStreakDays: count,
  distinctModels: models,
  sourceCount: z.number().int().min(1).max(4),
  firstActivityDate: dateOnly,
  lastActivityDate: dateOnly,
});

export const snapshotPayloadSchema = z
  .object({
    schemaVersion: z.literal(SCHEMA_VERSION),
    generatedAt: dateOnly,
    cliVersion: z.string().max(20),
    sources: z
      .object({
        claudeCode: claudeCodeSourceSchema.optional(),
        openrouter: openRouterSourceSchema.optional(),
        cursor: cursorSourceSchema.optional(),
        codex: codexSourceSchema.optional(),
      })
      .refine(
        (s) => s.claudeCode || s.openrouter || s.cursor || s.codex,
        "at least one source is required"
      ),
    aggregate: aggregateSchema,
    // Random number that fixes the owner's castle layout across cards. It
    // carries no information, but it does link cards from the same machine.
    castleSeed: z.number().int().min(0).max(0xffff_ffff_ffff).optional(),
    display: z.object({
      handle: z
        .string()
        .max(LIMITS.maxHandleLength)
        .regex(/^[\p{L}\p{N} _.-]*$/u, "handle contains invalid characters")
        .nullable(),
    }),
  })
  .strict();

export type ClaudeCodeSource = z.infer<typeof claudeCodeSourceSchema>;
export type OpenRouterSource = z.infer<typeof openRouterSourceSchema>;
export type CursorSource = z.infer<typeof cursorSourceSchema>;
export type CodexSource = z.infer<typeof codexSourceSchema>;
export type Aggregate = z.infer<typeof aggregateSchema>;
export type SnapshotPayload = z.infer<typeof snapshotPayloadSchema>;

export {
  ERAS,
  LEVEL_NAMES,
  MAX_LEVEL,
  levelThreshold,
  eraName,
  eraRankBand,
  eraRankTitle,
  type EraRankBand,
} from "./ranks";

export {
  CASTLE_COLUMNS,
  CASTLE_ROWS,
  CASTLE_TONES,
  buildCastle,
  paletteIndex,
} from "./castle";

export { buildShareCaption } from "./shareCaption";
