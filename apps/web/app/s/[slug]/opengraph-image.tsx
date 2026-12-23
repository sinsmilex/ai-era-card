import { ImageResponse } from "next/og";
import { headers } from "next/headers";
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

// The OG image is the viral mechanic — Slack/X/Discord unfurl.
// Flexbox-only CSS (Satori). Shares rank + territory silhouette with StatsCard.
export const runtime = "nodejs";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OgImage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const store = await getStore();
  const rec = await store.getBySlug(slug);

  if (!rec) {
    return new ImageResponse(
      (
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "#101418",
            color: "#8b949e",
            fontSize: 48,
          }}
        >
          Card not found
        </div>
      ),
      size
    );
  }

  await track(slug, "og", await headers());

  const p = rec.payload;
  const a = p.aggregate;
  const palette = eraPalette(p);
  const rank = eraRank(p);
  const standing = await standingFor(a.totalTokens);
  const title = standing.label ? `${rank.title} · ${standing.label}` : rank.title;
  // OG must land in one glance — cap at the 4 rarest badges.
  const milestones = eraMilestones(p).slice(0, 4);
  const castle = castleDataUri(p, standing.prestige);
  const host = appUrl().replace(/^https?:\/\//, "");
  const primaryEquivalent = scaleEquivalents(a.totalTokens)[0];

  const metrics = [
    a.totalCostUsd != null
      ? { value: fmtUsd(a.totalCostUsd), label: "compute" }
      : { value: fmtTokens(a.totalTokens), label: "tokens" },
    { value: String(a.totalActiveDays), label: "active days" },
    { value: String(a.longestStreakDays), label: "streak" },
    { value: String(a.distinctModels.length), label: "models" },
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
          padding: "52px 64px",
          position: "relative",
          fontFamily: "monospace",
          color: palette.ink,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={castle}
          alt=""
          width={444}
          height={312}
          style={{ position: "absolute", right: 64, top: 44 }}
        />

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 16,
            marginBottom: 28,
          }}
        >
          <div
            style={{
              display: "flex",
              fontSize: 22,
              letterSpacing: 4,
              color: palette.muted,
            }}
          >
            AI ERA CARD
            {p.display.handle ? ` · ${p.display.handle}` : ""}
          </div>
          <div
            style={{
              display: "flex",
              fontSize: 20,
              letterSpacing: 2,
              color: palette.bg,
              background: palette.accent,
              borderRadius: 999,
              padding: "8px 18px",
              fontWeight: 700,
            }}
          >
            {title}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            fontSize: 118,
            fontWeight: 700,
            color: palette.ink,
            lineHeight: 1,
            letterSpacing: -4,
          }}
        >
          {fmtTokens(a.totalTokens)}
        </div>
        <div
          style={{
            display: "flex",
            fontSize: 26,
            color: palette.muted,
            marginTop: 14,
          }}
        >
          tokens · since {fmtMonthYear(a.firstActivityDate)}
        </div>
        <div
          style={{
            display: "flex",
            fontSize: 24,
            color: palette.accent,
            marginTop: 8,
            marginBottom: 32,
          }}
        >
          {[primaryEquivalent?.text, milestones[0]?.label]
            .filter(Boolean)
            .join(" · ")}
        </div>

        <div style={{ display: "flex", gap: 16 }}>
          {metrics.map((m) => (
            <div
              key={m.label}
              style={{
                display: "flex",
                flexDirection: "column",
                background: palette.panel,
                borderRadius: 14,
                padding: "18px 24px",
                width: 230,
                border: `1px solid ${palette.accentSoft}`,
              }}
            >
              <div
                style={{
                  display: "flex",
                  fontSize: 36,
                  color: palette.ink,
                  fontWeight: 600,
                }}
              >
                {m.value}
              </div>
              <div
                style={{
                  display: "flex",
                  fontSize: 18,
                  color: palette.muted,
                  marginTop: 4,
                }}
              >
                {m.label}
              </div>
            </div>
          ))}
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            marginTop: "auto",
            fontSize: 22,
            color: palette.muted,
          }}
        >
          <div style={{ display: "flex" }}>
            Self-reported · not a game score
          </div>
          <div style={{ display: "flex", color: palette.accent }}>
            {host}
          </div>
        </div>
      </div>
    ),
    size
  );
}
