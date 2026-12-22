/**
 * The slam under a Rise's return (R-FX-RISE-RETURN-01): one of the approved mix's three clips, laid so that its loudest moment
 * (300 ms into the clip) falls on the landing. The other two, `rebornshatter` and `rebornsummon`, are the game's own cues.
 */
import type { CutCue } from '../cleanCut/cutSound';
export const RISE_SLAM: readonly CutCue[] = [[-220, 'fx/ancient-slam', 0.215, 1, 0.08, 1.4, 120]];
/** The approved mix against the blow that killed it (smack at 0.8, these at 0.9, every clip evened out first), as a multiple of
 *  each clip's old level. */
export const RISE_LEVEL = { shatter: 1.65, summon: 2.5 } as const;
