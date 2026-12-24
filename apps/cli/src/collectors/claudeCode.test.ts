import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { collectClaudeCode } from "./claudeCode.js";

const line = (id: string, model: string) =>
  JSON.stringify({
    timestamp: "2026-12-01T10:00:00.000Z",
    sessionId: "s1",
    requestId: `req-${id}`,
    message: { id, model, usage: { input_tokens: 100, output_tokens: 10 } },
  }) + "\n";

let root = "";
afterEach(() => rm(root, { recursive: true, force: true }));

async function project(model: string) {
  root = await mkdtemp(join(tmpdir(), "aieracard-cc-"));
  const subagents = join(root, "proj", "s1", "subagents");
  await mkdir(subagents, { recursive: true });
  await writeFile(join(root, "proj", "s1.jsonl"), line("a", model));
  // One message of its own, plus a copy of the parent's that must not count twice.
  await writeFile(join(subagents, "agent-1.jsonl"), line("b", model) + line("a", model));
}

describe("collectClaudeCode", () => {
  it("counts subagent transcripts once", async () => {
    await project("claude-opus-5");
    const result = await collectClaudeCode(root);
    expect(result?.source.totalTokens).toBe(220);
    expect(result?.source.projectCount).toBe(1);
    expect(result?.source.sessionCount).toBe(1);
  });

  it("reports an unknown cost as null, not $0", async () => {
    await project("some-unreleased-model");
    const result = await collectClaudeCode(root);
    expect(result?.source.estimatedCostUsd).toBeNull();
    expect(result?.source.costConfidence).toBe("partial");
  });
});
