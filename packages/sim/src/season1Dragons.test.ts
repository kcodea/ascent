/**
 * SEASON 1 DRAGONS (owner planner 2026-12-21, set6 "Season 1", dev-only). Each changed card is a fork (`s6_<base>`), each
 * new card a fresh `s6_` id. One block per card: the numbers and text, then what the text says it does, through the real
 * reducer wherever an action exists.
 */
import { describe, expect, it } from 'vitest';
import type { CardDef } from '@game/core';
import { CARD_INDEX, EQUIPMENT_INDEX, poolFor } from '@game/content';
import { createRun, reduce, type Action, type BoardCard, type RunState } from './index';
import { dragonTargetExtraCasts, mintRubies, spellCasts } from './recruit';
import { settleMinionQuests } from './minionQuest';

const body = (uid: string, cardId: string, over: Partial<BoardCard> = {}): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false, ...over } as BoardCard;
};
const act = (s: RunState, a: Action): RunState => reduce(s, a) as RunState;
const run = (over: Partial<RunState> = {}): RunState =>
  ({ ...createRun(7, undefined, 'ascent', undefined, 'set6'), phase: 'recruit', embers: 60, tier: 6, hand: [], board: [], discover: undefined, discoverQueue: undefined, ...over } as RunState);

const FORKS: Record<string, { tier: number; attack: number; health: number; tribe2?: string; name: string }> = {
  d2_spark: { tier: 1, attack: 2, health: 2, name: 'Spark' },
  d2_sparkscale: { tier: 3, attack: 2, health: 4, name: 'Sparkscale' },
  d2_chorus: { tier: 2, attack: 2, health: 3, name: 'Chorus Drake' },
  d2_scalechanter: { tier: 3, attack: 4, health: 2, name: 'Earthbreaker' },
  d3_choosey: { tier: 4, attack: 4, health: 5, tribe2: 'beast', name: 'Picky Dragon' },
  d2_flamebeat: { tier: 4, attack: 6, health: 5, name: 'Flamebeat Drake' },
  d2_sunscale: { tier: 5, attack: 6, health: 8, name: 'Sunscale' },
  d2_flashover: { tier: 6, attack: 7, health: 7, name: 'Smolder' },
  d3_vellum: { tier: 7, attack: 12, health: 8, name: 'Vellum' },
};
const NEW = ['s6_suulomades', 's6_eugie'];

describe('Season 1 Dragons: the pool', () => {
  it('poolFor(set6) holds every fork and new card, and none of the forked bases', () => {
    const ids = new Set(poolFor('set6').all.map((c) => c.id));
    for (const b of Object.keys(FORKS)) {
      expect(ids.has(`s6_${b}`), `fork of ${b}`).toBe(true);
      expect(ids.has(b), `base ${b} excluded`).toBe(false);
    }
    for (const id of NEW) expect(ids.has(id), id).toBe(true);
    const buyable = new Set(poolFor('set6').buyable.map((c) => c.id));
    for (const id of NEW) expect(buyable.has(id), `${id} is drawable`).toBe(true);
  });
  it('the bases are untouched and still sell in Cascades', () => {
    const cascades = new Set(poolFor('set5').all.map((c) => c.id));
    for (const b of Object.keys(FORKS)) expect(cascades.has(b), b).toBe(true);
    expect(CARD_INDEX['d2_flashover']!.name).toBe('Suulo');
    expect(CARD_INDEX['d2_spark']!.health).toBe(1);
    expect(CARD_INDEX['d3_choosey']!.tribe2).toBeUndefined();
    expect(EQUIPMENT_INDEX['royal_edict']!.baseCost).toBe(2);
  });
  it('every fork has the season numbers; text carries no em dash and no "--"', () => {
    for (const [b, want] of Object.entries(FORKS)) {
      const d = CARD_INDEX[`s6_${b}`]!;
      expect([d.name, d.tier, d.attack, d.health, d.tribe, d.tribe2], b).toEqual([want.name, want.tier, want.attack, want.health, 'dragon', want.tribe2]);
    }
    for (const d of [...Object.keys(FORKS).map((b) => CARD_INDEX[`s6_${b}`]!), ...NEW.map((id) => CARD_INDEX[id]!)]) {
      for (const t of [d.text, d.goldenText ?? '']) expect(/—|--|Oath|climb/.test(t), `${d.id}: ${t}`).toBe(false);
    }
  });
  it('the unchanged-text forks keep the base effect; Smolder still evolves into Flashover', () => {
    for (const b of ['d2_spark', 'd2_sparkscale', 'd2_chorus', 'd2_scalechanter', 'd3_choosey', 'd2_flamebeat', 'd2_sunscale', 'd2_flashover']) {
      const f = CARD_INDEX[`s6_${b}`]!, o = CARD_INDEX[b]!;
      expect([f.effects, f.text, f.goldenText, f.quest], b).toEqual([o.effects, o.text, o.goldenText, o.quest]);
    }
    expect(CARD_INDEX['s6_d2_flashover']!.quest?.reward).toEqual({ kind: 'evolve', into: 'd2_flashover_lit' });
  });
});

describe('Earthbreaker (fork): Rune of Earthquaking still makes it trigger twice', () => {
  it('a Shop spell gives your Dragons +2/+2, twice with Earthquaking', () => {
    const cast = (quake: boolean): BoardCard => {
      let s = run({ board: [body('e', 's6_d2_scalechanter'), body('d', 's6_d2_spark')], hand: [body('g', 'sharedspirit')] });
      if (quake) s = { ...s, questFlags: { ...(s.questFlags ?? {}), runeEarthquaking: true } };
      s = act(s, { type: 'play', uid: 'g' } as Action);
      return s.board.find((c) => c.uid === 'e')!;
    };
    const e0 = CARD_INDEX['s6_d2_scalechanter']!;
    const plain = cast(false), quake = cast(true);
    // Shared Spirit also buffs a random minion, so read only the Earthbreaker entries of the itemized buffs (an entry sums its grants).
    const grant = (c: BoardCard): number => c.buffs?.filter((b) => b.source === 'Earthbreaker').reduce((n, b) => n + b.attack, 0) ?? 0;
    expect(grant(plain), 'one trigger').toBe(2);
    expect(grant(quake), 'two triggers').toBe(4);
    expect(plain.attack).toBeGreaterThanOrEqual(e0.attack + 2);
    expect(quake.buffs?.find((b) => b.source === 'Earthbreaker')?.count, 'two grants').toBe(2);
  });
});

describe('Vellum (fork): Royal Edict (1) improves Shop spells by +3/+3', () => {
  const armed = (golden = false): RunState => {
    let s = act(run({ hand: [body('v', 's6_d3_vellum', { golden })] }), { type: 'play', uid: 'v', toIndex: 0 } as Action);
    const gold = s.embers;
    const sp = { ...(s.spellBonus ?? { attack: 0, health: 0 }) };
    s = act(s, { type: 'activateEquipment' } as Action);
    expect(s.embers, 'paid 1 Gold').toBe(gold - 1);
    const g = golden ? 2 : 1;
    expect(s.spellBonus, 'Shop spells improved').toEqual({ attack: sp.attack + 3 * g, health: sp.health + 3 * g });
    return s;
  };
  it('the Equipment def: 1 Gold, +3/+3 (Gilded +6/+6), the card names it', () => {
    const eq = EQUIPMENT_INDEX['s6_royal_edict']!;
    expect([eq.name, eq.baseCost, eq.params, eq.gildedParams]).toEqual(['Royal Edict', 1, { attack: 3, health: 3, count: 1, extra: 1 }, { attack: 6, health: 6, count: 1, extra: 2 }]);
    expect(CARD_INDEX['s6_d3_vellum']!.effects[0]).toMatchObject({ on: 'equip', params: { equipmentId: 's6_royal_edict' } });
  });
  it('the next Shop spell casts twice, then back to once', () => {
    let s = armed();
    s = { ...s, hand: [body('c1', 'sharedspirit'), body('c2', 'sharedspirit')] };
    let before = s.spellsCast;
    s = act(s, { type: 'play', uid: 'c1' } as Action);
    expect(s.spellsCast - before).toBe(2);
    before = s.spellsCast;
    s = act(s, { type: 'play', uid: 'c2' } as Action);
    expect(s.spellsCast - before).toBe(1);
  });
  it('Gilded: +6/+6 and the next Shop spell casts 3 times', () => {
    let s = armed(true);
    s = { ...s, hand: [body('c1', 'sharedspirit')] };
    const before = s.spellsCast;
    s = act(s, { type: 'play', uid: 'c1' } as Action);
    expect(s.spellsCast - before).toBe(3);
  });
});

describe('Suulomades: targeted spells cast on Dragons from hand cast an additional time', () => {
  const shatterOn = (board: BoardCard[], targetUid: string, hand: BoardCard[] = [body('sp', 'shatter')]): number => {
    const s = run({ board, hand });
    const after = act(s, { type: 'play', uid: 'sp', targetUid } as Action);
    expect(after).not.toBe(s);
    return after.spellsCast - s.spellsCast;
  };
  it('a targeted Shop spell on a Dragon casts twice; on a non-Dragon once; without Suulomades once', () => {
    const su = (): BoardCard => body('su', 's6_suulomades');
    expect(shatterOn([su(), body('d', 's6_d2_spark')], 'd'), 'on a Dragon').toBe(2);
    expect(shatterOn([su(), body('n', 'sandbag')], 'n'), 'on a non-Dragon').toBe(1);
    expect(shatterOn([body('d', 's6_d2_spark')], 'd'), 'no Suulomades').toBe(1);
    expect(shatterOn([su()], 'su'), 'on itself (a Dragon)').toBe(2);
  });
  it('Gilded adds 2; two copies add 1 each; a dual-type Dragon counts', () => {
    expect(shatterOn([body('su', 's6_suulomades', { golden: true }), body('d', 's6_d2_spark')], 'd')).toBe(3);
    expect(shatterOn([body('su', 's6_suulomades'), body('su2', 's6_suulomades'), body('d', 's6_d2_spark')], 'd')).toBe(3);
    expect(shatterOn([body('su', 's6_suulomades'), body('p', 's6_d3_choosey')], 'p'), 'Picky Dragon is Dragon/Beast').toBe(2);
  });
  it('an untargeted spell never multiplies', () => {
    const s = run({ board: [body('su', 's6_suulomades'), body('d', 's6_d2_spark')], hand: [body('g', 'sharedspirit')] });
    const after = act(s, { type: 'play', uid: 'g' } as Action);
    expect(after.spellsCast - s.spellsCast).toBe(1);
    expect(dragonTargetExtraCasts(s, undefined)).toBe(0);
    expect(spellCasts(s, CARD_INDEX['sharedspirit']!)).toBe(1);
  });
  it('a Ruby (a targeted spell) cast on a Dragon lands twice', () => {
    const land = (withSu: boolean): number => {
      const board = [...(withSu ? [body('su', 's6_suulomades')] : []), body('d', 's6_d2_spark')];
      const s = run({ board, hand: [body('r', 'ruby', { attack: 1, health: 1 })] });
      const before = s.board.find((c) => c.uid === 'd')!.health;
      const after = act(s, { type: 'play', uid: 'r', targetUid: 'd' } as Action);
      return after.board.find((c) => c.uid === 'd')!.health - before;
    };
    expect(land(false)).toBe(1);
    expect(land(true)).toBe(2);
  });
});

describe('Eugie: Quest, add 7 cards to your hand; Reward, a random Shout minion', () => {
  const eugie = (progress: number, over: Partial<BoardCard> = {}): BoardCard =>
    body('eu', 's6_eugie', { minionQuestOwner: 'eu', minionQuestProgress: progress, ...over });
  it('the card: Tier 1 Dragon/Dwarf 3/2 with the gainCard Quest', () => {
    const d: CardDef = CARD_INDEX['s6_eugie']!;
    expect([d.tier, d.tribe, d.tribe2, d.attack, d.health]).toEqual([1, 'dragon', 'dwarf', 3, 2]);
    expect(d.quest).toEqual({ goal: { kind: 'gainCard', count: 7 }, reward: { kind: 'randomMinion', filter: 'shout' } });
  });
  it('arms when played, then every card reaching the hand counts (a Ruby mint, a purchase)', () => {
    let s = act(run({ tier: 1, hand: [body('eu', 's6_eugie')] }), { type: 'play', uid: 'eu', toIndex: 0 } as Action);
    const at = (): number => s.board.find((c) => c.uid === 'eu')!.minionQuestProgress ?? 0;
    expect(at(), 'armed at 0').toBe(0);
    mintRubies(s, 3);
    expect(at(), 'three Rubies').toBe(3);
    const offer = s.shop.find((o) => !CARD_INDEX[o.cardId]?.spell)!;
    s = act(s, { type: 'buy', uid: offer.uid } as Action);
    expect(at(), 'a bought minion reaches the hand').toBe(4);
  });
  it('the 7th card pays a random Shout minion at or below the Shop tier, once', () => {
    const s = run({ tier: 3, board: [eugie(6)], hand: [] });
    mintRubies(s, 1);
    expect(s.board[0]!.minionQuestProgress).toBe(7);
    settleMinionQuests(s, { shop: true, tripleReward: () => {} });
    const got = s.hand.filter((c) => !CARD_INDEX[c.cardId]?.ruby);
    expect(got).toHaveLength(1);
    const d = CARD_INDEX[got[0]!.cardId]!;
    expect(d.effects.some((e) => e.on === 'onPlay'), `${d.id} is a Shout minion`).toBe(true);
    expect(d.tier).toBeLessThanOrEqual(3);
    expect(s.board[0]!.minionQuestDone).toBe(true);
    // The reward's own card does not count (a paid Quest is not armed), and it never pays twice.
    expect(s.board[0]!.minionQuestProgress).toBe(7);
    settleMinionQuests(s, { shop: true, tripleReward: () => {} });
    expect(s.hand.filter((c) => !CARD_INDEX[c.cardId]?.ruby)).toHaveLength(1);
  });
  it('Gilded: two Shout minions', () => {
    const s = run({ tier: 3, board: [eugie(7, { golden: true })], hand: [] });
    settleMinionQuests(s, { shop: true, tripleReward: () => {} });
    expect(s.hand).toHaveLength(2);
    for (const c of s.hand) expect(CARD_INDEX[c.cardId]!.effects.some((e) => e.on === 'onPlay'), c.cardId).toBe(true);
  });
  it('same seed, same Shout minion', () => {
    const pick = (): string => {
      const s = run({ tier: 4, board: [eugie(7)], hand: [] });
      settleMinionQuests(s, { shop: true, tripleReward: () => {} });
      return s.hand[0]!.cardId;
    };
    expect(pick()).toBe(pick());
  });
});
