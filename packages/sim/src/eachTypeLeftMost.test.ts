import { describe, expect, it } from 'vitest';
import { makeRng, simulate, type BoardMinion, type CombatEvent, type EffectDef } from '@game/core';
import { CARD_INDEX } from '@game/content';
import { createRun, type BoardCard, type RunState } from './index';
import { fireShopRally } from './recruit';

/**
 * R-ONE-PER-TRIBE-LEFTMOST-01 (owner 2026-12-16, "change to left most for those 3"). Standard Bearer, Paragon and Brackus
 * with the Ancient of Bonds drew a RANDOM minion of each type; every other "each type" effect takes the left-most.
 */
const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);
const BRACKUS: EffectDef = { on: 'onAttack', do: 'onRallyBuffOnePerTribe', params: { attack: 10, health: 10, selfOnly: true, fixed: true } };
const m = (cardId: string, over: Partial<BoardMinion> = {}): BoardMinion => ({ cardId, attack: 1, health: 900, keywords: [], ...over }) as BoardMinion;

/** Board positions (besides the attacker's own) buffed by `source` across the fight. `from` = count only after this point. */
function picks(board: BoardMinion[], source: number, seed: number, from?: (e: CombatEvent) => boolean): Set<number> {
  const r = simulate(board, [m('drummer', { health: 60 })], makeRng(seed), CARD_INDEX);
  const uids = r.initial.player.map((x) => x.uid);
  const out = new Set<number>();
  let on = !from;
  for (const e of r.events) {
    if (from?.(e)) on = true;
    if (on && e.type === 'buff' && e.source === uids[source] && e.target !== uids[source]) out.add(uids.indexOf(e.target));
  }
  return out;
}

describe('"a minion of each type" is the left-most (R-ONE-PER-TRIBE-LEFTMOST-01)', () => {
  it('Standard Bearer in combat', () => {
    const board = [m('dw_orin'), m('pack'), m('n2_standardbearer', { keywords: ['RL'] }), m('dw_orin'), m('pack')];
    for (const s of SEEDS) expect([...picks(board, 2, s)].sort(), `seed ${s}`).toEqual([0, 1]);
  });

  it('Paragon in combat', () => {
    const board = [m('dw_orin'), m('n2_paragon'), m('dw_orin'), m('pack', { keywords: ['RL'] })];
    for (const s of SEEDS) expect([...picks(board, 1, s)].sort(), `seed ${s}`).toEqual([0, 3]);
  });

  it('the Brackus with the Ancient of Bonds Rally in combat', () => {
    const board = [m('dw_orin'), m('dw_orin'), m('n2_fatecarver', { keywords: ['RL'], grantedEffects: [BRACKUS] } as Partial<BoardMinion>)];
    for (const s of SEEDS) expect([...picks(board, 2, s)], `seed ${s}`).toEqual([0]);
  });

  it('a Risen left-most minion is still the pick (the player report)', () => {
    // The left Dwarf cannot attack, so it dies to the first enemy swing and rises; the second Bearer attacks next.
    const board = [m('dw_orin', { attack: 0, health: 1, keywords: ['T', 'R'] }), m('n2_standardbearer', { keywords: ['RL'] }), m('n2_standardbearer', { keywords: ['RL'] }), m('dw_orin')];
    let seen = 0;
    for (const s of SEEDS) {
      const r = simulate(board, [m('drummer', { attack: 5, health: 200 })], makeRng(s), CARD_INDEX);
      const [left, , second, right] = r.initial.player.map((x) => x.uid);
      const rose = r.events.findIndex((e) => e.type === 'reborn' && e.target === left);
      const swing = r.events.findIndex((e, i) => i > rose && e.type === 'attack' && e.attacker === second);
      if (rose < 0 || swing < 0 || r.events.slice(rose, swing).some((e) => e.type === 'death' && e.target === left)) continue;
      const end = r.events.findIndex((e, i) => i > swing && e.type === 'attack');
      const hit = r.events.slice(swing, end < 0 ? undefined : end).flatMap((e) => (e.type === 'buff' && e.source === second ? [e.target] : []));
      expect(hit).toContain(left);
      expect(hit).not.toContain(right);
      seen++;
    }
    expect(seen, 'the fixture reached a Rally with the Risen Dwarf alive').toBeGreaterThan(10);
  });

  it('in the Shop, and it spends no random draw', () => {
    const body = (uid: string, cardId: string): BoardCard => {
      const d = CARD_INDEX[cardId]!;
      return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false };
    };
    for (const seed of SEEDS) {
      const s = { ...createRun(seed, 'drakko'), phase: 'recruit', board: [body('L', 'dw_orin'), body('B', 'n2_standardbearer'), body('R', 'dw_orin')] } as RunState;
      const cursor = s.rngCursor;
      fireShopRally(s, s.board[1]!);
      const atk = (uid: string): number => s.board.find((c) => c.uid === uid)!.attack - CARD_INDEX['dw_orin']!.attack;
      expect([atk('L'), atk('R')], `seed ${seed}`).toEqual([3, 0]);
      expect(s.rngCursor).toBe(cursor);
    }
  });
});
