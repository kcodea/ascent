/**
 * SEASON 1 DEMONS (set 6, owner planner board 2026-12-21). Every changed Demon is a fork (`s6_<base>`) and the season adds
 * Jorge, Voxus, Isaac, Livapool, Angie, Guel-rider and Stanley. One block per card, through the real reducer / `simulate`
 * in every phase the card works in, plus the pool: `poolFor('set6')` holds the forks and the new cards and never their bases.
 */
import { describe, expect, it } from 'vitest';
import { combatSide, makeRng, simulate, type BoardMinion, type CardDef, type CombatEvent } from '@game/core';
import { CARD_INDEX, SETS, forkedCardId, poolFor } from '@game/content';
import { createRun, reduce, type Action, type BoardCard, type RunState } from './index';
import { applyEndOfTurn, consumeShopMinion, fireRecruitDeathrattlesForTest, fireShopDamaged, fireShopRally, offerBuyStats } from './recruit';

const SET = 'set6';

// Test-only bodies with no effects of their own.
const FIXTURES: CardDef[] = [
  { id: 's6t_short', name: 's6t_short', tribe: 'neutral', tier: 1, attack: 1, health: 2, keywords: [], effects: [], text: '', token: true },
  { id: 's6t_tall', name: 's6t_tall', tribe: 'neutral', tier: 1, attack: 1, health: 50, keywords: [], effects: [], text: '', token: true },
  { id: 's6t_tall2', name: 's6t_tall2', tribe: 'neutral', tier: 1, attack: 2, health: 50, keywords: [], effects: [], text: '', token: true },
  { id: 's6t_plain', name: 's6t_plain', tribe: 'neutral', tier: 1, attack: 1, health: 30, keywords: [], effects: [], text: '', token: true },
  { id: 's6t_imp', name: 's6t_imp', tribe: 'demon', tier: 1, attack: 1, health: 30, keywords: [], effects: [], text: '', token: true },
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
const shop = (...ids: string[]) => ids.map((cardId, i) => ({ uid: `s${i}`, cardId })) as RunState['shop'];
const armed = (id: string, uid: string, progress = 0, over: Partial<BoardCard> = {}): BoardCard =>
  card(id, uid, { minionQuestOwner: uid, minionQuestProgress: progress, ...over });
const imps = (s: RunState): BoardCard[] => s.board.filter((c) => c.cardId === 'impscrap');
const tav = (s: RunState): [number, number] => [s.tavernBuyBonus.atk, s.tavernBuyBonus.hp];

const FORKS: Record<string, string> = {
  dm_gourmand: 's6_dm_gourmand', brood: 's6_brood', dm_butcher: 's6_dm_butcher', dm_hungerling: 's6_dm_hungerling',
  dm_moshmellows: 's6_dm_moshmellows', dm_jumbo: 's6_dm_jumbo', dm_sparky: 's6_dm_sparky',
};
const NEW = ['s6_dm_jorge', 's6_dm_voxus', 's6_dm_isaac', 's6_dm_livapool', 's6_dm_angie', 's6_dm_guelrider', 's6_dm_stanley'];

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
  it('the shipped cards are untouched', () => {
    expect(CARD_INDEX['brood']).toMatchObject({ attack: 3, health: 3 });
    expect(CARD_INDEX['dm_butcher']).toMatchObject({ tier: 3 });
    expect(CARD_INDEX['dm_gourmand']!.effects).toEqual([{ on: 'endOfTurn', do: 'consumeShopRightmost', params: { times: 1 } }]);
    expect(CARD_INDEX['dm_moshmellows']!.quest!.goal).toEqual({ kind: 'play', count: 5, tribe: 'demon' });
    expect(CARD_INDEX['dm_sparky']).toMatchObject({ health: 6 });
    expect(poolFor('set5').buyable.some((c) => c.id === 'dm_butcher')).toBe(true);
    expect(poolFor('set5').all.some((c) => c.id.startsWith('s6_dm'))).toBe(false);
    expect(SETS.set6.enabled).toBe(false);
  });
  it('the cards the spec keeps are still in, unforked (Tyrant included)', () => {
    for (const id of ['dm_hellfiretyrant', 'dm_malphas', 'dm_smallprint', 'dm_velvet']) {
      expect(pool.all.some((c) => c.id === id), id).toBe(true);
      expect(CARD_INDEX[`s6_${id}`], id).toBeUndefined();
    }
  });
});

describe('stat and tier moves', () => {
  it.each([
    ['s6_brood', 3, 3, 4],
    ['s6_dm_butcher', 2, 3, 2],
    ['s6_dm_sparky', 5, 5, 7],
    ['s6_dm_jorge', 2, 3, 3],
    ['s6_dm_voxus', 6, 9, 9],
    ['s6_dm_isaac', 6, 4, 9],
    ['s6_dm_livapool', 4, 2, 8],
    ['s6_dm_angie', 6, 6, 14],
    ['s6_dm_guelrider', 5, 2, 13],
    ['s6_dm_stanley', 2, 3, 2],
  ] as const)('%s is Tier %i, %i/%i', (id, tier, attack, health) => {
    expect(CARD_INDEX[id]).toMatchObject({ tier, attack, health, tribe: 'demon' });
  });
  it('Voxus is a Demon and a Dragon', () => {
    expect(CARD_INDEX['s6_dm_voxus']!.tribe2).toBe('dragon');
  });
  it.each(['brood', 'dm_sparky'])('%s keeps its base mechanics and text', (baseId) => {
    const f = CARD_INDEX[FORKS[baseId]!]!;
    const b = CARD_INDEX[baseId]!;
    expect(f.effects).toEqual(b.effects);
    expect(f.quest).toEqual(b.quest);
    expect([f.text, f.goldenText]).toEqual([b.text, b.goldenText]);
  });
});

describe('Bob Blart: End of Turn, Consume the highest-Health minion in the Shop', () => {
  it('eats the tallest offer, not the right-most', () => {
    const s = run([card('s6_dm_gourmand', 'g')], [], { shop: shop('s6t_short', 's6t_tall', 's6t_short') });
    applyEndOfTurn(s);
    expect(s.shop.map((o) => o.uid)).toEqual(['s0', 's2']);
    expect([at(s, 'g').attack, at(s, 'g').health]).toEqual([3 + 1, 3 + 50]);
  });
  it('a Shop buff on an offer counts (buy stats)', () => {
    const s = run([card('s6_dm_gourmand', 'g')], [], { shop: shop('s6t_short', 's6t_tall', 's6t_short') });
    (s.shop[0] as { atk?: number; hp?: number }).hp = 60;
    expect(offerBuyStats(s, s.shop[0]!).health).toBe(62);
    applyEndOfTurn(s);
    expect(s.shop.map((o) => o.uid)).toEqual(['s1', 's2']);
  });
  it('a tie goes to the right-most of the tied', () => {
    const s = run([card('s6_dm_gourmand', 'g')], [], { shop: shop('s6t_tall', 's6t_tall2', 's6t_short') });
    applyEndOfTurn(s);
    expect(s.shop.map((o) => o.uid)).toEqual(['s0', 's2']);
  });
  it('Gilded gains double the stats; the shipped Blart still eats the right-most', () => {
    const g = run([card('s6_dm_gourmand', 'g', { golden: true })], [], { shop: shop('s6t_tall', 's6t_short') });
    applyEndOfTurn(g);
    expect(at(g, 'g').health).toBe(3 + 100);
    const o = run([card('dm_gourmand', 'g')], [], { shop: shop('s6t_short', 's6t_tall', 's6t_short') });
    applyEndOfTurn(o);
    expect(o.shop.map((x) => x.uid)).toEqual(['s0', 's1']);
  });
});

describe('Contract Butcher: Tier 2, Shout, give minions in the Shop +2/+3', () => {
  it('plain +2/+3, Gilded +4/+6', () => {
    const before = run([]);
    const s = play(run([], [card('s6_dm_butcher', 'b')]), 'b');
    expect([tav(s)[0] - tav(before)[0], tav(s)[1] - tav(before)[1]]).toEqual([2, 3]);
    const g = play(run([], [card('s6_dm_butcher', 'b', { golden: true })]), 'b');
    expect([tav(g)[0] - tav(before)[0], tav(g)[1] - tav(before)[1]]).toEqual([4, 6]);
  });
});

describe('Demon Horse: Rally, give minions in the Shop +3/+3', () => {
  it('is a Demon and a Beast (owner planner 2026-12-23)', () => {
    expect(CARD_INDEX['s6_dm_hungerling']).toMatchObject({ tribe: 'demon', tribe2: 'beast', tier: 3, attack: 4, health: 5 });
    expect(CARD_INDEX['dm_hungerling']!.tribe2, 'the base is untouched').toBeUndefined();
  });
  it('SHOP: a Shop Rally gives +3/+3 (Gilded +6/+6)', () => {
    const s = run([card('s6_dm_hungerling', 'h')]);
    const before = tav(s);
    fireShopRally(s, at(s, 'h'));
    expect([tav(s)[0] - before[0], tav(s)[1] - before[1]]).toEqual([3, 3]);
    const g = run([card('s6_dm_hungerling', 'h', { golden: true })]);
    fireShopRally(g, at(g, 'h'));
    expect([tav(g)[0] - before[0], tav(g)[1] - before[1]]).toEqual([6, 6]);
  });
  it('COMBAT: each Rally banks +3/+3 for the Shop', () => {
    const out = fight([bm('s6_dm_hungerling', { health: 300 })], [bm('s6t_plain', { attack: 0, health: 400 })]);
    const horse = out.initial.player[0]!.uid;
    const n = attacks(out.events).filter((a) => a.attacker === horse).length;
    expect(n).toBeGreaterThan(0);
    expect(out.playerTavernBuyGain).toEqual({ attack: 3 * n, health: 3 * n });
  });
});

describe('Moshmellows: Quest, summon 6 Demons, give minions in the Shop +7/+7', () => {
  it('the goal is the cross-phase summon count', () => {
    expect(CARD_INDEX['s6_dm_moshmellows']!.quest).toEqual({ goal: { kind: 'summon', count: 6, tribe: 'demon' }, reward: { kind: 'shopBuff', attack: 7, health: 7 } });
  });
  it('SHOP: a Demon played counts, a non-Demon does not, and the 6th pays +7/+7 (Gilded +14/+14)', () => {
    const base = run([armed('s6_dm_moshmellows', 'q', 0)], [card('s6t_plain', 'n'), card('s6t_imp', 'h')]);
    const s = play(play(base, 'n'), 'h');
    expect(at(s, 'q').minionQuestProgress, 'the non-Demon did not count').toBe(1);
    const sixth = (golden: boolean) => play(run([armed('s6_dm_moshmellows', 'q', 5, { golden })], [card('s6t_imp', 'h')]), 'h');
    const before = tav(base);
    const paid = sixth(false);
    expect(at(paid, 'q').minionQuestDone).toBe(true);
    expect([tav(paid)[0] - before[0], tav(paid)[1] - before[1]]).toEqual([7, 7]);
    const gp = sixth(true);
    expect([tav(gp)[0] - before[0], tav(gp)[1] - before[1]]).toEqual([14, 14]);
  });
  it('SHOP: a summoned Imp counts (a Jorge Shop Rally)', () => {
    const s = run([armed('s6_dm_moshmellows', 'q', 0), card('s6_dm_jorge', 'j')]);
    fireShopRally(s, at(s, 'j'));
    expect(imps(s)).toHaveLength(1);
    expect(at(s, 'q').minionQuestProgress).toBe(1);
  });
  it('its own play never counts', () => {
    const s = play(run([], [armed('s6_dm_moshmellows', 'q', 0)]), 'q');
    expect(at(s, 'q').minionQuestProgress ?? 0).toBe(0);
  });
  it('COMBAT: Demons summoned mid-fight count, on either side', () => {
    for (const side of ['player', 'enemy'] as const) {
      const mine = [bm('s6_dm_moshmellows', { health: 900, minionQuestProgress: 0 }), bm('s6_dm_jorge', { health: 900 })];
      const wall = [bm('s6t_plain', { attack: 0, health: 900 })];
      const out = side === 'player' ? fight(mine, wall) : fight(wall, mine);
      const q = out.initial[side][0]!.uid;
      const ticks = out.events.filter((e): e is Extract<CombatEvent, { type: 'minionQuestProgress' }> => e.type === 'minionQuestProgress' && e.target === q);
      expect(ticks.length, side).toBeGreaterThan(0);
      expect(ticks[0]!.progress).toBe(1);
    }
  });
});

describe('Enigma: when you Consume a minion, give minions in the Shop +3/+4 for this turn', () => {
  it('plain +3/+4, Gilded +6/+8', () => {
    for (const [golden, want] of [[false, [3, 4]], [true, [6, 8]]] as const) {
      const s = run([card('s6_dm_jumbo', 'e', { golden }), card('s6t_imp', 'eater')], [], { shop: shop('s6t_short', 's6t_plain') });
      const before = offerBuyStats(s, s.shop[1]!);
      consumeShopMinion(s, at(s, 'eater'), 0, 1);
      const after = offerBuyStats(s, s.shop[0]!);
      expect(s.shop[0]!.cardId).toBe('s6t_plain');
      expect([after.attack - before.attack, after.health - before.health]).toEqual(want);
    }
  });
});

describe('Jorge: Rally, summon an Imp and give your Imps +1/+2 this game', () => {
  it('SHOP: an Imp lands and the Imp aura rises +1/+2 (Gilded: 2 Imps, +2/+4)', () => {
    const s = run([card('s6_dm_jorge', 'j')]);
    fireShopRally(s, at(s, 'j'));
    expect(imps(s)).toHaveLength(1);
    expect(s.impBuff).toEqual({ attack: 1, health: 2 });
    const g = run([card('s6_dm_jorge', 'j', { golden: true })]);
    fireShopRally(g, at(g, 'j'));
    expect(imps(g)).toHaveLength(2);
    expect(g.impBuff).toEqual({ attack: 2, health: 4 });
  });
  it('COMBAT: each Rally summons an Imp and banks +1/+2 for every later Imp', () => {
    const out = fight([bm('s6_dm_jorge', { health: 300 })], [bm('s6t_plain', { attack: 0, health: 400 })]);
    const jorge = out.initial.player[0]!.uid;
    const n = Math.min(6, attacks(out.events).filter((a) => a.attacker === jorge).length);
    expect(n).toBeGreaterThan(0);
    const summoned = out.events.filter((e) => e.type === 'summon' && e.minion.cardId === 'impscrap' && e.side === 'player');
    expect(summoned.length).toBeGreaterThan(0);
    expect(out.playerImpBuffGain!.attack * 2).toBe(out.playerImpBuffGain!.health);
    expect(out.playerImpBuffGain!.attack).toBeGreaterThanOrEqual(n);
  });
});

describe('Voxus: Rally, cast Quick Study', () => {
  it('SHOP: raises the run spell power +1/+1 (Gilded casts twice)', () => {
    const s = run([card('s6_dm_voxus', 'v')]);
    const before = { ...s.spellBonus };
    fireShopRally(s, at(s, 'v'));
    expect([s.spellBonus.attack - before.attack, s.spellBonus.health - before.health]).toEqual([1, 1]);
    const g = run([card('s6_dm_voxus', 'v', { golden: true })]);
    fireShopRally(g, at(g, 'v'));
    expect([g.spellBonus.attack - before.attack, g.spellBonus.health - before.health]).toEqual([2, 2]);
  });
  it('COMBAT: each Rally is a real Quick Study cast, carried home as spell power', () => {
    const out = fight([bm('s6_dm_voxus', { health: 300 })], [bm('s6t_plain', { attack: 0, health: 400 })]);
    const voxus = out.initial.player[0]!.uid;
    const n = attacks(out.events).filter((a) => a.attacker === voxus).length;
    expect(n).toBeGreaterThan(0);
    expect(out.playerSpellPower).toEqual({ attack: n, health: n });
  });
});

describe('Isaac: when this is attacked, summon an Imp with Decoy', () => {
  type Summon = Extract<CombatEvent, { type: 'summon' }>;
  it('the Imp lands with Decoy and takes the swing; when it dies the attacker follows up onto Isaac', () => {
    const out = fight([bm('s6_dm_isaac', { attack: 0, health: 400 })], [bm('s6t_plain', { attack: 5, health: 400 })]);
    const isaac = out.initial.player[0]!.uid;
    const first = attacks(out.events).find((a) => a.decoyFrom === isaac)!;
    expect(first, 'a swing at Isaac was redirected').toBeTruthy();
    const idx = out.events.indexOf(first);
    const imp = out.events.slice(0, idx).reverse().find((e): e is Summon => e.type === 'summon' && e.minion.cardId === 'impscrap')!;
    expect(imp.side).toBe('player');
    expect(imp.minion.keywords).toContain('DY');
    expect(first.defender).toBe(imp.minion.uid);
    const follow = attacks(out.events.slice(idx + 1))[0]!;
    expect(follow).toMatchObject({ defender: isaac, followUp: true });
    // Every enemy swing at Isaac summoned one Imp, and no follow-up summoned another.
    const enemy = out.initial.enemy[0]!.uid;
    const aimed = attacks(out.events).filter((a) => a.attacker === enemy && (a.decoyFrom === isaac || a.defender === isaac) && !a.followUp).length;
    const n = out.events.filter((e) => e.type === 'summon' && e.minion.cardId === 'impscrap').length;
    expect(n).toBe(aimed);
  });
  it('Gilded summons two; the second waits for the next swing', () => {
    const out = fight([bm('s6_dm_isaac', { attack: 0, health: 400, golden: true })], [bm('s6t_plain', { attack: 5, health: 400 })]);
    const isaac = out.initial.player[0]!.uid;
    const first = attacks(out.events).find((a) => a.decoyFrom === isaac)!;
    const idx = out.events.indexOf(first);
    const before = out.events.slice(0, idx).filter((e) => e.type === 'summon' && e.minion.cardId === 'impscrap');
    expect(before).toHaveLength(2);
  });
  it('works the same on the enemy side, and is deterministic', () => {
    const a = fight([bm('s6t_plain', { attack: 5, health: 400 })], [bm('s6_dm_isaac', { attack: 0, health: 400 })], 7);
    const b = fight([bm('s6t_plain', { attack: 5, health: 400 })], [bm('s6_dm_isaac', { attack: 0, health: 400 })], 7);
    const isaac = a.initial.enemy[0]!.uid;
    expect(attacks(a.events).some((x) => x.decoyFrom === isaac)).toBe(true);
    expect(JSON.stringify(a.events)).toBe(JSON.stringify(b.events));
  });
});

describe("Livapool: Echo, give this minion's maximum Health to 2 friendly minions", () => {
  it('SHOP: two DIFFERENT friends gain its max Health (Gilded: four)', () => {
    const s = run([card('s6_dm_livapool', 'l'), card('s6t_plain', 'a'), card('s6t_plain', 'b'), card('s6t_plain', 'c')]);
    fireRecruitDeathrattlesForTest(s, at(s, 'l'));
    const gained = ['a', 'b', 'c'].map((u) => at(s, u).health - 30);
    expect(gained.filter((g) => g === 8)).toHaveLength(2);
    expect(gained.filter((g) => g === 0)).toHaveLength(1);
    const g = run([card('s6_dm_livapool', 'l', { golden: true }), ...['a', 'b', 'c', 'd', 'e'].map((u) => card('s6t_plain', u))]);
    fireRecruitDeathrattlesForTest(g, at(g, 'l'));
    expect(['a', 'b', 'c', 'd', 'e'].filter((u) => at(g, u).health === 38)).toHaveLength(4);
  });
  it('COMBAT: its max Health goes to 2 different friends', () => {
    const out = fight([bm('s6_dm_livapool', { attack: 0, health: 12 }), bm('s6t_plain', { attack: 0, health: 400 }), bm('s6t_plain', { attack: 0, health: 400 }), bm('s6t_plain', { attack: 0, health: 400 })],
      [bm('s6t_plain', { attack: 20, health: 4000 })]);
    const liva = out.initial.player[0]!.uid;
    const dies = out.events.findIndex((e) => e.type === 'death' && e.target === liva);
    expect(dies).toBeGreaterThan(-1);
    const gifts = out.events.slice(dies).filter((e): e is Extract<CombatEvent, { type: 'buff' }> => e.type === 'buff' && e.health === 12);
    expect(gifts).toHaveLength(2);
    expect(new Set(gifts.map((g) => g.target)).size).toBe(2);
  });
});

describe('Angie: when a friendly minion takes damage, give your Imps +3/+4 this game', () => {
  it('SHOP: a landed hit on a board minion raises the Imp aura (Gilded +6/+8); a 0 hit does nothing', () => {
    const s = run([card('s6_dm_angie', 'a'), card('s6t_plain', 'v')]);
    fireShopDamaged(s, at(s, 'v'), 0);
    expect(s.impBuff ?? { attack: 0, health: 0 }).toEqual({ attack: 0, health: 0 });
    fireShopDamaged(s, at(s, 'v'), 2);
    expect(s.impBuff).toEqual({ attack: 3, health: 4 });
    fireShopDamaged(s, at(s, 'a'), 2);
    expect(s.impBuff, 'Angie herself counts').toEqual({ attack: 6, health: 8 });
    const g = run([card('s6_dm_angie', 'a', { golden: true }), card('s6t_plain', 'v')]);
    fireShopDamaged(g, at(g, 'v'), 1);
    expect(g.impBuff).toEqual({ attack: 6, health: 8 });
  });
  it('COMBAT: each landed hit on a friend banks +3/+4 and the living Imps take it now', () => {
    const out = fight([bm('s6_dm_angie', { attack: 0, health: 900 }), bm('impscrap', { attack: 1, health: 900 })], [bm('s6t_plain', { attack: 1, health: 900 })]);
    const enemy = out.initial.enemy[0]!.uid;
    const imp = out.initial.player[1]!.uid;
    const hits = out.events.filter((e) => e.type === 'dmg' && e.amount > 0 && out.initial.player.some((m) => m.uid === e.target) && (e as { source?: string }).source !== undefined).length;
    expect(hits).toBeGreaterThan(0);
    expect(out.playerImpBuffGain!.attack % 3).toBe(0);
    expect(out.playerImpBuffGain!.attack / 3 * 4).toBe(out.playerImpBuffGain!.health);
    expect(out.events.some((e) => e.type === 'buff' && e.target === imp && e.attack === 3 && e.health === 4)).toBe(true);
    expect(enemy).toBeTruthy();
  });
  it('an enemy minion taking damage does not count', () => {
    const out = fight([bm('s6t_plain', { attack: 1, health: 900 })], [bm('s6_dm_angie', { attack: 0, health: 900 }), bm('s6t_plain', { attack: 0, health: 900 })]);
    // Only the ENEMY side takes hits (its minions have no Attack), so only the enemy Angie wakes; nothing reaches the player.
    expect(out.playerImpBuffGain ?? { attack: 0, health: 0 }).toEqual({ attack: 0, health: 0 });
  });
});

describe('Guel-rider: Avenge (3), get a Staff of Guel', () => {
  it('3 friendly deaths put one Staff of Guel in hand (Gilded: two)', () => {
    for (const [golden, want] of [[false, 1], [true, 2]] as const) {
      const out = fight([bm('s6_dm_guelrider', { attack: 0, health: 900, golden }), bm('s6t_short', { attack: 0 }), bm('s6t_short', { attack: 0 }), bm('s6t_short', { attack: 0 })],
        [bm('s6t_plain', { attack: 10, health: 900 })]);
      const staffs = (out.playerHandGrants ?? []).filter((id) => id === 'staffofguel').length;
      expect(staffs, `golden ${golden}`).toBe(want);
    }
  });
});

describe('Stanley: Echo, give minions in the Shop +2/+2', () => {
  it('SHOP: a Shop Echo gives +2/+2 (Gilded +4/+4)', () => {
    const s = run([card('s6_dm_stanley', 'x')]);
    const before = tav(s);
    fireRecruitDeathrattlesForTest(s, at(s, 'x'));
    expect([tav(s)[0] - before[0], tav(s)[1] - before[1]]).toEqual([2, 2]);
    const g = run([card('s6_dm_stanley', 'x', { golden: true })]);
    fireRecruitDeathrattlesForTest(g, at(g, 'x'));
    expect([tav(g)[0] - before[0], tav(g)[1] - before[1]]).toEqual([4, 4]);
  });
  it('COMBAT: its death banks +2/+2 for the Shop', () => {
    const out = fight([bm('s6_dm_stanley', { attack: 0 })], [bm('s6t_plain', { attack: 10, health: 900 })]);
    expect(out.playerTavernBuyGain).toEqual({ attack: 2, health: 2 });
  });
});

// ── combat helpers ───────────────────────────────────────────────────────────────────────────────────────────────────
function bm(id: string, over: Partial<BoardMinion> & { minionQuestProgress?: number } = {}): BoardMinion {
  return { cardId: id, attack: CARD_INDEX[id]!.attack, health: CARD_INDEX[id]!.health, keywords: [...CARD_INDEX[id]!.keywords], ...over } as unknown as BoardMinion;
}
function fight(mine: BoardMinion[], foes: BoardMinion[], seed = 3) {
  return simulate(mine, foes, makeRng(seed), CARD_INDEX, combatSide({ tier: 6 }), combatSide({ tier: 6 }));
}
type Attack = Extract<CombatEvent, { type: 'attack' }>;
function attacks(evs: CombatEvent[]): Attack[] {
  return evs.filter((e): e is Attack => e.type === 'attack');
}
