import { parseArgs } from "node:util";
import { randomInt } from "node:crypto";
import { writeFile } from "node:fs/promises";
import * as p from "@clack/prompts";
import {
  buildShareCaption,
  snapshotPayloadSchema,
  type SnapshotPayload,
} from "@aieracard/schema";
import {
  collectClaudeCode,
  claudeCodeProjectsDir,
  type ClaudeCodeResult,
} from "./collectors/claudeCode.js";
import {
  collectOpenRouter,
  validateOpenRouterKey,
  type OpenRouterResult,
} from "./collectors/openrouter.js";
import { collectCursorCsv, type CursorResult } from "./collectors/cursorCsv.js";
import {
  collectCursorApi,
  resolveCursorCookie,
} from "./collectors/cursorApi.js";
import { collectCodex, codexSessionsRoots, type CodexResult } from "./collectors/codex.js";
import { buildPayload, CLI_VERSION } from "./merge.js";
import { renderTextCard, rankTitleFor } from "./textCard.js";
import {
  baselineFromPayload,
  baselinePath,
  compareBaseline,
  readBaseline,
  writeBaseline,
} from "./state.js";

const DEFAULT_ENDPOINT = "https://ai-era-card.vercel.app";

const { values: args } = parseArgs({
  options: {
    yes: { type: "boolean", default: false },
    force: { type: "boolean", default: false },
    "dry-run": { type: "boolean", default: false },
    "json-out": { type: "string" },
    openrouter: { type: "boolean", default: false },
    "openrouter-key": { type: "string" },
    "cursor-csv": { type: "string" },
    "cursor-cookie": { type: "string" },
    "no-claude-code": { type: "boolean", default: false },
    "no-openrouter": { type: "boolean", default: false },
    "no-cursor": { type: "boolean", default: false },
    "no-codex": { type: "boolean", default: false },
    handle: { type: "string" },
    "no-baseline": { type: "boolean", default: false },
    endpoint: { type: "string" },
    open: { type: "boolean", default: false },
    help: { type: "boolean", default: false },
  },
});

function fmtTokens(n: number): string {
  if (n >= 1_000_000_000) return (n / 1_000_000_000).toFixed(1) + "B";
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + "M";
  if (n >= 1_000) return (n / 1_000).toFixed(1) + "K";
  return String(n);
}

function bail(message: string): never {
  p.cancel(message);
  process.exit(1);
}

async function main() {
  if (args.help) {
    console.log(`aieracard v${CLI_VERSION}

Generate a shareable card from your AI tool usage.
Parses usage logs locally and uploads ONLY aggregate numbers.

Usage: npx aieracard [options]

Options:
  --dry-run              build and print the payload, upload nothing
  --json-out <file>      also write the payload to a local file
  --yes                  skip optional source prompts
  --force                skip the upload confirmation (implies --yes)
  --openrouter           collect OpenRouter usage (prompts for a key if needed)
  --openrouter-key <k>   OpenRouter API key (requires --openrouter)
  --cursor-cookie <t>    Cursor web session token (auto-detected if omitted)
  --cursor-csv <path>    usage CSV export (fallback if the API path fails)
  --no-claude-code       skip Claude Code logs
  --no-codex             skip OpenAI Codex CLI logs
  --no-openrouter        skip OpenRouter (legacy; it is skipped by default)
  --no-cursor            skip Cursor
  --handle <name>        display name on the card (unverified)
  --no-baseline          don't save a local baseline for "since last card" deltas
  --endpoint <url>       backend base URL (default: ${DEFAULT_ENDPOINT})
  --open                 open the card URL in your browser`);
    return;
  }

  const interactive = !args.yes && !args.force && process.stdout.isTTY;

  p.intro("aieracard — your AI era, on one card");
  p.log.info(
    "Privacy: everything is parsed locally. Only aggregate numbers\n(tokens, costs, model names, dates) ever leave this machine —\nnever prompts, code, file paths, or project names."
  );
  p.log.info("Source: https://github.com/sinsmilex/ai-era-card");

  // --- Claude Code ---
  let claudeCode: ClaudeCodeResult | null = null;
  if (!args["no-claude-code"]) {
    const s = p.spinner();
    s.start(`Scanning Claude Code logs (${claudeCodeProjectsDir()})`);
    claudeCode = await collectClaudeCode();
    if (claudeCode) {
      s.stop(
        `Claude Code: ${fmtTokens(claudeCode.source.totalTokens)} tokens across ` +
          `${claudeCode.source.sessionCount} sessions (${claudeCode.filesParsed} log files)`
      );
    } else {
      s.stop("Claude Code: no local logs found — skipping");
    }
  }

  // --- Codex CLI ---
  let codex: CodexResult | null = null;
  if (!args["no-codex"]) {
    const s = p.spinner();
    s.start(`Scanning Codex logs (${codexSessionsRoots().join(", ")})`);
    codex = await collectCodex();
    if (codex) {
      s.stop(
        `Codex: ${fmtTokens(codex.source.totalTokens)} tokens across ` +
          `${codex.source.sessionCount} sessions (${codex.filesParsed} log files)`
      );
    } else {
      s.stop("Codex: no local session logs found — skipping");
    }
  }

  // --- OpenRouter ---
  let openrouter: OpenRouterResult | null = null;
  if (
    !args.openrouter &&
    (args["openrouter-key"] || process.env.OPENROUTER_API_KEY)
  ) {
    // Pre-0.1.10 a key alone was enough; collection is opt-in now, and
    // silently dropping a source the user explicitly configured would put
    // an incomplete card on a permanent URL.
    p.log.warn(
      "An OpenRouter key was provided but --openrouter was not — OpenRouter is skipped.\nAdd --openrouter to include it on the card."
    );
  }
  if (args.openrouter && !args["no-openrouter"]) {
    let key = args["openrouter-key"] ?? process.env.OPENROUTER_API_KEY ?? "";
    if (!key && interactive) {
      const answer = await p.password({
        message:
          "OpenRouter API key (optional — Enter to skip; used read-only for /credits and /activity)",
        mask: "*",
        validate: () => undefined,
      });
      if (!p.isCancel(answer) && answer) key = answer;
    }
    if (key) {
      const s = p.spinner();
      s.start("Validating OpenRouter key");
      if (await validateOpenRouterKey(key)) {
        s.message("Fetching OpenRouter usage");
        try {
          openrouter = await collectOpenRouter(key);
          for (const w of openrouter?.warnings ?? []) {
            p.log.warn(`OpenRouter: ${w}`);
          }
          if (openrouter) {
            const spend =
              openrouter.source.totalCostUsd != null
                ? `$${openrouter.source.totalCostUsd} all-time spend (not rolled into card total)`
                : "spend unknown";
            s.stop(
              `OpenRouter: ${fmtTokens(openrouter.source.totalTokens)} tokens (last 30 days), ${spend}`
            );
          } else {
            s.stop("OpenRouter: no usage found — skipping");
          }
        } catch (e: any) {
          openrouter = null;
          s.stop(`OpenRouter: ${e.message} — skipping`);
        }
      } else {
        s.stop(
          "OpenRouter: key invalid or not a management key — skipping"
        );
      }
    }
  }

  // --- Cursor ---
  let cursor: CursorResult | null = null;
  if (!args["no-cursor"] && !args["cursor-csv"]) {
    // All-time usage via the dashboard API. The session token is resolved
    // locally (flag → env → Cursor's own auth store) and sent only to
    // cursor.com — never to our server.
    const cookie = await resolveCursorCookie(args["cursor-cookie"]);
    if (cookie) {
      const s = p.spinner();
      s.start("Cursor: fetching all-time usage from cursor.com");
      try {
        const result = await collectCursorApi(cookie, (fetched, total) =>
          s.message(`Cursor: ${fetched}/${total} usage events`)
        );
        if (result) {
          cursor = result;
          for (const warning of result.warnings) {
            p.log.warn(`Cursor: ${warning}`);
          }
          s.stop(
            `Cursor: ${fmtTokens(result.source.totalTokens ?? 0)} tokens, ` +
              `${result.source.requestCount} events since ${result.source.dateRange.from}` +
              (result.email ? ` (${result.email})` : "")
          );
        } else {
          s.stop("Cursor: no usage found — skipping");
        }
      } catch (e: any) {
        s.stop(
          interactive
            ? `Cursor API failed (${e.message}) — falling back to CSV`
            : `Cursor API failed (${e.message})`
        );
        if (!interactive) {
          bail(
            "Cursor was not included. Re-run interactively (without --yes or --force) to provide a CSV, " +
              "pass --cursor-csv <path>, or explicitly opt out with --no-cursor."
          );
        }
      }
    } else if (args["cursor-cookie"] !== undefined) {
      p.log.error("Cursor: could not resolve a session token from the given value");
    }
  }
  if (!args["no-cursor"] && !cursor) {
    let csvPath = args["cursor-csv"] ?? "";
    if (!csvPath && interactive) {
      const answer = await p.text({
        message:
          "Cursor usage CSV (optional — Enter to skip).\n  Export it from cursor.com/dashboard → Usage → Export CSV, then paste the file path:",
        placeholder: "C:\\Users\\you\\Downloads\\cursor-usage.csv",
      });
      if (!p.isCancel(answer) && answer) csvPath = answer.trim().replace(/^"|"$/g, "");
    }
    if (csvPath) {
      try {
        cursor = await collectCursorCsv(csvPath);
        for (const w of cursor.warnings) p.log.warn(`Cursor CSV: ${w}`);
        p.log.success(
          `Cursor: ${cursor.source.requestCount} requests` +
            (cursor.source.totalCostUsd != null
              ? `, $${cursor.source.totalCostUsd}`
              : "")
        );
      } catch (e: any) {
        p.log.error(`Cursor CSV: ${e.message} — skipping`);
      }
    }
  }

  if (!claudeCode && !openrouter && !cursor && !codex) {
    bail(
      "No usage sources found or supplied. Nothing to build a card from.\nTry Claude Code, Codex CLI, --openrouter, or --cursor-csv."
    );
  }

  // --- Handle ---
  let handle: string | null = args.handle ?? null;
  if (!handle && interactive) {
    const answer = await p.text({
      message: "Display name on the card (optional — Enter to skip):",
      placeholder: "anonymous",
    });
    if (!p.isCancel(answer) && answer) handle = answer.trim().slice(0, 40);
  }

  // --- Baseline: local-only state from the previous run ---
  const baseline = await readBaseline();

  // --- Build + validate locally against the shared schema ---
  const payload: SnapshotPayload = buildPayload({
    claudeCode,
    openrouter,
    cursor,
    codex,
    handle,
  });
  // Random once, then reused: it decides the shape of this user's city.
  payload.castleSeed = baseline?.castleSeed ?? randomInt(0, 2 ** 48 - 1);
  const parsed = snapshotPayloadSchema.safeParse(payload);
  if (!parsed.success) {
    bail(`Internal error: payload failed schema validation:\n${parsed.error.message}`);
  }

  // --- Delta vs the previous card (honest only when comparable) ---
  if (baseline) {
    const delta = compareBaseline(baseline, payload, rankTitleFor);
    if (delta.comparable) {
      const sign = delta.tokensDelta >= 0 ? "+" : "-";
      const lines = [
        `Since your last card (${delta.sinceDate}): ` +
          `${sign}${fmtTokens(Math.abs(delta.tokensDelta))} tokens, ` +
          `${delta.activeDaysDelta >= 0 ? "+" : ""}${delta.activeDaysDelta} active days`,
      ];
      if (delta.crossedRank) lines.push(`You crossed into ${delta.crossedRank}.`);
      p.log.info(lines.join("\n"));
    } else if (delta.reason === "sources-changed") {
      p.log.info(
        `Previous card found (${delta.sinceDate}), but the source set changed ` +
          `(${delta.previousSources.join("+") || "none"} → ${delta.currentSources.join("+")}) — no delta shown.`
      );
    }
  }

  // --- Preview: the exact bytes that would leave this machine ---
  const json = JSON.stringify(payload, null, 2);
  p.log.info(
    "castleSeed is a random number that keeps your city the same between cards.\n" +
      "It says nothing about you, but it does link your cards to each other."
  );
  p.log.step("This is EVERYTHING that will be uploaded — nothing else:");
  console.log(json);

  if (args["json-out"]) {
    await writeFile(args["json-out"], json, "utf8");
    p.log.success(`Payload written to ${args["json-out"]}`);
  }

  if (args["dry-run"]) {
    console.log(renderTextCard(payload));
    p.outro("Dry run — nothing was uploaded, so no card URL was created.");
    return;
  }

  if (!args.force) {
    const ok = await p.confirm({
      message: "Upload these aggregate numbers and create your card?",
    });
    if (p.isCancel(ok) || !ok) {
      p.outro("Cancelled — nothing was uploaded.");
      return;
    }
  }

  // --- Upload ---
  const endpoint = (args.endpoint ?? DEFAULT_ENDPOINT).replace(/\/$/, "");
  const s = p.spinner();
  s.start("Uploading");
  let res: Response;
  try {
    res = await fetch(`${endpoint}/api/snapshots`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: json,
    });
  } catch (e: any) {
    s.stop("Upload failed");
    bail(`Could not reach ${endpoint}: ${e.message}`);
  }
  if (!res.ok) {
    s.stop("Upload failed");
    const body = await res.text().catch(() => "");
    bail(`Server returned ${res.status}: ${body.slice(0, 300)}`);
  }
  const { url } = (await res.json()) as { url: string };
  s.stop("Card created");
  console.log(renderTextCard(payload));
  p.log.success(`Your permanent card URL:\n  ${url}`);
  p.log.info(`Share caption:\n${buildShareCaption(payload, url, fmtTokens)}`);

  if (!args["no-baseline"]) {
    try {
      await writeBaseline(baselineFromPayload(payload));
      p.log.info(
        `Baseline saved to ${baselinePath()} (aggregate numbers only) —\n` +
          "your next run will show the delta. Delete the file anytime;\n" +
          "--no-baseline skips saving."
      );
    } catch {
      // A failed local write must never fail the created card.
    }
  }

  if (args.open) {
    const { exec } = await import("node:child_process");
    const cmd =
      process.platform === "win32"
        ? `start "" "${url}"`
        : process.platform === "darwin"
          ? `open "${url}"`
          : `xdg-open "${url}"`;
    exec(cmd);
  }
  p.outro("Share it. Flex responsibly.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
