/**
 * THREE BECOME ONE, its sounds (R-FX-TRIPLE-BRAID-01): the two the triple always had (`gild-trail`), at the same levels. Mike 2026-12-30:
 * "we have sound effects built into the original, can we use those and time them with this new effect". A whoosh leaves with every light,
 * and the one impact lands as the card turns gold.
 */
import { braidTimes } from './braidDraw';

export interface BraidCue { clip: string; /** Ms at 1x from the start. */ at: number; gain: number; rate: number; pitchVar: number; from: number; to: number }
const WOOSH = { clip: 'fx/metal-woosh', gain: 0.29, rate: 0.8, pitchVar: 0.15, from: 80, to: 910 } as const;
const IMPACT = { clip: 'fx/triple-impact', gain: 0.43, rate: 1, pitchVar: 0, from: 80, to: 1190 } as const;
/** The impact clip is silent for this long after `from`: it starts that much early, so the hit itself is on the gold. */
export const IMPACT_LEAD = 20;
export const BRAID_CLIPS: readonly string[] = [WOOSH.clip, IMPACT.clip];
export function braidCues(copies: number): BraidCue[] {
  const t = braidTimes(copies);
  return [...t.leave.map((at) => ({ ...WOOSH, at })), { ...IMPACT, at: t.gild - IMPACT_LEAD }];
}
