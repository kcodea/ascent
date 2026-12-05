/**
 * TURN PIPS on every converted badge (R-TEXT-TURN-PIPS-01). Each badge passes the ENGINE's countdown straight through:
 * the minion cadence (Bellringer Voss and friends) via `stepProgress`, in the Shop only; the hero powers via
 * `heroPowerCountdownOf`. The old "Nt" text is gone from the tally for every one of them.
 */
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { activePowers, createRun, endOfTurnCadenceCountdown, heroPowerTurnCountdown, type RunState } from '@game/sim';
import { stepProgress } from './cardText';
import { heroPowerCountdownOf, heroPowerTallyOf } from './StatusBar';
import { TurnPips } from './TurnPips';

describe('minion End of Turn cadence: the step counter carries the engine countdown', () => {
  it('Bellringer Voss in the Shop: the countdown for each tick, ready on the turn it copies', () => {
    for (let t = 0; t <= 8; t++) {
      const sp = stepProgress('n2_bellringer', { eotTick: t })!;
      expect(sp.turns, `tick ${t}`).toEqual(endOfTurnCadenceCountdown(t, 2));
      expect(sp.total).toBe(2);
    }
    expect(stepProgress('n2_bellringer', { eotTick: 1 })!.turns).toEqual({ period: 2, turnsLeft: 0 });
  });
  it("Bellringer Voss's ARMED gem per phase (R-VOSS-ARMED-01): Shop and combat read the same armed rule", () => {
    const ready = (p: Parameters<typeof stepProgress>[1]) => stepProgress('n2_bellringer', p)?.turns?.turnsLeft === 0;
    // Shop: placed (0) empty; armed (1) gold; just copied (2) empty.
    expect([0, 1, 2, 3].map((t) => ready({ eotTick: t }))).toEqual([false, true, false, true]);
    // Combat (Unit passes combatEotTick, the count AFTER the turn's End of Turn): the fight after the arming turn is armed.
    expect([1, 2, 3, 4].map((t) => ready({ combatEotTick: t }))).toEqual([true, false, true, false]);
  });
  it('every cadence minion shows its armed gem in combat (owner ruling 2026-12-03)', () => {
    const ready = (id: string, t: number) => stepProgress(id, { combatEotTick: t })?.turns?.turnsLeft === 0;
    expect([1, 2].map((t) => ready('moneymaker', t))).toEqual([true, false]);
    expect([1, 2].map((t) => ready('b2_stonehorn', t))).toEqual([true, false]);
    expect([1, 2, 3, 5].map((t) => ready('frontdrake', t))).toEqual([false, true, false, true]);
  });
  it('Frontdrake (every 3) and Stonehorn Archivist (every 2) wear the same pips', () => {
    expect(stepProgress('frontdrake', { eotTick: 5 })!.turns).toEqual({ period: 3, turnsLeft: 0 });
    expect(stepProgress('b2_stonehorn', { eotTick: 0 })!.turns).toEqual({ period: 2, turnsLeft: 1 });
  });
});

describe('hero power badges: pips from the engine, no "Nt" text', () => {
  const at = (heroId: string, wave: number, extra: Partial<RunState> = {}): RunState =>
    ({ ...createRun(5, heroId), phase: 'recruit', wave, ...extra } as RunState);
  const cases: { hero: string; run: RunState; diceLock?: number }[] = [
    { hero: 'repete', run: at('repete', 2) },
    { hero: 'runesmith', run: at('runesmith', 2) },
    { hero: 'runeguard', run: at('runeguard', 2) },
    { hero: 'gambler', run: at('gambler', 3, { heroDiceRoll: 4 }), diceLock: 2 },
    { hero: 'aster', run: at('aster', 3), diceLock: 1 },
    { hero: 'cassen', run: at('cassen', 3, { commission: { kind: 'gold', dueWave: 4 } } as Partial<RunState>) },
  ];
  for (const c of cases) {
    it(`${c.hero}: the badge is the engine's countdown`, () => {
      const power = activePowers(c.run)[0]!;
      const cd = heroPowerCountdownOf(power, c.run, { spent: false, diceLock: c.diceLock ?? 0 });
      expect(cd).not.toBeNull();
      expect(cd).toEqual(heroPowerTurnCountdown(c.run, power.kind, { spent: false, lockTurns: c.diceLock ?? 0 }));
      const tally = heroPowerTallyOf(power, c.run, { spent: false, uses: 0, combatEnemyDeaths: 0, diceLock: c.diceLock ?? 0 });
      expect(tally ?? '', 'no "Nt" / "now" text pill').not.toMatch(/^\d+t$|^now$/);
      expect(renderToStaticMarkup(<TurnPips countdown={cd!} name={power.name} />)).toContain(`aria-label="${power.name}: `);
    });
  }
});
