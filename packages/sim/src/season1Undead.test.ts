/**
 * SEASON 1 UNDEAD (set 6, owner planner board 2026-12-21). Every changed Undead is a fork (`s6_<base>`) and the season adds
 * Husk, Gulaag, Corporal Krane, Gallows, Chelsea Grin, Gipsie, Loxley, Mort, Waster and Quote, then Rallying Wraith and Haunted (2026-12-30, when Krane and
 * Deathsayer left the pool). One block per card, through
 * the real reducer / `simulate` in every phase the card works in, plus the pool: `poolFor('set6')` holds the forks and the
 * new cards and never their bases. Revenant and Black Ice are pinned in season1UndeadBlackIce.test.ts.
 */
import { describe, expect, it } from 'vitest';
import { combatSide, makeRng, simulate, type BoardMinion, type CardDef, type CombatEvent, type Keyword } from '@game/core';
import { CARD_INDEX, EQUIPMENT_INDEX, SETS, equipmentOf, forkedCardId, poolFor } from '@game/content';
import { createRun, reduce, type Action, type BoardCard, type RunState } from './index';
import { equipmentCostOf, equipmentState } from './equipment';
import { fireRecruitDeathrattlesForTest, fireShopRally, fireShopStartOfCombat, fireSummonOverflow, settlePendingDeath, shopSprayExceptTribe } from './recruit';

const SET = 'set6';

// Test-only bodies with no effects of their own.
const FIXTURES: CardDef[] = [
  { id: 's6ut_plain', name: 's6ut_plain', tribe: 'neutral', tier: 1, attack: 1, health: 30, keywords: [], effects: [], text: '', token: true },
  { id: 's6ut_tall', name: 's6ut_tall', tribe: 'neutral', tier: 1, attack: 1, health: 60, keywords: [], effects: [], text: '', token: true },
  { id: 's6ut_dead', name: 's6ut_dead', tribe: 'undead', tier: 1, attack: 1, health: 30, keywords: [], effects: [], text: '', token: true },
  { id: 's6ut_shout', name: 's6ut_shout', tribe: 'neutral', tier: 1, attack: 1, health: 30, keywords: [], effects: [{ on: 'onPlay', do: 'battlecryBuffUndeadAttack', params: { amount: 1 } }], text: '', token: true },
  { id: 's6ut_deaddragon', name: 's6ut_deaddragon', tribe: 'undead', tribe2: 'dragon', tier: 1, attack: 1, health: 30, keywords: [], effects: [], text: '', token: true },
] as CardDef[];
for (const c of FIXTURES) CARD_INDEX[c.id] = c;

const card = (id: string, uid: string, over: Partial<BoardCard> = {}): BoardCard => {
  const c = CARD_INDEX[id]!;
  return { uid, cardId: id, tribe: c.tribe, tribe2: c.tribe2, attack: c.attack, health: c.health, keywords: [...c.keywords], golden: false, ...over } as BoardCard;
};
const run = (board: BoardCard[], hand: BoardCard[] = [], over: Partial<RunState> = {}): RunState =>
  ({ ...createRun(11, 'warden', 'ascent', undefined, SET), phase: 'recruit', embers: 60, tier: 6, discover: undefined, discoverQueue: undefined, board, hand, shop: [], ...over } as RunState);
const act = (s: RunState, a: Action): RunState => reduce(s, a);
const at = (s: RunState, uid: string): BoardCard => [...s.board, ...s.hand].find((c) => c.uid === uid)!;
const play = (s: RunState, uid: string): RunState => act(s, { type: 'play', uid, toIndex: s.board.length });
const armed = (id: string, uid: string, progress = 0, over: Partial<BoardCard> = {}): BoardCard =>
  card(id, uid, { minionQuestOwner: uid, minionQuestProgress: progress, ...over });
const skeletons = (s: RunState): BoardCard[] => s.board.filter((c) => c.cardId === 'u3_skeleton');

const FORKS: Record<string, string> = {
  deathswarmer: 's6_deathswarmer', u3_poochy: 's6_u3_poochy', soulsman: 's6_soulsman',
  u3_ems: 's6_u3_ems', u3_robinson: 's6_u3_robinson', u3_squatimus: 's6_u3_squatimus', u3_rodrick: 's6_u3_rodrick',
};
const NEW = ['s6_u_husk', 's6_u_gulaag', 's6_u_gallows', 's6_u_chelseagrin', 's6_u_gipsie', 's6_u_loxley', 's6_u_mort', 's6_u_waster', 's6_u_quote', 's6_u_wraith', 's6_u_haunted'];

describe('the Season 1 pool', () => {
  const pool = poolFor(SET);
  it.each(Object.entries(FORKS))('%s is replaced by its fork %s', (baseId, forkId) => {
    expect(CARD_INDEX[forkId], forkId).toBeTruthy();
    expect(pool.buyable.some((c) => c.id === forkId), `${forkId} is drawable`).toBe(true);
    expect(pool.all.some((c) => c.id === baseId), `${baseId} is out`).toBe(false);
    expect(forkedCardId(SET, baseId), 'a grant by the base id resolves to the fork').toBe(forkId);
  });
  it.each(NEW)('%s is new and drawable', (id) => {
    expect(pool.buyable.some((c) => c.id === id)).toBe(true);
  });
  it.each([['s6_u_krane', 'Corporal Krane'], ['s6_deathsayer', 'Deathsayer']])('%s left the season, and old saves and boards still know it', (id, name) => {
    for (const set of ['set6', 'set7', 'set8', 'set9'] as const) expect(poolFor(set).all.some((c) => c.id === id || c.name === name), set).toBe(false);
    expect(CARD_INDEX[id]?.name).toBe(name);
  });
  it('the shipped cards are untouched', () => {
    expect(CARD_INDEX['deathswarmer']).toMatchObject({ attack: 0 });
    expect(CARD_INDEX['soulsman']).toMatchObject({ tier: 3, attack: 2, health: 5 });
    expect(CARD_INDEX['deathsayer']).toMatchObject({ tier: 4, health: 5 });
    expect(CARD_INDEX['deathsayer']!.effects).toEqual([{ on: 'onAttack', do: 'rallyProcDeathrattle' }]);
    expect(CARD_INDEX['u3_squatimus']!.effects[0]!.params).toEqual({ attack: 3, health: 4 });
    expect(CARD_INDEX['u3_rodrick']!.name).toBe('Warden Rodrick');
    expect(CARD_INDEX['u3_poochy']!.tribe2).toBeUndefined();
    expect(equipmentOf(CARD_INDEX['u3_ems'])?.baseCost).toBe(3);
    expect(equipmentOf(CARD_INDEX['u3_robinson'])?.baseCost).toBe(3);
    expect(poolFor('set5').all.some((c) => c.id.startsWith('s6_u'))).toBe(false);
    expect(SETS.set6.enabled).toBe(false);
  });
  it('the kept Undead are still in, unforked (Revenant is forked: season1UndeadBlackIce.test.ts)', () => {
    for (const id of ['u3_noggin', 'knit', 'mumi', 'sergeant', 'u3_ending']) {
      expect(pool.all.some((c) => c.id === id), id).toBe(true);
      expect(CARD_INDEX[`s6_${id}`], id).toBeUndefined();
    }
  });
});

describe('stat, tier, type and name moves', () => {
  it.each([
    ['s6_deathswarmer', 1, 1, 3],
    ['s6_soulsman', 4, 3, 7],
    ['s6_deathsayer', 3, 3, 4],
    ['s6_u3_ems', 3, 4, 7],
    ['s6_u3_robinson', 4, 5, 6],
    ['s6_u_husk', 6, 7, 6],
    ['s6_u_gulaag', 4, 4, 3],
    ['s6_u_krane', 6, 5, 9],
    ['s6_u_gallows', 5, 7, 4],
    ['s6_u_chelseagrin', 1, 1, 4],
    ['s6_u_gipsie', 6, 8, 11],
    ['s6_u_loxley', 6, 1, 1],
    ['s6_u_mort', 5, 3, 3],
    ['s6_u_waster', 7, 10, 6],
    ['s6_u_quote', 5, 5, 5],
    ['s6_u_wraith', 3, 1, 6],
    ['s6_u_haunted', 6, 4, 10],
  ] as const)('%s is Tier %i, %i/%i', (id, tier, attack, health) => {
    expect(CARD_INDEX[id]).toMatchObject({ tier, attack, health, tribe: 'undead' });
  });
  it('Rising Pup is an Undead and a Beast; Keeper Rodrick is renamed, and Gilded summons one Gilded Spear Warden (owner 2026-12-24)', () => {
    expect(CARD_INDEX['s6_u3_poochy']).toMatchObject({ tribe: 'undead', tribe2: 'beast', keywords: ['T', 'R'] });
    const r = CARD_INDEX['s6_u3_rodrick']!;
    expect([r.name, r.attack, r.health]).toEqual(['Keeper Rodrick', 7, 3]);
    expect([r.keywords, r.text, r.goldenText]).toEqual([['R'], CARD_INDEX['u3_rodrick']!.text, '**Rise. Echo:** summon a **Gilded Spear Warden**.']);
  });
  it('Quote has Rise; Krane, Gallows and Rallying Wraith are Rally minions', () => {
    expect(CARD_INDEX['s6_u_quote']!.keywords).toEqual(['R']);
    expect(CARD_INDEX['s6_u_krane']!.keywords).toEqual(['RL']);
    expect(CARD_INDEX['s6_u_gallows']!.keywords).toEqual(['RL']);
    expect(CARD_INDEX['s6_u_wraith']!.keywords).toEqual(['RL']);
  });
});

describe('Deathswarmer: 1/3, Shout, your Undead Aura +1 Attack', () => {
  it('keeps its Shout', () => {
    const s = play(run([], [card('s6_deathswarmer', 'd')]), 'd');
    expect(s.undeadBuyAtk).toBe(1);
  });
});

describe('Deathsayer: Rally, trigger your left-most Shout (the Echo half is gone)', () => {
  it('SHOP: the left-most Shout re-fires, no Echo fires (Gilded: twice)', () => {
    for (const [golden, want] of [[false, 1], [true, 2]] as const) {
      const s = run([card('s6_u_gulaag', 'g'), card('s6ut_shout', 'sh'), card('s6_deathsayer', 'd', { golden })]);
      fireShopRally(s, at(s, 'd'));
      expect(s.undeadBuyAtk ?? 0, `golden ${golden}: the Shout only; Gulaag's Echo (+4 in the Shop) did not fire`).toBe(want);
      expect(skeletons(s)).toHaveLength(0);
    }
  });
  it('the shipped Deathsayer still fires the Echo too', () => {
    const s = run([card('s6_u_gulaag', 'g'), card('s6ut_shout', 'sh'), card('deathsayer', 'd')]);
    fireShopRally(s, at(s, 'd'));
    expect(s.undeadBuyAtk).toBe(1 + 4);
  });
  it('COMBAT: each Rally re-fires the Shout and never an Echo', () => {
    const out = fight([bm('s6_u_mort', { attack: 0, health: 900 }), bm('s6ut_shout', { attack: 0, health: 900 }), bm('s6_deathsayer', { health: 900 })], [bm('s6ut_plain', { attack: 0, health: 900 })]);
    const sayer = out.initial.player[2]!.uid;
    const n = attacks(out.events).filter((a) => a.attacker === sayer).length;
    expect(n).toBeGreaterThan(0);
    expect(out.events.some((e) => e.type === 'summon' && e.minion.cardId === 'u3_skeleton'), "Mort's Echo never fired").toBe(false);
    expect(out.playerUndeadBuyAtkGain).toBe(n);
  });
});

describe('EMS and Robinson: their Equipment cost 2', () => {
  it('EMS: Equip Deathfibrillator (2), and it still gives Rise then destroys', () => {
    let s = play(run([card('u3_poochy', 'p', { keywords: ['T'] })], [card('s6_u3_ems', 'e')]), 'e');
    expect(equipmentState(s).available.map((g) => g.equipmentId)).toEqual(['s6_deathfibrillator']);
    expect(equipmentCostOf(s, EQUIPMENT_INDEX.s6_deathfibrillator!)).toBe(2);
    const gold = s.embers;
    s = act(s, { type: 'activateEquipment', targetUid: 'p' });
    expect(gold - s.embers).toBe(2);
    expect(s.pendingDeath?.uid).toBe('p');
    s = act(s, { type: 'resolveShopDeath' });
    expect(s.board.some((c) => c.cardId === 'u3_poochy' && c.uid !== 'p'), 'it Rose').toBe(true);
  });
  it('Robinson: Equip Coffin Flop (2), a Discover of an Undead (Gilded: twice)', () => {
    let s = play(run([], [card('s6_u3_robinson', 'r')]), 'r');
    expect(equipmentState(s).available.map((g) => g.equipmentId)).toEqual(['s6_coffin_flop']);
    expect(equipmentCostOf(s, EQUIPMENT_INDEX.s6_coffin_flop!)).toBe(2);
    const gold = s.embers;
    s = act(s, { type: 'activateEquipment' });
    expect(gold - s.embers).toBe(2);
    expect(s.discover?.length ?? 0).toBeGreaterThan(0);
    expect(s.discover!.every((id) => CARD_INDEX[id]!.tribe === 'undead' || CARD_INDEX[id]!.tribe2 === 'undead' || CARD_INDEX[id]!.universalTribe)).toBe(true);
    expect(EQUIPMENT_INDEX.s6_coffin_flop!.gildedParams).toEqual({ tribe: 'undead', count: 2 });
  });
});

describe('Squatimus: Overflow, give your minions +4/+4 permanently', () => {
  it('SHOP: +4/+4 (Gilded +8/+8)', () => {
    for (const [golden, want] of [[false, 4], [true, 8]] as const) {
      const s = run([card('s6_u3_squatimus', 'q', { golden }), card('s6ut_plain', 'a')]);
      fireSummonOverflow(s);
      expect([at(s, 'a').attack, at(s, 'a').health]).toEqual([1 + want, 30 + want]);
    }
  });
});

describe('Rallying Wraith: Rally, give your Undead Aura +2 Attack', () => {
  it('SHOP: +2 (Gilded +4) for the board and hand Undead and every future one, and only on its own Rally', () => {
    for (const [golden, want] of [[false, 2], [true, 4]] as const) {
      const s = run([card('s6_u_wraith', 'w', { golden }), card('s6ut_dead', 'u'), card('s6ut_plain', 'n')], [card('s6ut_dead', 'h')]);
      fireShopRally(s, at(s, 'n'));
      expect(s.undeadBuyAtk ?? 0, 'another minion rallying').toBe(0);
      fireShopRally(s, at(s, 'w'));
      expect(s.undeadBuyAtk).toBe(want);
      expect([at(s, 'u').attack, at(s, 'h').attack, at(s, 'n').attack]).toEqual([1, 1, 1].map((v, i) => (i < 2 ? v + want : v)));
    }
  });
  it('COMBAT: each of its attacks gives +2 (Gilded +4) to the living Undead, and the total comes home', () => {
    for (const [golden, want] of [[false, 2], [true, 4]] as const) {
      const out = fight([bm('s6_u_wraith', { health: 900, golden }), bm('s6ut_dead', { attack: 0, health: 900 }), bm('s6ut_plain', { attack: 0, health: 900 })], [bm('s6ut_plain', { attack: 0, health: 900 })]);
      const [wraith, dead, plain] = out.initial.player.map((m) => m.uid);
      const n = attacks(out.events).filter((a) => a.attacker === wraith).length;
      expect(n).toBeGreaterThan(0);
      expect(out.playerUndeadBuyAtkGain).toBe(want * n);
      const buffs = out.events.filter((e): e is Extract<CombatEvent, { type: 'buff' }> => e.type === 'buff' && e.source === wraith);
      expect(buffs.filter((b) => b.target === dead).map((b) => [b.attack, b.health])).toEqual(Array(n).fill([want, 0]));
      expect(buffs.some((b) => b.target === plain), 'not an Undead').toBe(false);
    }
  });
});

describe('Haunted: Avenge (3), cast Lantern of Souls', () => {
  it('COMBAT: the 3rd friendly death casts it (Gilded: twice), the 2nd does not, and the Aura comes home', () => {
    const printed = CARD_INDEX['lanternofsouls']!.effects[0]!.params!.amount as number;
    for (const [deaths, golden, casts] of [[2, false, 0], [3, false, 1], [3, true, 2]] as const) {
      const out = fight([...fodder(deaths), bm('s6_u_haunted', { attack: 0, health: 9000, golden })], [bm('s6ut_plain', { attack: 10, health: 9000 })]);
      expect(out.events.filter((e) => e.type === 'spellcast' && e.side === 'player'), `${deaths} deaths`).toHaveLength(casts);
      expect(out.playerUndeadAuraGain?.attack ?? 0, 'what the spell itself gives').toBe(printed * casts);
    }
  });
});

describe('Husk: Avenge (4), get a random Undead minion. Echo: summon it from hand', () => {
  it('COMBAT: the 4th friendly death gets an Undead, and Husk dying summons that same minion from hand', () => {
    const out = fight([bm('s6_u_husk', { attack: 0, health: 30 }), ...fodder(4)], [bm('s6ut_plain', { attack: 10, health: 9000 })], 3, true);
    const husk = out.initial.player[0]!.uid;
    const got = out.events.filter((e): e is Extract<CombatEvent, { type: 'toHand' }> => e.type === 'toHand' && e.source === husk);
    expect(got).toHaveLength(1);
    const def = CARD_INDEX[got[0]!.cardId]!;
    expect(def.tribe === 'undead' || def.tribe2 === 'undead').toBe(true);
    const dies = out.events.findIndex((e) => e.type === 'death' && e.target === husk);
    expect(dies).toBeGreaterThan(-1);
    const summoned = out.events.slice(dies).filter((e): e is Extract<CombatEvent, { type: 'summon' }> => e.type === 'summon' && e.side === 'player');
    expect(summoned.some((e) => e.minion.cardId === def.id && e.fromHandUid === got[0]!.uid), 'that card, summoned from hand').toBe(true);
    expect(out.playerHandGrants).toContain(def.id); // the card itself stays in hand
  });
  it('COMBAT: Gilded gets two and summons both', () => {
    const out = fight([bm('s6_u_husk', { attack: 0, health: 30, golden: true }), ...fodder(4)], [bm('s6ut_plain', { attack: 100, health: 9000 })], 3, true);
    const husk = out.initial.player[0]!.uid;
    const got = out.events.filter((e): e is Extract<CombatEvent, { type: 'toHand' }> => e.type === 'toHand' && e.source === husk);
    expect(got).toHaveLength(2);
    const fromHand = out.events.filter((e) => e.type === 'summon' && got.some((g) => g.uid === e.fromHandUid));
    expect(fromHand).toHaveLength(2);
  });
  it('COMBAT: a Husk that dies before its Avenge summons nothing', () => {
    const out = fight([bm('s6_u_husk', { attack: 0, health: 1, keywords: ['T'] })], [bm('s6ut_plain', { attack: 10, health: 9000 })], 3, true);
    expect(out.events.some((e) => e.type === 'summon' && e.side === 'player')).toBe(false);
  });
  it('SHOP: a Shop Echo has nothing to summon', () => {
    const s = run([card('s6_u_husk', 'h')], [card('s6ut_dead', 'x')]);
    fireRecruitDeathrattlesForTest(s, at(s, 'h'));
    expect(s.board.map((c) => c.uid)).toEqual(['h']);
    expect(s.hand.map((c) => c.uid)).toEqual(['x']);
  });
});

describe('Gulaag: Echo, give your Undead Aura +2 Attack. Gives double in the Shop', () => {
  it('SHOP: +4 (Gilded +8): the board and hand Undead and every future one', () => {
    for (const [golden, want] of [[false, 4], [true, 8]] as const) {
      const s = run([card('s6_u_gulaag', 'g', { golden }), card('s6ut_dead', 'u'), card('s6ut_plain', 'n')], [card('s6ut_dead', 'h')]);
      fireRecruitDeathrattlesForTest(s, at(s, 'g'));
      expect(s.undeadBuyAtk).toBe(want);
      expect(at(s, 'u').attack).toBe(1 + want);
      expect(at(s, 'h').attack).toBe(1 + want);
      expect(at(s, 'n').attack, 'not an Undead').toBe(1);
    }
  });
  it('COMBAT: +2 (Gilded +4), carried home', () => {
    for (const [golden, want] of [[false, 2], [true, 4]] as const) {
      const out = fight([bm('s6_u_gulaag', { attack: 0, golden }), bm('s6ut_dead', { attack: 0, health: 900 })], [bm('s6ut_plain', { attack: 10, health: 9000 })]);
      expect(out.playerUndeadBuyAtkGain, `golden ${golden}`).toBe(want);
    }
  });
});

describe("Corporal Krane: Rally, give this minion's Health to 2 different friendly minions", () => {
  it('SHOP: two different friends of any type gain its 9 Health; another Krane is never one (Gilded: twice, 18 each)', () => {
    const s = run([card('s6_u_krane', 'k'), card('s6_u_krane', 'k2'), card('s6ut_plain', 'a'), card('s6ut_plain', 'b'), card('s6ut_plain', 'c')]);
    fireShopRally(s, at(s, 'k'));
    const gained = ['a', 'b', 'c'].map((u) => at(s, u).health - 30);
    expect(gained.filter((g) => g === 9)).toHaveLength(2);
    expect(gained.filter((g) => g === 0)).toHaveLength(1);
    expect(at(s, 'k2').health, 'never another Krane').toBe(9);
    const g = run([card('s6_u_krane', 'k', { golden: true, attack: 10, health: 18 }), ...['a', 'b', 'c', 'd'].map((u) => card('s6ut_plain', u))]);
    fireShopRally(g, at(g, 'k'));
    const total = ['a', 'b', 'c', 'd'].reduce((n, u) => n + at(g, u).health - 30, 0);
    expect(total).toBe(18 * 4);
  });
  it('COMBAT: each Rally, 2 different friends gain its Health', () => {
    const out = fight([bm('s6_u_krane', { health: 900 }), bm('s6ut_plain', { attack: 0, health: 400 }), bm('s6ut_plain', { attack: 0, health: 400 }), bm('s6ut_plain', { attack: 0, health: 400 })], [bm('s6ut_plain', { attack: 0, health: 4000 })]);
    const krane = out.initial.player[0]!.uid;
    const n = attacks(out.events).filter((a) => a.attacker === krane).length;
    expect(n).toBeGreaterThan(0);
    const gifts = out.events.filter((e): e is Extract<CombatEvent, { type: 'buff' }> => e.type === 'buff' && e.source === krane);
    expect(gifts).toHaveLength(2 * n);
    expect(gifts.every((g) => g.attack === 0 && g.health === 900 && g.target !== krane)).toBe(true);
    for (let i = 0; i < n; i++) expect(gifts[2 * i]!.target, 'two different friends a Rally').not.toBe(gifts[2 * i + 1]!.target);
  });
});

describe("Gallows: Rally, also deal this minion's damage to the highest-health enemy", () => {
  it('COMBAT: its Attack lands on the tallest enemy, not a random one (Gilded: the 2 tallest)', () => {
    const foes = () => [bm('s6ut_plain', { attack: 0, health: 60, keywords: ['T'] }), bm('s6ut_plain', { attack: 0, health: 100 }), bm('s6ut_plain', { attack: 0, health: 70 })];
    const firstHits = (out: ReturnType<typeof fight>, n: number) => {
      const enemy = new Set(out.initial.enemy.map((m) => m.uid));
      return out.events.filter((e): e is Extract<CombatEvent, { type: 'dmg' }> => e.type === 'dmg' && enemy.has(e.target)).slice(0, n).map((d) => `${d.target}:${d.amount}`).sort();
    };
    const out = fight([bm('s6_u_gallows', { health: 900 })], foes());
    const [taunt, tall, mid] = out.initial.enemy.map((m) => m.uid);
    expect(firstHits(out, 2), 'the swing on the Taunt, the splash on the tallest').toEqual([`${taunt}:7`, `${tall}:7`].sort());
    const g = fight([bm('s6_u_gallows', { attack: 18, health: 900, golden: true })], foes());
    const [gt, gtall, gmid] = g.initial.enemy.map((m) => m.uid);
    expect(firstHits(g, 3)).toEqual([`${gt}:18`, `${gtall}:18`, `${gmid}:18`].sort());
    expect(mid).toBeTruthy();
  });
  it('SHOP: a Shop Rally is inert (no enemies)', () => {
    const s = run([card('s6_u_gallows', 'g'), card('s6ut_plain', 'a')]);
    fireShopRally(s, at(s, 'g'));
    expect([at(s, 'g').health, at(s, 'a').health]).toEqual([4, 30]);
  });
});

describe('Chelsea Grin: Quest, play 5 Undead minions. Reward: summon 3 Skeletons', () => {
  it('the goal and reward', () => {
    expect(CARD_INDEX['s6_u_chelseagrin']!.quest).toEqual({ goal: { kind: 'play', count: 5, tribe: 'undead' }, reward: { kind: 'summon', cardId: 'u3_skeleton', count: 3 } });
  });
  it('an Undead played counts, a non-Undead does not, and the 5th summons 3 Skeletons, which combine (Gilded: 6 plain Skeletons)', () => {
    const s = play(play(run([armed('s6_u_chelseagrin', 'q', 0)], [card('s6ut_plain', 'n'), card('s6ut_dead', 'u')]), 'n'), 'u');
    expect(at(s, 'q').minionQuestProgress).toBe(1);
    expect(skeletons(s)).toHaveLength(0);
    const fifth = (golden: boolean) => play(run([armed('s6_u_chelseagrin', 'q', 4, { golden })], [card('s6ut_dead', 'u')]), 'u');
    const paid = fifth(false);
    expect(at(paid, 'q').minionQuestDone).toBe(true);
    // Three plain Skeletons are a triple the moment they arrive (R-TRIPLE-SUMMON-01): one Gilded Skeleton in hand.
    expect(skeletons(paid)).toHaveLength(0);
    expect(paid.hand.filter((c) => c.cardId === 'u3_skeleton').map((c) => !!c.golden)).toEqual([true]);
    // Gilded: six plain ones. Five fit beside the Quest minion and the Undead played, the sixth Overflows; three of the five combine.
    const gp = fifth(true);
    expect(skeletons(gp).map((c) => [c.attack, c.health, !!c.golden])).toEqual([[1, 1, false], [1, 1, false]]);
    expect(gp.hand.filter((c) => c.cardId === 'u3_skeleton').map((c) => !!c.golden)).toEqual([true]);
  });
  it('Gilded: all six are summoned, and the ones with no room Overflow (Squatimus counts them)', () => {
    const board = [armed('s6_u_chelseagrin', 'q', 4, { golden: true }), card('s6_u3_squatimus', 'sq'), card('s6ut_plain', 'a'), card('s6ut_tall', 'b'), card('s6ut_shout', 'c')];
    const s = play(run(board, [card('s6ut_dead', 'u')]), 'u');
    expect(skeletons(s).map((c) => !!c.golden)).toEqual([false]);
    expect(at(s, 'a').attack, 'five Overflows, +4/+4 each').toBe(1 + 20);
  });
  it('Gilded with one free spot: Rune of Overflow pays for each of the five with no room (player report 2026-12-25)', () => {
    const board = [armed('s6_u_chelseagrin', 'q', 4, { golden: true }), card('s6ut_plain', 'p'), card('s6ut_plain', 'a'), card('s6ut_tall', 'b'), card('s6ut_shout', 'c')];
    const s = play(run(board, [card('s6ut_dead', 'u')], { ownedRunes: ['s6_rune_overflow'], questFlags: { runeOverflow: 4 } }), 'u');
    expect(s.board).toHaveLength(7);
    expect([at(s, 'a').attack, at(s, 'a').health]).toEqual([1 + 20, 30 + 20]);
  });
  it('a full board Overflows the Skeletons that have no room (Squatimus hears it)', () => {
    const board = [armed('s6_u_chelseagrin', 'q', 4), card('s6_u3_squatimus', 'sq'), card('s6ut_plain', 'a'), card('s6ut_tall', 'b'), card('s6ut_shout', 'c')]; // three different cards: no triple
    const s = play(run(board, [card('s6ut_dead', 'u')]), 'u');
    expect(s.board).toHaveLength(7);
    expect(skeletons(s)).toHaveLength(1);
    expect(at(s, 'a').attack, 'two Overflows, +4/+4 each').toBe(1 + 8);
  });
});

describe('Gipsie: whenever you summon an Undead, give your minions +4/+5', () => {
  it('SHOP: playing an Undead buffs every minion, any type (Gilded +8/+10); a non-Undead does nothing', () => {
    const s = play(run([card('s6_u_gipsie', 'g'), card('s6ut_plain', 'a')], [card('s6ut_dead', 'u'), card('s6ut_plain', 'n')]), 'u');
    expect([at(s, 'a').attack, at(s, 'a').health]).toEqual([5, 35]);
    expect([at(s, 'u').attack, at(s, 'u').health]).toEqual([5, 35]);
    expect([at(s, 'g').attack, at(s, 'g').health]).toEqual([12, 16]);
    const t = play(s, 'n');
    expect([at(t, 'a').attack, at(t, 'a').health], 'a non-Undead played').toEqual([5, 35]);
    const gs = play(run([card('s6_u_gipsie', 'g', { golden: true }), card('s6ut_plain', 'a')], [card('s6ut_dead', 'u')]), 'u');
    expect([at(gs, 'a').attack, at(gs, 'a').health]).toEqual([9, 40]);
  });
  it('its own play does not trigger it', () => {
    const s = play(run([card('s6ut_plain', 'a')], [card('s6_u_gipsie', 'g')]), 'g');
    expect(at(s, 'a').health).toBe(30);
  });
  it('COMBAT: each summoned Skeleton buffs the whole side +4/+5', () => {
    const out = fight([bm('s6_u_mort', { attack: 0, keywords: ['T'] }), bm('s6_u_gipsie', { attack: 0, health: 900 }), bm('s6ut_plain', { attack: 0, health: 900 })], [bm('s6ut_plain', { attack: 10, health: 9000 })]);
    const plain = out.initial.player[2]!.uid;
    const skels = out.events.filter((e) => e.type === 'summon' && e.minion.cardId === 'u3_skeleton' && e.side === 'player').length;
    expect(skels).toBe(2);
    expect(out.events.filter((e) => e.type === 'buff' && e.target === plain && e.attack === 4 && e.health === 5)).toHaveLength(2);
  });
});

describe('Loxley: Overflow, give your 2 highest-health minions +10/+10 permanently', () => {
  it('SHOP: the 2 tallest friends, itself included, a tie to the left-most (Gilded +20/+20)', () => {
    for (const [golden, want] of [[false, 10], [true, 20]] as const) {
      const s = run([card('s6_u_loxley', 'l', { golden }), card('s6ut_plain', 'a'), card('s6ut_tall', 't'), card('s6ut_plain', 'b')]);
      fireSummonOverflow(s);
      expect([at(s, 't').attack, at(s, 't').health]).toEqual([1 + want, 60 + want]);
      expect([at(s, 'a').health, at(s, 'b').health, at(s, 'l').health]).toEqual([30 + want, 30, 1]);
    }
    const self = run([card('s6_u_loxley', 'l', { health: 90 }), card('s6ut_tall', 't')]);
    fireSummonOverflow(self);
    expect([at(self, 'l').health, at(self, 't').health]).toEqual([100, 70]);
    const alone = run([card('s6_u_loxley', 'l')]);
    fireSummonOverflow(alone);
    expect(at(alone, 'l').health, 'alone: once, not twice').toBe(11);
  });
  it('COMBAT: a Skeleton with no room pays the 2 tallest friends +10/+10, carried home', () => {
    const fill = ['s6ut_plain', 's6ut_plain', 's6ut_plain', 's6ut_tall'].map((id) => bm(id, { attack: 0 }));
    const out = fight([bm('s6_u_mort', { attack: 0, keywords: ['T'] }), bm('s6_u_loxley', { attack: 0, health: 40 }), bm('s6ut_plain', { attack: 0 }), ...fill], [bm('s6ut_plain', { attack: 10, health: 9000 })]);
    const tall = out.initial.player[6]!.uid;
    const paid = out.events.filter((e): e is Extract<CombatEvent, { type: 'buff' }> => e.type === 'buff' && e.attack === 10 && e.health === 10).map((e) => e.target);
    expect(paid[0]).toBe(tall);
    expect(paid.length % 2, 'two minions an Overflow').toBe(0);
    for (let i = 0; i < paid.length; i += 2) expect(paid[i], 'two different minions').not.toBe(paid[i + 1]);
  });
});

describe('Mort: Echo, summon 2 Skeletons', () => {
  it('SHOP: two Skeletons (Gilded four)', () => {
    for (const [golden, want] of [[false, 2], [true, 4]] as const) {
      const s = run([card('s6_u_mort', 'm', { golden })]);
      fireRecruitDeathrattlesForTest(s, at(s, 'm'));
      expect(skeletons(s)).toHaveLength(want);
    }
  });
  it('COMBAT: two Skeletons when it dies (Gilded four)', () => {
    for (const [golden, want] of [[false, 2], [true, 4]] as const) {
      const out = fight([bm('s6_u_mort', { attack: 0, golden })], [bm('s6ut_plain', { attack: 10, health: 9000 })]);
      expect(out.events.filter((e) => e.type === 'summon' && e.minion.cardId === 'u3_skeleton').length).toBe(want);
    }
  });
});

describe('Waster: your Undead gain Health when they gain Attack', () => {
  it('SHOP (through the reducer): a Shout that raises the Undead Aura gives each board Undead the Health too (Gilded: double)', () => {
    for (const [golden, want] of [[false, 1], [true, 2]] as const) {
      const s = play(run([card('s6_u_waster', 'w', { golden }), card('s6ut_dead', 'u'), card('s6ut_plain', 'n')], [card('s6_deathswarmer', 'd'), card('s6ut_dead', 'h')]), 'd');
      expect([at(s, 'u').attack, at(s, 'u').health], `golden ${golden}`).toEqual([2, 30 + want]);
      expect(at(s, 'w').health, 'Waster is an Undead too').toBe((golden ? 6 : 6) + want);
      expect(at(s, 'n').health).toBe(30);
      expect(at(s, 'h').health, 'a hand Undead is not yours on the board').toBe(30);
    }
  });
  it('SHOP: no loop with Flashover: one hop each way', () => {
    const s = play(run([card('s6_u_waster', 'w'), card('d2_flashover_lit', 'f'), card('s6ut_deaddragon', 'x')], [card('s6_deathswarmer', 'd')]), 'd');
    expect([at(s, 'x').attack, at(s, 'x').health], "Attack +1, Waster's +1 Health, and Flashover does not answer it").toEqual([2, 31]);
  });
  it('COMBAT: a living Undead gaining Attack gains the Health (Gulaag raising the Aura)', () => {
    const out = fight([bm('s6_u_gulaag', { attack: 0 }), bm('s6_u_waster', { attack: 0, health: 900 }), bm('s6ut_dead', { attack: 0, health: 900 }), bm('s6ut_plain', { attack: 0, health: 900 })], [bm('s6ut_plain', { attack: 10, health: 9000 })]);
    const [dead, plain] = [out.initial.player[2]!.uid, out.initial.player[3]!.uid];
    expect(out.events.some((e) => e.type === 'buff' && e.target === dead && e.attack === 0 && e.health === 2)).toBe(true);
    expect(out.events.some((e) => e.type === 'buff' && e.target === plain && e.attack === 0 && e.health > 0)).toBe(false);
  });
});

describe('Quote: Rise. Start of Combat, give a friendly Undead Rise', () => {
  it('SHOP: a friendly Undead without Rise gains it (Gilded: two)', () => {
    const s = run([card('s6_u_quote', 'q'), card('s6ut_dead', 'u'), card('s6ut_plain', 'n')]);
    const eff = CARD_INDEX['s6_u_quote']!.effects[0]!;
    fireShopStartOfCombat(s, at(s, 'q'), eff);
    expect(at(s, 'u').keywords).toContain('R');
    expect(at(s, 'n').keywords).not.toContain('R');
    const g = run([card('s6_u_quote', 'q', { golden: true }), card('s6ut_dead', 'u'), card('s6ut_dead', 'v')]);
    fireShopStartOfCombat(g, at(g, 'q'), eff);
    expect([at(g, 'u').keywords, at(g, 'v').keywords].every((k) => k.includes('R'))).toBe(true);
  });
  it('COMBAT: the Undead it picked Rises when it dies; Quote Rises itself', () => {
    const out = fight([bm('s6_u_quote', { attack: 0, health: 1 }), bm('s6ut_dead', { attack: 0, health: 1 })], [bm('s6ut_plain', { attack: 10, health: 9000 })]);
    const [quote, dead] = [out.initial.player[0]!.uid, out.initial.player[1]!.uid];
    const risen = out.events.filter((e): e is Extract<CombatEvent, { type: 'reborn' }> => e.type === 'reborn').map((e) => e.target);
    expect(risen).toContain(quote);
    expect(risen).toContain(dead);
  });
});

// ── combat helpers ───────────────────────────────────────────────────────────────────────────────────────────────────
function bm(id: string, over: Partial<BoardMinion> = {}): BoardMinion {
  return { cardId: id, attack: CARD_INDEX[id]!.attack, health: CARD_INDEX[id]!.health, keywords: [...CARD_INDEX[id]!.keywords], ...over } as unknown as BoardMinion;
}
function fodder(n: number): BoardMinion[] {
  return Array.from({ length: n }, () => bm('s6ut_plain', { attack: 0, health: 1, keywords: ['T'] }));
}
function fight(mine: BoardMinion[], foes: BoardMinion[], seed = 3, withPool = false) {
  const side = withPool
    ? combatSide({ tier: 6, tribes: ['undead'], poolIds: poolFor(SET).buyable.map((c) => c.id), handRoom: 10 })
    : combatSide({ tier: 6 });
  return simulate(mine, foes, makeRng(seed), CARD_INDEX, side, combatSide({ tier: 6 }));
}
type Attack = Extract<CombatEvent, { type: 'attack' }>;
function attacks(evs: CombatEvent[]): Attack[] {
  return evs.filter((e): e is Attack => e.type === 'attack');
}

describe('Mort: 1 more Skeleton for every 2 Morts that died this game (R-S6-MORT-01)', () => {
  const DIED = 's6_u_mort:died';
  const foe = [bm('s6ut_plain', { attack: 90, health: 90000 })];
  const bodies = (r: { events: CombatEvent[] }): number => r.events.filter((e) => e.type === 'summon' && e.minion.cardId === 'u3_skeleton').length;
  const died = (n: number): Partial<RunState> => ({ cardBuffs: { [DIED]: { attack: n, health: 0 } } });
  it('COMBAT: any two Morts, or one that Rises, raise it (2, then 3), and the count goes home', () => {
    const one = bm('s6_u_mort', { attack: 0, health: 1, keywords: ['T'] });
    for (const team of [[one, { ...one }], [{ ...one, keywords: ['T', 'R'] as Keyword[] }]]) {
      const r = fight(team, foe);
      expect(bodies(r)).toBe(5);
      expect(r.playerCardBuffs).toEqual(expect.arrayContaining([{ cardId: DIED, attack: 2, health: 0 }]));
    }
  });
  it('ACROSS FIGHTS: one death carried in and one here make the pair, on either side; Gilded doubles the total', () => {
    const mine = combatSide({ tier: 6, ...died(1) }), bare = combatSide({ tier: 6 });
    for (const [golden, want] of [[false, 3], [true, 6]] as const) {
      const one = bm('s6_u_mort', { attack: 0, health: 1, golden });
      expect(bodies(simulate([one], foe, makeRng(3), CARD_INDEX, mine, bare))).toBe(want);
      expect(bodies(simulate(foe, [one], makeRng(3), CARD_INDEX, bare, mine))).toBe(want);
    }
  });
  it('SHOP: a destroy and a Funeral on Loan death both count, and pay what combat pays', () => {
    for (const kind of ['destroy', 'loan'] as const) {
      const s = run([card('s6_u_mort', 'm')], [], died(1));
      s.pendingDeath = { uid: 'm', kind };
      settlePendingDeath(s);
      expect(s.cardBuffs?.[DIED]?.attack, kind).toBe(2);
      expect(skeletons(s), kind).toHaveLength(3);
    }
  });
  it('SHOP: two Morts killed by board-wide damage both count, each paying the count it died at', () => {
    const s = run([card('s6_u_mort', 'm', { health: 1 }), card('s6_u_mort', 'n', { health: 1 })]);
    shopSprayExceptTribe(s, 1, 'demon');
    expect(s.cardBuffs?.[DIED]?.attack).toBe(2);
    expect(skeletons(s)).toHaveLength(5); // 2, then 3
  });
  it('an Echo triggered without a death reads the count and never adds to it', () => {
    const s = run([card('s6_u_mort', 'm')], [], died(3));
    fireRecruitDeathrattlesForTest(s, at(s, 'm'));
    expect(skeletons(s)).toHaveLength(3);
    expect(s.cardBuffs?.[DIED]?.attack).toBe(3);
  });
});
