/**
 * CASCADES, DEMONS + DRAGONS (owner batch 2026-11-29): nine Demons, seven Dragons, four Equipment and the Roost
 * rune. Each card is driven through the real reducer (and a real fight where it acts in combat), in every phase its
 * trigger can fire in. The Quest keyword's own engine is covered by `minionQuest.test.ts`; here each Quest card is
 * checked against the goal it counts and the reward it pays.
 */
import { describe, expect, it } from 'vitest';
import type { CardDef, CombatEvent } from '@game/core';
import { CARD_INDEX, EQUIPMENT_INDEX, RUNES, RUNE_INDEX, SETS, poolFor } from '@game/content';
import { CONFIG, createRun, equipmentAimLegal, hoardDiscoverTier, reduce, type Action, type BoardCard, type BoardSnapshot, type RunState } from './index';
import { equipmentState } from './equipment';
import { consumeShopMinion, fireRecruitDeathrattlesForTest, fireShopRally, restoreVaultkeeper, stampVaultkeeper } from './recruit';
import { runSpells } from './spellPool';

const DEMONS = ['dm_smallprint', 'dm_finedining', 'dm_soulbroker', 'dm_moshmellows', 'dm_pitwarden', 'dm_sparky', 'dm_feastmaster', 'dm_backdraft', 'dm_hellfiretyrant'];
const DRAGONS = ['d2_scrollrunt', 'd2_spark', 'd2_sparkscale', 'd2_towncrier', 'd2_hoardkeeper', 'd2_flashover', 'd2_sunscale'];
const FORMS = ['dm_pitlord', 'd2_herald', 'd2_flashover_lit'];

// Test-only bodies with no effects of their own, so a fight's numbers are exactly the card under test's.
const FIXTURES: CardDef[] = [
  { id: 'oq_wall', name: 'oq_wall', tribe: 'neutral', tier: 1, attack: 0, health: 400, keywords: [], effects: [], text: '', token: true },
  { id: 'oq_brute', name: 'oq_brute', tribe: 'neutral', tier: 1, attack: 3, health: 400, keywords: [], effects: [], text: '', token: true },
  { id: 'oq_plain', name: 'oq_plain', tribe: 'neutral', tier: 1, attack: 1, health: 30, keywords: [], effects: [], text: '', token: true },
  { id: 'oq_drake', name: 'oq_drake', tribe: 'dragon', tier: 1, attack: 1, health: 30, keywords: [], effects: [], text: '', token: true },
  { id: 'oq_wyrm', name: 'oq_wyrm', tribe: 'dragon', tier: 1, attack: 1, health: 30, keywords: [], effects: [], text: '', token: true },
  { id: 'oq_imp', name: 'oq_imp', tribe: 'demon', tier: 1, attack: 1, health: 30, keywords: [], effects: [], text: '', token: true },
] as CardDef[];
for (const c of FIXTURES) CARD_INDEX[c.id] = c;

const bc = (uid: string, cardId: string, over: Partial<BoardCard> = {}): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false, ...over } as BoardCard;
};
/** A Quest minion already standing on the board, counting, at `progress`. */
const armed = (uid: string, cardId: string, progress = 0, over: Partial<BoardCard> = {}): BoardCard =>
  bc(uid, cardId, { minionQuestOwner: uid, minionQuestProgress: progress, ...over });
const act = (s: RunState, a: Action): RunState => reduce(s, a) as RunState;
const run = (over: Partial<RunState> = {}): RunState => ({
  ...createRun(11, 'warden', 'ascent', CONFIG.defaultLine, 'set5'),
  tribes: ['kobold', 'dragon', 'beast', 'demon', 'dwarf'], wave: 7, tier: 4, phase: 'recruit', embers: 40,
  hand: [], board: [], shop: [], discover: undefined, discoverQueue: undefined, ...over,
} as RunState);
const by = (s: RunState, uid: string): BoardCard => [...s.board, ...s.hand].find((c) => c.uid === uid)!;
const stats = (s: RunState, uid: string): [number, number] => [by(s, uid).attack, by(s, uid).health];
const play = (s: RunState, uid: string, targetUid?: string): RunState => act(s, { type: 'play', uid, toIndex: s.board.length, ...(targetUid ? { targetUid } : {}) });
const activate = (s: RunState, targetUid?: string): RunState => act(s, { type: 'activateEquipment', ...(targetUid ? { targetUid } : {}) });
/** Any successful action reaches the boundary that pays a Quest: sell a filler. */
const poke = (s: RunState): RunState => act({ ...s, board: [...s.board, bc('poke', 'oq_plain')] }, { type: 'sell', uid: 'poke' });
const discovers = (s: RunState): number => (s.discover ? 1 : 0) + (s.discoverQueue?.length ?? 0);
const foe = (s: RunState, minions: { cardId: string; attack: number; health: number; keywords?: string[] }[]): BoardSnapshot => ({
  v: 1, wave: s.wave, heroId: 'indy', resolve: 30, tier: 1, triples: 0, tribes: [], threat: 'glass', power: 1,
  minions: minions.map((m) => ({ keywords: [], ...m })), seed: 1, origin: 'self',
} as unknown as BoardSnapshot);
const fight = (s: RunState, minions: { cardId: string; attack: number; health: number; keywords?: string[] }[]): RunState =>
  act({ ...s, servedBoards: { [s.wave]: foe(s, minions) } }, { type: 'faceOmen' });
const events = (s: RunState): CombatEvent[] => s.lastCombat!.events as CombatEvent[];
const settle = (s: RunState): RunState => act(s, { type: 'settleCombat' });
/** The combat uid of the player's body made from `cardId` (the first one). */
const combatUid = (s: RunState, cardId: string): string => s.lastCombat!.initial.player.find((m) => m.cardId === cardId)!.uid;
const offer = (uid: string, cardId: string): RunState['shop'][number] => ({ uid, cardId } as RunState['shop'][number]);
/** Hold `cardId`'s Equipment by really playing the Equip minion from hand. */
const equipped = (cardId: string, over: Partial<RunState> = {}, golden = false): RunState => {
  const s = play(run({ ...over, hand: [bc('eq', cardId, { golden })] }), 'eq');
  expect(equipmentState(s).available.map((g) => g.equipmentId), `${cardId} granted its Equipment`).toContain(String(CARD_INDEX[cardId]!.effects[0]!.params!.equipmentId));
  return s;
};

describe('Cascades Demons + Dragons: the roster', () => {
  it('all sixteen are drawable Cascades cards with a plain and a Gilded text; the three forms are tokens', () => {
    const own = new Set(SETS.set5.own.map((c) => c.id));
    const buyable = new Set(poolFor('set5').buyable.map((c) => c.id));
    for (const id of [...DEMONS, ...DRAGONS]) {
      const d = CARD_INDEX[id]!;
      expect(d, id).toBeTruthy();
      expect(own.has(id), `${id} is in Cascades`).toBe(true);
      expect(buyable.has(id), `${id} can be drawn`).toBe(true);
      expect(d.token, id).toBeFalsy();
      expect(d.goldenText, `${id} has a Gilded text`).toBeTruthy();
      for (const t of [d.text, d.goldenText!]) expect(/—|--|\bOath\b|\bclimb\b/i.test(t), `${id}: player text style`).toBe(false);
    }
    for (const id of FORMS) {
      expect(CARD_INDEX[id]!.token, `${id} is never drawn`).toBe(true);
      expect(buyable.has(id), id).toBe(false);
    }
    expect(DEMONS.every((id) => CARD_INDEX[id]!.tribe === 'demon') && DRAGONS.every((id) => CARD_INDEX[id]!.tribe === 'dragon')).toBe(true);
    // Owner 2026-11-30: the base form is Smolder; Flashover is the evolved form.
    expect(CARD_INDEX['d2_flashover']!.name).toBe('Smolder');
    expect(CARD_INDEX['d2_flashover_lit']!.name).toBe('Flashover');
    expect(CARD_INDEX['n2_stopwatch']!.name).toBe('Pocket Watch');
    expect(CARD_INDEX['n2_stopwatch_done']!.name).toBe('Stopwatch');
  });
  it('tiers and stats are the owner spec', () => {
    const line = (id: string): number[] => [CARD_INDEX[id]!.tier, CARD_INDEX[id]!.attack, CARD_INDEX[id]!.health];
    expect(Object.fromEntries([...DEMONS, ...DRAGONS].map((id) => [id, line(id)]))).toEqual({
      dm_smallprint: [1, 1, 2], dm_finedining: [3, 3, 4], dm_soulbroker: [4, 4, 4], dm_moshmellows: [5, 6, 5], dm_pitwarden: [5, 5, 6],
      dm_sparky: [5, 5, 6], dm_feastmaster: [6, 6, 7], dm_backdraft: [6, 5, 8], dm_hellfiretyrant: [7, 9, 12],
      d2_scrollrunt: [1, 2, 2], d2_spark: [1, 2, 1], d2_sparkscale: [2, 2, 3], d2_towncrier: [2, 2, 4], d2_hoardkeeper: [5, 5, 6],
      d2_flashover: [6, 7, 7], d2_sunscale: [6, 6, 8],
    });
  });
  it('the four Equipment: cost, target mode, plain and Gilded form', () => {
    const eq = (id: string): unknown[] => { const e = EQUIPMENT_INDEX[id]!; return [e.name, e.baseCost, e.targetMode, e.targetTribe, !!e.goldenText]; };
    expect(eq('napkin')).toEqual(['Napkin', 1, 'shop', undefined, true]);
    expect(eq('summons')).toEqual(['Summons', 2, 'none', undefined, true]);
    expect(eq('soul_jar')).toEqual(['Soul Jar', 3, 'friendly', 'demon', true]);
    expect(eq('hoard')).toEqual(['Hoard', 2, 'none', undefined, true]);
  });
  it('Roost is a Basic Dragon rune for Cascades', () => {
    const r = RUNES.find((x) => x.id === 'rune_roost')!;
    expect(r, 'in the Basic pool').toBeTruthy();
    expect([r.name, r.tribes, r.sets, r.epic]).toEqual(['Roost', ['dragon'], ['set5'], undefined]);
    expect(r.text).toBe('After you play a **Dragon**, give your Dragons **+1/+2**.');
  });
});

describe('Small Print: Quest, Consume 4 minions, Discover a Tier 4 Demon', () => {
  const fed = (golden: boolean): RunState => {
    const s = run({
      board: [armed('q', 'dm_smallprint', 0, { golden }), bc('eater', 'oq_imp')],
      shop: ['a', 'b', 'c', 'd'].map((u) => offer(u, 'oq_plain')),
    });
    for (let i = 0; i < 4; i++) consumeShopMinion(s, by(s, 'eater'), 0);
    return s;
  };
  it('each Shop minion consumed counts one, and four pay the Discover', () => {
    const s = fed(false);
    expect(by(s, 'q').minionQuestProgress).toBe(4);
    const paid = poke(s);
    expect(by(paid, 'q').minionQuestDone).toBe(true);
    expect(discovers(paid)).toBe(1);
    expect(paid.discover!.length).toBeGreaterThan(0);
    for (const id of paid.discover!) expect([CARD_INDEX[id]!.tier, CARD_INDEX[id]!.tribe === 'demon' || CARD_INDEX[id]!.tribe2 === 'demon' || !!CARD_INDEX[id]!.universalTribe], id).toEqual([4, true]);
  });
  it('three is not enough; a Gilded one Discovers twice', () => {
    const three = run({ board: [armed('q', 'dm_smallprint', 3)] });
    expect(discovers(poke(three))).toBe(0);
    expect(discovers(poke(fed(true)))).toBe(2);
  });
});

describe('Fine Dining: Equip Napkin (1), aimed at a Shop minion', () => {
  const shop = (): RunState['shop'] => [offer('m1', 'oq_plain'), offer('sp', 'lanternlight'), offer('m2', 'oq_brute')];
  it('the chosen Shop minion is consumed by a friendly Demon, for 1 Gold', () => {
    const s0 = equipped('dm_finedining', { shop: shop() });
    const s = activate(s0, 'm2');
    expect(s.embers).toBe(s0.embers - 1);
    expect(s.shop.map((o) => o.uid), 'only the chosen minion left the Shop').toEqual(['m1', 'sp']);
    expect(stats(s, 'eq'), 'Fine Dining is the only Demon, so it ate the 3/400').toEqual([3 + 3, 4 + 400]);
    expect(s.shopEaten?.map((e) => [e.uid, e.eaterUid])).toEqual([['m2', 'eq']]);
  });
  it('no target, a spell offer or a board minion is no activation at all (nothing spent)', () => {
    const s0 = equipped('dm_finedining', { shop: shop(), board: [bc('x', 'oq_imp')] });
    for (const uid of [undefined, 'sp', 'x', 'nope']) expect(activate(s0, uid), String(uid)).toBe(s0);
    expect(['m1', 'm2', 'sp', 'x', 'eq'].map((u) => equipmentAimLegal(s0, u)), 'the aim lights up Shop minions only').toEqual([true, true, false, false, false]);
  });
  it('the eater is a random friendly Demon, never a non-Demon', () => {
    const eaters = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const s0 = equipped('dm_finedining', { shop: shop(), board: [bc('d', 'oq_imp'), bc('n', 'oq_plain')], rngCursor: seed * 7919 });
      eaters.add(activate(s0, 'm1').shopEaten![0]!.eaterUid);
    }
    expect([...eaters].sort()).toEqual(['d', 'eq']);
  });
  it('Gilded: the eater gains double the stats', () => {
    const s = activate(equipped('dm_finedining', { shop: shop() }, true), 'm1');
    expect(stats(s, 'eq'), 'twice the 1/30').toEqual([3 + 2, 4 + 60]);
  });
});

describe('Soul Broker: Equip Summons (2), get a random Demon', () => {
  /** The minions in hand (a Gilded Broker's own play also hands over its Triple Reward spell). */
  const demonsIn = (s: RunState): string[] => s.hand.map((c) => c.cardId).filter((id) => id !== 'discoverspell');
  it('one Demon at or below the Shop tier lands in hand, for 2 Gold; Gilded gets two', () => {
    const s0 = equipped('dm_soulbroker');
    const s = activate(s0);
    expect(s.embers).toBe(s0.embers - 2);
    expect(demonsIn(s).length).toBe(1);
    for (const id of demonsIn(s)) expect([CARD_INDEX[id]!.tribe === 'demon' || CARD_INDEX[id]!.tribe2 === 'demon' || !!CARD_INDEX[id]!.universalTribe, CARD_INDEX[id]!.tier <= s.tier], id).toEqual([true, true]);
    expect(demonsIn(activate(equipped('dm_soulbroker', {}, true))).length).toBe(2);
  });
});

describe('Moshmellows: Quest, play 5 Demons, give minions in the Shop +7/+5', () => {
  const fifth = (golden: boolean): RunState => play(run({ board: [armed('q', 'dm_moshmellows', 4, { golden })], hand: [bc('h', 'oq_imp')] }), 'h');
  it('only Demons count, and the fifth pays the permanent Shop buff', () => {
    const base = run({ board: [armed('q', 'dm_moshmellows', 0)], hand: [bc('n', 'oq_plain'), bc('h', 'oq_imp')] });
    const s = play(play(base, 'n'), 'h');
    expect(by(s, 'q').minionQuestProgress, 'the non-Demon did not count').toBe(1);
    const before = { ...base.tavernBuyBonus };
    const paid = fifth(false);
    expect(by(paid, 'q').minionQuestDone).toBe(true);
    expect([paid.tavernBuyBonus.atk - before.atk, paid.tavernBuyBonus.hp - before.hp]).toEqual([7, 5]);
  });
  it('Gilded doubles it', () => {
    const base = run();
    const paid = fifth(true);
    expect([paid.tavernBuyBonus.atk - base.tavernBuyBonus.atk, paid.tavernBuyBonus.hp - base.tavernBuyBonus.hp]).toEqual([14, 10]);
  });
});

describe('Pit Warden: Equip Soul Jar (3), a friendly Demon consumes every Shop minion', () => {
  const shop = (): RunState['shop'] => [offer('m1', 'oq_plain'), offer('sp', 'lanternlight'), offer('m2', 'oq_brute'), offer('m3', 'oq_plain')];
  it('the aimed Demon eats every minion in the Shop (a spell stays), for 3 Gold', () => {
    const s0 = equipped('dm_pitwarden', { shop: shop(), board: [bc('d', 'oq_imp')] });
    const s = activate(s0, 'd');
    expect(s.embers).toBe(s0.embers - 3);
    expect(s.shop.map((o) => o.uid)).toEqual(['sp']);
    expect(stats(s, 'd')).toEqual([1 + 1 + 3 + 1, 30 + 30 + 400 + 30]);
    expect(s.shopEaten?.map((e) => e.uid)).toEqual(['m1', 'm2', 'm3']);
  });
  it('only a friendly Demon is a legal aim, the Warden itself included', () => {
    const s0 = equipped('dm_pitwarden', { shop: shop(), board: [bc('d', 'oq_imp'), bc('n', 'oq_plain')] });
    expect(['d', 'n', 'eq', 'm1'].map((u) => equipmentAimLegal(s0, u))).toEqual([true, false, true, false]);
    expect(activate(s0, 'n'), 'a non-Demon is refused: nothing spent').toBe(s0);
    expect(activate(s0), 'no target').toBe(s0);
    expect(activate(s0, 'eq').shop.map((o) => o.uid), 'the Warden may feed itself').toEqual(['sp']);
  });
  it('Gilded: it gains double their stats', () => {
    const s = activate(equipped('dm_pitwarden', { shop: [offer('m1', 'oq_plain')], board: [bc('d', 'oq_imp')] }, true), 'd');
    expect(stats(s, 'd')).toEqual([1 + 2, 30 + 60]);
  });
});

describe('Sparky: Quest, this deals 60 damage, evolve into Pit Lord', () => {
  it('its own damage counts in the fight; at 60 it evolves mid-fight and the board card follows', () => {
    let s = fight(run({ board: [armed('q', 'dm_sparky', 0, { attack: 20, health: 500 })] }), [{ cardId: 'oq_wall', attack: 0, health: 400 }]);
    const evs = events(s);
    expect(evs.some((e) => e.type === 'ascend' && e.into === 'dm_pitlord'), 'evolved on the combat body').toBe(true);
    s = settle(s);
    expect(by(s, 'q')).toMatchObject({ cardId: 'dm_pitlord', attack: 20, health: 500 });
    expect(by(s, 'q').keywords, 'Pit Lord brings Ricochet').toContain('RC');
    expect(by(s, 'q').keywords, 'and not Cleave (owner 2026-11-30)').not.toContain('C');
  });
  it('below 60 it stays Sparky and keeps what it counted', () => {
    const s = settle(fight(run({ board: [armed('q', 'dm_sparky', 0, { attack: 5, health: 500 })] }), [{ cardId: 'oq_wall', attack: 0, health: 8 }]));
    expect(by(s, 'q')).toMatchObject({ cardId: 'dm_sparky' });
    expect(by(s, 'q').minionQuestProgress).toBeGreaterThan(0);
    expect(by(s, 'q').minionQuestProgress).toBeLessThan(60);
  });
});

describe('Pit Lord: Ricochet, and after it attacks it deals 4 damage to all enemies', () => {
  const walls = [0, 1, 2].map(() => ({ cardId: 'oq_wall', attack: 0, health: 400 }));
  const volleyHits = (s: RunState, amount: number): number => {
    const me = combatUid(s, 'dm_pitlord');
    const evs = events(s);
    const first = evs.findIndex((e) => e.type === 'attack' && e.attacker === me);
    const next = evs.findIndex((e, i) => i > first && e.type === 'attack');
    // The swing's own hit is its Attack (10) and its Ricochet splash is 5; the volley's are `amount`, to all three enemies.
    return evs.slice(first, next < 0 ? undefined : next).filter((e) => e.type === 'dmg' && e.source === me && e.amount === amount).length;
  };
  it('every enemy minion takes 4 from the Pit Lord after its swing; Gilded 8', () => {
    const plain = fight(run({ board: [bc('p', 'dm_pitlord', { attack: 10, health: 500 })] }), walls);
    expect(volleyHits(plain, 4)).toBe(3);
    const gilded = fight(run({ board: [bc('p', 'dm_pitlord', { attack: 10, health: 500, golden: true })] }), walls);
    expect(volleyHits(gilded, 8)).toBe(3);
    expect(volleyHits(gilded, 4)).toBe(0);
  });
  it('the volley is Demon damage: Leech grows on each landed hit', () => {
    const s = fight(run({ board: [bc('p', 'dm_pitlord', { attack: 10, health: 500 }), bc('l', 'dm_leech', { health: 500 })] }), walls);
    const leech = combatUid(s, 'dm_leech');
    const me = combatUid(s, 'dm_pitlord');
    const evs = events(s);
    const first = evs.findIndex((e) => e.type === 'attack' && e.attacker === me);
    const next = evs.findIndex((e, i) => i > first && e.type === 'attack');
    const window = evs.slice(first, next < 0 ? undefined : next);
    const hits = window.filter((e) => e.type === 'dmg' && e.source === me).length;
    const gains = window.filter((e) => e.type === 'buff' && e.target === leech).length;
    expect(hits, 'the swing, its 2 Ricochet hits and the 3 volley hits').toBeGreaterThanOrEqual(6);
    expect(gains, 'one Leech gain per landed Pit Lord hit, volley included').toBe(hits);
  });
  it('a body without the effect deals no volley (the test fails without the card)', () => {
    const s = fight(run({ board: [bc('p', 'oq_brute', { attack: 7, health: 500 })] }), walls);
    expect(events(s).filter((e) => e.type === 'dmg' && e.amount === 4).length).toBe(0);
  });
});

describe('Feast Master: after a friendly Demon consumes, your other minions get +4/+6', () => {
  const table = (golden = false): RunState => run({
    board: [bc('fm', 'dm_feastmaster', { golden }), bc('d', 'oq_imp'), bc('n', 'oq_plain')],
    shop: [offer('m1', 'oq_plain'), offer('m2', 'oq_plain')],
  });
  it('a Demon eats: every other minion gains, the Feast Master does not', () => {
    const s = table();
    consumeShopMinion(s, by(s, 'd'), 0);
    expect(stats(s, 'n')).toEqual([1 + 4, 30 + 6]);
    expect(stats(s, 'd'), 'the eater is one of the others: its meal plus the gift').toEqual([1 + 1 + 4, 30 + 30 + 6]);
    expect(stats(s, 'fm')).toEqual([6, 7]);
  });
  it('the Feast Master eating pays the others; a non-Demon eating pays nobody; Gilded doubles', () => {
    const own = table();
    consumeShopMinion(own, by(own, 'fm'), 0);
    expect(stats(own, 'n')).toEqual([5, 36]);
    const off = table();
    consumeShopMinion(off, by(off, 'n'), 0);
    expect(stats(off, 'd'), 'a non-Demon consumed: not a Demon consuming').toEqual([1, 30]);
    const g = table(true);
    consumeShopMinion(g, by(g, 'd'), 0);
    expect(stats(g, 'n')).toEqual([1 + 8, 30 + 12]);
  });
});

describe('Backdraft: when a friendly minion takes damage, give it +4/+4 permanently (rework 2026-11-30)', () => {
  /** Every landed hit (`dmg`) on `uid`, and every Backdraft gift from `src`. */
  const hitsOn = (evs: CombatEvent[], uid: string) => evs.filter((e) => e.type === 'dmg' && e.target === uid);
  const giftsTo = (evs: CombatEvent[], src: string, uid: string) => evs.filter((e) => e.type === 'buff' && e.source === src && e.target === uid);
  const brute = (attack = 3, health = 60) => ({ cardId: 'oq_brute', attack, health });

  it('combat: an enemy attack on your minion gives it +4/+4 after each hit, and the buff comes home', () => {
    let s = fight(run({ board: [bc('b', 'dm_backdraft', { health: 500 }), bc('n', 'oq_plain', { health: 300, keywords: ['T'] })] }), [brute()]);
    const n = combatUid(s, 'oq_plain');
    const back = combatUid(s, 'dm_backdraft');
    const evs = events(s);
    const hits = hitsOn(evs, n);
    expect(hits.length, 'the Taunt took enemy hits').toBeGreaterThan(0);
    const gifts = giftsTo(evs, back, n);
    expect(gifts.length, 'one gift per landed hit').toBe(hits.length);
    expect(gifts.every((e) => e.type === 'buff' && e.attack === 4 && e.health === 4)).toBe(true);
    // Each gift lands right after its hit, before the next hit on that minion.
    for (const h of hits) {
      const i = evs.indexOf(h);
      const next = evs.findIndex((e, k) => k > i && e.type === 'buff' && e.source === back && e.target === n);
      expect(next).toBeGreaterThan(i);
      expect(evs.slice(i + 1, next).some((e) => e.type === 'dmg' && e.target === n), 'no second hit before the gift').toBe(false);
    }
    s = settle(s);
    expect(stats(s, 'n'), 'permanent: it came home to the Shop board').toEqual([1 + 4 * hits.length, 300 + 4 * hits.length]);
  });

  it('combat: Backdraft is a friendly minion too, so its own hits buff it', () => {
    const s = fight(run({ board: [bc('b', 'dm_backdraft', { health: 500, keywords: ['T'] })] }), [brute()]);
    const back = combatUid(s, 'dm_backdraft');
    const evs = events(s);
    const hits = hitsOn(evs, back);
    expect(hits.length).toBeGreaterThan(0);
    expect(giftsTo(evs, back, back).length).toBe(hits.length);
  });

  it('combat: a Ward-absorbed hit is not damage taken (no gift); the next, landed hit is', () => {
    const s = fight(run({ board: [bc('b', 'dm_backdraft', { health: 500 }), bc('n', 'oq_plain', { health: 300, keywords: ['T', 'DS'] })] }), [brute()]);
    const n = combatUid(s, 'oq_plain');
    const back = combatUid(s, 'dm_backdraft');
    const evs = events(s);
    const pop = evs.findIndex((e) => e.type === 'shield' && e.target === n);
    expect(pop, 'the Ward popped').toBeGreaterThanOrEqual(0);
    const firstHit = evs.findIndex((e) => e.type === 'dmg' && e.target === n);
    expect(firstHit, 'a later hit landed').toBeGreaterThan(pop);
    expect(giftsTo(evs.slice(0, firstHit), back, n).length, 'no gift for the absorbed hit').toBe(0);
    expect(giftsTo(evs, back, n).length).toBe(hitsOn(evs, n).length);
  });

  it('combat: the gift lands BEFORE the death check, so a hit up to 4 over its Health is survived (open owner question)', () => {
    // A 0/3 Taunt hit for 5 each swing: 3 -> -2 +4 = 2, then 2 -> -3 +4 = 1, then 1 -> -4 +4 = 0: dies on the THIRD hit.
    const foes = [brute(5, 400)];
    const s = fight(run({ board: [bc('b', 'dm_backdraft', { attack: 0, health: 500 }), bc('n', 'oq_plain', { attack: 0, health: 3, keywords: ['T'] })] }), foes);
    const n = combatUid(s, 'oq_plain');
    const evs = events(s);
    const death = evs.findIndex((e) => e.type === 'death' && e.target === n);
    expect(death).toBeGreaterThan(0);
    expect(hitsOn(evs.slice(0, death), n).length, 'it survived two lethal-looking hits').toBe(3);
    // Control: without Backdraft the first hit kills it.
    const c = fight(run({ board: [bc('x', 'oq_wall'), bc('n', 'oq_plain', { attack: 0, health: 3, keywords: ['T'] })] }), foes);
    const cn = combatUid(c, 'oq_plain');
    const ce = events(c);
    expect(hitsOn(ce.slice(0, ce.findIndex((e) => e.type === 'death' && e.target === cn)), cn).length).toBe(1);
  });

  it('combat: two Backdrafts each give a gift per hit; a Gilded one gives +8/+8', () => {
    const s = fight(run({ board: [
      bc('b1', 'dm_backdraft', { health: 500 }), bc('b2', 'dm_backdraft', { health: 500, golden: true }), bc('n', 'oq_plain', { health: 300, keywords: ['T'] }),
    ] }), [brute()]);
    const n = combatUid(s, 'oq_plain');
    const [u1, u2] = s.lastCombat!.initial.player.filter((m) => m.cardId === 'dm_backdraft').map((m) => m.uid);
    const evs = events(s);
    const hits = hitsOn(evs, n).length;
    expect(hits).toBeGreaterThan(0);
    const g1 = giftsTo(evs, u1!, n);
    const g2 = giftsTo(evs, u2!, n);
    expect(g1.length).toBe(hits);
    expect(g2.length).toBe(hits);
    expect(g1.every((e) => e.type === 'buff' && e.attack === 4 && e.health === 4)).toBe(true);
    expect(g2.every((e) => e.type === 'buff' && e.attack === 8 && e.health === 8), 'Gilded').toBe(true);
  });

  it('combat: the enemy side\'s Backdraft works the same (side-symmetric) and never buffs the other side', () => {
    const s = fight(run({ board: [bc('p', 'oq_brute', { attack: 3, health: 400 })] }),
      [{ cardId: 'dm_backdraft', attack: 0, health: 500 }, { cardId: 'oq_plain', attack: 0, health: 300, keywords: ['T'] }]);
    const eBack = s.lastCombat!.initial.enemy.find((m) => m.cardId === 'dm_backdraft')!.uid;
    const eN = s.lastCombat!.initial.enemy.find((m) => m.cardId === 'oq_plain')!.uid;
    const p = combatUid(s, 'oq_brute');
    const evs = events(s);
    const hits = hitsOn(evs, eN).length;
    expect(hits).toBeGreaterThan(0);
    expect(giftsTo(evs, eBack, eN).filter((e) => e.type === 'buff' && e.attack === 4 && e.health === 4).length).toBe(hits);
    expect(hitsOn(evs, p).length, 'my attacker took retaliation').toBeGreaterThan(0);
    expect(giftsTo(evs, eBack, p).length, 'but it is not their friend').toBe(0);
  });

  it('combat is deterministic: the same fight replays to the same log', () => {
    const go = () => events(fight(run({ board: [bc('b', 'dm_backdraft'), bc('n', 'oq_plain', { keywords: ['T'] })] }), [brute(3, 40), brute(3, 40)]));
    expect(go()).toEqual(go());
  });

  it('Shop: your own self-damage (Hawg\'s Shout) gives the hit minion +4/+4 (Gilded Backdraft +8/+8)', () => {
    for (const [golden, gain] of [[false, 4], [true, 8]] as const) {
      let s = run({ board: [bc('b', 'dm_backdraft', { golden })], hand: [bc('h', 'b4_hawg')] });
      s = play(s, 'h');
      // Hawg 1/2: takes 1, Backdraft's gift, then Hawg's own +1 Health.
      expect(stats(s, 'h')).toEqual([1 + gain, 2 - 1 + gain + 1]);
      expect(stats(s, 'b'), 'Backdraft was not hit').toEqual([5, 8]);
    }
  });

  it('Shop: a Shop-fired Gasket Rally hits your non-Demon, which gains +4/+4', () => {
    const s = run({ board: [bc('g', 'dm_gasket'), bc('b', 'dm_backdraft'), bc('n', 'oq_plain')] });
    const prev = stampVaultkeeper(s);
    try { fireShopRally(s, by(s, 'g')); } finally { restoreVaultkeeper(prev); }
    expect(stats(s, 'n'), 'the 2 damage, then the gift').toEqual([1 + 4, 30 - 2 + 4]);
  });

  it('without Backdraft the victim only takes the damage', () => {
    const s = run({ board: [bc('g', 'dm_gasket'), bc('n', 'oq_plain')] });
    fireShopRally(s, by(s, 'g'));
    expect(stats(s, 'n')).toEqual([1, 28]);
  });
});

describe('Hellfire Tyrant: a damaged friendly Demon deals 3 damage to 3 enemy minions', () => {
  const foes = [0, 1, 2, 3].map(() => ({ cardId: 'oq_brute', attack: 3, health: 400 }));
  it('the damaged Demon is the dealer, three different enemies take 3 each (Gilded 6)', () => {
    for (const [golden, amount] of [[false, 3], [true, 6]] as const) {
      const s = fight(run({ board: [bc('d', 'oq_imp', { attack: 0, health: 900 }), bc('t', 'dm_hellfiretyrant', { attack: 0, health: 900, golden })] }), foes);
      const d = combatUid(s, 'oq_imp');
      const evs = events(s);
      const hit = evs.findIndex((e) => e.type === 'dmg' && e.target === d);
      expect(hit, 'the Demon took a hit').toBeGreaterThanOrEqual(0);
      const nextAttack = evs.findIndex((e, i) => i > hit && e.type === 'attack');
      const volley = evs.slice(hit + 1, nextAttack < 0 ? undefined : nextAttack).filter((e) => e.type === 'dmg' && e.source === d && e.amount === amount);
      expect(volley.length).toBe(3);
      expect(new Set(volley.map((e) => (e.type === 'dmg' ? e.target : ''))).size, 'three different enemies').toBe(3);
    }
  });
  it('it is Demon damage (Leech grows), and two Tyrant boards do not answer each other forever', () => {
    const s = fight(run({ board: [bc('t', 'dm_hellfiretyrant', { health: 60 }), bc('l', 'dm_leech', { health: 60 })] }),
      [{ cardId: 'dm_hellfiretyrant', attack: 9, health: 60 }, { cardId: 'oq_imp', attack: 1, health: 60 }]);
    const evs = events(s);
    expect(evs.some((e) => e.type === 'buff' && e.target === combatUid(s, 'dm_leech'))).toBe(true);
    expect(evs.length, 'the fight ended').toBeLessThan(5000);
    expect(s.lastCombat!.result).toBeTruthy();
  });
  it('a non-Demon taking damage does not wake it', () => {
    const s = fight(run({ board: [bc('n', 'oq_plain', { attack: 0, health: 900, keywords: ['T'] }), bc('t', 'dm_hellfiretyrant', { attack: 0, health: 900, keywords: ['ST'] })] }), foes);
    expect(events(s).filter((e) => e.type === 'dmg' && e.amount === 3 && e.source === combatUid(s, 'oq_plain')).length).toBe(0);
  });
});

describe('Scroll Runt: Sell, get a random Tier 1 spell', () => {
  it('selling it puts one Tier 1 Shop spell in hand; Gilded two', () => {
    for (const [golden, n] of [[false, 1], [true, 2]] as const) {
      const s = act(run({ board: [bc('r', 'd2_scrollrunt', { golden })] }), { type: 'sell', uid: 'r' });
      expect(s.hand.length).toBe(n);
      for (const c of s.hand) expect([CARD_INDEX[c.cardId]!.spell, CARD_INDEX[c.cardId]!.tier], c.cardId).toEqual([true, 1]);
    }
  });
});

describe('Spark: Echo, cast Lantern Light on a random friendly Dragon', () => {
  it('combat: its death casts a real Lantern Light on another Dragon, and the cast counts for spells cast in combat', () => {
    let s = fight(run({ tier: 4, board: [bc('s', 'd2_spark', { attack: 0, health: 1, keywords: ['T'] }), bc('dr', 'oq_drake', { health: 500, attack: 0 }), bc('n', 'oq_plain', { health: 500, attack: 0 }), armed('f', 'd2_flashover', 0, { attack: 0, health: 500 })] }),
      [{ cardId: 'oq_brute', attack: 3, health: 30 }]);
    const evs = events(s);
    const cast = evs.filter((e) => e.type === 'buff' && e.spellId === 'lanternlight');
    expect(cast.length, 'one cast').toBe(1);
    const landed = cast[0]!;
    expect(landed.type === 'buff' && [landed.attack, landed.health], '+1/+1 per Shop tier').toEqual([4, 4]);
    expect([combatUid(s, 'oq_drake'), combatUid(s, 'd2_flashover')], 'a Dragon, never the non-Dragon').toContain(landed.type === 'buff' ? landed.target : '');
    s = settle(s);
    expect(by(s, 'f').minionQuestProgress, "Flashover's Quest heard the cast").toBe(1);
  });
  it('Shop: a Shop Echo casts it on a board Dragon, permanently; with no other Dragon nothing is cast', () => {
    const s = run({ tier: 3, board: [bc('s', 'd2_spark'), bc('dr', 'oq_drake'), bc('n', 'oq_plain')] });
    fireRecruitDeathrattlesForTest(s, by(s, 's'));
    expect(stats(s, 'dr')).toEqual([1 + 3, 30 + 3]);
    expect(stats(s, 'n')).toEqual([1, 30]);
    expect(stats(s, 's'), 'never itself').toEqual([2, 1]);
    const alone = run({ tier: 3, board: [bc('s', 'd2_spark'), bc('n', 'oq_plain')] });
    const cast = alone.spellsCast;
    fireRecruitDeathrattlesForTest(alone, by(alone, 's'));
    expect([stats(alone, 'n'), alone.spellsCast]).toEqual([[1, 30], cast]);
  });
});

describe('Sparkscale: Rally, cast Lantern Light on this', () => {
  it('combat: each swing casts it on itself (Gilded twice), and the casts count for spells cast in combat', () => {
    for (const [golden, casts] of [[false, 1], [true, 2]] as const) {
      const s = fight(run({ tier: 5, board: [bc('k', 'd2_sparkscale', { attack: 1, health: 500, golden }), armed('f', 'd2_flashover', 0, { attack: 0, health: 500 })] }),
        [{ cardId: 'oq_wall', attack: 0, health: 8 }]);
      const me = combatUid(s, 'd2_sparkscale');
      const evs = events(s);
      const swings = evs.filter((e) => e.type === 'attack' && e.attacker === me).length;
      const lit = evs.filter((e) => e.type === 'buff' && e.spellId === 'lanternlight' && e.target === me);
      expect(swings).toBeGreaterThan(0);
      expect(lit.length).toBe(swings * casts);
      expect(lit.every((e) => e.type === 'buff' && e.attack === 5 && e.health === 5)).toBe(true);
      expect(swings * casts, 'short of the goal, so the counter is still readable').toBeLessThan(12);
      expect(by(settle(s), 'f').minionQuestProgress, 'every cast counted').toBe(swings * casts);
    }
  });
  it('Shop: a Shop Rally casts it on itself, permanently', () => {
    const s = run({ tier: 2, board: [bc('k', 'd2_sparkscale'), bc('n', 'oq_drake')] });
    fireShopRally(s, by(s, 'k'));
    expect(stats(s, 'k')).toEqual([2 + 2, 3 + 2]);
    expect(stats(s, 'n')).toEqual([1, 30]);
  });
});

describe('Town Crier: Quest, trigger 3 Shouts, evolve into Herald', () => {
  it('the third Shout evolves it at once; its own play is not a Shout it counts', () => {
    let s = play(run({ hand: [bc('q', 'd2_towncrier')] }), 'q');
    expect(by(s, 'q').minionQuestProgress ?? 0).toBe(0);
    s = play({ ...s, hand: [bc('b1', 'd2_broodfire')] }, 'b1');
    expect(by(s, 'q')).toMatchObject({ cardId: 'd2_towncrier', minionQuestProgress: 1 });
    s = play({ ...s, board: s.board.map((c) => (c.uid === 'q' ? { ...c, minionQuestProgress: 2 } : c)), hand: [bc('b2', 'd2_broodfire', { golden: true })] }, 'b2');
    expect(by(s, 'q').cardId).toBe('d2_herald');
  });
  it('Herald: End of Turn, get a Brood Whelp (Gilded two)', () => {
    for (const [golden, n] of [[false, 1], [true, 2]] as const) {
      const s = fight(run({ board: [bc('h', 'd2_herald', { golden })] }), [{ cardId: 'oq_wall', attack: 0, health: 5 }]);
      expect(s.hand.map((c) => c.cardId)).toEqual(Array(n).fill('d2_broodwhelp'));
    }
  });
});

describe('Hoardkeeper: Equip Hoard (2), Discover a Shop spell of your Shop Tier', () => {
  it('the offer is Shop spells of exactly the Shop tier; the pick lands in hand; Gilded Discovers twice', () => {
    const s0 = equipped('d2_hoardkeeper', { tier: 3 });
    const s = activate(s0);
    expect(s.embers).toBe(s0.embers - 2);
    expect(discovers(s)).toBe(1);
    expect(s.discover!.length).toBeGreaterThan(0);
    for (const id of s.discover!) expect([CARD_INDEX[id]!.spell, CARD_INDEX[id]!.tier], id).toEqual([true, 3]);
    const pick = s.discover![0]!;
    const took = act(s, { type: 'discover', index: 0 });
    expect(took.hand.map((c) => c.cardId)).toContain(pick);
    expect(discovers(activate(equipped('d2_hoardkeeper', { tier: 3 }, true)))).toBe(2);
  });
  it('a tier with no Shop spells falls back to the nearest lower tier that has them', () => {
    const s = run({ tier: 6 });
    const tiers = new Set<number>(runSpells(s).map((c) => c.tier));
    const want = [6, 5, 4, 3, 2, 1].find((t) => tiers.has(t))!;
    expect(hoardDiscoverTier(s)).toBe(want);
    const open = activate(equipped('d2_hoardkeeper', { tier: 6 }));
    for (const id of open.discover!) expect(CARD_INDEX[id]!.tier, id).toBe(want);
  });
});

describe('Flashover: Quest, cast 12 spells in combat, then Health gains also give Attack', () => {
  it('the twelfth combat cast turns it into its becomes-form mid-fight, and it comes home that way', () => {
    let s = fight(run({ tier: 1, board: [bc('k', 'd2_sparkscale', { attack: 1, health: 900 }), armed('f', 'd2_flashover', 11, { attack: 0, health: 900 })] }),
      [{ cardId: 'oq_wall', attack: 0, health: 400 }]);
    expect(events(s).some((e) => e.type === 'ascend' && e.into === 'd2_flashover_lit')).toBe(true);
    s = settle(s);
    expect(by(s, 'f').cardId).toBe('d2_flashover_lit');
  });
  it('combat: a friendly Dragon that gains Health gains that much Attack on top (Gilded double); a non-Dragon does not', () => {
    for (const [golden, rate] of [[false, 1], [true, 2]] as const) {
      const s = fight(run({ tier: 3, board: [bc('k', 'd2_sparkscale', { attack: 1, health: 900 }), bc('f', 'd2_flashover_lit', { attack: 0, health: 900, golden })] }),
        [{ cardId: 'oq_wall', attack: 0, health: 400 }]);
      const me = combatUid(s, 'd2_sparkscale');
      const evs = events(s);
      const i = evs.findIndex((e) => e.type === 'buff' && e.spellId === 'lanternlight' && e.target === me);
      const extra = evs[i + 1]!;
      expect(extra.type === 'buff' && [extra.target, extra.attack, extra.health], 'Lantern Light gave +3 Health, so +3 Attack per Flashover').toEqual([me, 3 * rate, 0]);
    }
    const none = fight(run({ tier: 3, board: [bc('p', 'oq_plain', { health: 900 }), bc('f', 'd2_flashover_lit', { attack: 0, health: 900 }), bc('s', 'd2_spark', { attack: 0, health: 1, keywords: ['T'] })] }),
      [{ cardId: 'oq_brute', attack: 3, health: 30 }]);
    // Spark's Echo lights the Flashover (the only other Dragon): it gains 3 Health, so 3 Attack. The non-Dragon never does.
    const plain = combatUid(none, 'oq_plain');
    expect(events(none).some((e) => e.type === 'buff' && e.target === plain)).toBe(false);
  });
  it('Shop: a board Dragon that gains Health gains that much Attack, permanently; hand Dragons and non-Dragons do not', () => {
    const s0 = run({ tier: 4, embers: 40, board: [bc('f', 'd2_flashover_lit'), bc('dr', 'oq_drake'), bc('n', 'oq_plain')], hand: [bc('l1', 'lanternlight'), bc('l2', 'lanternlight'), bc('hd', 'oq_drake')] });
    const onDragon = act(s0, { type: 'play', uid: 'l1', targetUid: 'dr' });
    expect(stats(onDragon, 'dr'), 'Lantern Light +4/+4, then +4 Attack').toEqual([1 + 4 + 4, 30 + 4]);
    const onPlain = act(s0, { type: 'play', uid: 'l2', targetUid: 'n' });
    expect(stats(onPlain, 'n')).toEqual([1 + 4, 30 + 4]);
    expect(stats(onDragon, 'hd'), 'a Dragon in hand is not on your board').toEqual([1, 30]);
    const two = act({ ...s0, board: [...s0.board, bc('f2', 'd2_flashover_lit', { golden: true })] }, { type: 'play', uid: 'l1', targetUid: 'dr' });
    expect(stats(two, 'dr'), 'a plain and a Gilded Flashover: three times the Health').toEqual([1 + 4 + 12, 30 + 4]);
  });
  it('the unlit Flashover gives nothing (the test fails without the becomes-form)', () => {
    const s0 = run({ tier: 4, board: [bc('f', 'd2_flashover'), bc('dr', 'oq_drake')], hand: [bc('l1', 'lanternlight')] });
    expect(stats(act(s0, { type: 'play', uid: 'l1', targetUid: 'dr' }), 'dr')).toEqual([5, 34]);
  });
});

describe('Sunscale: Shouts grow it, and every 4 cards played improve the growth', () => {
  it('a Shout gives +2/+2; four cards played later it gives +4/+4; Gilded doubles both', () => {
    for (const [golden, m] of [[false, 1], [true, 2]] as const) {
      let s = run({ board: [bc('sun', 'd2_sunscale', { golden })] });
      const shout = (st: RunState, uid: string): RunState => play({ ...st, board: st.board.filter((c) => c.uid === 'sun'), hand: [bc(uid, 'dm_butcher')] }, uid);
      s = shout(s, 'a');
      expect(stats(s, 'sun'), 'first Shout').toEqual([6 + 2 * m, 8 + 2 * m]);
      expect(by(s, 'sun').summonBonus ?? 0, 'one card played: no improve yet').toBe(0);
      for (const u of ['b', 'c', 'd']) s = shout(s, u);
      expect(by(s, 'sun').summonBonus, 'the fourth card played improved it').toBe(2);
      const before = stats(s, 'sun');
      s = shout(s, 'e');
      expect(stats(s, 'sun'), 'the next Shout is worth +4/+4').toEqual([before[0] + 4 * m, before[1] + 4 * m]);
    }
  });
  it('combat: a Shout triggered in the fight grows it by its current size, for that fight', () => {
    const s = fight(run({ board: [bc('dc', 'b2_dawnclaw', { attack: 0, health: 1 }), bc('sh', 'dm_butcher', { attack: 0, health: 500 }), bc('sun', 'd2_sunscale', { attack: 0, health: 500, summonBonus: 4 })] }),
      [{ cardId: 'oq_brute', attack: 3, health: 30 }]);
    const sun = combatUid(s, 'd2_sunscale');
    const gains = events(s).filter((e) => e.type === 'buff' && e.target === sun && e.source === sun);
    expect(gains.length, "Dawnclaw's Echo fired the adjacent Shout once").toBe(1);
    expect(gains[0]!.type === 'buff' && [gains[0]!.attack, gains[0]!.health]).toEqual([6, 6]);
    expect(stats(settle(s), 'sun'), 'combat-only').toEqual([0, 500]);
  });
});

describe('Roost: after you play a Dragon, your Dragons get +1/+2', () => {
  const withRoost = (extra: Partial<RunState>): RunState => {
    const s = act(run({ heroId: 'runesmith', runeforgeOffer: ['rune_roost'], runeforgeEpic: false, ...extra } as Partial<RunState>), { type: 'buyRune', index: 0 });
    expect(s.runeThresholds?.some((t) => t.sourceId === 'rune_roost'), 'Roost was bought').toBe(true);
    return s;
  };
  it('board Dragons (the played one included) gain +1/+2; hand Dragons and non-Dragons do not; a non-Dragon play does nothing', () => {
    expect(RUNE_INDEX['rune_roost']!.cost).toBe(2);
    let s = withRoost({ board: [bc('d1', 'oq_drake'), bc('n', 'oq_plain')], hand: [bc('p', 'oq_wyrm'), bc('h', 'oq_wyrm'), bc('x', 'oq_imp')] });
    s = play(s, 'x');
    expect(stats(s, 'd1'), 'a Demon was played').toEqual([1, 30]);
    s = play(s, 'p');
    expect([stats(s, 'd1'), stats(s, 'p'), stats(s, 'n'), stats(s, 'h')]).toEqual([[2, 32], [2, 32], [1, 30], [1, 30]]);
  });
});
