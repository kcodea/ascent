import { describe, it, expect } from 'vitest';
import { combatSide, makeRng, simulate, type BoardMinion, type CombatEvent } from '@game/core';
import { CARD_INDEX } from '@game/content';
import { createRun, type BoardCard, type RunState } from './index';
import { fireRecruitDeathrattlesForTest } from './recruit';

/**
 * R-ECHOKW-01 (owner 2026-12-06): "Change wolvie to be different beast so it cannot give another wolvie rise".
 * Wolvie's Echo never targets another Wolvie (plain or Gilded), in the Shop or in combat, so two Wolvies cannot
 * hand Rise back and forth.
 */

const bc = (uid: string, cardId: string, over: Partial<BoardCard> = {}): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false, ...over } as BoardCard;
};
const shop = (board: BoardCard[], seed: number): RunState =>
  ({ ...createRun(5, 'warden', 'ascent', undefined, 'set2'), phase: 'recruit', embers: 30, board, hand: [], rngCursor: seed } as RunState);
const on = (s: RunState, uid: string) => s.board.find((c) => c.uid === uid)!;

const bm = (cardId: string, uid: string, attack: number, health: number, extra: Partial<BoardMinion> = {}): BoardMinion =>
  ({ cardId, attack, health, sourceUid: uid, keywords: [...(CARD_INDEX[cardId]?.keywords ?? [])], ...extra });
const wall = { cardId: 'sandbag', attack: 60, health: 40000 };
const sim = (player: BoardMinion[], seed: number) =>
  simulate(player, [wall], makeRng(seed), CARD_INDEX, combatSide({ tier: 6, tribes: ['beast'] }), combatSide({ tier: 1 }));
const riseGrants = (r: ReturnType<typeof simulate>) =>
  r.events.filter((e): e is Extract<CombatEvent, { type: 'keyword' }> => e.type === 'keyword' && e.keyword === 'R');

describe('Wolvie never gives another Wolvie Rise (owner 2026-12-06)', () => {
  it('SHOP: with another Wolvie and a non-Wolvie Beast, the non-Wolvie always takes Rise', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const s = shop([bc('w', 'b2_wolvie'), bc('w2', 'b2_wolvie'), bc('a', 'alley')], seed);
      fireRecruitDeathrattlesForTest(s, on(s, 'w'));
      expect(on(s, 'w2').keywords, `seed ${seed}`).not.toContain('R');
      expect(on(s, 'a').keywords, `seed ${seed}`).toContain('R');
    }
  });

  it('SHOP: only Wolvies besides it (plain and Gilded) means nothing happens; Gilded Wolvie skips Wolvies too', () => {
    const s = shop([bc('w', 'b2_wolvie'), bc('w2', 'b2_wolvie'), bc('g', 'b2_wolvie', { golden: true })], 1);
    fireRecruitDeathrattlesForTest(s, on(s, 'w'));
    expect(on(s, 'w2').keywords).not.toContain('R');
    expect(on(s, 'g').keywords).not.toContain('R');
    const t = shop([bc('g', 'b2_wolvie', { golden: true }), bc('w2', 'b2_wolvie'), bc('a', 'alley'), bc('b', 'alley')], 3);
    fireRecruitDeathrattlesForTest(t, on(t, 'g'));
    expect(on(t, 'w2').keywords).not.toContain('R');
    expect(['a', 'b'].filter((u) => on(t, u).keywords.includes('R')).length).toBe(2);
  });

  it('COMBAT: a dying Wolvie never grants Rise to another Wolvie', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const r = sim([bm('b2_wolvie', 'W1', 3, 1), bm('b2_wolvie', 'W2', 3, 900), bm('alley', 'A', 1, 900)], seed);
      const wolvies = new Set(r.initial.player.filter((m) => m.cardId === 'b2_wolvie').map((m) => m.uid));
      const cat = r.initial.player.find((m) => m.cardId === 'alley')!.uid;
      const grants = riseGrants(r);
      expect(grants.some((g) => wolvies.has(g.target)), `seed ${seed}`).toBe(false);
      expect(grants.some((g) => g.target === cat), `seed ${seed}: the Beast still gets it`).toBe(true);
    }
  });
});
