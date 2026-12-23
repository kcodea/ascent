/**
 * WHAT IS DRAWN WITH A CARD GOES WITH IT (R-FX-CARD-FOLLOW-01). A picture is written as if every card stood in its slot; `Off` is how far
 * a card has really moved from there (`cardFollow.ts`), and these carry a point along with it. Pure. With every card in its slot nothing
 * is changed at all.
 */
/** How far a card is from its slot, how big it is drawn (1 = its own size) and how far it leans. In the picture's own units. */
export interface Off { dx: number; dy: number; s: number; tilt: number }
/** A card's slot, and where the card is from it. */
export interface Home { x: number; y: number; off?: Off }

export const atHome = (): Off => ({ dx: 0, dy: 0, s: 1, tilt: 0 });
export const moved = (o: Off | undefined): o is Off => !!o && (Math.abs(o.dx) > 0.01 || Math.abs(o.dy) > 0.01 || Math.abs(o.s - 1) > 0.0005 || Math.abs(o.tilt) > 0.0005);
/** Fill `o` from where a card is now (screen px), for a picture drawn at `scale` with the card's slot at `c`. */
export function offFrom(o: Off, now: { x: number; y: number; s: number; tilt: number }, c: { x: number; y: number }, scale: number): Off {
  o.dx = now.x / scale - c.x; o.dy = now.y / scale - c.y; o.s = now.s; o.tilt = now.tilt;
  return o;
}

/** The last point carried. */
export const HERE = { x: 0, y: 0 };
/** A point on or around the card at `c`. */
export function carry(c: Home, x: number, y: number): { x: number; y: number } {
  const o = c.off;
  HERE.x = x; HERE.y = y;
  if (!moved(o)) return HERE;
  const u = x - c.x, v = y - c.y, C = o.s * Math.cos(o.tilt), S = o.s * Math.sin(o.tilt);
  HERE.x = c.x + o.dx + C * u - S * v; HERE.y = c.y + o.dy + S * u + C * v;
  return HERE;
}
/** A point on its way from the card at `a` (`w` 0) to the card at `b` (`w` 1): each end stays on its own card. */
export function span(a: Home, b: Home, w: number, x: number, y: number): { x: number; y: number } {
  const p = carry(a, x, y), ax = p.x, ay = p.y;
  carry(b, x, y);
  HERE.x = ax + (HERE.x - ax) * w; HERE.y = ay + (HERE.y - ay) * w;
  return HERE;
}
/** A point of something that runs along the row past these cards (left to right): over a card it moves as one with it, and between two
 *  it reaches from the one to the other. */
export function along(row: readonly Home[], x: number, y: number): { x: number; y: number } {
  let i = 0;
  while (i < row.length && row[i]!.x <= x) i++;
  const a = row[i - 1] ?? row[i]!, b = row[i] ?? a, gap = b.x - a.x, flat = Math.min(70, gap * 0.3);
  const p = gap > 0 ? Math.min(1, Math.max(0, (x - a.x - flat) / (gap - 2 * flat))) : 0, u = p * p * (3 - 2 * p);
  HERE.x = x + (a.off?.dx ?? 0) * (1 - u) + (b.off?.dx ?? 0) * u; HERE.y = y + (a.off?.dy ?? 0) * (1 - u) + (b.off?.dy ?? 0) * u;
  return HERE;
}
