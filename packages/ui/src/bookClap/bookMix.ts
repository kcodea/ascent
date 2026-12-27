/**
 * FRONT TO BACK'S SOUND, the "Paper" mix (owner's pick 2026-12-27, "Build it with paper"), as on the concept page: the book opens on a
 * shimmer and a page flip, the pages rush shut, and it lands. Lower and fuller as it grows; the great book's pages turn first.
 * [ms from the cast, clip, level, rate, seconds into the clip, seconds played, fade out ms].
 */
import type { CutCue } from '../cleanCut/cutSound';
import type { Strength } from './bookTiming';

export const BOOK_CLIPS = ['fx/multicast-shimmer', 'fx/pack-card-flip', 'fx/pack-cards', 'cardlanding', 'fx/evolve-land-b', 'fx/heal-puff-e'] as const;
const [SHIMMER, FLIP, PAGES, LAND, THUD, PUFF] = BOOK_CLIPS;
const cue = (at: number, clip: string, gain: number, rate: number): CutCue => [at, clip, gain, rate, 0, 10, 60];
/** More claps than this ring no more. */
export const CLAPS_MAX = 5;

/** `held`: when a copy in your hand takes the improvement, or null. */
export function bookMix(s: Strength, claps: readonly number[], held: number | null): CutCue[] {
  const g = [1, 1.12, 1.25][s]!, r = [1, 0.92, 0.82][s]!, mix = [cue(0, SHIMMER, 0.3, 1.1), cue(10, FLIP, 0.45, 0.95 * r)];
  if (s === 2) mix.push(cue(130, PAGES, 0.38, 1.45), cue(300, PAGES, 0.42, 1.6));
  for (const a of claps.slice(0, CLAPS_MAX)) {
    mix.push(cue(a - 145, PAGES, 0.4, 1.25 * r), cue(a, LAND, 0.6 * g, 0.9 * r), cue(a, THUD, 0.5 * g, 1.05 * r));
    if (s > 0) mix.push(cue(a + 30, PAGES, 0.26 + 0.06 * s, 1.1));
  }
  if (held !== null) mix.push(cue(held, PUFF, 0.3, 1.3));
  return mix;
}
