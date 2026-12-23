import {
  CASTLE_TONES,
  buildCastle,
  paletteIndex,
  type SnapshotPayload,
} from "@aieracard/schema";

// The terminal view of the castle: every square is two characters wide, in the
// same tones the web card uses.

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const SHADES = ["  ", "░░", "░░", "▒▒", "▓▓", "▓▓", "▇▇", "██"];

/** Text lines for the terminal. Without colour, shading stands in for it. */
export function renderCastle(payload: SnapshotPayload, color: boolean, level?: number): string[] {
  const tones = CASTLE_TONES[paletteIndex(payload)];
  const lines = buildCastle(payload, { level }).map((row) =>
    row
      .map((tone) => {
        if (!tone) return "  ";
        return color ? `\x1b[38;2;${rgb(tones[tone]).join(";")}m▇▇\x1b[0m` : SHADES[tone];
      })
      .join("")
  );
  // Drop the empty sky above small castles.
  while (lines.length && lines[0].trim() === "") lines.shift();
  return lines;
}
