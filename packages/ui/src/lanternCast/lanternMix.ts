/**
 * LANTERN OF SOULS' SOUND, the "Candle and souls" mix, as the owner heard it on the concept page: a breath as the spell folds, the flame
 * catching, the souls leaving, and two soft puffs over the Undead Aura's own clip as they land.
 * [ms from letting go of the spell, clip, level, rate, seconds into the clip, seconds played, fade out ms].
 */
import type { CutCue } from '../cleanCut/cutSound';
import { LANTERN } from './lanternDraw';

const cue = (at: number, clip: string, gain: number, rate: number): CutCue => [at, clip, gain, rate, 0, 10, 60];
export const LANTERN_CLIPS = ['fx/evolve-whoosh-e', 'fx/gen-ignite', 'spirittendril', 'undeadaurabuff', 'fx/heal-puff-e', 'fx/heal-puff-f'] as const;

/** `hand`: you cast it, so the spell folds first. `land`: when the first soul is in; none, and only the flame is heard. */
export function lanternMix(hand: boolean, land: number | null): CutCue[] {
  const mix: CutCue[] = hand ? [cue(0, LANTERN_CLIPS[0], 0.35, 1.2), cue(55, LANTERN_CLIPS[1], 0.45, 1.1)] : [cue(LANTERN.caster, LANTERN_CLIPS[1], 0.45, 1.1)];
  mix.push(cue(LANTERN.leave, LANTERN_CLIPS[2], 0.4, 1.1));
  if (land !== null) mix.push(cue(land - 10, LANTERN_CLIPS[3], 0.55, 1), cue(land, LANTERN_CLIPS[4], 0.5, 1.05), cue(land + 85, LANTERN_CLIPS[5], 0.5, 1.15));
  return mix;
}
