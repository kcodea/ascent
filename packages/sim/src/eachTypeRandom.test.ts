import { describe, expect, it } from 'vitest';
import { combatSide, makeRng, simulate, type BoardMinion, type EffectDef } from '@game/core';
import { CARD_INDEX } from '@game/content';
import { createRun, type BoardCard, type RunState } from './index';
import { ALE_IDS, bannerRecipientsOf, fireShopRally, fireShopUnitedFront, noteSpellCast, onePerTribeTargets } from './recruit';

/**
 * R-ONE-PER-TRIBE-RANDOM-01 (owner 2026-12-16: "we want the 'a minion of each type' mechanic to be random, not left most").
 * Over many seeds each of two same-type minions must be picked sometimes, exactly one of them every time, and the same
 * seed must pick the same one.
 */
const SEEDS = Array.from({ length: 60 }, (_, i) => i + 1);
const BRACKUS: EffectDef = { on: 'onAttack', do: 'onRallyBuffOnePerTribe', params: { attack: 10, health: 10, selfOnly: true, fixed: true } };
const m = (cardId: string, over: Partial<BoardMinion> = {}): BoardMinion => ({ cardId, attack: 1, health: 900, keywords: [], ...over }) as BoardMinion;
const body = (uid: string, cardId: string): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false };
};
const shop = (seed: number, cards: [string, string][], over: Partial<RunState> = {}): RunState =>
  ({ ...createRun(seed, 'drakko'), phase: 'recruit', board: cards.map(([u, c]) => body(u, c)), ...over }) as RunState;
const gained = (s: RunState): string[] => s.board.filter((c) => c.attack > CARD_INDEX[c.cardId]!.attack).map((c) => c.uid);

/** `pick(seed)` names the buffed ids. Exactly one of L / R every time, both seen across seeds, stable per seed. */
function expectRandom(pick: (seed: number) => string[]): void {
  const seen = { L: 0, R: 0 };
  for (const seed of SEEDS) {
    const got = pick(seed);
    expect(pick(seed), `seed ${seed} repeats`).toEqual(got);
    const of = got.filter((u) => u === 'L' || u === 'R');
    expect(of, `seed ${seed}: one of the two`).toHaveLength(1);
    seen[of[0] as 'L' | 'R']++;
  }
  expect(seen.L, 'the left one is picked sometimes').toBeGreaterThan(10);
  expect(seen.R, 'the right one is picked sometimes').toBeGreaterThan(10);
}

/** Who the FIRST batch of buffs from `source` reaches in a fight, named by board position (the attacker's own excluded). */
function firstPicks(board: BoardMinion[], names: string[], source: number, seed: number): string[] {
  const r = simulate(board, [m('drummer', { health: 60 })], makeRng(seed), CARD_INDEX);
  const uids = r.initial.player.map((x) => x.uid);
  const first = r.events.findIndex((e) => e.type === 'buff' && e.source === uids[source]);
  expect(first).toBeGreaterThanOrEqual(0);
  const out: string[] = [];
  for (let i = first; i < r.events.length; i++) {
    const e = r.events[i]!;
    if (e.type === 'attack') break;
    if (e.type === 'buff' && e.source === uids[source] && e.target !== uids[source]) out.push(names[uids.indexOf(e.target)]!);
  }
  return out;
}

describe('"a minion of each type" is random (R-ONE-PER-TRIBE-RANDOM-01)', () => {
  it('Standard Bearer in combat', () => {
    expectRandom((s) => firstPicks([m('dw_orin'), m('n2_standardbearer', { keywords: ['RL'] }), m('dw_orin')], ['L', 'B', 'R'], 1, s));
  });

  it('the Brackus with the Ancient of Bonds Rally in combat', () => {
    const src = m('n2_fatecarver', { keywords: ['RL'], grantedEffects: [BRACKUS] } as Partial<BoardMinion>);
    expectRandom((s) => firstPicks([m('dw_orin'), src, m('dw_orin')], ['L', 'B', 'R'], 1, s));
  });

  it('United Front at Start of Combat', () => {
    expectRandom((seed) => {
      const r = simulate([m('dw_orin'), m('pack'), m('dw_orin')], [m('drummer', { health: 60 })], makeRng(seed), CARD_INDEX,
        combatSide({ tier: 4, questMods: { unitedFront: 4 } }), combatSide({ tier: 1 }));
      const uids = r.initial.player.map((x) => x.uid);
      const got = r.events.flatMap((e) => (e.type === 'buff' && e.attack === 4 && e.health === 4 ? [['L', 'P', 'R'][uids.indexOf(e.target)]!] : []));
      expect(got, 'the only Beast always collects').toContain('P');
      return got;
    });
  });

  it('a Shop Rally (Standard Bearer)', () => {
    expectRandom((seed) => {
      const s = shop(seed, [['L', 'dw_orin'], ['B', 'n2_standardbearer'], ['R', 'dw_orin']]);
      fireShopRally(s, s.board[1]!);
      return gained(s);
    });
  });

  it('the Great Pot / Shared Table pick', () => {
    expectRandom((seed) => {
      const s = shop(seed, [['L', 'dw_orin'], ['P', 'pack'], ['R', 'dw_orin']], { runeSharedTable: { attack: 2, health: 2 } });
      noteSpellCast(s, CARD_INDEX[ALE_IDS[0]!]!);
      expect(gained(s), 'the only Beast always collects').toContain('P');
      return gained(s);
    });
  });

  it('the Five Banners / United Front pick in the Shop', () => {
    expectRandom((seed) => {
      const s = shop(seed, [['L', 'dw_orin'], ['R', 'dw_orin']], { spellsCast: 3 });
      fireShopUnitedFront(s);
      return gained(s);
    });
  });

  it('picks again on each trigger, and returns the picks in board order', () => {
    const s = shop(5, [['L', 'dw_orin'], ['P', 'pack'], ['R', 'dw_orin'], ['A', 'n2_paragon']]);
    const runs = Array.from({ length: 40 }, () => bannerRecipientsOf(s).map((c) => c.uid).join(''));
    expect(new Set(runs)).toEqual(new Set(['LPA', 'PRA']));
    const rng = makeRng(5);
    const pots = Array.from({ length: 40 }, () => onePerTribeTargets(s.board, rng).map((c) => c.uid).join(''));
    expect(new Set(pots)).toEqual(new Set(['LPA', 'PRA']));
  });

  it('a lone minion of its type is always the pick', () => {
    for (const seed of SEEDS) {
      const s = shop(seed, [['L', 'dw_orin'], ['P', 'pack']]);
      expect(bannerRecipientsOf(s).map((c) => c.uid)).toEqual(['L', 'P']);
    }
  });
});
