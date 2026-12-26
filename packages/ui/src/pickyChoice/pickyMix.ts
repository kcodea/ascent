/**
 * PICKY'S SOUND, the "Magic" mix as the owner heard it. The whoosh and the hit of the concept are his own swing's, so they are not here.
 * [ms, clip, level, rate, seconds into the clip, seconds played, fade out ms].
 */
import type { CutCue } from '../cleanCut/cutSound';

export const PICKY_MIX: readonly CutCue[] = [
  [295, 'fx/evolve-reveal-b', 0.45, 1.2, 0, 10, 60], [520, 'fx/pack-card-flip', 0.6, 1.1, 0, 10, 60],
  [995, 'fx/quest-burst-b', 0.4, 1.2, 0, 10, 60], [1365, 'cardlanding', 0.6, 1.05, 0, 10, 60],
];
