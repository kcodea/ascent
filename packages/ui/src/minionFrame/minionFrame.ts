import type { Tribe } from '@game/core';
import cfg from './minionFrames.json';

/**
 * WHICH FRAME IMAGE A MINION WEARS (owner 2026-11-30: the new layered frames).
 *
 * Every non-Taunt minion wears one pre-built image: the ring (silver, or gold when Gilded) with a gem in its tribe's
 * colour on each side, and no top gem (owner 2026-12-01). A two-tribe minion shows both tribes on BOTH sides, as a
 * pair: its first tribe's gem above its second's, the two stones touching.
 * The images are built from the layered source art by `npm run frames:build` (scripts/build-minion-frames.mjs),
 * which reads the same `minionFrames.json` this module does, so the names here and the files on disk cannot drift
 * (minionFrame.test.ts checks every name this can return exists).
 *
 * The frame follows the `tribe` / `tribe2` the card VIEW carries, and never reads "all tribes". Note the view folds
 * tribes gained in play into those two fields, so a gained second tribe changes the side gems only when a card
 * prints that ordered pairing (Beast + Mech has an image, Dragon + Mech does not and shows Dragon alone). Whether
 * gained tribes should show at all is an open owner question (review 2026-12-01).
 */
const PAIRS: ReadonlySet<string> = new Set((cfg.pairs as string[][]).map(([a, b]) => `${a}-${b}`));

/** The built frame for a minion, as a public path (`frames/minion/silver-beast.webp`). A pairing with no built
 *  image (one made during play that no card prints) falls back to the first tribe's frame, never a missing file. */
export function minionFrameFile(tribe: Tribe | undefined, tribe2: Tribe | undefined, golden: boolean): string {
  return `frames/minion/${lookOf(tribe, tribe2, golden)}.webp`;
}

/** The built TAUNT shield for a minion (`frames/taunt/silver-beast.webp`): the same looks and the same fallback as the
 *  oval, on the heater shield (owner 2026-12-01). */
export function tauntFrameFile(tribe: Tribe | undefined, tribe2: Tribe | undefined, golden: boolean): string {
  return `frames/taunt/${lookOf(tribe, tribe2, golden)}.webp`;
}

/** `<set>-<tribe>` or `<set>-<tribe>-<tribe2>`: a pairing no card prints falls back to the first tribe. */
function lookOf(tribe: Tribe | undefined, tribe2: Tribe | undefined, golden: boolean): string {
  const set = golden ? 'gilded' : 'silver';
  const first = tribe ?? 'neutral';
  const pair = tribe2 && tribe2 !== first ? `${first}-${tribe2}` : null;
  return `${set}-${pair && PAIRS.has(pair) ? pair : first}`;
}

/** The tier badge for a card, as a public path (`frames/tier/silver-3.webp`): the numbered shield, gold when Gilded.
 *  Only tiers 1 to 7 have one (Card.tsx shows a text pill for anything else). */
export function tierBadgeFile(tier: number, golden: boolean): string {
  return `frames/tier/${golden ? 'gilded' : 'silver'}-${tier}.webp`;
}
