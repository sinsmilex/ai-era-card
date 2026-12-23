import { eraRankBand } from "./ranks";
import type { SnapshotPayload } from "./index";

// The owner's city (the code still calls it a castle): minimal pixel geometry,
// one tone number per square, drawn the same on the web and in the terminal.
// Each age of the level ladder builds with its own structural profile, from a
// hut to a tethered space elevator. Everything stands on something,
// and one light falls from the left. The castleSeed sets the proportions; the
// numbers on the card set how many towers stand. It is fully deterministic.

export const CASTLE_COLUMNS = 37;
export const CASTLE_ROWS = 26;
const W = CASTLE_COLUMNS;
const H = CASTLE_ROWS;
const GROUND = 23; // the ground line, which also shows the level

// Tones: 0 empty, 1 shadow, 2 dim, 3 deep, 4 mid, 5 accent, 6 light, 7 ink.
// One hue per card. Palette order matches the web card palettes.
export const CASTLE_TONES: readonly (readonly string[])[] = [
  ["", "#1a2226", "#243036", "#0f766e", "#1D9E75", "#3dcaa4", "#8fe3c9", "#e8f0f2"],
  ["", "#221a14", "#2e241c", "#9a5520", "#c4783a", "#e8a35c", "#f0c080", "#f3ebe3"],
  ["", "#1a1e2a", "#252a3a", "#534AB7", "#7F77DD", "#7c8cff", "#a5b0ff", "#e8eaf2"],
  ["", "#221c22", "#2e2630", "#8a3d68", "#b85a8a", "#d478a8", "#e8a0c4", "#f0e8f2"],
];

// Cards without a castleSeed (older CLIs) still need a stable city, so seed
// from facts that survive a re-run rather than from totals.
function seedOf(p: SnapshotPayload): number {
  if (p.castleSeed != null) return p.castleSeed;
  const key = `${p.aggregate.firstActivityDate}|${p.display.handle ?? ""}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) hash = Math.imul(hash ^ key.charCodeAt(i), 0x01000193);
  return hash >>> 0;
}

/** Which card palette an owner gets; fixed for them by their seed. */
export function paletteIndex(p: SnapshotPayload): number {
  return seedOf(p) % CASTLE_TONES.length;
}

// Each feature draws from its own stream, so one never reshuffles another.
// The seed has up to 48 bits and all of them reach every stream.
function stream(seed: number, salt: number) {
  let a = (seed % 0x1_0000_0000) >>> 0;
  let b = (Math.floor(seed / 0x1_0000_0000) ^ Math.imul(salt, 0x9e3779b1)) >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    b = (b + 0x9e3779b9) >>> 0;
    let t = Math.imul(a ^ (a >>> 15) ^ b, a | 1);
    t = Math.imul(t ^ (t >>> 16), (b ^ (b >>> 13)) | 1);
    return ((t ^ (t >>> 15)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (from: number, to: number) => from + Math.floor(next() * (to - from + 1)),
    pick: <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)],
    chance: (p: number) => next() < p,
  };
}

// Half-width of a mass as a function of relative height t (0 at the base).
type Profile = (t: number, half: number, k: number) => number;

const PHI = (Math.sqrt(5) - 1) / 2; // 0.618...

const PROFILES = {
  box: (_t, w) => w, // load-bearing walls
  ziggurat: (t, w) => w - Math.floor(t * 3), // stacked masonry
  setback: (t, w) => w - (t > PHI ? 1 : 0) - (t > PHI + (1 - PHI) * PHI ? 1 : 0), // golden steps
  truss: (t, w) => w * (1 - 0.6 * t), // steel, straight taper
  exponential: (t, w, k) => w * Math.exp(-k * t), // equal stress at every height
  parabola: (t, w) => w * Math.sqrt(1 - 0.85 * t), // cantilever profile
  hyperboloid: (t, w) => w * Math.sqrt(0.2 + 2.2 * (t - 0.62) ** 2), // waisted shell
} satisfies Record<string, Profile>;
type ProfileName = keyof typeof PROFILES;

// What each of the ten ages knows how to build.
const AGES: readonly (readonly ProfileName[])[] = [
  ["box"],
  ["box"],
  ["box", "ziggurat"],
  ["box", "setback"],
  ["truss", "setback", "box"],
  ["setback", "truss", "parabola"],
  ["exponential", "setback", "parabola"],
  ["parabola", "hyperboloid", "exponential"],
  ["hyperboloid", "exponential", "parabola"],
  ["exponential", "hyperboloid", "parabola"],
];

export function buildCastle(
  payload: SnapshotPayload,
  { level, prestige = 0 }: { level?: number; prestige?: 0 | 1 | 2 } = {}
): number[][] {
  const a = payload.aggregate;
  const L = level ?? eraRankBand(a.totalTokens).level;
  const tier = Math.floor((L - 1) / 10);
  const seed = seedOf(payload);

  const g = Array.from({ length: H }, () => Array<number>(W).fill(0));
  const px = (x: number, y: number, tone: number) => {
    if (x >= 0 && x < W && y >= 0 && y < H) g[y][x] = tone;
  };

  // What the numbers say about this owner.
  const cc = payload.sources.claudeCode;
  const cx = payload.sources.codex;
  const projects = cc?.projectCount ?? 0;
  const sessions = (cc?.sessionCount ?? 0) + (cx?.sessionCount ?? 0);
  const reasoning = cx?.reasoningTokens ?? 0;
  const tools = (["claudeCode", "codex", "cursor", "openrouter"] as const)
    .map((key) => ({ key, tokens: payload.sources[key]?.totalTokens ?? 0 }))
    .filter((t) => t.tokens > 0);
  const total = tools.reduce((sum, t) => sum + t.tokens, 0);

  // ---- composition: one tallest tower, the rest fall off by a fixed ratio ----
  const plan = stream(seed, 1);
  // The main tower stands in the middle or on a golden section.
  const axis = plan.pick([18, Math.round(W * PHI), Math.round(W * (1 - PHI))]);
  const ratio = 0.7 + plan.next() * 0.18;
  const decay = 0.9 + plan.next() * 0.9;
  // More active days, denser floor plates.
  const floorLine = Math.max(3, 6 - Math.floor(a.totalActiveDays / 90)) + plan.int(0, 1);
  // A heavier compute bill gives a broader main tower.
  const mainHalf = plan.int(2, 3) + ((a.totalCostUsd ?? 0) >= 5_000 ? 1 : 0);
  // Buildings: more with every level and every dozen models, plus luck.
  const count = Math.min(9, 1 + Math.floor(L / 22) + plan.int(0, 3) + Math.floor(a.distinctModels.length / 12));

  interface Tower {
    x: number; half: number; rank: number; side: number; age: number; choice: number;
    jitter: number; tool: string;
  }
  // Each tower stands for one tool, in proportion to how much it was used.
  const toolOf = () => {
    let cut = plan.next() * total;
    return tools.find((t) => (cut -= t.tokens) <= 0)?.key ?? "claudeCode";
  };
  const towers: Tower[] = [
    { x: axis, half: mainHalf, rank: 0, side: 0, age: 0, choice: plan.int(0, 2), jitter: 1, tool: toolOf() },
  ];
  const edge = [axis - mainHalf - 1, axis + mainHalf + 1]; // next free column each side
  let turn = plan.int(0, 1);
  for (let i = 1; towers.length < count && i < 24; i++) {
    const side = turn++ % 2;
    const direction = side ? 1 : -1;
    const room = side ? W - edge[side] : edge[side] + 1;
    if (room < 3) continue;
    const half = Math.min(plan.pick([1, 1, 1, 2, 2, 3]), Math.floor((room - 1) / 2));
    const x = edge[side] + direction * half;
    towers.push({
      x, half, rank: towers.length, side, age: plan.int(0, 1), choice: plan.int(0, 2),
      jitter: 0.8 + plan.next() * 0.4, tool: toolOf(),
    });
    edge[side] = x + direction * (half + 2);
  }

  // Height follows the level on a concave curve; neighbours follow the ratio.
  const summit = 3 + 17 * Math.pow((L - 1) / 99, 0.65);

  // A dim back row: one block for every few hundred sessions.
  const back = stream(seed, 2);
  for (let i = 0; i < Math.min(5, Math.floor(sessions / 300)); i++) {
    const x = back.int(1, W - 2), share = 0.3 + back.next() * 0.45;
    if (tier < 2) continue;
    const h = Math.round(summit * share);
    for (let f = 0; f < h; f++) for (let dx = -1; dx <= 1; dx++) px(x + dx, GROUND - 1 - f, 2);
  }

  // Besides the main building, each plot has a purpose. Narrow plots hold houses
  // and towers; wide ones can hold a school, a temple, an observatory or a works.
  type Kind = "house" | "tower" | "school" | "temple" | "dome" | "works";
  const kindOf = (tower: Tower, age: number): Kind | null => {
    if (!tower.rank) return age <= 2 ? "house" : null;
    const pick = stream(seed, 30 + tower.rank);
    const wide = tower.half >= 2;
    if (age === 0) return wide ? "house" : pick.pick(["house", "tower"] as const);
    if (age <= 2) return wide ? pick.pick(["house", "school", "temple", "dome", "works"] as const) : pick.pick(["house", "tower"] as const);
    // Later ages build high, with a public building here and there (null).
    return wide && pick.chance(0.4) ? pick.pick(["school", "temple", "dome"] as const) : null;
  };

  // Low buildings with a shape of their own. Returns the first free row above.
  const building = (kind: Kind, x: number, half: number, walls: number, age: number) => {
    const row = (y: number, w: number, tone: number) => {
      for (let dx = -w; dx <= w; dx++) px(x + dx, y, tone);
    };
    const block = (height: number) => {
      for (let f = 0; f < height; f++) for (let dx = -half; dx <= half; dx++) px(x + dx, GROUND - 1 - f, dx === half ? 2 : 3);
    };
    const door = (height: number) => {
      for (let f = 0; f < height; f++) px(x, GROUND - 1 - f, 1);
    };
    // Lit from the left, narrowing row by row.
    const roof = (y: number, from: number) => {
      for (let w = from; w >= 0; w--) {
        y -= 1;
        for (let dx = -w; dx <= w; dx++) px(x + dx, y, dx <= 0 ? 6 : 5);
      }
      return y;
    };

    if (kind === "tower") {
      const high = walls + 4;
      block(high);
      for (let f = 3; f < high - 1; f += 2) px(x, GROUND - 1 - f, 7);
      door(2);
      row(GROUND - high - 1, half, 4);
      const tip = roof(GROUND - high - 1, half);
      px(x, tip - 1, 4);
      return tip - 1;
    }
    if (kind === "school") {
      block(5);
      for (const f of [1, 3]) for (let dx = -half; dx <= half; dx += 2) px(x + dx, GROUND - 1 - f, 7);
      door(2);
      row(GROUND - 6, half, 6);
      // Clock turret.
      row(GROUND - 7, 1, 4);
      row(GROUND - 8, 1, 4);
      px(x, GROUND - 8, 7);
      return roof(GROUND - 8, 1);
    }
    if (kind === "temple") {
      row(GROUND - 1, half, 4); // plinth
      for (let f = 1; f < 5; f++) for (let dx = -half; dx <= half; dx++) px(x + dx, GROUND - 1 - f, (dx + half) % 2 ? 1 : 5);
      row(GROUND - 6, half, 6);
      return roof(GROUND - 6, half - 1);
    }
    if (kind === "dome") {
      block(3);
      door(2);
      row(GROUND - 4, half, 4);
      let y = GROUND - 5;
      // A semicircle: the half-width follows the circle's equation.
      for (let i = 0; i <= half; i++, y--) {
        const w = Math.round(Math.sqrt((half + 0.5) ** 2 - i ** 2) - 0.5);
        for (let dx = -w; dx <= w; dx++) px(x + dx, y, dx <= 0 ? 6 : 5);
      }
      px(x, y, 7);
      return y;
    }
    if (kind === "works") {
      block(4);
      for (let dx = -half; dx <= half; dx += 2) {
        px(x + dx, GROUND - 5, 6); // saw-tooth roof
        px(x + dx, GROUND - 2, 7);
      }
      for (let y = GROUND - 9; y < GROUND - 4; y++) px(x + half, y, 4);
      px(x + half, GROUND - 10, 6);
      return GROUND - 10;
    }
    // A house: walls, a 45 degree gable, a door and windows.
    block(walls);
    const top = roof(GROUND - walls, half);
    if (age === 2) { px(x + half, top + half - 1, 4); px(x + half, top + half, 4); }
    door(2);
    if (half >= 2)
      for (let f = 1; f < walls; f += 2) for (const dx of [-(half - 1), half - 1]) px(x + dx, GROUND - 1 - f, 7);
    return top;
  };

  const drawn = towers.map((tower) => {
    // Some neighbours are a generation older than the newest tower.
    const age = Math.max(0, tier - (tower.rank ? tower.age : 0));
    const name = AGES[age][tower.choice % AGES[age].length];
    const step = Math.ceil(tower.rank / 2);
    const tallest = tower.rank ? Math.max(1, Math.floor(summit * (tier === 0 ? 0.6 : 1)) - 1) : H;
    const h = Math.min(tallest, Math.max(tower.rank ? 1 : 2, Math.round(summit * Math.pow(ratio, step) * tower.jitter * (tier === 0 ? 0.6 : 1))));
    const profile: Profile = PROFILES[name];
    const halfAt = (floor: number) =>
      Math.max(0, Math.min(tower.half, Math.round(profile(h > 1 ? floor / h : 0, tower.half, decay))));

    const kind = kindOf(tower, age);
    if (kind) {
      const main = tower.rank === 0;
      const half = kind === "house" ? Math.min(tower.half, main ? 3 : 2) : tower.half;
      // Camp huts are low, timber adds storeys, brick grows with the level.
      const walls =
        age === 0 ? (main ? 3 : 2) :
        age === 1 ? (main ? 4 + Math.floor((L % 10) / 5) : 2 + (tower.rank % 2)) :
        main ? Math.max(5, Math.min(h, 8)) : Math.max(3, Math.min(h, 6));
      const top = building(kind, tower.x, half, walls, age);
      return { ...tower, h: GROUND - top, top, age, low: true };
    }

    for (let floor = 0; floor < h; floor++) {
      const half = halfAt(floor);
      const y = GROUND - 1 - floor;
      for (let dx = -half; dx <= half; dx++) {
        // One light from the left: lit face, front, shaded face.
        let tone = dx < 0 ? 5 : dx === 0 ? 4 : 3;
        if (age >= 3 && floor % floorLine === floorLine - 1) tone -= 1; // floor plates
        if (age === 4 && (Math.abs(dx) + floor) % 3 === 0) tone = 3; // truss diagonals
        if (age >= 7 && name === "hyperboloid" && (dx + floor + 40) % 4 === 0) tone = 6; // diagrid
        px(tower.x + dx, y, tone);
      }
    }

    // Termination. Timber and stone carry a 45 degree roof; later towers end in
    // a flat slab, or a needle for the main one.
    let top = GROUND - h;
    if (age >= 3) {
      // The roofline says which tool the tower stands for.
      const half = halfAt(h - 1);
      const slab = (w: number, tone: number) => {
        for (let dx = -w; dx <= w; dx++) px(tower.x + dx, top, tone);
      };
      slab(half, 6);
      if (tower.tool === "claudeCode" && half > 0) { top -= 1; slab(half - 1, 5); }
      if (tower.tool === "cursor") { px(tower.x, --top, 5); px(tower.x, --top, 6); }
      if (tower.tool === "openrouter" && half > 0) { top -= 1; slab(Math.max(0, half - 1), 6); top -= 1; slab(Math.max(0, half - 2), 6); }
    }
    if (tower.rank === 0 && age >= 5) {
      const needle = Math.min(4, 1 + Math.floor(a.longestStreakDays / 30));
      for (let i = 0; i < needle && top > 0; i++) px(tower.x, --top, 4);
    }
    return { ...tower, h, top, age, low: false };
  });

  const [main, ...rest] = drawn;
  // Podiums: a low wing on a tower for every few projects, only into free air.
  if (tier >= 3) for (const t of drawn.filter((d) => !d.low).slice(0, Math.floor(projects / 7))) {
    const tall = Math.min(t.h - 1, 2 + (t.rank % 2));
    for (const dir of t.rank % 2 ? [-1] : [-1, 1]) for (let f = 0; f < tall; f++) {
      const x = t.x + dir * (t.half + 1), y = GROUND - 1 - f;
      const gap = x + dir; // never close the street between two towers
      if (x >= 0 && x < W && (g[y][x] === 0 || g[y][x] === 2) && (gap < 0 || gap >= W || g[y][gap] <= 2)) px(x, y, 3);
    }
  }
  // Suspension: a cable hangs from the main tower to the nearest on each side.
  if (tier >= 7) {
    // More reasoning, more cables.
    for (const near of rest.slice(0, 2 + Math.floor(reasoning / 1e8))) {
      const side = near.side;
      const x0 = near.x, y0 = GROUND - near.h, x1 = main.x, y1 = GROUND - Math.round(main.h * 0.82);
      const span = Math.abs(x1 - x0);
      for (let i = 0; i <= span; i++) {
        const u = i / span;
        const x = x0 + (side ? -i : i);
        const y = Math.round(y0 + (y1 - y0) * u + 3 * 4 * u * (1 - u)); // parabolic sag
        if (y < GROUND && !g[y]?.[x]) px(x, y, 2);
      }
    }
  }
  // The last two ages: a tether to orbit, held taut by a counterweight.
  if (tier >= 8) {
    for (let y = main.top - 1; y >= 1; y--) px(main.x, y, tier === 9 ? 6 : 2);
    for (let dx = -(tier - 7); dx <= tier - 7; dx++) px(main.x + dx, 0, 7);
  }

  // The top tenth light every roofline; the top hundredth the ground as well.
  if (prestige >= 1) for (const t of drawn) px(t.x, t.top, 7);

  // ---- ground: one square per level, brighter each time the line wraps ----
  for (let x = 0; x < W; x++)
    px(x, GROUND, x <= (L - 1) % W ? (prestige === 2 ? 7 : [3, 5, 6][Math.floor((L - 1) / W)]) : 1);

  // ---- the city's serial: its owner's own strip of bits ----
  const serial = stream(seed, 8);
  for (let x = 0; x < W; x++) px(x, H - 1, serial.chance(0.5) ? 1 : 0);

  return g;
}
