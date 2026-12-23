import { ImageResponse } from "next/og";
import { NextRequest } from "next/server";
import { getStore } from "@/lib/db";
import { track } from "@/lib/track";
import { standingFor } from "@/lib/standing";
import { castleDataUri } from "@/lib/castleArt";
import { scaleEquivalents } from "@/lib/equivalents";
import { eraMilestones, eraPalette, eraRank } from "@/lib/eraRank";
import {
  appUrl,
  fmtMonthYear,
  fmtTokens,
  fmtUsd,
} from "@/lib/format";

// Vertical 1080×1920 export for Instagram/TikTok Stories — platforms with
// no link unfurl at all, where a story-sized image is the only way in.
// Shares rank/palette/territory building with the card and OG image.
export const runtime = "nodejs";

const SIZE = { width: 1080, height: 1920 };

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const store = await getStore();
  const rec = await store.getBySlug(slug);
  if (!rec) {
    return new Response("Not found", { status: 404 });
  }
  await track(slug, "story", req.headers);

  const p = rec.payload;
  const a = p.aggregate;
  const palette = eraPalette(p);
  const rank = eraRank(p);
  const standing = await standingFor(a.totalTokens);
  const title = standing.label ? `${rank.title} · ${standing.label}` : rank.title;
  // Fixed story layout — cap at the 4 rarest badges.
  const milestones = eraMilestones(p).slice(0, 4);
  const castle = castleDataUri(p, standing.prestige);
  const host = appUrl().replace(/^https?:\/\//, "");
  const primaryEquivalent = scaleEquivalents(a.totalTokens)[0];

  const metrics = [
    ...(a.totalCostUsd != null
      ? [{ v: fmtUsd(a.totalCostUsd), l: "compute spent" }]
      : []),
    { v: String(a.totalActiveDays), l: "active days" },
    { v: String(a.longestStreakDays), l: "day streak" },
    { v: String(a.distinctModels.length), l: "models used" },
  ];

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          background: palette.bg,
          padding: "90px 88px 70px",
          fontFamily: "monospace",
          color: palette.ink,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 20,
            flexWrap: "wrap",
          }}
        >
          <div
            style={{
              display: "flex",
              fontSize: 32,
              letterSpacing: 6,
              color: palette.muted,
            }}
          >
            AI ERA CARD{p.display.handle ? ` · ${p.display.handle}` : ""}
          </div>
          <div
            style={{
              display: "flex",
              fontSize: 28,
              letterSpacing: 2,
              color: palette.bg,
              background: palette.accent,
              borderRadius: 999,
              padding: "10px 24px",
              fontWeight: 700,
            }}
          >
            {title}
          </div>
        </div>

        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={castle}
          alt=""
          width={804}
          height={565}
          style={{ marginTop: 40, alignSelf: "center" }}
        />

        <div
          style={{
            display: "flex",
            fontSize: 148,
            fontWeight: 700,
            lineHeight: 1,
            marginTop: 24,
            letterSpacing: -4,
          }}
        >
          {fmtTokens(a.totalTokens)}
        </div>
        <div
          style={{
            display: "flex",
            fontSize: 40,
            color: palette.muted,
            marginTop: 18,
          }}
        >
          tokens · since {fmtMonthYear(a.firstActivityDate)}
        </div>
        <div
          style={{
            display: "flex",
            fontSize: 33,
            color: palette.accent,
            marginTop: 14,
          }}
        >
          {primaryEquivalent?.text ?? `${a.totalActiveDays} active days in the AI era`}
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 14,
            marginTop: 36,
          }}
        >
          {metrics.map((m) => (
            <div
              key={m.l}
              style={{
                display: "flex",
                alignItems: "baseline",
                justifyContent: "space-between",
                background: palette.panel,
                borderRadius: 20,
                padding: "16px 44px",
                border: `1px solid ${palette.accentSoft}`,
              }}
            >
              <div style={{ display: "flex", fontSize: 60 }}>{m.v}</div>
              <div style={{ display: "flex", fontSize: 30, color: palette.muted }}>
                {m.l}
              </div>
            </div>
          ))}
        </div>

        {milestones.length > 0 && (
          <div
            style={{
              display: "flex",
              fontSize: 30,
              color: palette.muted,
              marginTop: 28,
            }}
          >
            {milestones
              .slice(0, 3)
              .map((m) => m.label)
              .join(" · ")}
          </div>
        )}

        <div
          style={{
            display: "flex",
            justifyContent: "center",
            marginTop: "auto",
            fontSize: 36,
            color: palette.accent,
          }}
        >
          {host}
        </div>
      </div>
    ),
    SIZE
  );
}
