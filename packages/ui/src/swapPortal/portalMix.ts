/** A SWAP'S SOUND, the "Rift" mix, as the owner heard it: both portals open, close round the cards, and the new ones land.
 *  [ms, clip, level, rate, seconds into the clip, seconds played, fade out ms]. */
import type { CutCue } from '../cleanCut/cutSound';

export const PORTAL_MIX: readonly CutCue[] = [
  [0, 'fx/horizon-open', 0.59, 1, 0, 10, 60], [67, 'fx/horizon-collapse', 0.51, 1, 0, 10, 60],
  [261, 'fx/evolve-whoosh-b', 0.51, 0.9, 0, 10, 60], [389, 'fx/evolve-land-b', 0.68, 0.95, 0, 10, 60],
];
