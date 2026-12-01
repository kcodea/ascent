import type { Tribe } from '@game/core';
import cfg from './minionFrames.json';

/**
 * WHICH FRAME IMAGE A MINION WEARS (owner 2026-11-30: the new layered frames).
 *
 * Every non-Taunt minion wears one pre-built image: the ring (silver, or gold when Gilded) with three gems in its
 * tribe's colour. A two-tribe minion shows both: the big top gem is its first tribe, the two side gems its second.
 * The images are built from the layered source art by `npm run frames:build` (scripts/build-minion-frames.mjs),
 * which reads the same `minionFrames.json` this module does, so the names here and the files on disk cannot drift
 * (minionFrame.test.ts checks every name this can return exists).
 *
 * The frame follows the minion's own `tribe` / `tribe2` only. "All tribes" is not read here: a minion made
 * all-tribes during play keeps its own tribe's gems, as it kept its own tribe's frame before.
 */
const PAIRS: ReadonlySet<string> = new Set((cfg.pairs as string[][]).map(([a, b]) => `${a}-${b}`));

/** The built frame for a minion, as a public path (`frames/minion/silver-beast.webp`). A pairing with no built
 *  image (one made during play that no card prints) falls back to the first tribe's frame, never a missing file. */
export function minionFrameFile(tribe: Tribe | undefined, tribe2: Tribe | undefined, golden: boolean): string {
  const set = golden ? 'gilded' : 'silver';
  const first = tribe ?? 'neutral';
  const pair = tribe2 && tribe2 !== first ? `${first}-${tribe2}` : null;
  const name = pair && PAIRS.has(pair) ? pair : first;
  return `frames/minion/${set}-${name}.webp`;
}
