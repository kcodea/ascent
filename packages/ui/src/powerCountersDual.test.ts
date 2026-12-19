/**
 * R-HUD-POWER-COUNTERS-01 (owner 2026-12-03: "rossler's hero power will get separate counter/tally based on the hero
 * power and ancient right? i think right now they fight"). A hero whose POWER has a counter and whose picked ANCIENT
 * adds another keeps two independent counters: each reads its own engine state, so a death moves only the Ancient's
 * Avenge tally and a buy moves only the power's own count, beat by beat, as a fight's replay feeds them.
 */
import { describe, expect, it } from 'vitest';
import { ANCIENT_IDS, activePowers, ancientCounters, createRun, enableAncients, reduce, type AncientId, type RunState } from '@game/sim';
import { heroPowerTallyOf } from './StatusBar';

const withAncient = (heroId: string, id: AncientId, over: Partial<RunState> = {}): RunState => {
  let s = enableAncients({ ...createRun(7, heroId), phase: 'recruit', hand: [] } as RunState);
  s = { ...s, ancients: { ...s.ancients!, points: s.ancients!.cost, offer: [id, ...ANCIENT_IDS.filter((a) => a !== id).slice(0, 2)] } };
  return { ...reduce(s, { type: 'pickAncient', id }), ...over } as RunState;
};
const power = (run: RunState): string | null =>
  heroPowerTallyOf(activePowers(run)[0]!, run, { spent: false, uses: 0, combatEnemyDeaths: 0, diceLock: 0 });

describe('Gorr x Death: the power\'s Four Peat count and the Ancient\'s Avenge tally are two counters', () => {
  it('a scripted fight: each friendly death moves ONLY the Ancient\'s tally; the power\'s count holds', () => {
    const run = withAncient('gorr', 'death', { gorrBuys: ['a'] } as Partial<RunState>);
    const seen: string[] = [];
    for (let deaths = 0; deaths <= 7; deaths++) {
      const anc = ancientCounters(run, { friendlyDeaths: deaths });
      const tally = anc.find((c) => c.id === 'avenge');
      expect(tally?.kind).toBe('tally');
      seen.push(`${power(run)} | ${tally && tally.kind === 'tally' ? `${tally.have}/${tally.need}` : '-'}`);
    }
    expect(seen).toEqual(['1/3 | 0/6', '1/3 | 1/6', '1/3 | 2/6', '1/3 | 3/6', '1/3 | 4/6', '1/3 | 5/6', '1/3 | 0/6', '1/3 | 1/6']);
  });
  it('a buy moves ONLY the power\'s count; the Ancient\'s tally holds', () => {
    const one = withAncient('gorr', 'death', { gorrBuys: ['a'] } as Partial<RunState>);
    const two = { ...one, gorrBuys: ['a', 'b'] } as RunState;
    expect([power(one), power(two)]).toEqual(['1/3', '2/3']);
    expect(ancientCounters(two, { friendlyDeaths: 2 })).toEqual(ancientCounters(one, { friendlyDeaths: 2 }));
  });
});

describe('the Ancient\'s own counters come from its own state', () => {
  it('a hero Pummel pairing reports its x/y; a hero with no Ancient reports none', () => {
    const gm = withAncient('gildmaster', 'war');
    const c = ancientCounters(gm, { friendlyDamage: 40 }).find((x) => x.id === 'pummel');
    expect(c && c.kind === 'xy' ? [c.now, c.of] : null).toEqual([40, 1000]);
    expect(ancientCounters({ ...createRun(7, 'gorr'), phase: 'recruit' } as RunState)).toEqual([]);
  });
});
