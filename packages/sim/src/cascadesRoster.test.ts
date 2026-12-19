import { describe, it, expect } from 'vitest';
import { combatSide, makeRng, simulate, SPECIAL_RUBY_IDS, type BoardMinion, type CardDef, type CombatEvent } from '@game/core';
import { CARD_INDEX, EQUIPMENT_INDEX, poolFor } from '@game/content';
import { CONFIG, createRun, reduce, spellAttackBonus, spellHealthBonus, type Action, type BoardCard, type RunState } from './index';
import { equipmentCostOf } from './equipment';
import { fireRecruitDeathrattlesForTest } from './recruit';

/**
 * THE CASCADES ROSTER, PHASE 1 (owner roster plan 2026-11-29): what the membership moves and the card changes have to
 * DO in a Cascades run. The membership and count pins live in `packages/content/src/cascadesRoster.test.ts`.
 */

const body = (uid: string, cardId: string, over: Partial<BoardCard> = {}): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false, ...over };
};
const act = (s: RunState, a: Action): RunState => reduce(s, a) as RunState;
const run = (over: Partial<RunState> = {}): RunState =>
  ({ ...createRun(7, 'warden', 'ascent', undefined, 'set5'), phase: 'recruit', embers: 40, tier: 6, hand: [], board: [], shop: [], ...over } as RunState);
const at = (s: RunState, uid: string): BoardCard => s.board.find((c) => c.uid === uid)!;
const bm = (cardId: string, attack: number, health: number, extra: Partial<BoardMinion> = {}): BoardMinion =>
  ({ cardId, attack, health, keywords: [...(CARD_INDEX[cardId]?.keywords ?? [])], ...extra });
const summons = (events: CombatEvent[], cardId: string) =>
  events.flatMap((e) => (e.type === 'summon' && e.side === 'player' && e.minion.cardId === cardId ? [e.minion] : []));

describe('the joining Equip minions work in a Cascades run', () => {
  it('the run is a Cascades run', () => expect(run().setId).toBe('set5'));

  it('Vellum grants Royal Edict; using it costs 2 Gold and improves Shop spells by +2/+2', () => {
    let s = act(run({ hand: [body('v', 'd3_vellum')] }), { type: 'play', uid: 'v', toIndex: 0 });
    expect(s.equipment?.available.map((g) => g.equipmentId)).toEqual(['royal_edict']);
    const [gold, a, h] = [s.embers, spellAttackBonus(s), spellHealthBonus(s)];
    s = act(s, { type: 'activateEquipment' });
    expect(s.embers).toBe(gold - 2);
    expect([spellAttackBonus(s), spellHealthBonus(s)]).toEqual([a + 2, h + 2]);
  });

  it("Pourman grants the Keg; using it casts one real Dwarven Ale from Cascades' own spell pool", () => {
    let s = act(run({ hand: [body('p', 'dw3_pourman')] }), { type: 'play', uid: 'p', toIndex: 0 });
    expect(s.equipment?.available.map((g) => g.equipmentId)).toEqual(['pourmans_keg']);
    s = act(s, { type: 'activateEquipment' });
    expect(s.alesCastThisTurn ?? 0).toBe(1);
    expect(s.lastSpellCastId).toMatch(/^wo_/);
  });

  it('Titan Sculptor grants the Hammer; using it sets a friendly minion to 50/50 for 3 Gold', () => {
    let s = act(run({ hand: [body('sc', 'e3_sculptor')], board: [body('t', 'sandbag')] }), { type: 'play', uid: 'sc', toIndex: 1 });
    expect(s.equipment?.available.map((g) => g.equipmentId)).toEqual(['titan_hammer']);
    const gold = s.embers;
    s = act(s, { type: 'activateEquipment', targetUid: 't' } as Action);
    expect([at(s, 't').attack, at(s, 't').health, s.embers]).toEqual([50, 50, gold - 3]);
  });
});

describe('the three Equipment runes work in a Cascades run', () => {
  const forged = (id: string, over: Partial<RunState> = {}): RunState => act(
    { ...createRun(3, 'runesmith', 'ascent', CONFIG.defaultLine, 'set5'), wave: 7, tier: 6, phase: 'recruit', embers: 40, runeforgeOffer: [id], ...over } as RunState,
    { type: 'buyRune', index: 0 },
  );

  it.each([1, 2, 3, 4, 5, 6, 7])('Empty Hands Discovers Equip minions Cascades sells (seed %i); the pick costs 0', (seed) => {
    let s = forged('rune_empty_hands', { rngCursor: seed * 7919 });
    expect(s.discover?.length, 'something to Discover').toBeGreaterThan(0);
    // The seventeen Equip minions Cascades sells (pinned by id in content's cascadesRoster.test.ts).
    const sold = new Set(poolFor('set5').buyable.filter((c) => c.effects.some((e) => e.on === 'equip')).map((c) => c.id));
    expect(sold.size).toBe(17);
    for (const id of s.discover!) expect(sold.has(id), `${id} is a Cascades Equip minion`).toBe(true);
    const pick = s.discover![0]!;
    s = act(s, { type: 'discover', index: 0 });
    const taken = s.hand.find((c) => c.cardId === pick)!;
    s = act(s, { type: 'play', uid: taken.uid, toIndex: 0 });
    expect(equipmentCostOf(s, EQUIPMENT_INDEX[s.equipment!.available[0]!.equipmentId]!)).toBe(0);
  });

  it('Empty Hands at a low Shop Tier still has a pick (Alchemist Frank is Tier 1)', () => {
    const s = forged('rune_empty_hands', { tier: 1 });
    expect(s.discover).toEqual(expect.arrayContaining(['e3_frank']));
    for (const id of s.discover!) expect(CARD_INDEX[id]!.tier).toBeLessThanOrEqual(1);
  });

  it('Efficient Tooling takes 2 off the first activation each turn', () => {
    const s = act(forged('rune_efficient_tooling', { hand: [body('sc', 'e3_sculptor')] }), { type: 'play', uid: 'sc', toIndex: 0 });
    expect(equipmentCostOf(s, EQUIPMENT_INDEX['titan_hammer']!)).toBe(1);
  });

  it('Overcharge makes the first activation each turn free', () => {
    const s = act(forged('rune_overcharge', { hand: [body('sc', 'e3_sculptor')] }), { type: 'play', uid: 'sc', toIndex: 0 });
    expect(equipmentCostOf(s, EQUIPMENT_INDEX['titan_hammer']!)).toBe(0);
  });
});

describe('Cave Cutter: the second branch gets 2 Special Rubies', () => {
  const cut = (golden: boolean): RunState => {
    let s = act(run({ hand: [body('c', 'k_veinbreaker', { golden })] }), { type: 'play', uid: 'c', toIndex: 0 });
    s = act(s, { type: 'chooseOne', index: 1 } as Action);
    return s;
  };
  it.each([[false, 2], [true, 4]] as const)('golden=%s: %i Rubies in hand, every one a Special Ruby', (golden, n) => {
    // A Gilded minion played from hand also pays the usual Gilded reward spell, so count the Rubies only.
    const rubies = cut(golden).hand.filter((c) => CARD_INDEX[c.cardId]?.ruby);
    expect(rubies).toHaveLength(n);
    for (const c of rubies) expect(SPECIAL_RUBY_IDS, c.cardId).toContain(c.cardId);
  });
  it('the draw is seeded: the same run gets the same Rubies', () => {
    expect(cut(false).hand.map((c) => c.cardId)).toEqual(cut(false).hand.map((c) => c.cardId));
  });
});

describe('Grim: the Echo improves with Spell Power', () => {
  it.each([[false, 1], [true, 2]] as const)('SHOP golden=%s: (6 + spell power) Attack and (5 + spell power) Health, x%i', (golden, g) => {
    const s = run({ board: [body('g', 'grim', { golden }), body('b', 'seaurchin')], spellBonus: { attack: 2, health: 3 } });
    const [a, h] = [spellAttackBonus(s), spellHealthBonus(s)];
    expect([a, h], 'the run has spell power').toEqual([2, 3]);
    const before = [at(s, 'b').attack, at(s, 'b').health];
    fireRecruitDeathrattlesForTest(s, at(s, 'g'));
    expect([at(s, 'b').attack - before[0]!, at(s, 'b').health - before[1]!]).toEqual([(6 + 2) * g, (5 + 3) * g]);
  });

  it('SHOP: with no spell power it is the printed +6/+5', () => {
    const s = run({ board: [body('g', 'grim'), body('b', 'seaurchin')] });
    const before = [at(s, 'b').attack, at(s, 'b').health];
    fireRecruitDeathrattlesForTest(s, at(s, 'g'));
    expect([at(s, 'b').attack - before[0]!, at(s, 'b').health - before[1]!]).toEqual([6, 5]);
  });

  it.each([[false, 1], [true, 2]] as const)("COMBAT golden=%s: reads the fighting side's spell power", (golden, g) => {
    const r = simulate(
      [bm('grim', 1, 1, { golden, keywords: ['T'] }), bm('seaurchin', 1, 9000)], [bm('sandbag', 50, 90000)],
      makeRng(3), CARD_INDEX, combatSide({ tier: 6, spellPowerAtk: 2, spellPowerHp: 3 }), combatSide({ tier: 1 }));
    const urchin = r.initial.player.find((m) => m.cardId === 'seaurchin')!.uid;
    const grim = r.initial.player.find((m) => m.cardId === 'grim')!.uid;
    const got = r.events.filter((e): e is Extract<CombatEvent, { type: 'buff' }> => e.type === 'buff' && e.target === urchin && e.source === grim);
    expect(got.map((e) => [e.attack, e.health])).toEqual([[(6 + 2) * g, (5 + 3) * g]]);
  });

  it("COMBAT: an enemy Grim reads the ENEMY side's spell power, not the player's (R-SYMMETRY-01)", () => {
    const r = simulate(
      [bm('sandbag', 50, 90000)], [bm('grim', 1, 1, { keywords: ['T'] }), bm('seaurchin', 1, 9000)],
      makeRng(3), CARD_INDEX, combatSide({ tier: 1, spellPowerAtk: 40, spellPowerHp: 40 }), combatSide({ tier: 6, spellPowerAtk: 1, spellPowerHp: 0 }));
    const urchin = r.initial.enemy.find((m) => m.cardId === 'seaurchin')!.uid;
    const got = r.events.filter((e): e is Extract<CombatEvent, { type: 'buff' }> => e.type === 'buff' && e.target === urchin);
    expect(got.map((e) => [e.attack, e.health])).toEqual([[7, 5]]);
  });
});

/** Runic Beetle's second branch is Flurry and +3 Attack again since 2026-12-11, so no shipped card grafts a summon Echo.
 *  This probe is the Beetle as it was (Echo branch second): the graft is still an engine rule and stays under test. */
const GRAFTER: CardDef = {
  ...CARD_INDEX['beetle']!, id: 'dbg_echo_beetle', name: 'Echo Beetle (probe)',
  chooseOne: [
    CARD_INDEX['beetle']!.chooseOne![0]!,
    { text: 'Give a friendly Beast **Echo:** summon a **T-Rex Baby** with **Taunt**.', goldenText: 'Give a friendly Beast **Echo:** summon a **Gilded T-Rex Baby** with **Taunt**.',
      effects: [{ on: 'onPlay', do: 'battlecryGrantSummonEcho', params: { tokenId: 'b2_trexbaby', count: 1, keyword: 'T' } }] },
  ],
};
CARD_INDEX[GRAFTER.id] = GRAFTER;

describe('Runic Beetle: Rise and +2/+1, or Flurry and +3 Attack; the grafted "Echo: summon a T-Rex Baby with Taunt" (probe)', () => {
  const played = (index: number, golden = false, target = 'seaurchin', cardId = index === 1 ? GRAFTER.id : 'beetle'): RunState => {
    let s = run({ hand: [body('rb', cardId, { golden })], board: [body('t', target)] });
    s = act(s, { type: 'play', uid: 'rb', toIndex: 1 });
    s = act(s, { type: 'chooseOne', index } as Action);
    return act(s, { type: 'battlecryTarget', targetUid: 't' } as Action);
  };
  const ECHO = { on: 'onDeath', do: 'deathrattleSummon', params: { tokenId: 'b2_trexbaby', count: 1, fixed: true, keyword: 'T' } };

  it.each([[false, 2, 1], [true, 4, 2]] as const)('branch 1 golden=%s: Rise and +%i/+%i', (golden, a, h) => {
    const d = CARD_INDEX['seaurchin']!;
    const t = at(played(0, golden), 't');
    expect(t.keywords).toContain('R');
    expect([t.attack - d.attack, t.health - d.health]).toEqual([a, h]);
    expect(t.grantedEffects ?? []).toEqual([]);
  });

  it.each([[false, 3], [true, 6]] as const)('the real Beetle, branch 2 golden=%s: Flurry and +%i Attack, no graft (owner 2026-12-11)', (golden, a) => {
    const d = CARD_INDEX['seaurchin']!;
    const t = at(played(1, golden, 'seaurchin', 'beetle'), 't');
    expect(t.keywords).toContain('W');
    expect([t.attack - d.attack, t.health - d.health]).toEqual([a, 0]);
    expect(t.grantedEffects ?? []).toEqual([]);
  });

  it('branch 2 grafts the Echo onto the chosen Beast, permanently, and grants no stats or keyword', () => {
    const d = CARD_INDEX['seaurchin']!;
    const s = played(1);
    const t = at(s, 't');
    expect(t.grantedEffects).toEqual([ECHO]);
    expect([t.attack, t.health, t.keywords]).toEqual([d.attack, d.health, d.keywords]);
    expect(at(s, 'rb').grantedEffects, 'never itself').toBeUndefined();
  });

  it('a Gilded Beetle grafts the Gilded form: the Baby is always Gilded', () => {
    expect(at(played(1, true), 't').grantedEffects).toEqual([{ ...ECHO, params: { ...ECHO.params, goldenTokens: 'always' } }]);
  });

  it('two Beetles on one body are two Echoes', () => {
    let s = played(1);
    s = { ...s, hand: [body('rb2', GRAFTER.id)] } as RunState;
    s = act(s, { type: 'play', uid: 'rb2', toIndex: 2 });
    s = act(s, { type: 'chooseOne', index: 1 } as Action);
    s = act(s, { type: 'battlecryTarget', targetUid: 't' } as Action);
    expect(at(s, 't').grantedEffects).toEqual([ECHO, ECHO]);
  });

  it('SHOP: the grafted Echo fires as a real Echo and summons a T-Rex Baby with Taunt', () => {
    const s = played(1);
    fireRecruitDeathrattlesForTest(s, at(s, 't'));
    const baby = s.board.filter((c) => c.cardId === 'b2_trexbaby');
    expect(baby).toHaveLength(1);
    expect(baby[0]!.keywords).toContain('T');
    expect(baby[0]!.golden).toBeFalsy();
  });

  it.each([[false, [2, 2]], [true, [4, 4]]] as const)('COMBAT gilded Beetle=%s: the carrier dies and the Baby arrives with Taunt at %j', (golden, stats) => {
    const graft = at(played(1, golden), 't').grantedEffects!;
    const r = simulate(
      [bm('seaurchin', 1, 1, { keywords: ['T'], grantedEffects: graft })], [bm('sandbag', 50, 90000)],
      makeRng(3), CARD_INDEX, combatSide({ tier: 6 }), combatSide({ tier: 1 }));
    const babies = summons(r.events, 'b2_trexbaby');
    expect(babies).toHaveLength(1);
    expect(babies[0]!.keywords).toContain('T');
    expect([babies[0]!.attack, babies[0]!.health]).toEqual(stats);
    expect(!!babies[0]!.golden).toBe(golden);
  });

  it('COMBAT: a GILDED carrier with a plain graft still summons ONE plain Baby (the graft is fixed)', () => {
    const graft = at(played(1), 't').grantedEffects!;
    const r = simulate(
      [bm('seaurchin', 1, 1, { keywords: ['T'], golden: true, grantedEffects: graft })], [bm('sandbag', 50, 90000)],
      makeRng(3), CARD_INDEX, combatSide({ tier: 6 }), combatSide({ tier: 1 }));
    const babies = summons(r.events, 'b2_trexbaby');
    expect(babies.map((b) => [b.attack, b.health, !!b.golden])).toEqual([[2, 2, false]]);
  });

  it('COMBAT: the Shout itself, re-fired mid-fight, grafts onto a random OTHER Beast for that fight', () => {
    // A probe that carries the branch as a plain Shout (a Choose One body keeps its branches off `effects`), beside a
    // Dawnclaw whose Echo re-fires it. The only other Beast is the Sea Urchin, which then dies and leaves a Baby.
    const probe: CardDef = { id: 'dbg_cascades_grafter', name: 'Grafter (probe)', tribe: 'beast', tier: 1, attack: 1, health: 1, keywords: [], targetTribe: 'beast',
      effects: [{ on: 'onPlay', do: 'battlecryGrantSummonEcho', params: { tokenId: 'b2_trexbaby', count: 1, keyword: 'T' } }], text: '' };
    const cards = { ...CARD_INDEX, [probe.id]: probe };
    const r = simulate(
      [bm('b2_dawnclaw', 1, 1), { cardId: probe.id, attack: 1, health: 90000, keywords: [] }, bm('sandbag', 1, 90000), bm('seaurchin', 1, 1, { keywords: ['T'] })],
      [bm('sandbag', 50, 90000)], makeRng(5), cards, combatSide({ tier: 6 }), combatSide({ tier: 1 }));
    expect(r.events.some((e) => e.type === 'shout'), 'Dawnclaw re-fired the Shout').toBe(true);
    const babies = summons(r.events, 'b2_trexbaby');
    expect(babies).toHaveLength(1);
    expect(babies[0]!.keywords).toContain('T');
  });
});

describe('Dawnclaw: both adjacent Shouts, Gilded twice each', () => {
  it.each([[false, 2], [true, 4]] as const)('COMBAT golden=%s: %i Shout fires across the two neighbours', (golden, n) => {
    const r = simulate(
      [bm('dw_pimm', 1, 9999), bm('b2_dawnclaw', 1, 1, { golden }), bm('dw_pimm', 1, 9999)],
      [bm('sandbag', 50, 9999)], makeRng(4), CARD_INDEX, combatSide({ tier: 4 }), combatSide({ tier: 4 }));
    expect(r.events.filter((e) => e.type === 'shout')).toHaveLength(n);
    expect(r.playerBonusGold).toBe(n);
  });

  it('plain consumes no RNG in the Shop: the run cursor does not move', () => {
    const s = run({ board: [body('l', 'dw_pimm'), body('d', 'b2_dawnclaw'), body('r', 'dw_pimm')], bonusEmbersNextTurn: 0, rngCursor: 99 });
    fireRecruitDeathrattlesForTest(s, s.board[1]!);
    expect([s.bonusEmbersNextTurn, s.rngCursor]).toEqual([2, 99]);
  });
});
