import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import type { CardDestroyedConsequence, ShopStrikeConsequence, StatsChangedConsequence } from '@game/core';
import { createRun, reduceWithPresentation, type BoardCard, type RunState } from './index';
import { fireRallies, fireRecruitDeathrattlesForTest } from './recruit';

/**
 * SHOP DAMAGE HAS A HIT TO SHOW (R-FX-SHOP-STRIKE-01, owner 2026-12-26: "we need hit numbers and animations. Make sure to write this
 * into the oracle too for similar effects"). Every effect that damages your own minions in the Shop records each hit: who threw it,
 * who took it, how much, and which volley it was in; an End of Turn beat is told the same.
 */
const card = (uid: string, cardId: string, attack: number, health: number, golden = false): BoardCard =>
  ({ uid, cardId, tribe: CARD_INDEX[cardId]!.tribe, attack, health, keywords: [...CARD_INDEX[cardId]!.keywords], golden } as BoardCard);
const shop = (board: BoardCard[], over: Partial<RunState> = {}): RunState =>
  ({ ...createRun(5, 'warden', 'ascent', undefined, 'set8'), phase: 'recruit', embers: 30, board, hand: [], ...over } as RunState);
const strikes = (s: RunState) => s.recruitBuffFx.filter((r) => r.strike !== undefined).map((r) => [r.strike, r.sourceUid, r.targetUid, r.damage]);

describe('a Shop hit is recorded', () => {
  it('Fel Spikes: one volley, one hit for each non-Demon, and nobody else', () => {
    const s = shop([card('f', 'dm_felspikes', 4, 4), card('a', 'trainingdummy', 0, 20), card('d', 'dm_clerk', 1, 20), card('b', 'trainingdummy', 0, 20)]);
    fireRecruitDeathrattlesForTest(s, s.board[0]!);
    const amount = 20 - s.board.find((c) => c.uid === 'a')!.health;
    expect(amount).toBeGreaterThan(0);
    expect(strikes(s)).toEqual([[1, 'f', 'a', amount], [1, 'f', 'b', amount]]);
  });

  it('a Gilded Fel Spikes sprays twice for its own damage, never once for double, so what answers a hit answers each (R-FELSPIKES-GILD-SHOP-01)', () => {
    const gain = (golden: boolean) => {
      const s = shop([card('f', 'dm_felspikes', 4, 4, golden), card('a', 'trainingdummy', 0, 20), card('r', 'dm_radrachel', 8, 20)]);
      fireRecruitDeathrattlesForTest(s, s.board[0]!);
      return { hits: strikes(s), rachel: s.board.find((c) => c.uid === 'r')!.attack - 8 };
    };
    const plain = gain(false), gilded = gain(true);
    expect(plain.hits).toEqual([[1, 'f', 'a', 4]]);
    expect(gilded.hits).toEqual([[1, 'f', 'a', 4], [2, 'f', 'a', 4]]);
    expect(plain.rachel).toBeGreaterThan(0);
    expect(gilded.rachel).toBe(plain.rachel * 2);
  });

  it('a Gilded Gasket made to Rally: two volleys, in order', () => {
    const s = shop([card('g', 'dm_gasket', 4, 4, true), card('a', 'trainingdummy', 0, 20), card('b', 'trainingdummy', 0, 20)]);
    fireRallies(s);
    expect(strikes(s)).toEqual([[1, 'g', 'a', 2], [1, 'g', 'b', 2], [2, 'g', 'a', 2], [2, 'g', 'b', 2]]);
  });

  it('a minion the volley kills has its hit recorded too, and its own spray is a later volley', () => {
    const s = shop([card('g', 'dm_gasket', 4, 4), card('x', 'trainingdummy', 0, 1), card('b', 'trainingdummy', 0, 20)]);
    fireRallies(s);
    expect(s.board.map((c) => c.uid)).toEqual(['g', 'b']);
    expect(strikes(s)).toEqual([[1, 'g', 'x', 2], [1, 'g', 'b', 2]]);
  });
});

describe('End of Turn is told of it', () => {
  const eot = (over: Partial<RunState>, board: BoardCard[]) => reduceWithPresentation(shop(board, over), { type: 'faceOmen' } as never, true).batch?.events ?? [];
  it('a volley, then what it took from each minion', () => {
    const events = eot({ questRecurringEndOfTurn: ['triggerLeftmostEcho'] } as Partial<RunState>, [card('f', 'dm_felspikes', 4, 4), card('a', 'trainingdummy', 0, 20), card('x', 'trainingdummy', 0, 1)]);
    const volley = events.filter((e): e is ShopStrikeConsequence => e.type === 'shopStrike');
    expect(volley.map((v) => [v.sourceUid, v.cardId, v.hits])).toEqual([['f', 'dm_felspikes', ['a', 'x']]]);
    const taken = events.find((e): e is StatsChangedConsequence => e.type === 'statsChanged' && e.target.uid === 'a')!;
    expect(taken.struck).toBe(-taken.health);
    const died = events.find((e): e is CardDestroyedConsequence => e.type === 'cardDestroyed' && e.target.uid === 'x')!;
    expect(died.struck).toBe(taken.struck);
    expect(volley[0]!.sequence).toBeLessThan(taken.sequence);
  });
  it('two volleys each take their own', () => {
    const events = eot({ runeLastingCadence: true } as Partial<RunState>, [card('g', 'dm_gasket', 4, 4, true), card('a', 'trainingdummy', 0, 20)]);
    const told = events.flatMap<string | number>((e) => (e.type === 'shopStrike' ? ['volley'] : e.type === 'statsChanged' && e.struck ? [e.struck] : []));
    expect(told).toEqual(['volley', 2, 'volley', 2]);
  });
});

/** THE GUARD: no effect may take Health from a warband minion in the Shop without recording the hit. `landShopStrike` is the one place
 *  that does, and a self-damaging Beast (`woundAll`) records its own. A new bare subtraction fails here: send it through `landShopStrike`. */
it('every place the Shop takes Health from a minion records the hit', () => {
  const src = readFileSync(new URL('./recruit.ts', import.meta.url), 'utf8').split('\n');
  const bare = src.map((l) => l.trim()).filter((l) => /^\w+\.health\s*-=/.test(l));
  expect(bare).toEqual(['c.health -= damage;', 'c.health -= amount;']);
});
