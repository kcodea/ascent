/**
 * CASCADES, NEUTRALS + SPELLS (owner roster 2026-11-29): five neutrals, five Shop spells, two Basic runes.
 *
 * Every test drives the REAL reducer wherever an action exists (a buy, a play, a cast, a sale, an Equipment activation,
 * a Runeforge purchase, a turn). One block per card, plus the Equipment charge and cost combinations: Tool Belt, Grand
 * Architect and Tune-Up are terms of the two existing rules (`equipmentOwnCapacity`, `equipmentCostOf`), so they are
 * tested together with the three Equipment runes that joined Cascades (Efficient Tooling, Overcharge, Empty Hands).
 */
import { describe, expect, it } from 'vitest';
import type { CardDef, Tribe } from '@game/core';
import { BLOODPOT, CARD_INDEX, CardDefSchema, EPIC_RUNES, EQUIPMENT_INDEX, RUNES, SETS, TITAN_HAMMER, equipmentOf } from '@game/content';
import { CONFIG, createRun, deserialize, reduce, serialize, spellCasts, type Action, type BoardCard, type BoardSnapshot, type RunState, type ShopCard } from './index';
import { equipmentAuraOf, equipmentChargesOf, equipmentCostOf, equipmentOwnCapacity, equipmentState } from './equipment';
import { gildMinion, hasEquip } from './recruit';
import { BOUNTY_BOARD_GOLD } from './minionQuest';
import { distinctTypesControlled } from './cascadesNeutrals';
import { runSpells } from './spellPool';
import { spellFizzles } from './spellFizzle';

const SET = 'set5';
const TRIBES: Tribe[] = ['kobold', 'dragon', 'beast', 'demon', 'dwarf'];
const NEW_MINIONS = ['n2_stopwatch', 'n2_timecapsule', 'n2_tripleseeker', 'n2_mercenary', 'n2_grandarchitect', 'n2_whitebeltwalter', 'n2_gilligan'];
const NEW_SPELLS = ['sp_pocketchange', 'sp_lastorders', 'sp_tuneup', 'sp_digsite', 'sp_mirrorimage']; // Again! archived 2026-12-19

// Plain typed bodies for the tests (never drawable).
const probe = (id: string, over: Partial<CardDef> = {}): CardDef =>
  ({ id, name: id, tribe: 'neutral', tier: 1, attack: 1, health: 30, keywords: [], effects: [], text: '', token: true, ...over } as CardDef);
const PROBES: CardDef[] = [
  probe('o32_filler'),
  ...TRIBES.map((t) => probe(`o32_${t}`, { tribe: t })),
  probe('o32_dual', { tribe: 'dragon', tribe2: 'demon' }),
  probe('o32_dmgquest', { attack: 5, quest: { goal: { kind: 'damageDealt', count: 1 }, reward: { kind: 'evolve', into: 'n2_stopwatch_done' } } }),
];
for (const c of PROBES) CARD_INDEX[c.id] = c;

const card = (id: string, uid: string, over: Partial<BoardCard> = {}): BoardCard => {
  const c = CARD_INDEX[id]!;
  return { uid, cardId: id, tribe: c.tribe, attack: c.attack, health: c.health, keywords: [...c.keywords], golden: false, ...over } as BoardCard;
};
const armed = (id: string, uid: string, progress = 0, over: Partial<BoardCard> = {}): BoardCard =>
  card(id, uid, { minionQuestOwner: uid, minionQuestProgress: progress, ...over });
const run = (board: BoardCard[] = [], hand: BoardCard[] = [], over: Partial<RunState> = {}): RunState =>
  ({ ...createRun(11, 'warden', 'ascent', CONFIG.defaultLine, SET), tribes: TRIBES, phase: 'recruit', tier: 6, embers: 60, discover: undefined, discoverQueue: undefined, board, hand, ...over } as RunState);
const act = (s: RunState, a: Action): RunState => reduce(s, a);
const at = (s: RunState, uid: string): BoardCard => [...s.board, ...s.hand].find((c) => c.uid === uid)!;
const play = (s: RunState, uid: string, targetUid?: string): RunState => act(s, { type: 'play', uid, toIndex: s.board.length, ...(targetUid ? { targetUid } : {}) });
const sell = (s: RunState, uid: string): RunState => act(s, { type: 'sell', uid });
const activate = (s: RunState, targetUid?: string): RunState => act(s, { type: 'activateEquipment', ...(targetUid ? { targetUid } : {}) });
/** Any successful action reaches the action boundary: sell a filler. */
const poke = (s: RunState): RunState => sell({ ...s, board: [...s.board, card('o32_filler', 'poke')] }, 'poke');
const foe = (s: RunState): BoardSnapshot => ({
  v: 1, wave: s.wave, heroId: 'indy', resolve: 30, tier: 1, triples: 0, tribes: [], threat: 'glass', power: 1,
  minions: [{ cardId: 'sandbag', attack: 0, health: 400, keywords: ['T'] }], seed: 1, origin: 'self',
} as BoardSnapshot);
const faceOmen = (s: RunState): RunState => act({ ...s, servedBoards: { [s.wave]: foe(s) } }, { type: 'faceOmen' });
/** A fight your board survives: the foe falls to the first hit (the 400-Health Sandbag gains Attack and wins in the end). */
const survive = (s: RunState): RunState => {
  const f = { ...foe(s), minions: [{ cardId: 'sandbag', attack: 0, health: 1, keywords: [] }] } as BoardSnapshot;
  const n = act(act({ ...s, servedBoards: { [s.wave]: f } }, { type: 'faceOmen' }), { type: 'resolveCombat' });
  expect(n.phase).toBe('recruit');
  return n;
};
const nextShop = (s: RunState): RunState => {
  const n = act(faceOmen(s), { type: 'resolveCombat' });
  expect(n.phase).toBe('recruit');
  return n;
};
const offered = (s: RunState): string[] => s.discover ?? [];
const withRune = (id: string, s: RunState): RunState => act({ ...s, runeforgeOffer: [id] } as RunState, { type: 'buyRune', index: 0 });
const procs = (s: RunState, id: string): number => s.runeProcs?.[id] ?? 0;
const CONTRACT = EQUIPMENT_INDEX['contract']!;

describe('Cascades neutrals + spells: the roster', () => {
  it('every new card is valid data, in Cascades, with a Gilded text where it can be Gilded', () => {
    const own = new Set(SETS.set5.own.map((c) => c.id));
    for (const id of [...NEW_MINIONS, ...NEW_SPELLS, 'n2_stopwatch_done']) {
      const def = CARD_INDEX[id]!;
      expect(def, id).toBeDefined();
      expect(() => CardDefSchema.parse(def), id).not.toThrow();
      expect(own.has(id), `${id} is in Cascades`).toBe(true);
      expect(`${def.text} ${def.goldenText ?? ''}`, `${id} text`).not.toMatch(/—|--|\bOath\b|\bclimb\b/i);
    }
    for (const id of NEW_MINIONS.filter((x) => x !== 'n2_tripleseeker')) expect(CARD_INDEX[id]!.goldenText, `${id} Gilded text`).toBeTruthy();
    expect(CARD_INDEX['n2_tripleseeker']!.goldenText, 'it can never be Gilded').toBeUndefined();
    expect(CARD_INDEX['n2_stopwatch_done']!.token, 'the reward form is never drawable').toBe(true);
    expect(SETS.set3.own.some((c) => NEW_SPELLS.includes(c.id) || NEW_MINIONS.includes(c.id)), 'none leaked into Set 3').toBe(false);
  });
  it('Tool Belt and Bounty Board are Basic runes, Cascades only, with no tribe gate', () => {
    for (const id of ['rune_tool_belt', 'rune_bounty_board']) {
      const r = RUNES.find((x) => x.id === id)!;
      expect(r, id).toBeDefined();
      expect(r.sets).toEqual(['set5']);
      expect(r.tribes).toBeUndefined();
      expect(EPIC_RUNES.some((x) => x.id === id)).toBe(false);
    }
  });
});

describe('Stopwatch', () => {
  it('counts minions sold, then becomes the Sell form, keeping its stats', () => {
    let s = run([armed('n2_stopwatch', 'q', 3, { attack: 9, health: 9 }), card('o32_filler', 'a')]); // Sell 4 (owner 2026-12-15, was 6)
    s = sell(s, 'a');
    expect(at(s, 'q')).toMatchObject({ cardId: 'n2_stopwatch_done', attack: 9, health: 9 });
    expect(CARD_INDEX[at(s, 'q').cardId]!.name).toBe('Stopwatch');
  });
  it('one sale short, it is still the Quest form', () => {
    const s = sell(run([armed('n2_stopwatch', 'q', 2), card('o32_filler', 'a')]), 'a');
    expect(at(s, 'q')).toMatchObject({ cardId: 'n2_stopwatch', minionQuestProgress: 3 });
  });
  // The Stopwatch form (2026-12-11: Start of Turn, a minion of your most common type) is covered in balance1211.test.ts.
  it('the Quest form gives nothing when sold', () => {
    expect(sell(run([armed('n2_stopwatch', 'q', 2)]), 'q').hand).toEqual([]);
  });
});

describe('White Belt Walter (owner 2026-12-15): play 5 minions, Discover a spell and a minion', () => {
  const W = 'n2_whitebeltwalter';
  const kinds = (st: RunState): string[] => [...(st.discover ?? [])].length === 0 ? [] : [st.discover!.every((id) => !!CARD_INDEX[id]!.spell) ? 'spell' : 'minion'];
  it('is a Tier 6 Neutral 7/7 (owner 2026-12-15, was Tier 5) whose Quest is 5 minions of any type', () => {
    expect(CARD_INDEX[W]).toMatchObject({ name: 'White Belt Walter', tribe: 'neutral', tier: 6, attack: 7, health: 7 });
    expect(CARD_INDEX[W]!.quest).toEqual({ goal: { kind: 'play', count: 5 }, reward: { kind: 'discover', withSpell: true } });
  });
  it('counts each minion played, whatever its type', () => {
    let s = run([armed(W, 'q')], [card('o32_beast', 'a'), card('nanobot', 'b')]);
    s = play(s, 'a');
    expect(at(s, 'q').minionQuestProgress).toBe(1);
    s = play(s, 'b');
    expect(at(s, 'q').minionQuestProgress).toBe(2);
  });
  it('the fifth minion pays: a spell Discover first, then a minion Discover', () => {
    const s = play(run([armed(W, 'q', 4)], [card('o32_beast', 'a')]), 'a');
    expect(at(s, 'q').minionQuestDone).toBe(true);
    expect(kinds(s)).toEqual(['spell']);
    expect(s.discoverQueue).toHaveLength(1);
    expect(s.discoverQueue![0]).toMatchObject({ kind: 'minion' });
  });
  it('Gilded: two spells and two minions', () => {
    const s = play(run([armed(W, 'q', 4, { golden: true })], [card('o32_beast', 'a')]), 'a');
    const all = ['spell', ...(s.discoverQueue ?? []).map((d) => d.kind)];
    expect(kinds(s)).toEqual(['spell']);
    expect(all).toEqual(['spell', 'minion', 'spell', 'minion']);
    expect(CARD_INDEX[W]!.goldenText).toContain('**Discover 2** spells and **2** minions');
  });
});

describe('Gilligan (owner 2026-12-15): activate an Equipment, get a Tune-Up', () => {
  const G = 'n2_gilligan';
  /** Frank on the board grants Bloodpot (aimed at the filler x); Gilligan g stands armed beside them. */
  const staged = (gOver: Partial<BoardCard> = {}, over: Partial<RunState> = {}): RunState => {
    let s = run([card('o32_filler', 'x'), armed(G, 'g', 0, { attack: 10, health: 9, ...gOver })], [card('e3_frank', 'f')], over);
    s = play(s, 'f');
    return act(s, { type: 'selectEquipment', equipmentId: BLOODPOT.id });
  };
  const tuneUps = (st: RunState): number => st.hand.filter((c) => c.cardId === 'sp_tuneup').length;

  it('is a Tier 6 Neutral 10/9 whose Quest is one Equipment activation and whose Reward is a Tune-Up', () => {
    expect(CARD_INDEX[G]).toMatchObject({ name: 'Gilligan', tribe: 'neutral', tier: 6, attack: 10, health: 9 });
    expect(CARD_INDEX[G]!.quest).toEqual({ goal: { kind: 'equipment', count: 1 }, reward: { kind: 'card', cardId: 'sp_tuneup' } });
    expect(CARD_INDEX[G]!.text).toBe('**Quest:** activate an **Equipment**. **Reward:** get a **Tune-Up**.');
  });
  it('the activation pays one Tune-Up into your hand, and no stats', () => {
    const s = staged();
    const after = activate(s, 'x');
    expect(after).not.toBe(s);
    expect(at(after, 'g').minionQuestDone).toBe(true);
    expect(tuneUps(after) - tuneUps(s)).toBe(1);
    expect([at(after, 'g').attack, at(after, 'g').health]).toEqual([at(s, 'g').attack, at(s, 'g').health]);
    expect(after.questBuffImprove).toBeUndefined();
  });
  it('Gilded: two Tune-Ups', () => {
    const s = staged({ golden: true });
    expect(tuneUps(activate(s, 'x')) - tuneUps(s)).toBe(2);
  });
  it('the Tune-Up it gives refreshes the Equipment it was earned with', () => {
    const once = activate(staged(), 'x');
    const tu = once.hand.find((c) => c.cardId === 'sp_tuneup')!;
    const tuned = play(once, tu.uid);
    expect(tuned).not.toBe(once);
    expect(activate(tuned, 'x'), 'the charge is back').not.toBe(tuned);
  });
  it('pays once: a second activation with the Quest paid gives nothing more', () => {
    const s = withRune('rune_tool_belt', staged());
    const once = activate(s, 'x');
    const twice = activate(once, 'x');
    expect(twice).not.toBe(once);
    expect(tuneUps(twice)).toBe(tuneUps(once));
  });
});

describe('Time Capsule (owner 2026-12-15; 2 turns since 2026-12-19): survive 2 turns, Discover a minion from the tier above you', () => {
  it('is Quest: 2 turns, and its reward reads the tier above your Shop tier', () => {
    expect(CARD_INDEX['n2_timecapsule']!.quest).toEqual({ goal: { kind: 'turns', count: 2 }, reward: { kind: 'discover', aboveShopTier: 1 } });
    expect(CARD_INDEX['n2_timecapsule']!.text).toBe('**Quest:** survive **2** turns. **Reward:** **Discover** a minion from the tier above you.');
    expect(CARD_INDEX['n2_timecapsule']!.goldenText).toBe('**Quest:** survive **2** turns. **Reward:** **Discover 2** minions from the tier above you.');
  });
  it('one Start of Turn is not enough: it counts 1 and pays nothing', () => {
    const s = survive(run([armed('n2_timecapsule', 'q', 0)]));
    expect(at(s, 'q').minionQuestProgress).toBe(1);
    expect(at(s, 'q').minionQuestDone).toBeUndefined();
    expect(offered(s)).toEqual([]);
  });
  it('pays at the second Start of Turn it stands on the board: every option is one tier above the Shop tier', () => {
    for (const tier of [1, 2, 3, 4, 5]) {
      const s = survive(run([armed('n2_timecapsule', 'q', 1)], [], { tier }));
      expect(at(s, 'q')).toMatchObject({ minionQuestProgress: 2, minionQuestDone: true });
      expect(offered(s).length, `tier ${tier}`).toBeGreaterThan(0);
      for (const id of offered(s)) expect(CARD_INDEX[id]!.tier, `${id} at Shop tier ${s.tier}`).toBe(s.tier + 1);
    }
  });
  it('at the top tier there is no tier above: it Discovers from the top tier', () => {
    const s = survive(run([armed('n2_timecapsule', 'q', 1)], [], { tier: 6 }));
    expect(offered(s).length).toBeGreaterThan(0);
    for (const id of offered(s)) expect(CARD_INDEX[id]!.tier, id).toBe(6);
  });
  it('Gilded: two Discovers', () => {
    const s = survive(run([armed('n2_timecapsule', 'q', 1, { golden: true })]));
    expect((s.discover ? 1 : 0) + (s.discoverQueue?.length ?? 0)).toBe(2);
  });
  // Owner 2026-12-15: "it needs to NOT die the combat before. it is currently just triggering next turn no matter what".
  const killer = (s: RunState): RunState => {
    const f = { ...foe(s), minions: [{ cardId: 'sandbag', attack: 50, health: 400, keywords: [] }] } as BoardSnapshot;
    const n = act(act({ ...s, servedBoards: { [s.wave]: f } }, { type: 'faceOmen' }), { type: 'resolveCombat' });
    expect(n.phase).toBe('recruit');
    return n;
  };
  it('does not pay when it died in the combat before, then pays after one it survives', () => {
    const dead = killer(run([armed('n2_timecapsule', 'q', 1)]));
    expect(at(dead, 'q').minionQuestProgress).toBe(1);
    expect(at(dead, 'q').minionQuestDone).toBeUndefined();
    expect(offered(dead)).toEqual([]);
    const alive = survive(dead);
    expect(at(alive, 'q')).toMatchObject({ minionQuestProgress: 2, minionQuestDone: true });
    expect(offered(alive).length).toBeGreaterThan(0);
  });
  it('a Rise still died: it does not count', () => {
    const s = killer(run([armed('n2_timecapsule', 'q', 1, { keywords: ['R'] })]));
    expect(at(s, 'q').minionQuestDone).toBeUndefined();
  });
  it('only the one that died misses out', () => {
    const f = (s: RunState): BoardSnapshot => ({ ...foe(s), minions: [{ cardId: 'sandbag', attack: 50, health: 1, keywords: [] }] } as BoardSnapshot);
    const s0 = run([armed('n2_timecapsule', 'a', 1, { keywords: ['T'] }), armed('n2_timecapsule', 'b', 1)]);
    const s = act(act({ ...s0, servedBoards: { [s0.wave]: f(s0) } }, { type: 'faceOmen' }), { type: 'resolveCombat' });
    expect([at(s, 'a').minionQuestDone, at(s, 'b').minionQuestDone]).toEqual([undefined, true]);
  });
  it('does not count while it is in hand', () => {
    const s = nextShop(run([], [card('n2_timecapsule', 'q')]));
    expect(at(s, 'q').minionQuestProgress ?? 0).toBe(0);
  });
});

describe('Triple Seeker', () => {
  const offer = (uid: string): ShopCard => ({ uid, cardId: 'n2_tripleseeker', cost: 3 } as ShopCard);
  const inShop = (): RunState => poke({ ...run(), shop: [offer('s1'), offer('s2')] });

  it('rolls its type when it shows up in the Shop, and the type survives the buy, the hand and the board', () => {
    let s = inShop();
    const rolled = s.shop.find((o) => o.uid === 's1')!.minionQuestTribe!;
    expect(TRIBES, 'a type the run sells').toContain(rolled);
    s = act(s, { type: 'buy', uid: 's1' });
    const bought = s.hand.find((c) => c.cardId === 'n2_tripleseeker')!;
    expect(bought.minionQuestTribe, 'in hand').toBe(rolled);
    s = play(s, bought.uid);
    expect(at(s, bought.uid)).toMatchObject({ minionQuestTribe: rolled, minionQuestProgress: 0, minionQuestOwner: bought.uid });
    s = poke(poke(s));
    expect(at(s, bought.uid).minionQuestTribe, 'never re-rolled').toBe(rolled);
  });
  it('the roll is seeded: the same run rolls the same types, and a save keeps them', () => {
    const a = inShop();
    const b = inShop();
    expect(a.shop.map((o) => o.minionQuestTribe)).toEqual(b.shop.map((o) => o.minionQuestTribe));
    expect(deserialize(serialize(a)).shop.map((o) => o.minionQuestTribe)).toEqual(a.shop.map((o) => o.minionQuestTribe));
  });
  it('a copy that reaches the hand without a Shop offer rolls there', () => {
    const s = poke(run([], [card('n2_tripleseeker', 'h')]));
    expect(TRIBES).toContain(at(s, 'h').minionQuestTribe);
  });
  it('counts only minions of its type played from hand, and pays one Triple Reward at five (owner 2026-12-15, was six)', () => {
    let s = run([armed('n2_tripleseeker', 'q', 3, { minionQuestTribe: 'beast' })], [card('o32_dragon', 'd'), card('o32_beast', 'b1'), card('o32_beast', 'b2')]);
    s = play(s, 'd');
    expect(at(s, 'q').minionQuestProgress, 'a Dragon is not its type').toBe(3);
    s = play(s, 'b1');
    expect(at(s, 'q').minionQuestProgress).toBe(4);
    expect(s.hand.some((c) => c.cardId === 'discoverspell')).toBe(false);
    s = play(s, 'b2');
    expect(at(s, 'q')).toMatchObject({ minionQuestProgress: 5, minionQuestDone: true });
    expect(s.hand.filter((c) => c.cardId === 'discoverspell').length, 'one Triple Reward').toBe(1);
  });
  it("can't be Gilded: three copies do not combine, and a Gild effect skips it", () => {
    const three = poke(run([card('n2_tripleseeker', 'a'), card('n2_tripleseeker', 'b')], [card('n2_tripleseeker', 'c')]));
    expect([...three.board, ...three.hand].filter((c) => c.cardId === 'n2_tripleseeker').length).toBe(3);
    expect([...three.board, ...three.hand].some((c) => c.golden)).toBe(false);
    const c = card('n2_tripleseeker', 'x');
    gildMinion(c, run());
    expect(c).toMatchObject({ golden: false, attack: 3, health: 3 });
    // Golden Touch (gild a random Shop minion) never picks its offer.
    const touch = CARD_INDEX['goldentouch'] ?? Object.values(CARD_INDEX).find((d) => d.effects.some((e) => e.do === 'spellGildRandomTavern'))!;
    const s = play({ ...run([], [card(touch.id, 'gt')]), shop: [offer('s1')] }, 'gt');
    expect(s.shop.find((o) => o.uid === 's1')?.golden ?? false).toBe(false);
  });
});

describe('Mercenary and the Contract', () => {
  it('playing it grants Contract at 2 Gold', () => {
    const s = play(run([], [card('n2_mercenary', 'm')]), 'm');
    expect(equipmentOf(CARD_INDEX['n2_mercenary'])).toBe(CONTRACT);
    expect(equipmentState(s).available.map((g) => g.equipmentId)).toEqual(['contract']);
    expect(equipmentCostOf(s, CONTRACT)).toBe(2);
  });
  it('using it Discovers minions of types you do not control, for 2 Gold, once per turn', () => {
    let s = play(run([card('o32_beast', 'b'), card('o32_dragon', 'd')], [card('n2_mercenary', 'm')]), 'm');
    const gold = s.embers;
    s = activate(s);
    expect(gold - s.embers).toBe(2);
    expect(offered(s).length).toBeGreaterThan(0);
    for (const id of offered(s)) {
      const def = CARD_INDEX[id]!;
      expect(['kobold', 'demon', 'dwarf'].some((t) => def.tribe === t || def.tribe2 === t) || !!def.universalTribe, `${id} is a type not on the board`).toBe(true);
    }
    expect(equipmentChargesOf(s, 'contract')).toBe(0);
  });
  it('Gilded: two Discovers', () => {
    const s = activate(play(run([card('o32_beast', 'b')], [card('n2_mercenary', 'm', { golden: true })]), 'm'));
    expect((s.discover ? 1 : 0) + (s.discoverQueue?.length ?? 0)).toBe(2);
  });
});

describe('Equipment charges and cost: Grand Architect, Tool Belt, Tune-Up and the Cascades Equipment runes', () => {
  /** Frank (Bloodpot, 1 Gold) and the Sculptor (Titan Hammer, 3 Gold) on the board, both held, plus a target. */
  const smiths = (extra: BoardCard[] = [], over: Partial<RunState> = {}): RunState => {
    let s = run([card('o32_filler', 'x'), ...extra], [card('e3_frank', 'f'), card('e3_sculptor', 't')], over);
    s = play(s, 'f');
    s = play(s, 't');
    return act(s, { type: 'selectEquipment', equipmentId: BLOODPOT.id });
  };
  const useAll = (s: RunState): { s: RunState; uses: number } => {
    let uses = 0;
    for (let i = 0; i < 12; i++) {
      const next = activate(s, 'x');
      if (next === s) break;
      s = next;
      uses++;
    }
    return { s, uses };
  };

  it('baseline: one use each, at the printed cost', () => {
    const s = smiths();
    expect(equipmentOwnCapacity(s)).toBe(1);
    expect([equipmentCostOf(s, BLOODPOT), equipmentCostOf(s, TITAN_HAMMER)]).toEqual([1, 3]);
    expect(useAll(s).uses).toBe(1);
  });
  it('Grand Architect: twice per turn and (1) less, only while it is on your board', () => {
    let s = smiths([card('n2_grandarchitect', 'ga')]);
    expect(equipmentAuraOf(s)).toEqual({ uses: 1, less: 1 });
    expect([equipmentChargesOf(s, BLOODPOT.id), equipmentChargesOf(s, TITAN_HAMMER.id)]).toEqual([2, 2]);
    expect([equipmentCostOf(s, BLOODPOT), equipmentCostOf(s, TITAN_HAMMER)]).toEqual([0, 2]);
    const gold = s.embers;
    const used = useAll(s);
    expect(used.uses, 'Bloodpot fired twice').toBe(2);
    expect(gold - used.s.embers, 'at 0 Gold each').toBe(0);
    expect(equipmentChargesOf(used.s, TITAN_HAMMER.id), 'each Equipment has its own two').toBe(2);
    // In hand it does nothing.
    s = smiths([], { });
    s = { ...s, hand: [...s.hand, card('n2_grandarchitect', 'ga')] };
    expect(equipmentOwnCapacity(s)).toBe(1);
    expect(equipmentCostOf(s, TITAN_HAMMER)).toBe(3);
  });
  it('Grand Architect leaving mid-turn takes the unused charge with it; arriving mid-turn adds one', () => {
    let s = activate(smiths([card('n2_grandarchitect', 'ga')]), 'x'); // one of two used
    expect(equipmentChargesOf(s, BLOODPOT.id)).toBe(1);
    s = sell(s, 'ga');
    expect(equipmentChargesOf(s, BLOODPOT.id), 'sold: back to one a turn, already used').toBe(0);
    let late = activate(smiths(), 'x');
    expect(equipmentChargesOf(late, BLOODPOT.id)).toBe(0);
    late = play({ ...late, hand: [card('n2_grandarchitect', 'ga')] }, 'ga');
    expect(equipmentChargesOf(late, BLOODPOT.id), 'played after a use: one more').toBe(1);
  });
  it('Gilded Grand Architect: three times and (2) less; two Architects do not stack', () => {
    const g = smiths([card('n2_grandarchitect', 'ga', { golden: true })]);
    expect(equipmentOwnCapacity(g)).toBe(3);
    expect(equipmentCostOf(g, TITAN_HAMMER)).toBe(1);
    expect(useAll(g).uses).toBe(3);
    const two = smiths([card('n2_grandarchitect', 'ga'), card('n2_grandarchitect', 'gb')]);
    expect(equipmentOwnCapacity(two)).toBe(2);
    expect(equipmentCostOf(two, TITAN_HAMMER)).toBe(2);
  });
  it('Tool Belt: one more use on each Equipment, per copy, bought at the Runeforge', () => {
    let s = withRune('rune_tool_belt', smiths());
    expect(s.questFlags?.runeToolBelt).toBe(true);
    expect([equipmentChargesOf(s, BLOODPOT.id), equipmentChargesOf(s, TITAN_HAMMER.id)]).toEqual([2, 2]);
    expect(equipmentCostOf(s, BLOODPOT), 'no cost change').toBe(1);
    expect(useAll(s).uses).toBe(2);
    s = withRune('rune_tool_belt', s);
    expect(equipmentOwnCapacity(s), 'a second copy adds another').toBe(3);
  });
  it('Tool Belt + Grand Architect add up: three uses, and the charges come back next turn', () => {
    let s = withRune('rune_tool_belt', smiths([card('n2_grandarchitect', 'ga')]));
    expect(equipmentOwnCapacity(s)).toBe(3);
    const used = useAll(s);
    expect(used.uses).toBe(3);
    s = nextShop(used.s);
    expect(equipmentChargesOf(s, BLOODPOT.id), 'rebuilt at Start of Turn').toBe(3);
  });
  it('Efficient Tooling + Grand Architect: the reductions add on the first use, then only the Architect', () => {
    let s = withRune('rune_efficient_tooling', smiths([card('n2_grandarchitect', 'ga')]));
    s = act(s, { type: 'selectEquipment', equipmentId: TITAN_HAMMER.id });
    expect(equipmentCostOf(s, TITAN_HAMMER), '3 - 1 - 2').toBe(0);
    const gold = s.embers;
    s = activate(s, 'x');
    expect(s.embers).toBe(gold);
    expect(procs(s, 'rune_efficient_tooling')).toBe(1);
    expect(equipmentCostOf(s, TITAN_HAMMER), 'second use: 3 - 1').toBe(2);
    s = activate(s, 'x');
    expect(gold - s.embers).toBe(2);
  });
  it('Efficient Tooling is not credited when the Architect already made the use free', () => {
    let s = withRune('rune_efficient_tooling', smiths([card('n2_grandarchitect', 'ga')])); // Bloodpot: 1 - 1 = 0 already
    s = activate(s, 'x');
    expect(procs(s, 'rune_efficient_tooling')).toBe(0);
  });
  it('Overcharge + Tool Belt: the free first use spends no charge, so two more follow', () => {
    const s = withRune('rune_tool_belt', withRune('rune_overcharge', smiths()));
    expect(equipmentCostOf(s, BLOODPOT)).toBe(0);
    const gold = s.embers;
    const used = useAll(s);
    expect(used.uses, '1 free + 2 own').toBe(3);
    expect(gold - used.s.embers, 'the two charged uses cost 1 each').toBe(2);
  });
  it('Empty Hands (costs 0) stays 0 with the Architect, and its Equipment still gets the extra use', () => {
    const s = smiths([card('n2_grandarchitect', 'ga')], { equipmentFreeCards: ['e3_sculptor'] });
    expect(equipmentCostOf(s, TITAN_HAMMER)).toBe(0);
    expect(equipmentChargesOf(s, TITAN_HAMMER.id)).toBe(2);
  });
  it('the extra-use state survives a save', () => {
    const s = activate(activate(smiths([card('n2_grandarchitect', 'ga', { golden: true })]), 'x'), 'x');
    expect(equipmentChargesOf(s, BLOODPOT.id)).toBe(1);
    expect(equipmentChargesOf(deserialize(serialize(s)), BLOODPOT.id)).toBe(1);
  });

  describe('Tune-Up', () => {
    const tune = (s: RunState): RunState => play({ ...s, hand: [...s.hand, card('sp_tuneup', 'tu')] }, 'tu');
    it('refreshes the selected Equipment and leaves its cost alone (owner 2026-12-11: no discount)', () => {
      let s = act(smiths(), { type: 'selectEquipment', equipmentId: TITAN_HAMMER.id });
      s = activate(s, 'x');
      expect(equipmentChargesOf(s, TITAN_HAMMER.id)).toBe(0);
      s = tune(s);
      expect(equipmentChargesOf(s, TITAN_HAMMER.id), 'refreshed').toBe(1);
      expect(equipmentCostOf(s, TITAN_HAMMER), 'no discount').toBe(3);
      expect(equipmentCostOf(s, BLOODPOT), 'the other Equipment is untouched').toBe(1);
      s = activate(s, 'x');
      expect(equipmentCostOf(s, TITAN_HAMMER)).toBe(3);
    });
    it('gives back every own charge with Tool Belt and Grand Architect, whose cost cut still applies', () => {
      let s = withRune('rune_tool_belt', smiths([card('n2_grandarchitect', 'ga')]));
      s = act(s, { type: 'selectEquipment', equipmentId: TITAN_HAMMER.id });
      s = useAll(s).s;
      expect(equipmentChargesOf(s, TITAN_HAMMER.id)).toBe(0);
      s = tune(s);
      expect(equipmentChargesOf(s, TITAN_HAMMER.id)).toBe(3);
      expect(equipmentCostOf(s, TITAN_HAMMER), '3 - 1 (Architect)').toBe(2);
    });
    it('its discount is gone at the end of the turn', () => {
      const s = nextShop(tune(smiths()));
      expect(equipmentCostOf(s, BLOODPOT)).toBe(1);
      expect(equipmentState(s).nextUseDiscount).toBeUndefined();
    });
    it('is only offered with an Equipment in play, and a cast with none held is refused', () => {
      const none = run();
      expect(runSpells(none).some((c) => c.id === 'sp_tuneup')).toBe(false);
      expect(runSpells(smiths()).some((c) => c.id === 'sp_tuneup')).toBe(true);
      expect(runSpells(run([card('e3_frank', 'f')])).some((c) => c.id === 'sp_tuneup'), 'a board Equip minion is enough').toBe(true);
      const held = { ...none, hand: [card('sp_tuneup', 'tu')] };
      expect(spellFizzles(held, CARD_INDEX['sp_tuneup']!)).toBe(true);
      const after = play(held, 'tu');
      expect(after.hand.map((c) => c.uid), 'kept in hand').toEqual(['tu']);
      expect(after.embers, 'no Gold spent').toBe(held.embers);
    });
  });
});

describe('Pocket Change', () => {
  const cast = (board: BoardCard[]): { before: RunState; after: RunState } => {
    const before = run(board, [card('sp_pocketchange', 'pc')]);
    return { before, after: play(before, 'pc') };
  };
  it('three different types: gain 3 Gold', () => {
    const { before, after } = cast([card('o32_beast', 'a'), card('o32_dragon', 'b'), card('o32_kobold', 'c')]);
    expect(after.embers - before.embers).toBe(3);
    expect(after.hand).toEqual([]);
  });
  it('two types: the cast is refused, the card and the Gold stay', () => {
    const { before, after } = cast([card('o32_beast', 'a'), card('o32_beast', 'a2'), card('o32_dragon', 'b'), card('o32_filler', 'n')]);
    expect(after.embers).toBe(before.embers);
    expect(after.hand.map((c) => c.uid)).toEqual(['pc']);
  });
  it('one type per minion: a dual-type minion is one type, and it takes whichever is free', () => {
    expect(distinctTypesControlled(run([card('o32_dual', 'x')]))).toBe(1);
    expect(distinctTypesControlled(run([card('o32_dual', 'x'), card('o32_dragon', 'd')])), 'Dragon/Demon beside a Dragon = 2').toBe(2);
    expect(distinctTypesControlled(run([card('o32_dragon', 'd'), card('o32_dual', 'x'), card('o32_demon', 'm')])), 'three minions, two types').toBe(2);
    expect(distinctTypesControlled(run([card('o32_filler', 'n'), card('o32_filler', 'n2'), card('o32_filler', 'n3')])), 'Neutral is not a type').toBe(0);
  });
});

describe('Last Orders', () => {
  const ALES = ['wo_mine', 'wo_reinforcement', 'wo_champion', 'wo_health', 'wo_attack'];
  it('gives a Dwarven Ale, and the next Ale cast from hand this turn casts twice', () => {
    let s = play(run([card('o32_filler', 'x')], [card('sp_lastorders', 'lo')]), 'lo');
    expect(s.hand.length).toBe(1);
    expect(ALES).toContain(s.hand[0]!.cardId);
    expect(s.lastOrdersArmed).toBe(1);
    // Cast a Golden Ale (gain 2 Gold) from hand: it pays twice.
    s = { ...s, hand: [card('wo_mine', 'ale'), card('wo_mine', 'ale2')] };
    expect(spellCasts(s, CARD_INDEX['wo_mine']!)).toBe(2);
    let gold = s.embers;
    s = play(s, 'ale');
    expect(s.embers - gold, '2 Gold, twice').toBe(4);
    expect(s.lastOrdersArmed, 'spent').toBeUndefined();
    gold = s.embers;
    s = play(s, 'ale2');
    expect(s.embers - gold, 'the Ale after that casts once').toBe(2);
  });
  it('a spell that is not an Ale does not spend it, and it is gone next turn', () => {
    let s = play(run([card('o32_beast', 'a'), card('o32_dragon', 'b'), card('o32_kobold', 'c')], [card('sp_lastorders', 'lo'), card('sp_pocketchange', 'pc')]), 'lo');
    s = play(s, 'pc');
    expect(s.lastOrdersArmed).toBe(1);
    expect(nextShop(s).lastOrdersArmed).toBeUndefined();
  });
  it('is a Dwarf spell: only offered when Dwarves are in the run', () => {
    expect(runSpells(run()).some((c) => c.id === 'sp_lastorders')).toBe(true);
    expect(runSpells({ ...run(), tribes: ['kobold', 'dragon', 'beast', 'demon'] }).some((c) => c.id === 'sp_lastorders')).toBe(false);
  });
});

describe('Dig Site', () => {
  it('Discovers minions that grant Equipment, up to your Shop Tier', () => {
    const s = play(run([], [card('sp_digsite', 'ds')]), 'ds');
    expect(offered(s).length).toBeGreaterThan(0);
    for (const id of offered(s)) {
      expect(hasEquip(CARD_INDEX[id]), `${id} is an Equip minion`).toBe(true);
      expect(CARD_INDEX[id]!.tier).toBeLessThanOrEqual(6);
    }
    expect(s.hand).toEqual([]);
  });
});

describe('Again! (owner 2026-12-15; ARCHIVED 2026-12-19): an old save that holds one can still cast it', () => {
  const paid = (over: Partial<BoardCard> = {}): BoardCard =>
    armed('k_rookieminer', 'q', CARD_INDEX['k_rookieminer']!.quest!.goal.count, { minionQuestDone: true, attack: 9, health: 11, keywords: ['T'], ...over });
  const again = (): BoardCard => card('sp_again', 'ag');

  it('is archived: it resolves by id, but no Cascades pool offers it', () => {
    expect(CARD_INDEX['sp_again']).toMatchObject({ name: 'Again!', tier: 3, cost: 1, spell: true, target: 'friendly', targetNotOpenQuest: true });
    expect(runSpells(run()).some((c) => c.id === 'sp_again')).toBe(false);
    expect(SETS.set5.own.some((c) => c.id === 'sp_again')).toBe(false);
  });
  it('the Quest counts from 0 again and nothing else on the minion changes', () => {
    const s = play(run([paid()], [again()]), 'ag', 'q');
    expect(s.hand).toEqual([]);
    expect(at(s, 'q')).toMatchObject({ minionQuestProgress: 0, minionQuestOwner: 'q', attack: 9, health: 11, keywords: ['T'], golden: false });
    expect(at(s, 'q').minionQuestDone).toBeUndefined();
  });
  it('works on a Gilded Quest minion, which stays Gilded', () => {
    const s = play(run([paid({ golden: true })], [again()]), 'ag', 'q');
    expect(at(s, 'q')).toMatchObject({ golden: true, minionQuestProgress: 0, attack: 9, health: 11 });
    expect(at(s, 'q').minionQuestDone).toBeUndefined();
  });
  it('the reset minion can pay its Reward a second time', () => {
    const reset = play(run([paid()], [again()]), 'ag', 'q');
    const full: RunState = { ...reset, board: reset.board.map((c) => (c.uid === 'q' ? { ...c, minionQuestProgress: CARD_INDEX['k_rookieminer']!.quest!.goal.count } : c)) };
    const after = poke(full);
    expect(!!after.discover || (after.discoverQueue?.length ?? 0) > 0, 'the Reward opens again').toBe(true);
    expect(at(after, 'q').minionQuestDone).toBe(true);
  });
  it('a Quest still in progress refuses the cast: the spell stays in hand and nothing counts', () => {
    const open = run([armed('k_rookieminer', 'q', 2), card('o32_beast', 'b')], [again()]);
    expect(play(open, 'ag', 'q')).toBe(open);
  });
  it('on a minion with no Quest the spell is spent and counts as a spell cast, and the minion is untouched', () => {
    const open = run([armed('k_rookieminer', 'q', 2), card('o32_beast', 'b', { attack: 4, health: 6 })], [again()]);
    const s = play(open, 'ag', 'b');
    expect(s.hand).toEqual([]);
    expect(s.spellsCast).toBe((open.spellsCast ?? 0) + 1);
    expect(at(s, 'b')).toMatchObject({ attack: 4, health: 6 });
    expect(at(s, 'q').minionQuestProgress, 'another minion\'s open Quest is not touched').toBe(2);
  });
});

describe('Questie (owner 2026-12-15; 2026-12-19: Discover a Quest minion, 2 Gold, no Again!)', () => {
  it('is a Basic rune offered in Cascades, costs 2 and says only the Discover', () => {
    expect(RUNES.find((r) => r.id === 'rune_questie')).toMatchObject({ name: 'Questie', sets: ['set5'], cost: 2, text: '**Discover** a **Quest** minion.' });
    expect(EPIC_RUNES.some((r) => r.id === 'rune_questie')).toBe(false);
  });
  it('opens a Discover of Quest minions only: never an Evolve minion (R-EVOLVE-NOT-QUEST-01)', () => {
    // Many seeds, so an Evolve minion in the pool would surface in some offer.
    const seen = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const s = withRune('rune_questie', run([], [], { rngCursor: seed * 7919 }));
      expect(s.discover!.length).toBeGreaterThan(0);
      for (const id of s.discover!) seen.add(id);
    }
    for (const id of seen) {
      const def = CARD_INDEX[id]!;
      expect(!!def.quest && !def.spell, id).toBe(true);
      expect(def.quest!.reward.kind, `${id} is an Evolve minion`).not.toBe('evolve');
    }
  });
  it('never grants an Again!', () => {
    let s = withRune('rune_questie', run());
    s = act(s, { type: 'discover', index: 0 });
    for (let i = 0; i < 4; i++) s = nextShop(s);
    expect(s.hand.some((c) => c.cardId === 'sp_again')).toBe(false);
    expect(s.runeCadenceGrants ?? []).toEqual([]);
  });
});

describe('Mirror Image', () => {
  it('gives a plain copy of the target: base stats, never Gilded, the target untouched', () => {
    const target = card('o32_beast', 'b', { golden: true, attack: 40, health: 40, keywords: ['T'] });
    const s = play(run([target], [card('sp_mirrorimage', 'mi')]), 'mi', 'b');
    expect(at(s, 'b')).toMatchObject({ golden: true, attack: 40, health: 40 });
    expect(s.hand.length).toBe(1);
    expect(s.hand[0]).toMatchObject({ cardId: 'o32_beast', golden: false, attack: 1, health: 30, keywords: [] });
    expect(s.hand[0]!.uid).not.toBe('b');
  });
  it('cannot multi-cast (owner balance 2026-12-10): Yazzus, a Gilded Yazzus, Queen Morro and a next-spell charge all leave it at one copy', () => {
    const def = CARD_INDEX['sp_mirrorimage']!;
    expect(def.singleCast).toBe(true);
    expect(def.text).toContain('**(Cannot multi-cast)**');
    const boards: [string, BoardCard[], Partial<RunState>][] = [
      ['Yazzus', [card('yazzus', 'y')], {}],
      ['Gilded Yazzus', [card('yazzus', 'y', { golden: true })], {}],
      ['Queen Morro', [card('d3_morro', 'q')], {}],
      ['a next-spell charge', [], { nextSpellExtraCasts: 2 }],
    ];
    for (const [name, extra, over] of boards) {
      const before = run([card('o32_beast', 'b'), ...extra], [card('sp_mirrorimage', 'mi')], over);
      expect(spellCasts(before, def), name).toBe(1);
      const s = play(before, 'mi', 'b');
      expect(s.hand.filter((c) => c.cardId === 'o32_beast'), name).toHaveLength(1);
    }
  });
  it('Pocket Change is a Tier 4 spell (owner balance 2026-12-10, was Tier 1)', () => {
    expect(CARD_INDEX['sp_pocketchange']!.tier).toBe(4);
  });
  it('needs a friendly minion to target', () => {
    const before = run([], [card('sp_mirrorimage', 'mi')]);
    const after = play(before, 'mi');
    expect(after.hand.map((c) => c.uid)).toEqual(['mi']);
    expect(after.embers).toBe(before.embers);
  });
});

describe('Bounty Board', () => {
  // Piggy ("Sell 6 minions", +1 max Gold) is a Quest minion; Pocket Watch ("When you Sell 4 minions, Evolve") is an
  // Evolve minion. Both pay (owner 2026-12-27, R-BOUNTY-EVOLVE-01).
  it('a Quest completed in the Shop pays 3 Gold at once, per copy held', () => {
    let s = withRune('rune_bounty_board', run([armed('dw_piggy', 'q', 5), card('o32_filler', 'a')]));
    const gold = s.embers;
    s = sell(s, 'a');
    expect(at(s, 'q').minionQuestDone).toBe(true);
    expect(s.embers - gold - 1, 'beyond the 1 Gold sale').toBe(BOUNTY_BOARD_GOLD);
    expect(procs(s, 'rune_bounty_board')).toBe(1);
    let two = withRune('rune_bounty_board', withRune('rune_bounty_board', run([armed('dw_piggy', 'q', 5), card('o32_filler', 'a')])));
    const g2 = two.embers;
    two = sell(two, 'a');
    expect(two.embers - g2 - 1).toBe(BOUNTY_BOARD_GOLD * 2);
  });
  it('a minion that Evolves in the Shop pays 3 Gold at once, per copy held (owner 2026-12-27, R-BOUNTY-EVOLVE-01)', () => {
    for (const copies of [1, 2]) {
      let s = run([armed('n2_stopwatch', 'q', 3), card('o32_filler', 'a')]);
      for (let i = 0; i < copies; i++) s = withRune('rune_bounty_board', s);
      const gold = s.embers;
      s = sell(s, 'a');
      expect(at(s, 'q').cardId, 'it evolved').toBe('n2_stopwatch_done');
      expect(s.embers - gold - 1, 'beyond the 1 Gold sale').toBe(BOUNTY_BOARD_GOLD * copies);
      expect(procs(s, 'rune_bounty_board')).toBe(1);
      const after = s.embers;
      s = poke(s);
      expect(s.embers - after, 'an evolve pays once').toBe(1);
    }
  });
  it('every Pocket Watch that Evolves on the same sale pays 3 Gold each', () => {
    let s = withRune('rune_bounty_board', run([armed('n2_stopwatch', 'q1', 3), armed('n2_stopwatch', 'q2', 3), armed('n2_stopwatch_done', 'x'), card('o32_filler', 'a')]));
    const gold = s.embers;
    s = sell(s, 'a');
    expect(s.embers - gold - 1, 'two evolved, the Stopwatch beside them did not').toBe(BOUNTY_BOARD_GOLD * 2);
  });
  it('pays nothing without a completion, and nothing without the rune', () => {
    let s = withRune('rune_bounty_board', run([armed('dw_piggy', 'q', 4), card('o32_filler', 'a')]));
    const gold = s.embers;
    s = sell(s, 'a');
    expect(s.embers - gold).toBe(1);
    let bare = run([armed('dw_piggy', 'q', 5), card('o32_filler', 'a')]);
    const g = bare.embers;
    bare = sell(bare, 'a');
    expect(bare.embers - g).toBe(1);
  });
  it('a Quest that waits for the next Shop (a Discover reward) pays its Gold there', () => {
    let s = withRune('rune_bounty_board', run([armed('n2_timecapsule', 'q', 1)]));
    s = act({ ...s, servedBoards: { [s.wave]: { ...foe(s), minions: [{ cardId: 'sandbag', attack: 0, health: 1, keywords: [] }] } as BoardSnapshot } }, { type: 'faceOmen' });
    const base = act({ ...s, questFlags: { ...s.questFlags, runeBountyBoard: false } }, { type: 'resolveCombat' });
    const paid = act(s, { type: 'resolveCombat' });
    expect(at(paid, 'q').minionQuestDone).toBe(true);
    expect(paid.embers - base.embers).toBe(BOUNTY_BOARD_GOLD);
  });
  it('an evolve in a fight pays its Gold at the start of the next Shop (owner 2026-12-27, R-BOUNTY-EVOLVE-01)', () => {
    let s = withRune('rune_bounty_board', run([armed('o32_dmgquest', 'q')]));
    s = faceOmen(s);
    const base = act({ ...s, questFlags: { ...s.questFlags, runeBountyBoard: false } }, { type: 'resolveCombat' });
    const paid = act(s, { type: 'resolveCombat' });
    expect(at(paid, 'q').cardId, 'it evolved').toBe('n2_stopwatch_done');
    expect(paid.embers - base.embers).toBe(BOUNTY_BOARD_GOLD);
  });
});
