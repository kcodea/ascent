/**
 * A GILDED MERGE PRINTS ITS NEW VALUE (owner rulings 2026-12-01: R-GILD-STATS-01, R-GILD-SUM-02 and the "rubies and that
 * style 'carrying' buff" add-on). Every copy's growth, Rubies and carried bonuses now combine into the Gilded minion,
 * and the card must show the merged value on BOTH text chains: the board / hand / Shop chain (`instView`) and the combat
 * chain (`liveCardText` with the body's fields, exactly as `Unit.tsx` passes them). An improver that reads
 * `(base + accrual) x golden` stores a half-count accrual; the printed text must still be a whole number.
 */
import { describe, it, expect } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { createRun, reduce, type BoardCard, type RunState } from '@game/sim';
import { instView, liveCardText, type LiveTextParams } from './instView';

type Field = 'summonBonus' | 'overflowBonus' | 'hpGrantBonus';
const mk = (cardId: string, uid: string, over: Partial<BoardCard> = {}): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false, ...over };
};
/** Three copies in hand, combined by an unrelated buy (so no copy's own trigger moves another's accrual). */
const tripleOf = (cardId: string, copies: Partial<BoardCard>[]): BoardCard => {
  const s0 = { ...createRun(1), phase: 'recruit', embers: 60, board: [], tier: 6, shop: [{ uid: 'o1', cardId: 'alley' }],
    hand: copies.map((o, i) => mk(cardId, `c${i}`, o)) } as RunState;
  const s = reduce(s0, { type: 'buy', uid: 'o1' });
  const g = [...s.hand, ...s.board].find((c) => c.cardId === cardId && c.golden);
  expect(g, `${cardId}: the triple produced a golden`).toBeDefined();
  return g!;
};
const accrued = (field: Field, values: number[]): Partial<BoardCard>[] => values.map((v) => ({ [field]: v }));

const combatText = (g: BoardCard): string => {
  const t = liveCardText(g.cardId, {
    tier: 6, golden: true, spellBonus: 0, spellBonusH: 0, frontToBackBonus: 0, spellsThisTurn: 0, spellsCast: 0,
    deathrattlesTriggered: 0, summonBonus: g.summonBonus, overflowBonus: g.overflowBonus, hpGrantBonus: g.hpGrantBonus,
  } as LiveTextParams);
  return t.goldenText ?? t.text;
};
const boardText = (g: BoardCard): string => { const v = instView(g, 6); return v.goldenText ?? v.text; };

describe('a Gilded improver prints Gilded value + every copy\'s growth on both chains (R-GILD-SUM-02)', () => {
  it('Kennelmaster +16, +10, +4 prints +29', () => {
    const g = tripleOf('kennel', accrued('summonBonus', [15, 9, 3]));
    expect(g.summonBonus).toBe(13.5);
    expect(boardText(g)).toContain('+29 Attack');
    expect(combatText(g)).toContain('+29 Attack');
  });

  it('Trophy Stalker +20, +15, +10 prints +40/+40', () => {
    const g = tripleOf('trophystalker', accrued('summonBonus', [15, 10, 5]));
    expect(boardText(g)).toContain('+40/+40');
    expect(combatText(g)).toContain('+40/+40');
  });

  const CASES: [string, Field, number[]][] = [
    ['kennel', 'summonBonus', [15, 9, 3]], ['d2_sovereign', 'summonBonus', [4, 2, 1]], ['b2_groveweaver', 'summonBonus', [6, 3, 2]],
    ['dm_broodwright', 'summonBonus', [5, 4, 2]], ['b2_florida', 'summonBonus', [3, 2, 0]], ['b2_beardsley', 'summonBonus', [3, 2, 0]],
    ['trophystalker', 'summonBonus', [15, 10, 0]], ['k_alchemist', 'summonBonus', [3, 2, 0]], ['packleader', 'summonBonus', [9, 3, 3]],
    ['mamabear', 'summonBonus', [6, 3, 0]], ['hunter', 'summonBonus', [5, 2, 0]], ['dm_chancellor', 'summonBonus', [3, 2, 0]],
    ['d2_sunscale', 'summonBonus', [6, 3, 0]], ['karthus', 'summonBonus', [9, 6, 3]], ['cryptdrake', 'summonBonus', [6, 4, 2]],
    ['thundeer', 'summonBonus', [30, 20, 10]], ['monk', 'summonBonus', [10, 5, 5]], ['sergeant', 'hpGrantBonus', [4, 2, 2]],
  ];
  for (const [id, field, values] of CASES) {
    it(`${id}: no half-count leaks into the printed text`, () => {
      const g = tripleOf(id, accrued(field, values));
      for (const t of [boardText(g), combatText(g)]) expect(t, t).not.toMatch(/\d\.\d/);
    });
  }
});

describe('a Gilded minion shows every copy\'s Rubies (owner add-on 2026-12-01)', () => {
  it('a Ruby-buffed copy plus two plain copies: the card shows the Ruby stats and its Ruby row', () => {
    const id = 'bronzewarden';
    const d = CARD_INDEX[id]!;
    const g = tripleOf(id, [{}, { attack: d.attack + 4, health: d.health + 4, buffs: [{ source: 'Ruby', attack: 4, health: 4, count: 1 }] }, {}]);
    const view = instView(g, 3);
    expect([view.attack, view.health]).toEqual([d.attack * 2 + 4, d.health * 2 + 4]);
    expect(view.buffs?.find((b) => b.source === 'Ruby')).toMatchObject({ attack: 4, health: 4 });
  });
});
