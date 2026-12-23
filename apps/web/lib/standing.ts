import { getStore } from "./db";

// Where a card sits among everyone who has made one. The building itself grows
// from the owner's own tokens; this only adds the elite finish on top, so a
// castle never loses a piece because somebody else spent more.
//
// Below MIN_OWNERS a percentage would be noise ("top 1%" of nine people), so
// nobody gets a status.
export const MIN_OWNERS = 100;

export interface Standing {
  prestige: 0 | 1 | 2;
  label: string | null;
}

export const NO_STANDING: Standing = { prestige: 0, label: null };

/** owners: distinct people; above: how many of them spent more tokens. */
export function standingFrom(owners: number, above: number): Standing {
  if (owners < MIN_OWNERS) return NO_STANDING;
  const rank = above + 1;
  if (rank <= owners * 0.01) return { prestige: 2, label: "TOP 1%" };
  if (rank <= owners * 0.1) return { prestige: 1, label: "TOP 10%" };
  return NO_STANDING;
}

export async function standingFor(totalTokens: number): Promise<Standing> {
  try {
    const store = await getStore();
    const { owners, above } = await store.getStanding(totalTokens);
    return standingFrom(owners, above);
  } catch (error) {
    // A card must render even when the ranking query cannot.
    console.error("Standing lookup failed", error);
    return NO_STANDING;
  }
}
