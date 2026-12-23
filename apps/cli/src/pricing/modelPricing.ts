// Static pricing table, USD per 1M tokens. Cache read defaults to 0.1x input
// (newer models pass their own rate), cache write ≈ 1.25x input (5m TTL).
// Long-context tiers are not modelled: the short-context rate applies.
// Unknown models still count tokens; their cost contribution is skipped and
// the payload is marked costConfidence: "partial".

export interface ModelRates {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

function rates(
  input: number,
  output: number,
  cacheRead = input * 0.1,
): ModelRates {
  return {
    input,
    output,
    cacheRead,
    cacheWrite: input * 1.25,
  };
}

// Keys are matched as prefixes against the model id from the logs, so date
// suffixes and provider prefixes still resolve (longest prefix wins).
export const MODEL_PRICING: Record<string, ModelRates> = {
  "claude-fable-5-2": rates(8, 40, 0.2),
  "claude-fable-5-1": rates(10, 50, 0.25),
  "claude-fable-5": rates(10, 50),
  "claude-mythos-5-2": rates(8, 40, 0.2),
  "claude-mythos-5-1": rates(10, 50, 0.25),
  "claude-mythos-5": rates(10, 50),
  "claude-opus-5-6": rates(4, 20, 0.2),
  "claude-opus-5-5": rates(4, 20, 0.2),
  "claude-opus-5": rates(5, 25),
  "claude-opus-4-8": rates(5, 25),
  "claude-opus-4-7": rates(5, 25),
  "claude-opus-4-6": rates(5, 25),
  "claude-opus-4-5": rates(5, 25),
  "claude-opus-4-1": rates(15, 75),
  "claude-opus-4": rates(15, 75),
  "claude-sonnet-5-6": rates(2, 10, 0.1),
  "claude-sonnet-5-5": rates(2, 10, 0.1),
  "claude-sonnet-5": rates(2, 10),
  "claude-sonnet-4-6": rates(3, 15),
  "claude-sonnet-4-5": rates(3, 15),
  "claude-sonnet-4": rates(3, 15),
  "claude-3-7-sonnet": rates(3, 15),
  "claude-3-5-sonnet": rates(3, 15),
  "claude-haiku-5-5": rates(0.1, 0.5),
  "claude-haiku-4-5": rates(1, 5),
  "claude-3-5-haiku": rates(0.8, 4),
  "claude-3-haiku": rates(0.25, 1.25),
  // OpenAI / Codex CLI (USD per 1M)
  "gpt-6.3-astra": rates(8, 40, 0.4),
  "gpt-6.2-astra": rates(8, 40, 0.4),
  "gpt-6.2-sol": rates(2, 10, 0.1),
  "gpt-6.1-sol": rates(2, 10, 0.1),
  "gpt-6.1-terra": rates(1, 5, 0.05),
  "gpt-6-astra": rates(10, 50),
  "gpt-6-sol": rates(2, 10, 0.2),
  "gpt-6-luna": rates(0.1, 0.5),
  "gpt-5.6-sol": rates(5, 30),
  "gpt-5.4": rates(2.5, 15),
  "gpt-5.3": rates(2.5, 15),
  "gpt-5.2": rates(2.5, 15),
  "gpt-5.1": rates(2.5, 15),
  "gpt-5-mini": rates(0.4, 1.6),
  "gpt-5-nano": rates(0.1, 0.4),
  "gpt-5-codex": rates(2.5, 15),
  "gpt-5": rates(2.5, 15),
  "gpt-4.1-mini": rates(0.4, 1.6),
  "gpt-4.1-nano": rates(0.1, 0.4),
  "gpt-4.1": rates(2, 8),
  "gpt-4o-mini": rates(0.15, 0.6),
  "gpt-4o": rates(2.5, 10),
  "o4-mini": rates(1.1, 4.4),
  "o3-mini": rates(1.1, 4.4),
  "o3": rates(2, 8),
};

const sortedKeys = Object.keys(MODEL_PRICING).sort((a, b) => b.length - a.length);

export function ratesFor(modelId: string): ModelRates | null {
  const normalized = modelId
    .replace(/^(anthropic\.|us\.anthropic\.|openai\/|openai\.)/, "")
    .replace(/^models\//, "");
  for (const key of sortedKeys) {
    if (normalized.startsWith(key)) return MODEL_PRICING[key];
  }
  return null;
}
