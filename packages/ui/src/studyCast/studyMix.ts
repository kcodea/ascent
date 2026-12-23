/**
 * QUICK STUDY'S SOUND, the "Magic" mix (owner's pick 2026-12-23), exactly as he heard it: a shimmer as the card catches, a whoosh as the
 * fire runs round it, one small glass pop as the fire reaches each spell (or the caster, in a fight), and a last shimmer over the end.
 * [ms from the moment the card catches, clip, level, rate, seconds into the clip, seconds played, fade out ms].
 */
import type { CutCue } from '../cleanCut/cutSound';

const cue = (at: number, clip: string, gain: number, rate: number): CutCue => [at, clip, gain, rate, 0, 10, 60];
/** More held spells than this ring no more pops: the hits come 14 ms or so apart by then. */
export const POPS_MAX = 3;
/** Every clip in it, to decode ahead. */
export const STUDY_CLIPS = ['fx/reveal-shimmer', 'fx/flurry-whoosh', 'fx/glass-pop', 'fx/multicast-shimmer'] as const;

/** `hits`: when the fire lands, in order. None (an opponent's cast, or no spell held): the burn alone. */
export function studyMix(hits: readonly number[]): CutCue[] {
  const mix = [cue(20, STUDY_CLIPS[0], 0.5, 1.1), cue(120, STUDY_CLIPS[1], 0.35, 1.1)];
  hits.slice(0, POPS_MAX).forEach((at, i) => mix.push(cue(at, STUDY_CLIPS[2], 0.34, 1 + 0.08 * i)));
  if (hits.length > 0) mix.push(cue(430, STUDY_CLIPS[3], 1.6, 1));
  return mix;
}
