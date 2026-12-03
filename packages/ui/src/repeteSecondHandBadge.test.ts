/**
 * RE-PETE'S SECOND HAND BADGE (owner report 2026-12-02, R-ANCREPETE-07). With the Ancient of Time the portrait badge
 * read "now" on turn 9 while the tooltip said "Next: turn 10", and "2t" on turn 10, the turn it actually fired: the
 * badge was hard-coded to every 3rd turn. The badge now prints the engine's countdown (`ancientSecondHandCountdown`),
 * the same one the tooltip and the reducer read, so this walks real turns and holds all three together.
 */
import { describe, expect, it } from 'vitest';
import {
  ANCIENT_IDS, activePowers, createRun, enableAncients, heroPowerText, reduce, type RunState,
} from '@game/sim';
import { heroPowerTallyOf } from './StatusBar';

const timeRun = (): RunState => {
  let s = enableAncients({ ...createRun(7, 'repete'), phase: 'recruit', hand: [] } as RunState);
  s = { ...s, ancients: { ...s.ancients!, points: s.ancients!.cost, offer: ['time', ...ANCIENT_IDS.filter((a) => a !== 'time').slice(0, 2)] } };
  return reduce(s, { type: 'pickAncient', id: 'time' });
};
const badge = (run: RunState): string | null =>
  heroPowerTallyOf(activePowers(run)[0]!, run, { spent: false, uses: 0, combatEnemyDeaths: 0, diceLock: 0 });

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
});
