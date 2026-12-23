import {
  CASTLE_COLUMNS,
  CASTLE_ROWS,
  CASTLE_TONES,
  buildCastle,
  paletteIndex,
  type SnapshotPayload,
} from "@aieracard/schema";

// The castle as soft square tiles, the card's own visual language. One SVG
// string serves the page, the OG image, the story and the README badge.

const PITCH = 10;
export const CASTLE_WIDTH = CASTLE_COLUMNS * PITCH;
export const CASTLE_HEIGHT = CASTLE_ROWS * PITCH;

export function castleForPayload(
  p: SnapshotPayload,
  prestige: 0 | 1 | 2 = 0
): string {
  const tones = CASTLE_TONES[paletteIndex(p)];
  const tiles = buildCastle(p, { prestige })
    .flatMap((row, y) =>
      row.map((tone, x) =>
        tone
          ? `<rect x="${x * PITCH}" y="${y * PITCH}" width="8.6" height="8.6" rx="1.8" fill="${tones[tone]}"/>`
          : ""
      )
    )
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CASTLE_WIDTH} ${CASTLE_HEIGHT}" width="${CASTLE_WIDTH}" height="${CASTLE_HEIGHT}">${tiles}</svg>`;
}

export function castleDataUri(
  p: SnapshotPayload,
  prestige: 0 | 1 | 2 = 0
): string {
  // The SVG is ASCII-only, so btoa is safe in the browser and on the server.
  return `data:image/svg+xml;base64,${btoa(castleForPayload(p, prestige))}`;
}
