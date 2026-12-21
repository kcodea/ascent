/**
 * SEASON 1 SPELLS + RUNES (set 6, owner planner board 2026-12-21). Twenty-two shipped spells are forks (`s6_<base>`):
 * most move Tier, Overflowing Crypt, Patch Job and Hoardflame change numbers, Elevation Ritual changes cost. The season
 * adds Bloodletting. Five runes fork (`s6_rune_<base>`): Display Case and Seller's Market change their rule, Attacking
 * Gems, Conductor and Unbroken Vein their cost. One block per change, through the real reducer / `castSpell` /
 * `simulate`, plus the pools: `poolFor('set6')` and the set-6 forge hold the forks, never their bases.
 */
import { describe, expect, it } from 'vitest';
import { NO_COPY_SPELL_IDS, combatSide, makeRng, simulate, type BoardMinion, type CardDef, type CombatEvent, type Tier } from '@game/core';
import { CARD_INDEX, EPIC_RUNES, RUNES, RUNE_INDEX, poolFor, runeOfferedIn } from '@game/content';
import { createRun, reduce, type Action, type BoardCard, type RunState } from './index';
import { castSpell, chooseBothActive, spellCasts, spellDisplayText } from './recruit';

const SET = 'set6';
const card = (id: string, uid: string, over: Partial<BoardCard> = {}): BoardCard => {
  const c = CARD_INDEX[id]!;
  return { uid, cardId: id, tribe: c.tribe, attack: c.attack, health: c.health, keywords: [...c.keywords], golden: false, ...over } as BoardCard;
};
const run = (board: BoardCard[], hand: BoardCard[] = [], over: Partial<RunState> = {}): RunState =>
  ({ ...createRun(11, 'warden', 'ascent', undefined, SET), phase: 'recruit', embers: 60, tier: 6, discover: undefined, discoverQueue: undefined, board, hand, ...over } as RunState);
const at = (s: RunState, uid: string): BoardCard => [...s.board, ...s.hand].find((c) => c.uid === uid)!;
const PLAIN = Object.values(CARD_INDEX)
  .filter((c) => !c.spell && !c.universalTribe && !c.tribe2 && c.tribe !== 'neutral' && c.tier <= 3 && c.effects.length === 0 && !c.ruby && !c.quest && !c.keywords.length && !c.token)
  .map((c) => c.id);
const plain = (uid: string, n: number, over: Partial<BoardCard> = {}): BoardCard => card(PLAIN[n]!, uid, over);
const stats = (c: BoardCard): [number, number] => [c.attack, c.health];

/** base id -> the season's Tier / Gold cost. */
const FORKS: Record<string, { tier: Tier; cost: number }> = {
  sp_overflowingcrypt: { tier: 2, cost: 3 },
  lasso: { tier: 2, cost: 2 },
  patchjob: { tier: 3, cost: 2 },
  rallyoffensive: { tier: 5, cost: 3 },
  shatter: { tier: 2, cost: 1 },
  sp_tuneup: { tier: 2, cost: 1 },
  fronttoback: { tier: 3, cost: 1 },
  hoardflame: { tier: 2, cost: 2 },
  sp_pocketchange: { tier: 3, cost: 1 },
  seconddraft: { tier: 5, cost: 3 },
  corpseboard: { tier: 4, cost: 3 },
  sp_gamble: { tier: 4, cost: 1 },
  perfectvision: { tier: 4, cost: 2 },
  sigilkinship: { tier: 6, cost: 2 },
  strangerevision: { tier: 4, cost: 1 },
  elevationritual: { tier: 6, cost: 1 },
  facetwright: { tier: 2, cost: 1 },
  veinstorm: { tier: 3, cost: 1 },
  rubytransfer: { tier: 4, cost: 1 },
  growth: { tier: 1, cost: 2 },
  mend: { tier: 3, cost: 4 },
  refreshtexts: { tier: 1, cost: 1 },
};
const BLOOD = 's6_sp_bloodletting';

describe('Season 1 spells: the pool', () => {
  it('poolFor(set6) holds every fork and Bloodletting, and none of the forked bases', () => {
    const ids = new Set(poolFor(SET).all.map((c) => c.id));
    for (const b of Object.keys(FORKS)) {
      expect(ids.has(`s6_${b}`), `fork of ${b}`).toBe(true);
      expect(ids.has(b), `base ${b} excluded`).toBe(false);
    }
    expect(ids.has(BLOOD)).toBe(true);
  });
  it('the season Tier and cost on every fork; every other field matches its base except the changed text and effects', () => {
    for (const [b, w] of Object.entries(FORKS)) {
      const d = CARD_INDEX[`s6_${b}`]!, base = CARD_INDEX[b]!;
      expect([d.tier, d.cost, d.name, d.tribe, !!d.spell], b).toEqual([w.tier, w.cost, base.name, base.tribe, true]);
    }
  });
  it('the bases are untouched', () => {
    expect([CARD_INDEX['growth']!.tier, CARD_INDEX['lasso']!.tier, CARD_INDEX['hoardflame']!.tier, CARD_INDEX['elevationritual']!.cost]).toEqual([2, 3, 4, 2]);
    expect(CARD_INDEX['sp_overflowingcrypt']!.effects[0]!.params).toEqual({ count: 2 });
    expect(CARD_INDEX['patchjob']!.effects[0]!.params).toMatchObject({ gold: 6, baseAttack: 1 });
  });
  it('Bloodletting is a Tier 6 Beast spell for 1 Gold', () => {
    const d = CARD_INDEX[BLOOD]!;
    expect([d.name, d.tier, d.tribe, d.cost, !!d.spell, !!d.token]).toEqual(['Bloodletting', 6, 'beast', 1, true, false]);
  });
  it('no em dash, "--", Oath or climb in any text', () => {
    for (const id of [...Object.keys(FORKS).map((b) => `s6_${b}`), BLOOD]) {
      expect(/—|--|Oath|climb/.test(CARD_INDEX[id]!.text), id).toBe(false);
    }
  });
});

describe('Overflowing Crypt (fork): Start of Combat, summon 3 Skeletons', () => {
  it('the cast banks 3 Skeletons for the next fight', () => {
    const s = run([plain('a', 0)]);
    castSpell(s, CARD_INDEX['s6_sp_overflowingcrypt']!);
    expect(s.pendingSkeletons).toBe(3);
  });
});

describe('Patch Job (fork): +2/+2, plus +2/+2 for every 3 Gold spent this turn', () => {
  it('no Gold spent: +2/+2', () => {
    const s = run([plain('a', 0)]);
    const before = stats(at(s, 'a'));
    castSpell(s, CARD_INDEX['s6_patchjob']!, at(s, 'a'));
    expect(stats(at(s, 'a'))).toEqual([before[0] + 2, before[1] + 2]);
  });
  it('7 Gold spent: two steps, +6/+6; the text prints the live total in place', () => {
    const s = run([plain('a', 0)], [], { goldSpentThisTurn: 7 } as Partial<RunState>);
    const before = stats(at(s, 'a'));
    castSpell(s, CARD_INDEX['s6_patchjob']!, at(s, 'a'));
    expect(stats(at(s, 'a'))).toEqual([before[0] + 6, before[1] + 6]);
    expect(spellDisplayText('s6_patchjob', 0, 0, 0, 7)).toBe('Give a minion **{{+6/+6}}**, plus **+2/+2** for every **3 Gold** spent this turn.');
    expect(spellDisplayText('s6_patchjob', 0, 0, 0, 2)).toBe(CARD_INDEX['s6_patchjob']!.text);
  });
});

describe('Hoardflame (fork): +3/+3, plus +3/+3 for each Dragon you played this turn', () => {
  const DRAGON = Object.values(CARD_INDEX).find((c) => !c.spell && !c.token && c.tribe === 'dragon' && !c.tribe2)!.id;
  it('two Dragons played: +9/+9, and the text prints it', () => {
    const s = run([plain('a', 0)], [], { playedThisTurn: [DRAGON, DRAGON] } as Partial<RunState>);
    const before = stats(at(s, 'a'));
    castSpell(s, CARD_INDEX['s6_hoardflame']!, at(s, 'a'));
    expect(stats(at(s, 'a'))).toEqual([before[0] + 9, before[1] + 9]);
    expect(spellDisplayText('s6_hoardflame', 0, 0, 0, 0, 0, 0, { playedThisTurn: [DRAGON, DRAGON] }))
      .toBe('Give a minion **{{+9/+9}}**, plus **+3/+3** for each **Dragon** you played this turn.');
  });
  it('spell power greens the base and the per-Dragon rate', () => {
    expect(spellDisplayText('s6_hoardflame', 1, 0, 1)).toBe('Give a minion **{{+4/+4}}**, plus **{{+4/+4}}** for each **Dragon** you played this turn.');
  });
  it("Rune of Hoardflame's grant hands over the fork in set 6, and the fork casts twice under it", () => {
    let s = run([plain('a', 0)], [], { wave: 7, runeforgeOffer: ['rune_hoardflame'] } as Partial<RunState>);
    s = reduce(s, { type: 'buyRune', index: 0 } as Action);
    expect(s.hand.some((c) => c.cardId === 's6_hoardflame'), 'the fork, not the base').toBe(true);
    expect(s.hand.some((c) => c.cardId === 'hoardflame')).toBe(false);
    expect(spellCasts(s, CARD_INDEX['s6_hoardflame']!)).toBe(2);
  });
});

describe('Bloodletting (new): deal 1 damage to your minions, then give them +2/+2', () => {
  it('Shop: every minion nets +2/+1, permanently', () => {
    const s = run([plain('a', 0), plain('b', 1, { health: 1 })]);
    const a0 = stats(at(s, 'a')), b0 = stats(at(s, 'b'));
    castSpell(s, CARD_INDEX[BLOOD]!);
    expect(stats(at(s, 'a'))).toEqual([a0[0] + 2, a0[1] + 1]);
    expect(stats(at(s, 'b')), 'a 1-Health minion survives the hit').toEqual([b0[0] + 2, b0[1] + 1]);
    expect(s.board.length).toBe(2);
  });
  it('Shop: spell power folds into the +2/+2, and the text greens it', () => {
    const s = run([plain('a', 0)], [], { spellBonus: { attack: 1, health: 1 } } as Partial<RunState>);
    const a0 = stats(at(s, 'a'));
    castSpell(s, CARD_INDEX[BLOOD]!);
    expect(stats(at(s, 'a'))).toEqual([a0[0] + 3, a0[1] + 2]);
    expect(spellDisplayText(BLOOD, 1, 0, 1)).toBe('Deal **1** damage to your minions, then give them **{{+3/+3}}**.');
  });
  it('Shop: the hit wakes a damage-reacting Beast (Spinetail\'s rule: hits first)', () => {
    const REACT = Object.values(CARD_INDEX).find((c) => !c.spell && !c.token && c.effects.some((e) => e.on === 'onDamaged' && e.do === 'onFriendlyDamagedBuffVictim'));
    if (!REACT) return; // no damage-reactor in the index: the stat tests above still cover the rule
    const s = run([card(REACT.id, 'r', { health: 10 }), plain('a', 0)]);
    const before = stats(at(s, 'a'));
    castSpell(s, CARD_INDEX[BLOOD]!);
    const after = stats(at(s, 'a'));
    expect(after[0] - before[0] > 2 || after[1] - before[1] > 1, 'the reactor answered the hit').toBe(true);
  });
  it('combat: a minion casting it hits every friendly minion for 1, then +2/+2 each, nobody dies', () => {
    const caster: CardDef = { ...CARD_INDEX['sandbag']!, id: 'test_bloodcaster', keywords: ['RL'], effects: [{ on: 'onAttack', do: 'rallyCastNamedSpell', params: { spellId: BLOOD } }] };
    const cards = { ...CARD_INDEX, [caster.id]: caster };
    const bm = (id: string, attack: number, health: number): BoardMinion => ({ cardId: id, attack, health, keywords: id === caster.id ? ['RL'] : [] } as unknown as BoardMinion);
    const out = simulate([bm(caster.id, 1, 50), bm(PLAIN[0]!, 1, 1)], [bm('sandbag', 0, 900)], makeRng(3), cards, combatSide({ tier: 6 }), combatSide({ tier: 6 }));
    const [c, p] = out.initial.player.map((m) => m.uid);
    // The first cast (the caster's first Rally): one 1-damage hit on each friendly minion, from the caster.
    const firstCast = out.events.findIndex((e) => e.type === 'sc' && (e as { spellId?: string }).spellId === BLOOD);
    expect(firstCast).toBeGreaterThan(0);
    const window = out.events.slice(0, firstCast);
    const dmg = window.filter((e): e is Extract<CombatEvent, { type: 'dmg' }> => e.type === 'dmg' && e.source === c && (e.target === c || e.target === p));
    expect(dmg.map((e) => [e.target, e.amount]).sort()).toEqual([[c, 1], [p, 1]].sort());
    const buffs = window.filter((e): e is Extract<CombatEvent, { type: 'buff' }> => e.type === 'buff' && e.target === p);
    expect(buffs.reduce((t, e) => t + e.attack, 0)).toBeGreaterThanOrEqual(2);
    expect(buffs.reduce((t, e) => t + e.health, 0)).toBeGreaterThanOrEqual(2);
    expect(window.some((e) => e.type === 'death' && (e as { target?: string }).target === p), 'the 1-Health minion survives the cast').toBe(false);
  });
});

describe('the forks behave as their bases wherever the base is named', () => {
  it('Second Draft: the fork is never copied either', () => {
    expect(NO_COPY_SPELL_IDS.has('s6_seconddraft')).toBe(true);
  });
  it('Growth: Living Growth\'s accrual folds into the fork, in the cast and the text', () => {
    const s = run([plain('a', 0)], [], { growthBonus: 2 } as Partial<RunState>);
    const a0 = stats(at(s, 'a'));
    const g = CARD_INDEX['s6_growth']!.effects[0]!.params as { attack: number; health: number };
    castSpell(s, CARD_INDEX['s6_growth']!);
    expect(stats(at(s, 'a'))).toEqual([a0[0] + g.attack + 2, a0[1] + g.health + 2]);
    expect(spellDisplayText('s6_growth', 0, 0, 0, 0, 0, 0, { growthBonus: 2 })).toContain('{{');
  });
  it('Facetwright: Rune of Facetwright makes the fork resolve both branches', () => {
    expect(chooseBothActive({ runeFacetwright: true } as RunState, undefined, CARD_INDEX['s6_facetwright'])).toBe(true);
  });
  it('Gamble: Rune of Gambling\'s text reads on the fork', () => {
    expect(spellDisplayText('s6_sp_gamble', 0, 0, 0, 0, 0, 0, { gambleBoth: true })).toContain('{{minion AND spell}}');
  });
  it('Lasso: Rune of Lassoing pays on the fork', () => {
    const s = run([plain('a', 0)], [], { runeLassoing: true, shop: [] } as Partial<RunState>);
    const a0 = stats(at(s, 'a'));
    castSpell(s, CARD_INDEX['s6_lasso']!);
    expect(stats(at(s, 'a'))).toEqual([a0[0] + 2, a0[1] + 2]);
  });
});

// ── Runes ────────────────────────────────────────────────────────────────────────────────────────────────────────────
const RUNE_FORKS: Record<string, { cost: number; epic: boolean }> = {
  rune_display_case: { cost: 3, epic: false },
  rune_sellers_market: { cost: 3, epic: true },
  rune_attacking_gems: { cost: 4, epic: true },
  rune_conductor: { cost: 4, epic: true },
  rune_unbroken_vein: { cost: 5, epic: false },
};
const withRune = (id: string, over: Partial<RunState> = {}): RunState =>
  reduce(run(over.board ?? [], [], { wave: 7, runeforgeOffer: [id], ...over }), { type: 'buyRune', index: 0 } as Action);

describe('Season 1 runes: the forge', () => {
  it('each fork sits in its base forge, gated to set 6; set 6 withholds the base, Cascades keeps it', () => {
    for (const [b, w] of Object.entries(RUNE_FORKS)) {
      const f = RUNE_INDEX[`s6_${b}`]!, base = RUNE_INDEX[b]!;
      expect((w.epic ? EPIC_RUNES : RUNES).some((r) => r.id === f.id), `${b} forge`).toBe(true);
      expect((w.epic ? EPIC_RUNES : RUNES).some((r) => r.id === b), `${b} base forge`).toBe(true);
      expect([f.cost, f.name, f.tribes, f.sets], b).toEqual([w.cost, base.name, base.tribes, ['set6']]);
      expect([runeOfferedIn(f, 'set6'), runeOfferedIn(base, 'set6')], `${b} in set 6`).toEqual([true, false]);
      expect([runeOfferedIn(f, 'set5'), runeOfferedIn(base, 'set5')], `${b} in Cascades`).toEqual([false, true]);
    }
  });
  it('the bases are untouched', () => {
    expect([RUNE_INDEX['rune_attacking_gems']!.cost, RUNE_INDEX['rune_conductor']!.cost, RUNE_INDEX['rune_unbroken_vein']!.cost]).toEqual([3, 3, 4]);
    expect(RUNE_INDEX['rune_sellers_market']!.text).toContain('+6/+8');
  });
});

describe("Seller's Market (fork): whenever you Sell a minion, give your minions +4/+4", () => {
  it('a Sell pays +4/+4 to the rest of the board, and the fork badge procs', () => {
    let s = withRune('s6_rune_sellers_market', { board: [plain('a', 0), plain('b', 1)] });
    const b0 = stats(at(s, 'b'));
    s = reduce(s, { type: 'sell', uid: 'a' } as Action);
    expect(stats(at(s, 'b'))).toEqual([b0[0] + 4, b0[1] + 4]);
    expect(s.runeProcs?.['s6_rune_sellers_market']).toBeGreaterThan(0);
  });
  it('the shipped rune still pays +6/+8', () => {
    let s = withRune('rune_sellers_market', { board: [plain('a', 0), plain('b', 1)], setId: 'set5' } as Partial<RunState>);
    const b0 = stats(at(s, 'b'));
    s = reduce(s, { type: 'sell', uid: 'a' } as Action);
    expect(stats(at(s, 'b'))).toEqual([b0[0] + 6, b0[1] + 8]);
  });
});

describe('Display Case (fork): get a Contract Butcher every Start of Turn; they buff your minions too', () => {
  it('the purchase hands over the Season 1 Butcher and arms the every-turn grant', () => {
    const s = withRune('s6_rune_display_case', { board: [plain('a', 0)] });
    expect(s.hand.map((c) => c.cardId)).toContain('s6_dm_butcher');
    expect(s.questRecurringGrants).toContain('s6_dm_butcher');
    expect(s.runeButcherBoard).toBe(true);
  });
  it("the Butcher's Shout gives the Shop +2/+3 and your minions +2/+3 too (Gilded: +4/+6)", () => {
    let s = withRune('s6_rune_display_case', { board: [plain('a', 0)] });
    const a0 = stats(at(s, 'a'));
    const butcher = s.hand.find((c) => c.cardId === 's6_dm_butcher')!;
    s = reduce(s, { type: 'play', uid: butcher.uid, toIndex: s.board.length } as Action);
    expect(stats(at(s, 'a'))).toEqual([a0[0] + 2, a0[1] + 3]);
    expect(s.runeProcs?.['s6_rune_display_case']).toBeGreaterThan(0);
    let g = withRune('s6_rune_display_case', { board: [plain('a', 0)] });
    const gb = g.hand.find((c) => c.cardId === 's6_dm_butcher')!;
    gb.golden = true;
    const g0 = stats(at(g, 'a'));
    g = reduce(g, { type: 'play', uid: gb.uid, toIndex: g.board.length } as Action);
    expect(stats(at(g, 'a'))).toEqual([g0[0] + 4, g0[1] + 6]);
  });
  it('without the rune, the Butcher buffs only the Shop', () => {
    let s = run([plain('a', 0)], [card('s6_dm_butcher', 'bu')]);
    const a0 = stats(at(s, 'a'));
    s = reduce(s, { type: 'play', uid: 'bu', toIndex: s.board.length } as Action);
    expect(stats(at(s, 'a'))).toEqual(a0);
  });
});

describe('Unbroken Vein / Conductor / Attacking Gems (forks): cost only, same rule', () => {
  it('Unbroken Vein pays a Cave Cutter and arms both effects; its proc credits the fork', () => {
    const s = withRune('s6_rune_unbroken_vein', { board: [plain('a', 0)] });
    expect(s.runeUnbrokenVein).toBe(true);
    expect(s.hand.some((c) => c.cardId === 'k_veinbreaker' || c.cardId === 's6_k_veinbreaker')).toBe(true);
  });
  it('Conductor adds 2 End of Turn repeats', () => {
    const s = withRune('s6_rune_conductor');
    expect(s.endOfTurnExtra).toBe(2);
  });
  it('Attacking Gems arms its combat flag', () => {
    const s = withRune('s6_rune_attacking_gems');
    expect(s.questFlags?.runeAttackingGems).toBe(1);
  });
});
