/**
 * RE-PETE'S SECOND HAND BADGE (owner report 2026-12-02, R-ANCREPETE-07). With the Ancient of Time the portrait badge
 * read "now" on turn 9 while the tooltip said "Next: turn 10", and "2t" on turn 10, the turn it actually fired: the
 * badge was hard-coded to every 3rd turn. The badge now prints the engine's countdown (`ancientSecondHandCountdown`),
 * the same one the tooltip and the reducer read, so this walks real turns and holds all three together.
 *
 * Since 2026-12-03 (R-TEXT-TURN-PIPS-01) the badge is a row of pips, not "2t" / "now" text: the pips read the same
 * countdown (`heroPowerCountdownOf` → `heroPowerTurnCountdown` → `ancientSecondHandCountdown`). "now" is every pip lit
 * (turnsLeft 0, the ready glow); "Nt" is N turns left of the period.
 */
import { describe, expect, it } from 'vitest';
import {
  ANCIENT_IDS, activePowers, createRun, enableAncients, heroPowerText, reduce, type RunState,
} from '@game/sim';
import { heroPowerCountdownOf, heroPowerTallyOf } from './StatusBar';
import { turnPipModel } from './TurnPips';

const timeRun = (): RunState => {
  let s = enableAncients({ ...createRun(7, 'repete'), phase: 'recruit', hand: [] } as RunState);
  s = { ...s, ancients: { ...s.ancients!, points: s.ancients!.cost, offer: ['time', ...ANCIENT_IDS.filter((a) => a !== 'time').slice(0, 2)] } };
  return reduce(s, { type: 'pickAncient', id: 'time' });
};
/** The badge as its old words, read off the pips: "now" when ready, else "<turns left>t". Null = no badge. */
const badge = (run: RunState): string | null => {
  const c = heroPowerCountdownOf(activePowers(run)[0]!, run, { spent: false, diceLock: 0 });
  if (!c) return null;
  const m = turnPipModel(c);
  return m.ready ? 'now' : `${m.turnsLeft}t`;
};
const pips = (run: RunState): { shown: number; filled: number; ready: boolean; words: string } => {
  const m = turnPipModel(heroPowerCountdownOf(activePowers(run)[0]!, run, { spent: false, diceLock: 0 })!);
  return { shown: m.shown, filled: m.filled, ready: m.ready, words: m.words };
};
const warRun = (): RunState => {
  let s = enableAncients({ ...createRun(7, 'repete'), phase: 'recruit', hand: [] } as RunState);
  s = { ...s, ancients: { ...s.ancients!, points: s.ancients!.cost, offer: ['war', ...ANCIENT_IDS.filter((a) => a !== 'war').slice(0, 2)] } };
  return reduce(s, { type: 'pickAncient', id: 'war' });
};

describe('Re-Pete × Time: the badge and the tooltip agree on every turn', () => {
  it('Shop: "now" on even turns (tooltip "end of this turn"), "1t" on odd turns (tooltip "turn N+1")', () => {
    const base = timeRun();
    for (let wave = 1; wave <= 12; wave++) {
      const run = { ...base, wave, phase: 'recruit' } as RunState;
      const text = heroPowerText(run);
      if (wave % 2 === 0) {
        expect(badge(run), `turn ${wave}`).toBe('now');
        expect(text).toContain('Next: end of **this** turn.');
      } else {
        expect(badge(run), `turn ${wave}`).toBe('1t');
        expect(text).toContain(`Next: turn **${wave + 1}**.`);
      }
    }
  });
  it('the owner\'s two turns: turn 9 is "1t" with "Next: turn 10", turn 10 is "now"', () => {
    const base = timeRun();
    const t9 = { ...base, wave: 9, phase: 'recruit' } as RunState;
    expect(badge(t9)).toBe('1t');
    expect(heroPowerText(t9)).toContain('Next: turn **10**.');
    expect(badge({ ...base, wave: 10, phase: 'recruit' } as RunState)).toBe('now');
  });
  it('during the fight the turn\'s trigger is spent: the badge counts to the next even turn', () => {
    const base = timeRun();
    expect(badge({ ...base, wave: 10, phase: 'combat' } as RunState)).toBe('2t');
    expect(badge({ ...base, wave: 9, phase: 'combat' } as RunState)).toBe('1t');
  });
  it('without the Ancient the badge still counts every 3rd turn', () => {
    const run = { ...createRun(7, 'repete'), phase: 'recruit' } as RunState;
    expect([1, 2, 3, 4].map((wave) => badge({ ...run, wave } as RunState))).toEqual(['2t', '1t', 'now', '2t']);
  });
  it('the pips (owner 2026-12-03: "empty, then 1 full, then 2 full and pulsing"), turns 1 to 12', () => {
    // Time: every 2nd turn = ONE pip: empty on odd turns ("Next turn"), lit and pulsing on even turns ("This turn").
    const base = timeRun();
    for (let wave = 1; wave <= 12; wave++) {
      const run = { ...base, wave, phase: 'recruit' } as RunState;
      expect(pips(run), `Time, turn ${wave}`).toEqual(wave % 2 === 0 ? { shown: 1, filled: 1, ready: true, words: 'This turn' } : { shown: 1, filled: 0, ready: false, words: 'Next turn' });
    }
    // Native, and with the Ancient of War (no cadence change): every 3rd turn = TWO pips, empty, 1, then both pulsing.
    const cycle = [
      { shown: 2, filled: 0, ready: false, words: 'In 2 turns' }, { shown: 2, filled: 1, ready: false, words: 'Next turn' },
      { shown: 2, filled: 2, ready: true, words: 'This turn' },
    ];
    const native = { ...createRun(7, 'repete'), phase: 'recruit' } as RunState;
    const war = warRun();
    for (const [label, run] of [['native', native], ['War', war]] as const) {
      for (let wave = 1; wave <= 12; wave++) {
        expect(pips({ ...run, wave, phase: 'recruit' } as RunState), `${label}, turn ${wave}`).toEqual(cycle[(wave - 1) % 3]);
      }
    }
  });
  it('the text pill is gone for Second Hand: the pips are its only badge', () => {
    const run = { ...createRun(7, 'repete'), phase: 'recruit', wave: 2 } as RunState;
    expect(heroPowerTallyOf(activePowers(run)[0]!, run, { spent: false, uses: 0, combatEnemyDeaths: 0, diceLock: 0 })).toBeNull();
  });
});
