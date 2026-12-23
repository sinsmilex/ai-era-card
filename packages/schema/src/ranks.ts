// The single canonical level ladder: 100 city levels in 10 eras. Web (card,
// castle art), CLI (text card, baseline delta) and the share caption all read
// this file — do not copy it into an app, or the caption a user pastes stops
// matching the card it links to.

export const MAX_LEVEL = 100;

export const ERAS = [
  "Camp", "Timber Town", "Brick City", "Concrete", "Steelworks",
  "Glass Towers", "Neon City", "Arcology", "Orbital", "Singularity",
] as const;

// What each level adds to the city. Index 0 is level 1.
export const LEVEL_NAMES: readonly string[] = [
  "Plot of land", "Campfire", "First tent", "Water barrel", "Tent row",
  "Supply stack", "Lantern", "Trail", "Signal flag", "Base camp",
  "Log cabin", "Timber house", "Plank walk", "Gable roof", "Workshop",
  "Sawmill", "Second floor", "Barn", "Street torch", "Town hall",
  "Brick kiln", "Brick house", "Chimney", "Paved street", "Foundry",
  "Tram stop", "Clock house", "Tenement", "Gas lamps", "Brick quarter",
  "Concrete pour", "Flat roof", "Water tank", "Office block", "Motor road",
  "Power lines", "Housing slab", "Rooftop units", "Overpass", "City grid",
  "Steel frame", "Tower crane", "Cross bracing", "Antenna mast", "Curtain wall",
  "Rail yard", "High-rise", "Sky lobby", "Spire", "Downtown",
  "Glass panel", "Setback tower", "Mirror facade", "Helipad", "Sky garden",
  "Atrium", "Needle tower", "Night windows", "Twin towers", "Glass district",
  "Neon tube", "Blade sign", "Hologram", "Drone lane", "Light rail",
  "Data tower", "Billboard", "Laser beacon", "Night market", "Neon core",
  "Terrace farm", "Sky bridge", "Monorail", "Fusion cell", "Vertical forest",
  "Green collar", "Mag-lev", "Weather dome", "Mega block", "Arcology core",
  "Launch pad", "Space tether", "Sky platform", "Solar sail", "Ion dock",
  "Orbital ring", "Shuttle bay", "Satellite swarm", "Star port", "Orbital city",
  "Anti-gravity deck", "Floating floors", "Energy core", "Light bridge", "Halo ring",
  "Quantum relay", "Matter forge", "Sky shards", "Infinite spire", "Singularity",
];

// Thresholds are percentiles of real usage: entry L-1 is the all-time token
// total at the (L-1)th percentile, so level L means "more than about L-1% of
// people" and level 100 is the top 1%. Source: all 2,727 users of the public
// Tokscale leaderboard (tokscale.ai/api/leaderboard), read 2026-12-23. They are
// self-reported heavy users, not the whole world. The table is frozen so that a
// city never shrinks on its own; recalibrating it is a deliberate release.
const THRESHOLDS: readonly number[] = [
  0, 34_000_000, 86_000_000, 157_000_000, 212_000_000, 284_000_000, 388_000_000, 546_000_000, 663_000_000, 770_000_000,
  879_000_000, 1_010_000_000, 1_150_000_000, 1_270_000_000, 1_400_000_000, 1_490_000_000, 1_590_000_000, 1_790_000_000, 1_980_000_000, 2_080_000_000,
  2_240_000_000, 2_460_000_000, 2_620_000_000, 2_760_000_000, 2_990_000_000, 3_160_000_000, 3_330_000_000, 3_550_000_000, 3_820_000_000, 4_030_000_000,
  4_190_000_000, 4_510_000_000, 4_820_000_000, 5_210_000_000, 5_620_000_000, 5_950_000_000, 6_280_000_000, 6_560_000_000, 6_970_000_000, 7_480_000_000,
  7_850_000_000, 8_300_000_000, 8_810_000_000, 9_250_000_000, 9_770_000_000, 10_200_000_000, 10_800_000_000, 11_400_000_000, 12_100_000_000, 12_800_000_000,
  13_500_000_000, 14_400_000_000, 15_600_000_000, 16_400_000_000, 17_500_000_000, 18_300_000_000, 19_000_000_000, 19_800_000_000, 21_200_000_000, 22_800_000_000,
  24_300_000_000, 25_100_000_000, 26_500_000_000, 27_900_000_000, 29_700_000_000, 31_300_000_000, 33_000_000_000, 34_000_000_000, 35_500_000_000, 37_200_000_000,
  38_600_000_000, 40_700_000_000, 43_200_000_000, 46_000_000_000, 49_200_000_000, 52_200_000_000, 54_700_000_000, 58_800_000_000, 61_300_000_000, 66_200_000_000,
  70_200_000_000, 75_200_000_000, 82_900_000_000, 87_200_000_000, 94_700_000_000, 104_000_000_000, 112_000_000_000, 120_000_000_000, 130_000_000_000, 141_000_000_000,
  161_000_000_000, 187_000_000_000, 205_000_000_000, 224_000_000_000, 260_000_000_000, 327_000_000_000, 374_000_000_000, 452_000_000_000, 654_000_000_000, 995_000_000_000,
];

export function levelThreshold(level: number): number {
  return THRESHOLDS[Math.min(MAX_LEVEL, Math.max(1, level)) - 1];
}

export function eraName(level: number): string {
  return ERAS[Math.floor((level - 1) / 10)];
}

export interface EraRankBand {
  level: number;
  /** Era name, e.g. "Arcology". */
  name: string;
  minTokens: number;
}

export function eraRankBand(totalTokens: number): EraRankBand {
  let level = 1;
  while (level < MAX_LEVEL && totalTokens >= levelThreshold(level + 1)) level++;
  return { level, name: eraName(level), minTokens: levelThreshold(level) };
}

/** The one title format every surface renders, e.g. "LVL 78 · ARCOLOGY". */
export function eraRankTitle(totalTokens: number): string {
  const band = eraRankBand(totalTokens);
  return `LVL ${band.level} · ${band.name.toUpperCase()}`;
}
