import { describe, it, expect } from 'vitest';
import { stepProgress } from './cardText';
import { CARD_INDEX } from '@game/content';

describe('stepProgress', () => {
  it('Guel counts 1..4 then wraps (cyclic, per 4 spells)', () => {
    expect(stepProgress('guel', { spellProgress: 0 })).toEqual({ current: 0, total: 4 });
    expect(stepProgress('guel', { spellProgress: 1 })).toEqual({ current: 1, total: 4 });
    expect(stepProgress('guel', { spellProgress: 4 })).toEqual({ current: 4, total: 4 });
    expect(stepProgress('guel', { spellProgress: 5 })).toEqual({ current: 1, total: 4 });
  });
  it('Han Gover: Pummel (40) — the LIFETIME meter prints progress toward the NEXT payout, `total mod 40`, on every surface (carry-over ruling 2026-09-21); never a clamp at 40/40', () => {
    expect(stepProgress('dw3_hangover', {}), 'fresh').toEqual({ current: 0, total: 40, pummel: true });
    expect(stepProgress('dw3_hangover', { damageDealt: 27 })).toEqual({ current: 27, total: 40, pummel: true });
    expect(stepProgress('dw3_hangover', { damageDealt: 40 }), 'a crossing lands on 0/40').toEqual({ current: 0, total: 40, pummel: true });
    expect(stepProgress('dw3_hangover', { damageDealt: 47 }), '47 reads 7/40 in the shop and in combat').toEqual({ current: 7, total: 40, pummel: true });
    expect(stepProgress('dw3_hangover', { damageDealt: 80 })).toEqual({ current: 0, total: 40, pummel: true });
    expect(stepProgress('dw3_hangover', { damageDealt: 85 }), 'never clamped at 40/40 — live progress toward the multiple that pays next combat').toEqual({ current: 5, total: 40, pummel: true });
  });
  it('Goldvein: the lifetime meter prints `total mod 6` — 7 reads 1/6, never a clamp at 6/6', () => {
    expect(stepProgress('k3_goldvein', {}), 'fresh').toEqual({ current: 0, total: 6, pummel: true });
    expect(stepProgress('k3_goldvein', { damageDealt: 4 })).toEqual({ current: 4, total: 6, pummel: true });
    expect(stepProgress('k3_goldvein', { damageDealt: 6 }), 'a crossing lands on 0/6').toEqual({ current: 0, total: 6, pummel: true });
    expect(stepProgress('k3_goldvein', { damageDealt: 7 })).toEqual({ current: 1, total: 6, pummel: true });
    expect(stepProgress('k3_goldvein', { damageDealt: 13 })).toEqual({ current: 1, total: 6, pummel: true });
  });
  it('Spirit Pup clamps up to its one-time transform threshold', () => {
    const sp = stepProgress('spiritpup', { spellProgress: 3 });
    expect(sp?.total).toBeGreaterThan(0);
    expect(sp?.current).toBe(3);
    const done = stepProgress('spiritpup', { spellProgress: 999 });
    expect(done?.current).toBe(done?.total);
  });
  it('returns null for a continuous accumulator with no threshold (Grim — tally, no cap)', () => {
    // NB Kennelmaster (`kennel`) is NOT a pure accumulator — it also has Avenge (3), so it now shows the avenge
    // 0/N counter. Grim's Deathrattle tally has no threshold at all, so it stays null.
    expect(stepProgress('grim', { summonBonus: 5 })).toBeNull();
  });
  it('returns null for an unknown card', () => {
    expect(stepProgress('not-a-card', {})).toBeNull();
  });
  it('Flowing Monk counts overflows 1..5 then wraps (cyclic, improveEvery 5)', () => {
    expect(stepProgress('monk', { summonBonus: 0 })).toEqual({ current: 0, total: 5 });
    expect(stepProgress('monk', { summonBonus: 3 })).toEqual({ current: 3, total: 5 });
    expect(stepProgress('monk', { summonBonus: 5 })).toEqual({ current: 5, total: 5 });
    expect(stepProgress('monk', { summonBonus: 6 })).toEqual({ current: 1, total: 5 });
  });
  it('Crypt Drake counts ally attacks 1..2 then wraps (cyclic, every 2)', () => {
    expect(stepProgress('cryptdrake', { attackSeen: 0 })).toEqual({ current: 0, total: 2 });
    expect(stepProgress('cryptdrake', { attackSeen: 1 })).toEqual({ current: 1, total: 2 });
    expect(stepProgress('cryptdrake', { attackSeen: 2 })).toEqual({ current: 2, total: 2 });
    expect(stepProgress('cryptdrake', { attackSeen: 3 })).toEqual({ current: 1, total: 2 });
  });
  it('Cadence cards (endOfTurn + every) keep the cyclic N/every meter (it times the proc burst) and carry the turn pips', () => {
    // Frontdrake: every 3 turns. The meter is cyclic like every other: 1/3, 2/3, 3/3 (the firing turn), then 1/3.
    // Since 2026-12-03 (R-TEXT-TURN-PIPS-01) `Card` DRAWS the `turns` countdown as pips instead of the N/every text.
    const fd = (t: number) => { const sp = stepProgress('frontdrake', { eotTick: t })!; return [sp.current, sp.total, sp.turns]; };
    expect(fd(0)).toEqual([0, 3, { period: 3, turnsLeft: 2 }]);
    expect(fd(2)).toEqual([2, 3, { period: 3, turnsLeft: 0 }]); // fires at the end of this turn: every pip lit
    expect(fd(3)).toEqual([3, 3, { period: 3, turnsLeft: 2 }]);
    expect(fd(4)).toEqual([1, 3, { period: 3, turnsLeft: 1 }]);
    // Money Maker: every 2 turns.
    expect(stepProgress('moneymaker', { eotTick: 0 })).toMatchObject({ current: 0, total: 2, turns: { period: 2, turnsLeft: 1 } });
    expect(stepProgress('moneymaker', { eotTick: 1 })).toMatchObject({ current: 1, total: 2, turns: { period: 2, turnsLeft: 0 } });
    expect(stepProgress('moneymaker', { eotTick: 2 })).toMatchObject({ current: 2, total: 2, turns: { period: 2, turnsLeft: 1 } });
    // Nothing passed at all → no counter. (Combat passes `combatEotTick`, see turnPipsBadges.test.tsx.)
    expect(stepProgress('moneymaker', {})).toBeNull();
  });
  it('Tara clamps at her one-time ascend threshold (ascendAt 15)', () => {
    expect(stepProgress('tara', { ascendProgress: 10 })).toEqual({ current: 10, total: 15 });
    expect(stepProgress('tara', { ascendProgress: 15 })).toEqual({ current: 15, total: 15 });
    expect(stepProgress('tara', { ascendProgress: 25 })).toEqual({ current: 15, total: 15 });
  });
});

describe('no counter under a card prints a word (owner 2026-10-22)', () => {
  // "change rosey to our typical x/3 setup. we dont want to show 'refreshes' etc in our counter text"
  it('every card, at every meter value, reads as plain integers', () => {
    const offenders: string[] = [];
    for (const id of Object.keys(CARD_INDEX)) {
      for (const v of [0, 1, 2, 3, 4, 7, 13]) {
        const sp = stepProgress(id, {
          spellProgress: v, spiritTally: v, summonBonus: v, ascendProgress: v, eotTick: v, attackSeen: v, avengeSeen: v,
          bleedAttacks: v, goldTick: v, buyTick: v, playTick: v, shoutTick: v, soldProgress: v, orbitTick: v, rubyCastTick: v,
          damageDealt: v, goldSpentTurn: v,
        });
        const shown = sp ? sp.label ?? `${sp.current}/${sp.total}` : null;
        if (shown !== null && /[A-Za-z]/.test(shown)) offenders.push(`${id}@${v}: ${shown}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
