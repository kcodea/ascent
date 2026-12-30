import { clamp } from './math';

/**
 * THE TIMING (settled by the owner and Mike on the concept page, 2026-12-28). The scene is written on its own fixed clock; each
 * stretch of that clock is played over the real time below. Change a `ms` here and that part alone gets slower or faster (the
 * sounds are one clip a phase, made at these times: `audio/fx/runeforge-break-*.mp3`).
 */
export type Phase = 'open' | 'pick' | 'hide' | 'show' | 'reroll';
interface Stretch { from: number; to: number; ms: number }
const TIMING: Record<Phase, readonly Stretch[]> = {
  open: [
    { from: 0, to: 690, ms: 1030 }, // the cracks build up
    { from: 690, to: 1080, ms: 460 }, // the board falls away
    { from: 1080, to: 1970, ms: 1250 }, // the runes come up hot and cool
  ],
  pick: [
    { from: 0, to: 760, ms: 1060 }, // your rune turns to light, flies and locks in
    { from: 760, to: 1700, ms: 1690 }, // the board rebuilds
    { from: 1700, to: 2480, ms: 1180 }, // it settles and the minions return
  ],
  hide: [{ from: 0, to: 820, ms: 480 }], // the board closes for a peek (owner 2026-12-30: 1350 was "way too slow")
  show: [{ from: 0, to: 820, ms: 560 }], // and opens again (was 1590)
  reroll: [{ from: 0, to: 720, ms: 1010 }],
};
/** Real ms to scene ms. Past the last stretch the clock runs 1:1. */
export function warp(ph: Phase, t: number): number {
  if (t <= 0) return t;
  let at = 0;
  for (const s of TIMING[ph]) { if (t < at + s.ms) return s.from + ((s.to - s.from) * (t - at)) / s.ms; at += s.ms; }
  const z = TIMING[ph][TIMING[ph].length - 1]!;
  return z.to + t - at;
}
/** Scene ms to real ms (the inverse of `warp`). */
export function realOf(ph: Phase, t: number): number {
  if (t <= 0) return t;
  let at = 0;
  for (const s of TIMING[ph]) { if (t < s.to) return at + (s.ms * (t - s.from)) / (s.to - s.from); at += s.ms; }
  const z = TIMING[ph][TIMING[ph].length - 1]!;
  return at + t - z.to;
}
/** How long the opening scene runs (scene ms): the runes land by 1970, the words are up by 2250. */
export const OPEN_END = 2250;
export const PICK_END = 2480;
export const REROLL_END = 720;
export const PEEK_MS = realOf('hide', 820);
export const RETURN_MS = realOf('show', 820);
/** The last glow of a closed board goes at this many times the scene's own speed. */
export const PEEK_TAIL = 2;
/** The peek's two clips are longer than the motion now: each fades out over this long once the board has stopped. */
export const PEEK_FADE_MS = 320;
/** A press counts from here: the runes are up, the last of the cooling still plays. */
export const READY_MS = realOf('open', OPEN_END) - 250;
export const REROLL_READY_MS = realOf('reroll', REROLL_END) - 200;
/** The minions start back onto the board at this moment after the pick: from here the board takes presses again. */
export const BOARD_BACK_MS = realOf('pick', 1720);
/** …and stand in their places at this one: an offer the rune opened, and the Shop clock, wait for it. */
export const MINIONS_BACK_MS = realOf('pick', 2170);
export const progress = (t: number, ms: number): number => clamp(t / ms);
