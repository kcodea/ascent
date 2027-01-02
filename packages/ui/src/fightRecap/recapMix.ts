import { playFxSound, type FxSoundHandle } from '../sfx';

/**
 * THE SUMMARY'S TIMING AND SOUNDS (R-SUMMARY-PANEL-01). Casey, 2027-01-02, on the first build in the game: "a bit faster", and
 * "less stone crashing and more just like ui sounds"; then, on the gains, "more like soft short swooshes". So it plays the game's
 * interface clips, at the levels they already have elsewhere (audio/config.ts), and `fx/tiny-swoosh` for a gain: the swish Discover
 * uses, cut to a quarter of a second with its low rumble out. `fightRecap.css` is timed to these numbers: change them together.
 */
export const RECAP_MS = { stamp: 300, push: 400, clash: 740, firstGain: 900, close: 680 } as const;
/** When gain `i` of `n` lands: one at a time, quicker when there are many. */
export const gainLandMs = (i: number, n: number): number => RECAP_MS.firstGain + Math.min(i, 14) * (n > 6 ? 35 : 70);

const ui = (clip: string, gain: number, rate = 1, delayMs = 0): FxSoundHandle | null => playFxSound(clip, { gain, rate, delayMs, bus: 'ui' });

/** The opening: the card-inspect swell, a small ting if you won, a click as the bar meets, a soft short swoosh per gain. Returns a stop for an early close. */
export function playRecapOpen(result: 'win' | 'lose' | 'draw', gains: number): () => void {
  const voices = [ui('inspect', 0.5), ui('clickthock', 0.3, 1.1, RECAP_MS.clash - 20)];
  if (result === 'win') voices.push(ui('fx/quest-arrive', 0.16, 1, RECAP_MS.stamp));
  for (let i = 0; i < Math.min(gains, 15); i++) {
    voices.push(ui('fx/tiny-swoosh', gains > 6 ? 0.35 : 0.5, 1 + 0.03 * Math.min(i, 6), Math.max(0, gainLandMs(i, gains) - 120)));
  }
  return () => { for (const v of voices) v?.stop(); };
}

/** The way back: the same swell, quicker and softer. */
export const playRecapClose = (): void => { ui('inspect', 0.36, 1.25); };
