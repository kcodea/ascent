/**
 * THE 2026-12-11 BALANCE PASS (owner list "Cascades Balance"; R-BALANCE-1211-01): the Cascades numbers, the reworks
 * (War Colt, Napkin, Sparkscale, Textbook, Little Batty and Bastion, Stopwatch, Tune-Up) and the five cards changed in
 * every set (Orivax, Recaller, Queen Morro, Vellum, Pourman). Every block drives the real reducer or a real fight.
 */
import { describe, expect, it } from 'vitest';
import { combatSide, makeRng, simulate, type BoardMinion, type CardDef, type CombatEvent, type CombatSideState } from '@game/core';
import { CARD_INDEX, EQUIPMENT_INDEX, SETS, poolFor } from '@game/content';
import { CONFIG, createRun, equipmentAimLegal, reduce, type Action, type BoardCard, type BoardSnapshot, type RunState } from './index';
import { applyEndOfTurn, applyStartOfTurn, fireShopRally, nextSpellExtra, spendNextSpellCharge } from './recruit';
import { runSpells } from './spellPool';

// Test-only bodies with no effects of their own.
const FIXTURES: CardDef[] = [
  { id: 'bq_plain', name: 'bq_plain', tribe: 'neutral', tier: 1, attack: 1, health: 30, keywords: [], effects: [], text: '', token: true },
  { id: 'bq_imp', name: 'bq_imp', tribe: 'demon', tier: 1, attack: 1, health: 30, keywords: [], effects: [], text: '', token: true },
  { id: 'bq_pup', name: 'bq_pup', tribe: 'beast', tier: 1, attack: 1, health: 30, keywords: [], effects: [], text: '', token: true },
  { id: 'bq_cub', name: 'bq_cub', tribe: 'beast', tier: 1, attack: 1, health: 30, keywords: [], effects: [], text: '', token: true },
  { id: 'bq_kit', name: 'bq_kit', tribe: 'beast', tier: 1, attack: 1, health: 30, keywords: [], effects: [], text: '', token: true },
] as CardDef[];
for (const c of FIXTURES) CARD_INDEX[c.id] = c;

const card = (id: string, uid: string, over: Partial<BoardCard> = {}): BoardCard => {
  const c = CARD_INDEX[id]!;
  return { uid, cardId: id, tribe: c.tribe, attack: c.attack, health: c.health, keywords: [...c.keywords], golden: false, ...over } as BoardCard;
};
const run = (board: BoardCard[], hand: BoardCard[] = [], over: Partial<RunState> = {}): RunState => ({
  ...createRun(11, 'warden', 'ascent', CONFIG.defaultLine, 'set5'), tribes: [...SETS.set5.tribes], phase: 'recruit', tier: 6, embers: 60,
  discover: undefined, discoverQueue: undefined, shop: [], pool: Object.fromEntries(poolFor('set5').buyable.map((c) => [c.id, 5])), board, hand, ...over,
} as RunState);
const act = (s: RunState, a: Action): RunState => reduce(s, a) as RunState;
const play = (s: RunState, uid: string, targetUid?: string): RunState => act(s, { type: 'play', uid, toIndex: s.board.length, ...(targetUid ? { targetUid } : {}) });
const use = (s: RunState, targetUid?: string): RunState => act(s, { type: 'activateEquipment', ...(targetUid ? { targetUid } : {}) });
const at = (s: RunState, uid: string): BoardCard => [...s.board, ...s.hand].find((c) => c.uid === uid)!;
const stats = (s: RunState, uid: string): [number, number] => [at(s, uid).attack, at(s, uid).health];
const offer = (uid: string, cardId: string): RunState['shop'][number] => ({ uid, cardId } as RunState['shop'][number]);
const ruby = (uid: string): BoardCard => card('ruby', uid);
const foeBoard = (s: RunState, attack: number, health: number): BoardSnapshot => ({
  v: 1, wave: s.wave, heroId: 'indy', resolve: 30, tier: 1, triples: 0, tribes: [], threat: 'glass', power: 1,
  minions: [{ cardId: 'bq_plain', attack, health, keywords: ['T'] }], seed: 1, origin: 'self',
} as unknown as BoardSnapshot);
const faceOmen = (s: RunState, attack = 0, health = 400): RunState => act({ ...s, servedBoards: { [s.wave]: foeBoard(s, attack, health) } }, { type: 'faceOmen' });
const bm = (cardId: string, uid: string, attack: number, health: number, extra: Partial<BoardMinion> = {}): BoardMinion =>
  ({ cardId, attack, health, sourceUid: uid, keywords: [...(CARD_INDEX[cardId]?.keywords ?? [])], ...extra } as BoardMinion);
const fight = (ours: BoardMinion[], theirs: BoardMinion[], mine: Partial<CombatSideState> = {}, seed = 5) =>
  simulate(ours, theirs, makeRng(seed), CARD_INDEX, combatSide({ tier: 6, tribes: [...SETS.set5.tribes], ...mine }), combatSide({ tier: 1 }));
type Ev<T extends CombatEvent['type']> = Extract<CombatEvent, { type: T }>;
const of = <T extends CombatEvent['type']>(events: readonly CombatEvent[], type: T): Ev<T>[] => events.filter((e): e is Ev<T> => e.type === type);
const def = (id: string): CardDef => CARD_INDEX[id]!;
const quest = (id: string) => def(id).quest!;

describe('the numbers (R-BALANCE-1211-01)', () => {
  it('Cascades: tiers, stats, Quest counts and rewards', () => {
    expect([def('b2_cluck').attack, def('b2_cluck').health]).toEqual([1, 1]);
    expect(quest('b2_packmother').goal).toMatchObject({ kind: 'summonCombat', count: 12 });
    expect(quest('b2_hibernator').goal).toMatchObject({ kind: 'play', count: 7 });
    expect(EQUIPMENT_INDEX.leash!.baseCost).toBe(1); // 3 here on 2026-12-11; 1 since owner balance 2026-12-15
    expect(quest('b2_silverback').goal).toMatchObject({ kind: 'rally', count: 8 });
    expect(def('b2_bloodmoon').effects[0]!.params).toMatchObject({ attack: 5, health: 6 });
    expect(quest('dm_smallprint').reward).toMatchObject({ kind: 'discover', tier: 4, minTier: 3, tribe: 'demon' });
    expect(quest('dm_sparky').goal).toMatchObject({ kind: 'play', count: 10, tribe: 'demon' }); // owner balance 2026-12-15 (was 250 damage)
    expect([def('dm_moshmellows').tier, def('dm_moshmellows').attack, def('dm_moshmellows').health]).toEqual([3, 5, 5]); // Tier 3 since owner balance 2026-12-15 (Tier 4 here)
    expect([def('dm_finedining').tier, def('dm_finedining').attack, def('dm_finedining').health]).toEqual([1, 3, 2]); // 3/2 since owner planner 2026-12-23. // Tier 1 since owner balance 2026-12-15 (Tier 2 here)
    expect(quest('d2_towncrier').goal).toMatchObject({ kind: 'shout', count: 4 });
    expect(quest('dw_piggy').reward).toEqual({ kind: 'maxGold', amount: 1 });
    expect(quest('dw_goldminer').goal).toMatchObject({ kind: 'goldSpent', count: 35 });
  });
  it('every set: Pourman is Tier 2, Orivax adds 1 Shout fire (Gilded text says 2)', () => {
    expect(def('dw3_pourman').tier).toBe(2);
    expect(def('d2_orivax').shoutExtraAura).toBe(1);
    expect(def('d2_orivax').text).toBe('Your **Shouts** trigger an additional time.');
    expect(def('d2_orivax').goldenText).toContain('**2** additional times');
  });
  it('no printed number disagrees with its data', () => {
    for (const [id, n] of [['b2_packmother', 12], ['b2_hibernator', 7], ['b2_silverback', 8], ['dm_sparky', 10], ['d2_towncrier', 4], ['dw_goldminer', 35], ['k_littlebatty', 12]] as const) {
      expect(def(id).text, id).toContain(`**${n}`);
      expect(def(id).goldenText, id).toContain(`**${n}`);
    }
    expect(def('b2_houndmaster').text).toContain('Leash (1)'); // (3) on 2026-12-11; (1) since 2026-12-15
    expect(def('b2_bloodmoon').text).toContain('+5/+6');
    expect(def('b2_bloodmoon').goldenText).toContain('+10/+12');
    expect(def('dw_piggy').text).toContain('+1 max Gold');
    expect(def('dw_piggy').goldenText).toContain('+2 max Gold');
  });
});

describe('War Colt: Rally, a Beast in hand gains +2/+2 for every Beast played this turn, permanently', () => {
  it('Shop: one Beast in hand takes the whole amount; a non-Beast in hand never does', () => {
    let s = run([], [card('bq_pup', 'p1'), card('bq_cub', 'p2'), card('b2_warcolt', 'w'), card('bq_kit', 'h'), card('bq_plain', 'n')]);
    for (const uid of ['p1', 'p2', 'w']) s = play(s, uid); // three Beasts played this turn (War Colt's own play counts)
    fireShopRally(s, at(s, 'w'));
    expect(stats(s, 'h')).toEqual([1 + 6, 30 + 6]);
    expect(stats(s, 'n')).toEqual([1, 30]);
  });
  it('Shop: Gilded doubles; no Beast in hand, or none played this turn, does nothing', () => {
    let g = run([], [card('bq_pup', 'p1'), card('b2_warcolt', 'w', { golden: true }), card('bq_kit', 'h')]);
    for (const uid of ['p1', 'w']) g = play(g, uid);
    fireShopRally(g, at(g, 'w'));
    expect(stats(g, 'h')).toEqual([1 + 8, 30 + 8]);
    const none = run([card('b2_warcolt', 'w')], [card('bq_kit', 'h')]);
    fireShopRally(none, at(none, 'w'));
    expect(stats(none, 'h'), 'no Beast played this turn').toEqual([1, 30]);
    let empty = run([], [card('bq_pup', 'p1'), card('b2_warcolt', 'w'), card('bq_plain', 'n')]);
    for (const uid of ['p1', 'w']) empty = play(empty, uid);
    const cursor = empty.rngCursor;
    fireShopRally(empty, at(empty, 'w'));
    expect(stats(empty, 'n')).toEqual([1, 30]);
    expect(empty.rngCursor, 'no pick is drawn with no Beast in hand').toBe(cursor);
  });
  it('through a fight: each Rally buffs the Beast in hand, and it keeps the gain', () => {
    let s = run([], [card('bq_pup', 'p1'), card('b2_warcolt', 'w', { health: 5000 }), card('bq_kit', 'h')]);
    for (const uid of ['p1', 'w']) s = play(s, uid);
    s = faceOmen(s, 0, 40);
    const colt = s.lastCombat!.initial.player.find((m) => m.cardId === 'b2_warcolt')!.uid;
    const swings = of(s.lastCombat!.events as CombatEvent[], 'attack').filter((e) => e.attacker === colt).length;
    expect(swings).toBeGreaterThan(0);
    s = act(s, { type: 'resolveCombat' });
    expect(stats(s, 'h')).toEqual([1 + 4 * swings, 30 + 4 * swings]);
  });
});

// R-HAND-COPIED-01 (player report 2026-12-15, owner: "he should get the buff to the hand version, but not receive the
// buff on board"). Griff is summoned as a COPY, so the card is still in your hand and War Colt still reaches it.
describe('War Colt still buffs a Griff in hand after Griff was summoned from it', () => {
  it('every Rally of the fight lands on the hand Griff, the ones after the summon included', () => {
    let s = run([], [card('bq_pup', 'p1'), card('b2_warcolt', 'w', { health: 5000 }), card('b2_griff', 'g')]);
    for (const uid of ['p1', 'w']) s = play(s, uid);
    const base = stats(s, 'g');
    s = faceOmen(s, 9, 400);
    const evs = s.lastCombat!.events as CombatEvent[];
    const colt = s.lastCombat!.initial.player.find((m) => m.cardId === 'b2_warcolt')!.uid;
    const summonAt = evs.findIndex((e) => e.type === 'summon' && e.minion.cardId === 'b2_griff');
    expect(summonAt, 'Griff was summoned from hand').toBeGreaterThan(-1);
    const swings = evs.map((e, i) => ({ e, i })).filter(({ e }) => e.type === 'attack' && e.attacker === colt);
    expect(swings.some(({ i }) => i > summonAt), 'War Colt attacked after the summon').toBe(true);
    const copy = (evs[summonAt] as Extract<CombatEvent, { type: 'summon' }>).minion;
    expect(evs.some((e) => e.type === 'buff' && e.target === copy.uid && e.source === colt), 'the board copy is not buffed by War Colt').toBe(false);
    s = act(s, { type: 'resolveCombat' });
    expect(stats(s, 'g')).toEqual([base[0]! + 4 * swings.length, base[1]! + 4 * swings.length]);
  });
});

describe('Fine Dining: Equip Napkin (1), aimed at a friendly Demon', () => {
  const equipped = (over: Partial<RunState> = {}, golden = false): RunState => play(run([], [card('dm_finedining', 'eq', { golden })], over), 'eq');
  const shop = (): RunState['shop'] => [offer('m1', 'bq_plain'), offer('sp', 'lanternlight'), offer('m2', 'bq_plain')];
  it('the Demon eats one random Shop minion, for 1 Gold; a spell offer is never the meal', () => {
    const s0 = equipped({ shop: shop() });
    expect(EQUIPMENT_INDEX.napkin).toMatchObject({ targetMode: 'friendly', targetTribe: 'demon', needsShopMinion: true, baseCost: 1 });
    const s = use(s0, 'eq');
    expect(s.embers).toBe(s0.embers - 1);
    expect(s.shop).toHaveLength(2);
    expect(s.shop.map((o) => o.uid)).toContain('sp');
    expect(stats(s, 'eq')).toEqual([3 + 1, 2 + 30]);
  });
  it('the meal is random across seeds', () => {
    const eaten = new Set<string>();
    for (let seed = 1; seed <= 16; seed++) eaten.add(use(equipped({ shop: shop(), rngCursor: seed * 7919 }), 'eq').shopEaten![0]!.uid);
    expect([...eaten].sort()).toEqual(['m1', 'm2']);
  });
  it('only a Demon is a legal aim, and with no minion in the Shop it cannot be used (nothing spent)', () => {
    const s0 = equipped({ shop: shop(), board: [card('bq_imp', 'd'), card('bq_plain', 'n')] });
    expect(['eq', 'd', 'n', 'm1'].map((u) => equipmentAimLegal(s0, u))).toEqual([true, true, false, false]);
    expect(use(s0, 'n')).toBe(s0);
    const bare = equipped({ shop: [offer('sp', 'lanternlight')] });
    expect(equipmentAimLegal(bare, 'eq')).toBe(false);
    expect(use(bare, 'eq')).toBe(bare);
  });
  it('Gilded: the eater gains double the stats', () => {
    const s = use(equipped({ shop: [offer('m1', 'bq_plain')] }, true), 'eq');
    expect(stats(s, 'eq')).toEqual([3 + 2, 2 + 60]);
  });
});

describe('Sparkscale and Keeper Crumb', () => {
  it('Sparkscale: a Shop Rally casts Growth on the whole board', () => {
    const s = run([card('d2_sparkscale', 's'), card('bq_plain', 'n')]);
    fireShopRally(s, at(s, 's'));
    expect(stats(s, 'n')).toEqual([1 + 1, 30 + 1]);
    expect(stats(s, 's')).toEqual([1 + 1, 2 + 1]);
  });
  it('Sparkscale: in a fight each Rally is a real Growth cast', () => {
    const r = fight([bm('d2_sparkscale', 's', 2, 5000), bm('bq_plain', 'n', 1, 5000)], [bm('bq_plain', 'x', 0, 40, { keywords: ['T'] })]);
    const n = r.initial.player.find((m) => m.cardId === 'bq_plain')!.uid;
    const gains = of(r.events, 'buff').filter((e) => e.target === n);
    expect(gains.length).toBeGreaterThan(0);
    for (const g of gains) expect([g.attack, g.health]).toEqual([1, 1]);
  });
  it('Textbook (1): a Discover of Shop spells at or below your Shop tier', () => {
    expect(EQUIPMENT_INDEX.hoard).toMatchObject({ name: 'Textbook', baseCost: 1 }); // owner balance 2026-12-15 (was 2)
    expect(def('d2_hoardkeeper').text).toBe('**Equip Textbook (1): Discover** a Shop spell.');
    const s0 = play(run([], [card('d2_hoardkeeper', 'h')], { tier: 5 }), 'h');
    const s = use(s0);
    expect(s.embers).toBe(s0.embers - 1);
    const want = runSpells(s0).filter((c) => c.tier <= 5);
    expect(want.some((c) => c.tier < 5), 'the run has lower-tier Shop spells').toBe(true);
    const options = (s.discover as string[]).map((id) => CARD_INDEX[id]!);
    expect(options.length).toBeGreaterThan(0);
    for (const o of options) expect(o.spell && o.tier <= 5, o.id).toBe(true);
    expect(want.map((c) => c.id)).toEqual(expect.arrayContaining(options.map((o) => o.id)));
  });
});

describe('Queen Morro: Shop spells cast an additional time in combat, and only there', () => {
  const growthBuffs = (ours: BoardMinion[]): number => {
    const r = fight(ours, [bm('bq_plain', 'x', 0, 9, { keywords: ['T'] })]);
    const n = r.initial.player.find((m) => m.cardId === 'bq_plain')!.uid;
    const spark = r.initial.player.find((m) => m.cardId === 'd2_sparkscale')!.uid;
    const rallies = of(r.events, 'attack').filter((e) => e.attacker === spark).length;
    return of(r.events, 'buff').filter((e) => e.target === n && e.attack === 1 && e.health === 1).length / Math.max(1, rallies);
  };
  it('a combat Growth lands once more per Morro, twice more for a Gilded one', () => {
    const spark = bm('d2_sparkscale', 's', 30, 5000);
    const plain = bm('bq_plain', 'n', 0, 5000);
    expect(growthBuffs([spark, plain])).toBe(1);
    expect(growthBuffs([spark, plain, bm('d3_morro', 'm', 0, 5000)])).toBe(2);
    expect(growthBuffs([spark, plain, bm('d3_morro', 'm', 0, 5000, { golden: true })])).toBe(3);
  });
  it('a Ruby played in combat is not repeated (it is not a Shop spell)', () => {
    const rubies = (withMorro: boolean): number => {
      const ours = [bm('k_blazer', 'b', 30, 5000), bm('bq_plain', 'n', 0, 5000), ...(withMorro ? [bm('d3_morro', 'm', 0, 5000)] : [])];
      const r = fight(ours, [bm('bq_plain', 'x', 0, 9, { keywords: ['T'] })], { tribes: ['kobold'] });
      const n = r.initial.player.find((m) => m.cardId === 'bq_plain')!.uid;
      return of(r.events, 'buff').filter((e) => e.target === n).reduce((a, e) => a + e.attack, 0);
    };
    expect(rubies(false)).toBeGreaterThan(0);
    expect(rubies(true)).toBe(rubies(false));
  });
  it('nothing in the Shop: a Shop spell cast from hand lands once', () => {
    const s = play(run([card('d3_morro', 'm'), card('bq_plain', 'n')], [card('growth', 'g')]), 'g');
    expect(stats(s, 'n')).toEqual([1 + 1, 30 + 1]);
    expect(def('d3_morro').text).toBe('Your Shop spells cast an additional time in combat.');
  });
});

describe("Vellum's Royal Edict: the next Shop spell this turn casts twice", () => {
  it('one charge, and only a Shop spell reads or spends it', () => {
    const s0 = play(run([card('bq_plain', 'n')], [card('d3_vellum', 'v')], { tier: 7 }), 'v');
    const s = use(s0);
    expect(s.embers).toBe(s0.embers - 2);
    expect([s.edictCharges, s.edictExtra]).toEqual([1, 1]);
    expect(nextSpellExtra(s), 'a Shop spell reads it').toBe(1);
    expect(nextSpellExtra(s, false), 'a Ruby or a Whisper does not').toBe(0);
    const afterRuby = { ...s };
    spendNextSpellCharge(afterRuby, false);
    expect(afterRuby.edictCharges, 'a Ruby cast leaves it banked').toBe(1);
    spendNextSpellCharge(afterRuby);
    expect(afterRuby.edictCharges).toBeUndefined();
  });
  it('through the reducer: a Ruby first, then Growth twice, then Growth once', () => {
    let s = use(play(run([card('bq_plain', 'n')], [card('d3_vellum', 'v'), ruby('r'), card('growth', 'g1'), card('growth', 'g2')], { tier: 7 }), 'v'));
    const power = s.spellBonus?.attack ?? 0; // the Edict's +2/+2 on Shop spells
    s = play(s, 'r', 'n');
    expect(s.edictCharges, 'the Ruby did not use the charge').toBe(1);
    const before = stats(s, 'n');
    s = play(s, 'g1');
    expect(stats(s, 'n')[0] - before[0]).toBe((1 + power) * 2);
    const mid = stats(s, 'n');
    s = play(s, 'g2');
    expect(stats(s, 'n')[0] - mid[0]).toBe(1 + power);
  });
  it('Gilded: +4/+4 and 3 casts', () => {
    expect(EQUIPMENT_INDEX.royal_edict!.gildedParams).toMatchObject({ attack: 4, health: 4, count: 1, extra: 2 });
    expect(EQUIPMENT_INDEX.royal_edict!.text).toContain('casts twice');
  });
});

describe('Recaller: Equip Recollection (1)', () => {
  it('has no Shout: playing it after a spell gets nothing until the Equipment is used', () => {
    let s = play(run([card('bq_plain', 'n')], [card('growth', 'g'), card('d2_recaller', 'r')]), 'g');
    s = play(s, 'r');
    expect(s.hand.filter((c) => c.cardId === 'growth')).toHaveLength(0);
    const gold = s.embers;
    s = use(s);
    expect(s.embers).toBe(gold - 1);
    expect(s.hand.filter((c) => c.cardId === 'growth')).toHaveLength(1);
    expect(use(s).hand.filter((c) => c.cardId === 'growth'), 'once a turn').toHaveLength(1);
  });
  it('Gilded gets 2 copies; with no Shop spell cast this turn it gets nothing', () => {
    let g = play(run([card('bq_plain', 'n')], [card('growth', 'g'), card('d2_recaller', 'r', { golden: true })]), 'g');
    g = use(play(g, 'r'));
    expect(g.hand.filter((c) => c.cardId === 'growth')).toHaveLength(2);
    const none = use(play(run([], [card('d2_recaller', 'r')]), 'r'));
    expect(none.hand.filter((c) => CARD_INDEX[c.cardId]?.spell && c.cardId !== 'discoverspell')).toHaveLength(0);
  });
  it('never copies Tune-Up, so the two cannot loop', () => {
    let s = play(run([], [card('d2_recaller', 'r'), card('sp_tuneup', 't')]), 'r');
    s = play(s, 't');
    expect(s.lastSpellThisTurnId).toBe('sp_tuneup');
    s = use(s);
    expect(s.hand.some((c) => c.cardId === 'sp_tuneup')).toBe(false);
  });
});

describe('Tune-Up: refreshes the charge and nothing else', () => {
  it('the Equipment can be used again, at its full cost', () => {
    let s = play(run([], [card('d2_hoardkeeper', 'h'), card('sp_tuneup', 't')], { tier: 5 }), 'h');
    s = act({ ...use(s), discover: undefined, discoverQueue: undefined } as RunState, { type: 'play', uid: 't', toIndex: 0 });
    expect(s.equipment?.nextUseDiscount, 'no discount is banked').toBeUndefined();
    const gold = s.embers;
    s = use(s);
    expect(s.embers, 'the second use costs the full 1').toBe(gold - 1);
    expect(def('sp_tuneup').cost).toBe(1);
  });
});

describe('Little Batty: Quest, cast 12 Rubies on this; Bastion', () => {
  const armed = (progress = 0): BoardCard => card('k_littlebatty', 'b', { minionQuestOwner: 'b', minionQuestProgress: progress } as Partial<BoardCard>);
  it('the cards: Little Batty is the Tier 5 4/9 in the Shop, Bastion is its reward form only', () => {
    const b = def('k_littlebatty');
    expect([b.tier, b.attack, b.health, b.keywords, !!b.token]).toEqual([5, 4, 9, [], false]);
    expect(b.quest).toEqual({ goal: { kind: 'rubyOnSelf', count: 12 }, reward: { kind: 'evolve', into: 'k_gembastion' } });
    const f = def('k_gembastion');
    expect([f.name, f.keywords, f.token]).toEqual(['Bastion', ['T'], true]);
    expect(f.text).toBe('**Taunt.** When a **Ruby** is cast on this, give it **Ward**.');
    expect(poolFor('set5').buyable.map((c) => c.id)).toContain('k_littlebatty');
    expect(poolFor('set5').buyable.map((c) => c.id)).not.toContain('k_gembastion');
  });
  it('Shop: a Ruby cast on it counts 1; a Ruby cast on another minion counts nothing', () => {
    let s = run([armed(), card('bq_plain', 'n')], [ruby('r1'), ruby('r2')]);
    s = play(s, 'r1', 'b');
    expect(at(s, 'b').minionQuestProgress).toBe(1);
    s = play(s, 'r2', 'n');
    expect(at(s, 'b').minionQuestProgress).toBe(1);
  });
  it('Shop: the 12th Ruby evolves it into Bastion, keeping its body, and the next Ruby gives it Ward', () => {
    let s = run([armed(11)], [ruby('r1'), ruby('r2')]);
    const before = stats(s, 'b');
    s = play(s, 'r1', 'b');
    expect(at(s, 'b').cardId).toBe('k_gembastion');
    expect(at(s, 'b').keywords).toContain('T');
    expect(stats(s, 'b')[0]).toBeGreaterThan(before[0]);
    s = play(s, 'r2', 'b');
    expect(at(s, 'b').keywords).toContain('DS');
  });
  it('combat: Rubies a card casts on it count, and the Quest can finish mid-fight', () => {
    const s = faceOmen(run([armed(10), card('k_blazer', 'c', { attack: 1, health: 5000 })]), 0, 60);
    const evs = s.lastCombat!.events as CombatEvent[];
    const uid = s.lastCombat!.initial.player.find((m) => m.cardId === 'k_littlebatty')!.uid;
    expect(of(evs, 'minionQuestProgress').filter((e) => e.target === uid).length).toBeGreaterThan(0);
    expect(of(evs, 'minionQuestComplete').filter((e) => e.target === uid)).toHaveLength(1);
    const home = act(s, { type: 'resolveCombat' });
    expect(at(home, 'b').cardId).toBe('k_gembastion');
  });
});

describe('Stopwatch: End of Turn (owner 2026-12-15; Start of Turn before), a random minion of your most common type', () => {
  it('the minion is of the type you have most of, at or below your Shop tier; Gilded gets 2', () => {
    for (const golden of [false, true]) {
      const s = run([card('n2_stopwatch_done', 'w', { golden }), card('bq_pup', 'p1'), card('bq_pup', 'p2'), card('bq_imp', 'd')], [], { tier: 4 });
      applyEndOfTurn(s);
      const got = s.hand.map((c) => CARD_INDEX[c.cardId]!);
      expect(got).toHaveLength(golden ? 2 : 1);
      for (const c of got) expect([c.tribe === 'beast' || c.tribe2 === 'beast' || !!c.universalTribe, c.tier <= 4], c.id).toEqual([true, true]);
    }
  });
  it('Pocket Watch keeps its Quest and still evolves into it', () => {
    expect(def('n2_stopwatch').quest).toEqual({ goal: { kind: 'sell', count: 4 }, reward: { kind: 'evolve', into: 'n2_stopwatch_done' } }); // owner balance 2026-12-15 (was 6)
    expect(def('n2_stopwatch_done').text).toBe('**End of Turn:** get a random minion of your most common type.');
    expect(def('n2_stopwatch_done').effects).toEqual([{ on: 'endOfTurn', do: 'battlecryGainRandomMinion', params: { tribe: 'mostCommon', count: 1 } }]);
  });
});

describe('the Cascades roster moves', () => {
  it('Leech, Foamguard and Picnic are not in Cascades and stay where they were; Beer Gut Bud joined', () => {
    const c = poolFor('set5').all.map((x) => x.id);
    for (const id of ['dm_leech', 'dw3_foamguard', 'sp_picnic']) expect(c, id).not.toContain(id);
    expect(c).toContain('dw3_beergutbud');
    const outskirts = poolFor('set2').all.map((x) => x.id);
    expect(outskirts).toContain('dm_leech');
    expect(outskirts).toContain('sp_picnic');
    expect(poolFor('set3').all.map((x) => x.id)).toContain('dw3_foamguard');
  });
});
