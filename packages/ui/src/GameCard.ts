/** How a finished game's placement reads on the list rows and the game card: its words and its colour band. */

export type GameBand = 'won' | 'top4' | 'lost' | 'none';

/** The placement as the card prints it: "1st", "2nd" ... or "-" with no placement. */
export function placeText(place: number | null): string {
  if (place === null || !(place > 0)) return '-';
  const v = place % 100;
  const suf = v >= 11 && v <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[place % 10] ?? 'th';
  return `${place}${suf}`;
}

/** Band of a placement: 1st `won`, 2nd-4th `top4`, 5th-8th `lost`, none `none` (the same split as `outcomeOf`). */
export function bandOf(place: number | null): GameBand {
  if (place === null || !(place > 0)) return 'none';
  return place === 1 ? 'won' : place <= 4 ? 'top4' : 'lost';
}
