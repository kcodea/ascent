/**
 * The slam under a Rise's return (R-FX-RISE-RETURN-01): one of the approved mix's three clips, laid so that its loudest moment
 * (300 ms into the clip) falls on the landing. The other two, `rebornshatter` and `rebornsummon`, are the game's own cues.
 */
import type { CutCue } from '../cleanCut/cutSound';
export const RISE_SLAM: readonly CutCue[] = [[-220, 'fx/ancient-slam', 0.215, 1, 0.08, 1.4, 120]];
/**
 * GETTING RISE: "Two swishes" (owner 2026-12-22: "swish is good"). THE ONE PLACE this sound is set: [ms at 1x from the moment the souls
 * leave, or from their landing, clip, level, rate]. The approved page's levels x 0.62, which is what its own output was turned down by.
 */
export const RISE_GIVEN_MIX: Readonly<Record<'leave' | 'land', readonly (readonly [number, string, number, number])[]>> = {
  leave: [[0, 'fx/flurry-whoosh', 0.211, 1.15], [90, 'fx/flurry-whoosh', 0.149, 1.35]],
  land: [[0, 'fx/evolve-land', 0.211, 1.25], [30, 'fx/ink-brush', 0.279, 0.8]],
};
/** When several are given at once, each after the first is this much quieter. */
export const RISE_GIVEN_LATER = 0.62;
/** The approved mix against the blow that killed it (smack at 0.8, these at 0.9, every clip evened out first), as a multiple of
 *  each clip's old level. */
export const RISE_LEVEL = { shatter: 1.65, summon: 2.5 } as const;
