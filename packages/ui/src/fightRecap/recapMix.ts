import { playFxSound, type FxSoundHandle } from '../sfx';

/**
 * THE SUMMARY'S TIMING AND SOUNDS (R-SUMMARY-PANEL-01). Casey, 2027-01-02, on the builds in the game: "a bit faster", "less stone
 * crashing and more just like ui sounds", and last "the swooshes should be very quiet and muffled". So there are only two soft
 * clips, both cut from the swish Discover plays with everything bright rolled off: one as the panel opens and closes, one per
 * gain. No clicks, tings or hits. `fightRecap.css` is timed to these numbers: change them together.
 */
export const RECAP_MS = { stamp: 300, push: 400, clash: 740, firstGain: 900, close: 680 } as const;
/** When gain `i` of `n` lands: one at a time, quicker when there are many. */
export const gainLandMs = (i: number, n: number): number => RECAP_MS.firstGain + Math.min(i, 14) * (n > 6 ? 35 : 70);

const ui = (clip: string, gain: number, rate = 1, delayMs = 0): FxSoundHandle | null => playFxSound(clip, { gain, rate, delayMs, bus: 'ui' });

/** The opening: one muffled swoosh with the panel, then a smaller one per gain. Returns a stop for an early close. */
export function playRecapOpen(gains: number): () => void {
  const voices = [ui('fx/summary-hush-open', 0.16)];
  for (let i = 0; i < Math.min(gains, 15); i++) {
    voices.push(ui('fx/summary-hush', gains > 6 ? 0.055 : 0.08, 1 + 0.03 * Math.min(i, 6), Math.max(0, gainLandMs(i, gains) - 130)));
  }
  return () => { for (const v of voices) v?.stop(); };
}

/** The way back: the same swoosh, quicker and softer. */
export const playRecapClose = (): void => { ui('fx/summary-hush-open', 0.13, 1.2); };
