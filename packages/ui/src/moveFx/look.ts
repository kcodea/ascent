/** What a look is, and `look()`, which writes one down from a list of moves. A new batch's own file of looks imports from here. */
import { type Move, MOVES, type MoveName } from './moves';
import type { Colour } from './moveMesh';

export interface Step { move: MoveName; at: number; on: 'S' | 'T' | 'top'; gap: number; p: Record<string, number>; /** Its own colour, where it is not the look's. */ c?: Colour }
export interface Look {
  c: Colour;
  steps: readonly Step[];
  /** The thing it plays on: found under the point the caller gives. `rx`, `ry`: half its shape as a share of its box; `w`: its width in the sketch. */
  el?: { find: string; rx: number; ry: number; w: number; pose?: string; /** The picture or pictures of it that light up (`''`: the thing is one itself). */ light?: string; top?: { find: string; x: number; y: number } };
  /** Where its giver is found, for a look that travels (without it: the Refresh button). */
  from?: Look['el'];
  /** Each next target of one gift starts this many ms after the one before (`PlayDefOptions.index`). */
  stagger?: number;
  /** Without a thing: half its size in px, at the board's own size. */
  size: [number, number];
  /** How big it plays where there is no card under it (1 = a card's size): a spell let go over the table. */
  bare?: number;
  /** On a card, it plays on this part of it, wherever the card goes. `half`: half its size, and `w` its width, in the sketch. */
  part?: { find: string; half: number; w: number; light: string };
  /** Played in the colour of the tribe of the minion it plays on. */
  tribe?: true;
  /** It stands still at this time (on its own clock) for as long as its caller holds it (`until`). */
  rest?: number;
  /** All of it is drawn in front (it plays on a card, or on something the table's canvas lies under). */
  front?: true;
  /** It plays on the giver, not on what it is aimed at. */
  self?: true;
  /** It plays until it is told to end, for as long as a state holds. Every move in it `loops`. */
  lasts?: true;
  /** Half the size of the giver in px, where that is a bare place too. */
  fromSize?: [number, number];
  /** It plays on a full screen that covers the board (the canvas above it all). The pictures `face` finds in the thing are drawn again
   *  between its two layers, so its light can still open BEHIND them. `true`: over a dialog, all of it in front. */
  above?: true | { face?: string };
  /** It plays to its end where a card was, once that card has left. */
  stays?: true;
  /** It moves with its card on the board, but a card that is picked up leaves it behind: it plays on in the slot. */
  put?: true;
  /** The light on a card is the card's own picture glowing from within, not flat light over it. */
  ember?: true;
  /** How fast its clock runs (a step's times are the sketch's own ms). */
  pace: number;
  /** How long it lasts in all on that clock, for one target. */
  ms: number;
}
type Raw = [move: MoveName, at: number, set?: Record<string, number>, on?: 'S' | 'top' | undefined, c?: Colour];
/** `tune`: what Mike set on the page's own dials. `pace` is a speed; `size` and `strength` are shares. */
interface Tune { pace?: number; size?: number; strength?: number }
const FAR_IN_PX: readonly MoveName[] = ['motes', 'fly'];
const NO_WIDTH: readonly MoveName[] = ['ring', 'close'];

export function look(c: Colour, size: [number, number], raw: Raw[], more: Pick<Look, 'el' | 'from' | 'front' | 'self' | 'lasts' | 'fromSize' | 'above' | 'stays' | 'bare' | 'put' | 'ember'> = {}, tune: Tune = {}): Look {
  const { pace = 1, size: wide = 1, strength = 1 } = tune;
  let ms = 0;
  const steps = raw.map(([move, at, set = {}, on = undefined, own = undefined]): Step => {
    const m: Move = MOVES[move], p: Record<string, number> = { ...m.d, ms: m.ms, ...set };
    if (p.al !== undefined) p.al *= strength;
    if (wide !== 1) {
      if (p.far !== undefined) p.far = FAR_IN_PX.includes(move) ? p.far * wide : 1 + (p.far - 1) * wide;
      if (p.w !== undefined && !NO_WIDTH.includes(move)) p.w *= Math.sqrt(wide);
      if (p.s !== undefined) p.s *= Math.sqrt(wide);
    }
    const gap = p.gap ?? 0;
    delete p.gap;
    ms = Math.max(ms, at + p.ms!);
    return { move, at, on: on ?? 'T', gap, p, ...(own ? { c: own } : {}) };
  });
  return { c, size, steps, pace, ms, ...more };
}
