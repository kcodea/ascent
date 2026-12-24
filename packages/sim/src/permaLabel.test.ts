import { describe, expect, it } from 'vitest';
import { combatSide, makeRng, simulate, type BoardMinion } from '@game/core';
import { CARD_INDEX, poolFor } from '@game/content';
import { createRun, reduce, type Action, type BoardCard, type RunState } from './index';

/**
 * R-PERMA-LABEL-01 + R-BOB-PERMANENT-01 (playtest report 2026-12-23: Bicycle Bob "doesnt say perma but it is perma",
 * and "it goes from bicycle bob to flowing monk in shop"). A permanent combat gain is listed under its giver.
 */
const bm = (cardId: string, sourceUid: string, over: Partial<BoardMinion> = {}): BoardMinion => {
  const d = CARD_INDEX[cardId]!;
  return { cardId, sourceUid, attack: d.attack, health: d.health, keywords: [...d.keywords], ...over } as unknown as BoardMinion;
};
const wall = (i: number, over: Partial<BoardMinion> = {}): BoardMinion => bm('sandbag', `s${i}`, { attack: 1, health: 60, keywords: [], ...over });
const foe: BoardMinion = { cardId: 'sandbag', attack: 20, health: 25, keywords: [] };
const side = () => combatSide({ tier: 6, poolIds: poolFor('set3').all.map((c) => c.id) });
/** Wolves Den dies into a board with one free slot: two of its three Wolves Overflow. */
const den = (...payers: BoardMinion[]): BoardMinion[] => [bm('wolvesden', 'wd'), ...payers, ...Array.from({ length: 6 - payers.length }, (_, i) => wall(i))];
const rowsOf = (board: BoardMinion[], seed = 7) => simulate(board, [foe], makeRng(seed), CARD_INDEX, side(), combatSide({ tier: 6 })).playerPermaBuffs ?? [];
const tough = { health: 60 };

describe('a permanent combat gain goes home under the name of what gave it', () => {
  it('Squatimus reads Squatimus, on every minion it paid', () => {
    const rows = rowsOf(den(bm('u3_squatimus', 'sq', tough))).filter((r) => r.label !== 'Target Dummy');
    expect(rows.length).toBeGreaterThan(1);
    expect(new Set(rows.map((r) => r.label))).toEqual(new Set(['Squatimus']));
    for (const r of rows) expect([r.attack, r.health]).toEqual([6, 8]); // two Overflows of +3/+4
  });

  it('two givers on one minion are two rows, and the rows add up to the gain', () => {
    let both = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const rows = rowsOf(den(bm('u3_squatimus', 'sq', tough), bm('monk', 'mk', tough)), seed);
      for (const uid of new Set(rows.map((r) => r.sourceUid))) {
        const mine = rows.filter((r) => r.sourceUid === uid && r.label !== 'Target Dummy');
        expect(mine.find((r) => r.label === 'Squatimus'), 'Squatimus pays everyone').toMatchObject({ attack: 6, health: 8 });
        if (mine.some((r) => r.label === 'Flowing Monk')) { both++; expect(mine.length).toBe(2); }
        expect(mine.every((r) => r.label !== undefined), 'no nameless row').toBe(true);
      }
    }
    expect(both).toBeGreaterThan(0);
  });

  it('the run card in the next Shop lists Squatimus, never Flowing Monk', () => {
    const card = (uid: string, cardId: string, over: Partial<BoardCard> = {}): BoardCard => {
      const d = CARD_INDEX[cardId]!;
      return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false, ...over };
    };
    let s = { ...createRun(1), setId: 'set3', phase: 'recruit', tier: 6, board: [
      card('wd', 'wolvesden', { health: 1 }), card('sq', 'u3_squatimus', { health: 900 }),
      ...['dw_brunni', 'dw_coinfire', 'dw_pimm', 'e3_frank', 'k_kobe'].map((id, i) => card(`m${i}`, id, { health: 900 })),
    ] } as RunState;
    let paid = false;
    for (let round = 0; round < 4 && !paid; round++) {
      for (const type of ['faceOmen', 'settleCombat', 'resolveCombat']) s = reduce(s, { type } as Action);
      const sources = s.board.flatMap((c) => c.buffs ?? []).map((b) => b.source);
      expect(sources).not.toContain('Flowing Monk');
      paid = sources.includes('Squatimus');
    }
    expect(paid, 'the Den died and Squatimus paid').toBe(true);
  });
});

describe('Bicycle Bob gives stats for good', () => {
  const bob = (): BoardMinion[] => den(bm('u3_bicyclebob', 'bob', tough), bm('u3_poochy', 'pup', { health: 60, keywords: [] }));
  it("a combat Overflow goes home on the minion it picked, under Bicycle Bob's name", () => {
    const rows = Array.from({ length: 12 }, (_, i) => rowsOf(bob(), i + 1)).flat().filter((r) => r.label !== 'Target Dummy');
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.sourceUid === 'pup' && r.label === 'Bicycle Bob')).toBe(true);
  });
  it('an Engraved minion keeps it, under Bicycle Bob\'s name', () => {
    const board = bob().map((m) => (m.sourceUid === 'pup' ? { ...m, keywords: ['EG'] as BoardMinion['keywords'] } : m));
    const rows = Array.from({ length: 12 }, (_, i) => rowsOf(board, i + 1)).flat().filter((r) => r.sourceUid === 'pup');
    expect(rows.length).toBeGreaterThan(0);
    expect(new Set(rows.map((r) => r.label))).toEqual(new Set(['Bicycle Bob']));
  });
});
