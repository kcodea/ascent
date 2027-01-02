/** What one tribe's look is made of, and the few moves they share (R-TRIBE-BUFF-01). One file per look: `looks/`. */
import { bump, lerp, type Node, type Row, sst } from './tribeKit';
import type { CardLight, Pen } from './tribeMesh';
import { TRIBE_SETS } from './tribeTiming';

export const SET = Object.fromEntries(TRIBE_SETS.map((k, i) => [k, i])) as Record<(typeof TRIBE_SETS)[number], number>;
export interface TribeArt {
  /** The colour set of the giver and (all but Paragon) of every ally. */
  set: number;
  draw: (e: Pen, t: number, X: Row) => void;
  /** The colour set of an ally on this side of the giver (-1 left, 1 right), when the two sides differ. */
  side?: (d: number) => number;
  /** The giver's face turns to glass and shows who stands beside it (`coreGlass.ts`): both of them, or the one the gain came from. */
  glass?: 'shard' | 'copy';
  /** Every ally arrives inside a closed crystal that opens as it is reached (`coreShell.ts`). */
  shell?: true;
  /** Light that goes OVER the cards. It lies on the numbers too, so it is cut out round every Attack and Health of the row. */
  over?: (e: Pen, t: number, X: Row) => void;
  /** How it lands on a card, `b` ms after: also drawn on a giver that raised itself too, in a look that otherwise shows nothing on it. */
  land?: (e: Pen, b: number, c: Node, lite: boolean) => void;
  /** Its light passes through the card like a ripple in water, and the card's own picture bends with it. */
  bends?: true;
  /** An ally's light at `b` ms after it is reached; the giver's at `t`. */
  ally: (l: CardLight, b: number) => void;
  giver?: (l: CardLight, t: number) => void;
  /** How an ally moves, `from`..`to` ms around being reached (scale, px up the table, and a lean away from the giver), and the giver
   *  from 0. */
  pose: { from: number; to: number; at: (b: number) => { s: number; y: number; lean?: number } };
  src: { to: number; at: (t: number) => number };
}
/** White hot for a moment, then it cools through the effect's colour. */
export const hot = (l: CardLight, b: number, a: number): void => {
  if (b < 0) return;
  l.flash = Math.max(l.flash, a * 0.95 * (b < 50 ? 1 : Math.exp(-(b - 50) * 0.017)));
  l.tint = lerp(4, 1.3, sst(35, 120, b));
};
export const punch = (b: number, a: number): number => (b < 0 ? 1 : 1 - a * Math.exp(-b * 0.0115) * Math.cos(b * 0.021));
export const swellOnce = (t: number): number => 1 + 0.045 * bump(t, 0, 260);
