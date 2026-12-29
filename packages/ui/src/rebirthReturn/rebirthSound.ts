/**
 * A REBIRTH'S SOUND (R-REBIRTH-FX-01), the page's "Fire" mix: the card catches as it dies; then the ember's beat, the two streams running
 * up, and a heavy slam as they meet. BURN counts from the death, RETURN from the landing (its slam starts on the landing itself).
 */
import type { CutCue } from '../cleanCut/cutSound';
export const REBIRTH_BURN: readonly CutCue[] = [[0, 'fx/gen-ignite', 0.3, 1.1, 0, 0.55, 80]];
export const REBIRTH_BACK: readonly CutCue[] = [
  [-293, 'fx/sonic-thump', 0.22, 1, 0, 0.5, 120],
  [-260, 'fx/evolve-whoosh-e', 0.62, 1.05, 0, 1, 60],
  [-4, 'fx/ancient-slam', 0.34, 1.08, 0.17, 1.1, 160],
];
