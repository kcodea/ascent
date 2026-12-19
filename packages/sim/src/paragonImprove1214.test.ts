import { describe, it, expect } from 'vitest';
import { combatSide, makeRng, simulate, type BoardMinion } from '@game/core';
import { CARD_INDEX } from '@game/content';
import { createRun, type RunState } from './index';
import { applyEndOfTurn } from './recruit';
import { summonBuffText } from '../../ui/src/cardText';

/**
 * PARAGON (owner 2026-12-14): "Whenever you trigger a Rally, give a minion of every type +3/+3 permanently.
 * Permanently improve this." The grant is (3 + this copy's accrual) x Gilded, and every Rally adds 3 to the accrual
 * (owner: the step is the base grant, and a fight's improvement carries home). One body in `ARENA_EFFECTS`, so the
 * fight and the Shop are tested against the same numbers.
 */
const bm = (cardId: string, uid: string, attack: number, health: number, extra: Partial<BoardMinion> = {}): BoardMinion => {
  const d = CARD_INDEX[cardId]!;
  return { cardId, sourceUid: uid, attack, health, keywords: [...d.keywords], ...extra } as unknown as BoardMinion;
};
const fight = (paragon: Partial<BoardMinion> = {}) => simulate(
  [bm('n2_paragon', 'P', 0, 400, paragon), bm('b2_packstrider', 'B', 5, 400, { keywords: ['RL'] } as Partial<BoardMinion>)],
  [{ cardId: 'sandbag', attack: 0, health: 9999 } as unknown as BoardMinion], makeRng(5), CARD_INDEX,
  combatSide({ tier: 6 }), combatSide({ tier: 1 }));
/** The Attack Paragon (slot 0) handed ITSELF on each Rally, in order. It is all types, so it is paid every time. */
const selfGrants = (r: ReturnType<typeof fight>): number[] =>
  (r.events.filter((e) => e.type === 'buff') as { target: string; source?: string; attack: number; health: number }[])
    .filter((b) => b.source === 'm0' && b.target === 'm0').map((b) => { expect(b.health).toBe(b.attack); return b.attack; });

const bc = (uid: string, cardId: string, over: Partial<RunState['board'][number]> = {}): RunState['board'][number] => {
  const def = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: def.tribe, attack: def.attack, health: def.health, keywords: [...def.keywords], golden: false, ...over } as RunState['board'][number];
};
const shop = (board: RunState['board']): RunState =>
  ({ ...createRun(3, 'warden'), phase: 'recruit', board, shopSpellsThisTurn: 1, runeLastingCadence: true } as RunState);

describe('Paragon in a fight: +3/+3, then +6/+6, then +9/+9', () => {
  it('each Rally gives the current grant and then improves it by 3', () => {
    const g = selfGrants(fight());
    expect(g.length, 'several Rallies fired').toBeGreaterThanOrEqual(3);
    expect(g.slice(0, 3)).toEqual([3, 6, 9]);
    g.forEach((v, i) => expect(v, `Rally ${i + 1}`).toBe(3 * (i + 1)));
  });

  it('a Gilded Paragon gives double: +6/+6, +12/+12, +18/+18', () => {
    expect(selfGrants(fight({ golden: true } as Partial<BoardMinion>)).slice(0, 3)).toEqual([6, 12, 18]);
  });

  it('the improvement carries home: the board card keeps what the fight earned', () => {
    const r = fight();
    const rallies = selfGrants(r).length;
    const carried = (r.playerSummonBonus ?? []).find((b) => b.sourceUid === 'P');
    expect(carried?.bonus, 'one +3 per Rally').toBe(3 * rallies);
  });

  it('a Paragon that already improved starts the fight from there', () => {
    expect(selfGrants(fight({ summonBonus: 6 } as Partial<BoardMinion>)).slice(0, 2)).toEqual([9, 12]);
  });
});

describe('Paragon in the Shop: the same numbers, and they stay', () => {
  it('a Shop Rally pays +3/+3 and improves; the next one pays +6/+6', () => {
    const s = shop([bc('a', 'd2_cinderchef'), bc('p', 'n2_paragon')]);
    const base = CARD_INDEX['n2_paragon']!;
    applyEndOfTurn(s);
    const p = (): RunState['board'][number] => s.board.find((c) => c.uid === 'p')!;
    expect([p().attack, p().health]).toEqual([base.attack + 3, base.health + 3]);
    expect(p().summonBonus, 'improved once').toBe(3);
    applyEndOfTurn(s);
    expect([p().attack, p().health]).toEqual([base.attack + 3 + 6, base.health + 3 + 6]);
    expect(p().summonBonus).toBe(6);
  });

  it('no Rally, no improvement', () => {
    const s = shop([bc('x', 'stray'), bc('p', 'n2_paragon')]);
    applyEndOfTurn(s);
    expect(s.board.find((c) => c.uid === 'p')!.summonBonus ?? 0).toBe(0);
  });
});

describe('Paragon prints what it gives right now', () => {
  it('the printed base is right until it improves, then the text carries the live grant', () => {
    expect(summonBuffText('n2_paragon', 0)).toBeNull();
    expect(summonBuffText('n2_paragon', 6)).toContain('{{+9/+9}}');
    expect(summonBuffText('n2_paragon', 6, true), 'Gilded doubles the live grant').toContain('{{+18/+18}}');
    expect(summonBuffText('n2_paragon', 6)).toContain('and improve this.'); // owner wording 2026-12-15
  });

  it('Standard Bearer shares the effect but never improves, in play or in print', () => {
    expect((CARD_INDEX['n2_standardbearer']!.effects[0]!.params as { improve?: number }).improve).toBeUndefined();
    expect(summonBuffText('n2_standardbearer', 6)).toBeNull();
  });
});
