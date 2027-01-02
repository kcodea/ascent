import { playFxSound, type FxSoundHandle } from '../sfx';

/**
 * THE SUMMARY'S TIMING AND SOUNDS (R-SUMMARY-PANEL-01). Casey, 2027-01-02, on the builds in the game: "a bit faster", "less stone
 * crashing and more just like ui sounds", "very quiet and muffled", and last, on the gains' own sounds, "Just remove those". So there
 * is one soft clip, cut from the swish Discover plays with everything bright rolled off, as the panel opens and as it closes. The
 * gains land in silence. `fightRecap.css` is timed to these numbers: change them together.
 */
export const RECAP_MS = { stamp: 300, push: 400, clash: 740, firstGain: 900, close: 680 } as const;
/** When gain `i` of `n` lands: one at a time, quicker when there are many. */
export const gainLandMs = (i: number, n: number): number => RECAP_MS.firstGain + Math.min(i, 14) * (n > 6 ? 35 : 70);

const ui = (gain: number, rate = 1): FxSoundHandle | null => playFxSound('fx/summary-hush-open', { gain, rate, bus: 'ui' });

/** The opening: one muffled swoosh with the panel. Returns a stop for an early close. */
export function playRecapOpen(): () => void {
  const voice = ui(0.16);
  return () => voice?.stop();
}

/** The way back: the same swoosh, quicker and softer. */
export const playRecapClose = (): void => { ui(0.13, 1.2); };
