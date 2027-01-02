import { playFxSound, type FxSoundHandle } from '../sfx';

/**
 * THE SUMMARY'S SOUNDS (R-SUMMARY-PANEL-01), the "Stone" mix Casey picked on the concept page (2027-01-02: "I like the stone
 * sounds"). Each file is one finished mix of clips already in the game (the heavy rock impact, the Ancients' ring grind, the
 * falling gate's thuds, the ranked gate's slam), so its moments sit inside it: in the two opening mixes the result lands at
 * 540 ms and the two sides of the bar meet at 1300 ms, which is what `RECAP_MS` is timed to. Change them together.
 */
export const RECAP_MS = { stamp: 540, clash: 1300, firstGain: 1640, close: 1180 } as const;
/** When gain `i` of `n` lands: one at a time, quicker when there are many. */
export const gainLandMs = (i: number, n: number): number => RECAP_MS.firstGain + Math.min(i, 14) * (n > 6 ? 60 : 120);

/** The mixes are mastered loud for the concept page; this seats them with the game's other big moments. */
const LEVEL = 0.5;

/** The opening: the result's stone, the grind, the clash, then a thud per gain. Returns a stop for an early close. */
export function playRecapOpen(result: 'win' | 'lose' | 'draw', gains: number): () => void {
  const voices: (FxSoundHandle | null)[] = [playFxSound(result === 'lose' ? 'fx/summary-lose' : 'fx/summary-win', { gain: LEVEL, rate: 1, bus: 'ui' })];
  for (let i = 0; i < Math.min(gains, 15); i++) {
    voices.push(playFxSound('fx/summary-card', { gain: LEVEL * (gains > 6 ? 0.5 : 0.75), rate: 0.94 + 0.05 * (i % 4), delayMs: gainLandMs(i, gains) - 20, bus: 'ui' }));
  }
  return () => { for (const v of voices) v?.stop(); };
}

/** The way back: the stone slides shut and the dark slams into the gem. */
export const playRecapClose = (): void => { playFxSound('fx/summary-back', { gain: LEVEL, rate: 1, bus: 'ui' }); };
