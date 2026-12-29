/**
 * THE ADVENTURE SCROLLS' SOUNDS (R-FX-STORY-SCROLL-01), from the game's own clips: [ms, clip, level, rate, seconds in, seconds played, fade ms].
 */
import type { CutCue } from '../cleanCut/cutSound';
import { DROP, PICK, STEP } from './scrollTimes';

const cue = (at: number, clip: string, gain: number, rate: number): CutCue => [at, clip, gain, rate, 0, 10, 60];
export const openMix = (n: number): CutCue[] => Array.from({ length: n }, (_, i) => i * STEP).flatMap((t) => [
  cue(t + DROP.land, 'cardlanding', 0.4, 0.85), cue(t + DROP.seal, 'fx/glass-pop', 0.16, 0.7), cue(t + DROP.open, 'fx/pack-card-flip', 0.5, 0.62), cue(t + DROP.open + 60, 'fx/evolve-whoosh-e', 0.16, 0.8),
]);
export const pickMix = (): CutCue[] => [cue(0, 'fx/reveal-shimmer', 0.24, 0.85), cue(PICK.burn, 'fx/evolve-whoosh-e', 0.24, 0.8), cue(PICK.burnt - 60, 'fx/evolve-whoosh-e', 0.34, 1.15), cue(PICK.land, 'fx/reveal-shimmer', 0.42, 1.1)];
export const SCROLL_CLIPS: readonly string[] = [...new Set([...openMix(1), ...pickMix()].map((c) => c[1]))];
