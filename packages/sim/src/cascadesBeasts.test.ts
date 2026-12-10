/**
 * CASCADES, BEASTS (owner design 2026-11-29): ten Cascades Beasts, the two cards they hand out (Griff, Kong),
 * four Equipment (Treat Bag, Leash, Culling Knife, Call of the Wild) and the Epic rune Griff's Nest.
 *
 * Every block drives the real engine: the reducer's `play` / `activateEquipment` / `faceOmen`, the Shop Rally
 * dispatcher, and `simulate()` with both sides. The live-text half is packages/ui/src/cascadesBeastsText.test.ts.
 */
import { describe, expect, it } from 'vitest';
import { combatSide, makeRng, simulate, type BoardMinion, type CombatEvent, type CombatSideState, type QuestCombatMods } from '@game/core';
import { CARD_INDEX, CardDefSchema, EPIC_RUNES, EQUIPMENT_INDEX, RUNES, RUNE_INDEX, SETS, poolFor } from '@game/content';
import { CONFIG, createRun, equipmentState, reduce, snapshotBoard, type Action, type BoardCard, type BoardSnapshot, type RunState } from './index';
import { fireShopRally } from './recruit';
import { sideFromSnapshot } from './boardSide';
import { tribeUnionPlaysOf } from './runTally';

const NEW_IDS = ['b2_cluck', 'b2_warcolt', 'b2_fetch', 'b2_packmother', 'b2_hibernator', 'b2_houndmaster', 'b2_packelder', 'b2_beastmaster', 'b2_silverback', 'b2_bloodmoon'];

const card = (id: string, uid: string, over: Partial<BoardCard> = {}): BoardCard => {
  const c = CARD_INDEX[id]!;
  return { uid, cardId: id, tribe: c.tribe, attack: c.attack, health: c.health, keywords: [...c.keywords], golden: false, ...over } as BoardCard;
};
const fresh = (seed = 11): RunState => createRun(seed, 'warden', 'ascent', CONFIG.defaultLine, 'set5');
const run = (board: BoardCard[], hand: BoardCard[] = [], over: Partial<RunState> = {}): RunState => ({
  ...fresh(), tribes: [...SETS.set5.tribes], phase: 'recruit', tier: 6, embers: 60, discover: undefined, discoverQueue: undefined,
  pool: Object.fromEntries(poolFor('set5').buyable.map((c) => [c.id, 5])), board, hand, ...over,
} as RunState);
const act = (s: RunState, a: Action): RunState => reduce(s, a);
const play = (s: RunState, uid: string, toIndex = s.board.length): RunState => act(s, { type: 'play', uid, toIndex });
const at = (s: RunState, uid: string): BoardCard => [...s.board, ...s.hand].find((c) => c.uid === uid)!;
const stats = (s: RunState, uid: string): [number, number] => [at(s, uid).attack, at(s, uid).health];
const use = (s: RunState, targetUid?: string, targetUid2?: string): RunState =>
  act(s, { type: 'activateEquipment', ...(targetUid ? { targetUid } : {}), ...(targetUid2 ? { targetUid2 } : {}) });
const foeBoard = (s: RunState, attack: number, health: number): BoardSnapshot => ({
  v: 1, wave: s.wave, heroId: 'indy', resolve: 30, tier: 1, triples: 0, tribes: [], threat: 'glass', power: 1,
  minions: [{ cardId: 'nanobot', attack, health, keywords: ['T'] }], seed: 1, origin: 'self',
} as BoardSnapshot);
const faceOmen = (s: RunState, attack = 0, health = 400): RunState => reduce({ ...s, servedBoards: { [s.wave]: foeBoard(s, attack, health) } }, { type: 'faceOmen' });
const nextShop = (s: RunState): RunState => reduce(s, { type: 'resolveCombat' });

const bm = (cardId: string, uid: string, attack: number, health: number, extra: Partial<BoardMinion> = {}): BoardMinion =>
  ({ cardId, attack, health, sourceUid: uid, keywords: [...(CARD_INDEX[cardId]?.keywords ?? [])], ...extra } as BoardMinion);
const fight = (ours: BoardMinion[], theirs: BoardMinion[], mine: Partial<CombatSideState> = {}, side: 'player' | 'enemy' = 'player', seed = 5) => {
  const a = combatSide({ tier: 6, tribes: ['beast'], ...mine });
  const b = combatSide({ tier: 1 });
  return side === 'player' ? simulate(ours, theirs, makeRng(seed), CARD_INDEX, a, b) : simulate(theirs, ours, makeRng(seed), CARD_INDEX, b, a);
};
type Ev<T extends CombatEvent['type']> = Extract<CombatEvent, { type: T }>;
const of = <T extends CombatEvent['type']>(events: readonly CombatEvent[], type: T): Ev<T>[] => events.filter((e): e is Ev<T> => e.type === type);
/** The combat uid of the body that entered the fight as `sourceUid` on `side`. */
const uidOf = (r: ReturnType<typeof fight>, cardId: string, side: 'player' | 'enemy' = 'player'): string =>
  (side === 'player' ? r.initial.player : r.initial.enemy).find((m) => m.cardId === cardId)!.uid;
const buffsOn = (events: readonly CombatEvent[], uid: string): [number, number][] => of(events, 'buff').filter((e) => e.target === uid).map((e) => [e.attack, e.health]);

describe('the Cascades Beasts as content', () => {
  it('ten buyable Cascades Beasts with the planned tier and stats', () => {
    const rows: [string, string, number, number, number][] = [
      ['b2_cluck', 'Cluck', 1, 1, 2], ['b2_warcolt', 'War Colt', 3, 3, 4], ['b2_fetch', 'Fetch', 3, 3, 3],
      ['b2_packmother', 'Pack Mother', 3, 3, 4], ['b2_hibernator', 'Hibernator', 4, 3, 3], ['b2_houndmaster', 'Houndmaster', 4, 4, 4],
      ['b2_packelder', 'Pack Elder', 5, 5, 6], ['b2_beastmaster', 'Beastmaster', 6, 6, 7], ['b2_silverback', 'Silverback', 6, 7, 9],
      ['b2_bloodmoon', 'Bloodmoon Alpha', 7, 10, 8],
    ];
    const buyable = poolFor('set5').buyable.map((c) => c.id);
    for (const [id, name, tier, attack, health] of rows) {
      const c = CARD_INDEX[id]!;
      expect([c.name, c.tribe, c.tier, c.attack, c.health, !!c.token], id).toEqual([name, 'beast', tier, attack, health, false]);
      expect(buyable, id).toContain(id);
      expect(() => CardDefSchema.parse(c), id).not.toThrow();
      expect(c.goldenText, id).toBeTruthy();
    }
    expect(rows.map((r) => r[0])).toEqual(NEW_IDS);
  });

  it('Griff and Kong are tokens: they resolve by id and are never sold', () => {
    const buyable = poolFor('set5').buyable.map((c) => c.id);
    for (const id of ['b2_griff', 'b2_kong']) {
      expect(CARD_INDEX[id]!.token, id).toBe(true);
      expect(buyable, id).not.toContain(id);
      expect(() => CardDefSchema.parse(CARD_INDEX[id]), id).not.toThrow();
    }
    expect(CARD_INDEX['b2_griff']).toMatchObject({ name: 'Griff', tribe: 'beast', attack: 3, health: 3 });
    expect(CARD_INDEX['b2_kong']!.keywords).toEqual(['W', 'C', 'RL']);
  });

  it('the four Equipment: cost, aim and a Gilded form', () => {
    expect(EQUIPMENT_INDEX['treat_bag']).toMatchObject({ name: 'Treat Bag', baseCost: 1, targetMode: 'friendly', targetTribe: 'beast' });
    expect(EQUIPMENT_INDEX['leash']).toMatchObject({ name: 'Leash', baseCost: 2, targetMode: 'friendly', targetTribe: 'beast', needsHandRoom: true });
    expect(EQUIPMENT_INDEX['culling_knife']).toMatchObject({ name: 'Culling Knife', baseCost: 3, targetMode: 'friendly', targetNotTribe: 'beast' }); // owner 2026-12-10: a non-Beast
    expect(EQUIPMENT_INDEX['culling_knife']!.targetTribe).toBeUndefined();
    expect(EQUIPMENT_INDEX['culling_knife']!.secondTarget, 'one aim only (owner 2026-11-30)').toBeUndefined();
    expect(EQUIPMENT_INDEX['culling_knife']!.randomSecond, 'the heir is Pack Elder, not a random minion (owner 2026-12-10)').toBeUndefined();
    expect(EQUIPMENT_INDEX['call_of_the_wild']).toMatchObject({ name: 'Call of the Wild', baseCost: 2, targetMode: 'none' }); // owner 2026-12-10 (was 3)
    for (const id of ['treat_bag', 'leash', 'culling_knife', 'call_of_the_wild']) {
      expect(EQUIPMENT_INDEX[id]!.goldenText, id).toBeTruthy();
      expect(EQUIPMENT_INDEX[id]!.gildedParams, id).toBeTruthy();
    }
  });

  it("no player-facing text uses an em dash, a double hyphen, or the banned words", () => {
    const texts = [...NEW_IDS, 'b2_griff', 'b2_kong'].flatMap((id) => [CARD_INDEX[id]!.text, CARD_INDEX[id]!.goldenText ?? ''])
      .concat(['treat_bag', 'leash', 'culling_knife', 'call_of_the_wild'].flatMap((id) => [EQUIPMENT_INDEX[id]!.text, EQUIPMENT_INDEX[id]!.goldenText ?? '']))
      .concat([RUNE_INDEX['rune_griffs_nest']!.text]);
    for (const t of texts) expect(t).not.toMatch(/—|--|\bOath\b|\bclimb\b/i);
  });
});

describe('Cluck: when you summon a Beast, gain +1/+1 permanently', () => {
  it('Shop: a Beast played grows it, a non-Beast does not, and its own play does not', () => {
    let s = run([], [card('b2_cluck', 'c'), card('pup', 'b1'), card('nanobot', 'n1')]);
    s = play(s, 'c');
    expect(stats(s, 'c')).toEqual([1, 2]);
    s = play(s, 'n1');
    expect(stats(s, 'c'), 'a Mech is not a Beast').toEqual([1, 2]);
    s = play(s, 'b1');
    expect(stats(s, 'c')).toEqual([2, 3]);
  });

  it('Shop: Gilded gains +2/+2, and a Cluck in hand does not grow', () => {
    let s = run([card('b2_cluck', 'c', { golden: true, attack: 2, health: 4 })], [card('b2_cluck', 'h'), card('pup', 'b1')]);
    s = play(s, 'b1');
    expect(stats(s, 'c')).toEqual([4, 6]);
    expect(stats(s, 'h'), 'board only').toEqual([1, 2]);
  });

  it('combat: a Beast summoned mid-fight grows it, and the gain is carried back (permanent)', () => {
    // T-Rex dies first (Taunt), its Echo summons a T-Rex Baby: one Beast summon.
    const r = fight([bm('b2_trex', 't', 2, 1, { keywords: ['T'] }), bm('b2_cluck', 'c', 1, 500)], [bm('nanobot', 'w', 5, 5000)]);
    const cluck = uidOf(r, 'b2_cluck');
    expect(of(r.events, 'summon').filter((e) => e.side === 'player' && e.minion.cardId === 'b2_trexbaby')).toHaveLength(1);
    expect(buffsOn(r.events, cluck)).toContainEqual([1, 1]);
    const carried = (r.playerPermaBuffs ?? []).filter((p) => p.sourceUid === 'c');
    expect(carried.reduce((n, p) => n + p.attack, 0)).toBe(1);
    expect(carried.reduce((n, p) => n + p.health, 0)).toBe(1);
  });

  it('combat: a non-Beast summon does nothing, and the enemy side works the same way', () => {
    const none = fight([bm('nanobot', 'n', 1, 500), bm('b2_cluck', 'c', 1, 500)], [bm('nanobot', 'w', 5, 5000)]);
    expect(buffsOn(none.events, uidOf(none, 'b2_cluck'))).toEqual([]);
    const foe = fight([bm('b2_trex', 't', 2, 1, { keywords: ['T'] }), bm('b2_cluck', 'c', 1, 500)], [bm('nanobot', 'w', 5, 5000)], {}, 'enemy');
    expect(buffsOn(foe.events, uidOf(foe, 'b2_cluck', 'enemy'))).toContainEqual([1, 1]);
  });
});

describe('War Colt: Rally, the minion to the right gains +1/+2 per Beast played this game', () => {
  it('the run counts Beasts played from the start, owned or not, and its own play counts', () => {
    let s = run([], [card('pup', 'b1'), card('nanobot', 'n1'), card('stray', 'b2'), card('b2_warcolt', 'w')]);
    for (const uid of ['b1', 'n1', 'b2']) s = play(s, uid);
    expect(tribeUnionPlaysOf(s.tribeUnionPlays, ['beast'])).toBe(2);
    s = play(s, 'w');
    expect(tribeUnionPlaysOf(s.tribeUnionPlays, ['beast'])).toBe(3);
  });

  it('combat: the right neighbour gains +N/+2N each Rally, read from the side (frozen for the fight)', () => {
    const r = fight([bm('b2_warcolt', 'w', 3, 5000), bm('nanobot', 'r', 1, 5000)], [bm('nanobot', 'x', 0, 60, { keywords: ['T'] })], { tribeUnionPlays: { beast: 4 } });
    const right = uidOf(r, 'nanobot');
    const gains = buffsOn(r.events, right);
    expect(gains.length).toBeGreaterThan(0);
    for (const g of gains) expect(g).toEqual([4, 8]);
  });

  it('combat: Gilded doubles, no Beast played pays nothing, and nothing to the right pays nothing', () => {
    const g = fight([bm('b2_warcolt', 'w', 3, 5000, { golden: true }), bm('nanobot', 'r', 1, 5000)], [bm('nanobot', 'x', 0, 60, { keywords: ['T'] })], { tribeUnionPlays: { beast: 4 } });
    expect(buffsOn(g.events, uidOf(g, 'nanobot'))[0]).toEqual([8, 16]);
    const zero = fight([bm('b2_warcolt', 'w', 3, 5000), bm('nanobot', 'r', 1, 5000)], [bm('nanobot', 'x', 0, 60, { keywords: ['T'] })]);
    expect(of(zero.events, 'buff')).toEqual([]);
    const alone = fight([bm('nanobot', 'l', 1, 5000), bm('b2_warcolt', 'w', 3, 5000)], [bm('nanobot', 'x', 0, 60, { keywords: ['T'] })], { tribeUnionPlays: { beast: 4 } });
    expect(of(alone.events, 'buff')).toEqual([]);
  });

  it('combat: an enemy War Colt pays ITS run tally, carried by its snapshot', () => {
    const r = fight([bm('b2_warcolt', 'w', 3, 5000), bm('nanobot', 'r', 1, 5000)], [bm('whelpling', 'x', 0, 60, { keywords: ['T'] })], { tribeUnionPlays: { beast: 2 } }, 'enemy');
    expect(buffsOn(r.events, uidOf(r, 'nanobot', 'enemy'))[0]).toEqual([2, 4]);
    const s = run([card('b2_warcolt', 'w')], [], { tribeUnionPlays: { beast: 7 } });
    const snap = snapshotBoard(s);
    expect(snap.tribeUnionPlays).toEqual({ beast: 7 });
    expect(sideFromSnapshot(snap, 6, []).tribeUnionPlays).toEqual({ beast: 7 });
  });

  it('Shop: a Shop Rally pays the same number, permanently', () => {
    const s = run([card('b2_warcolt', 'w'), card('nanobot', 'r')], [], { tribeUnionPlays: { beast: 3 } });
    fireShopRally(s, at(s, 'w'));
    expect(stats(s, 'r')).toEqual([CARD_INDEX['nanobot']!.attack + 3, CARD_INDEX['nanobot']!.health + 6]);
  });

  it('through the reducer: the fight reads the run tally', () => {
    const s = faceOmen(run([card('b2_warcolt', 'w', { health: 5000 }), card('nanobot', 'r', { health: 5000 })], [], { tribeUnionPlays: { beast: 5 } }), 0, 60);
    const ev = s.lastCombat!.events;
    const right = s.lastCombat!.initial.player.find((m) => m.cardId === 'nanobot')!.uid;
    expect(buffsOn(ev, right)[0]).toEqual([5, 10]);
  });
});

describe('Fetch: Equip Treat Bag (1)', () => {
  const staged = (golden = false): RunState => {
    const s = play(run([card('pup', 'b'), card('nanobot', 'n')], [card('b2_fetch', 'f', golden ? { golden: true } : {})]), 'f');
    expect(equipmentState(s).available.map((g) => g.equipmentId)).toEqual(['treat_bag']);
    return s;
  };

  it('gives a friendly Beast +4/+3, repeated for every Beast played this turn (Fetch was one)', () => {
    const s = staged();
    const after = use(s, 'b');
    expect(stats(after, 'b')).toEqual([1 + 8, 1 + 6]); // one grant, plus one repeat for Fetch
    expect(after.embers).toBe(s.embers - 1);
    expect((at(after, 'b').buffs ?? []).filter((x) => x.source === 'Fetch').reduce((n, x) => n + x.attack, 0)).toBe(8);
  });

  it('with no Beast played this turn it is a single +4/+3; each Beast played adds one', () => {
    const none = { ...staged(), playedThisTurn: [] };
    expect(stats(use(none, 'b'), 'b')).toEqual([5, 4]);
    const three = { ...staged(), playedThisTurn: ['pup', 'stray', 'nanobot', 'b2_fetch'] };
    expect(stats(use(three, 'b'), 'b')).toEqual([1 + 16, 1 + 12]);
  });

  it('a non-Beast aim, or its own body, is refused: no Gold, no charge', () => {
    const s = staged();
    expect(use(s, 'n')).toBe(s);
    expect(use(s, 'f')).toBe(s);
    expect(use(s)).toBe(s);
  });

  it('Gilded Fetch: +8/+6 per grant', () => {
    const s = { ...staged(true), playedThisTurn: [] };
    expect(stats(use(s, 'b'), 'b')).toEqual([9, 7]);
  });
});

describe('Houndmaster: Equip Leash (2)', () => {
  const staged = (over: Partial<RunState> = {}): RunState =>
    ({ ...play(run([card('pup', 'b', { attack: 5, health: 6, keywords: ['T'] }), card('nanobot', 'n')], [card('b2_houndmaster', 'h')]), 'h'), ...over });

  it('returns a friendly Beast to your hand, whole, with +3/+3', () => {
    const s = staged();
    const after = use(s, 'b');
    expect(after.board.map((c) => c.uid)).toEqual(['n', 'h']);
    expect(after.hand.map((c) => c.uid)).toEqual(['b']);
    expect(stats(after, 'b')).toEqual([8, 9]);
    expect(at(after, 'b').keywords).toEqual(['T']);
    expect(after.embers).toBe(s.embers - 2);
  });

  it('refused on a non-Beast and with a full hand', () => {
    const s = staged();
    expect(use(s, 'n')).toBe(s);
    const full = staged({ hand: Array.from({ length: CONFIG.handMax }, (_, i) => card('stray', `x${i}`)) });
    expect(use(full, 'b')).toBe(full);
  });

  it('the returned Beast can be played again, and that counts as a Beast played', () => {
    const after = play(use(staged(), 'b'), 'b');
    expect(after.board.some((c) => c.uid === 'b')).toBe(true);
    expect(after.playedThisTurn).toContain('pup');
  });
});

describe('Pack Elder: Equip Culling Knife (3): destroy a non-Beast, Pack Elder takes its stats (owner 2026-12-10)', () => {
  const staged = (): RunState => play(run([card('b2_trex', 't', { attack: 9, health: 7 }), card('nanobot', 'n', { attack: 6, health: 4 })], [card('b2_packelder', 'e')]), 'e');
  const elder = CARD_INDEX['b2_packelder']!;

  it('the non-Beast is the only pick; Pack Elder takes its stats, then it dies a real death (its Echo fires)', () => {
    const s = staged();
    const mid = use(s, 'n');
    expect(stats(mid, 'e'), 'the granting Pack Elder is the heir').toEqual([elder.attack + 6, elder.health + 4]);
    expect(stats(mid, 't'), 'the Beast beside it gets nothing').toEqual([9, 7]);
    expect(mid.embers).toBe(s.embers - 3);
    expect(mid.pendingDeath).toEqual({ uid: 'n', kind: 'destroy' });
    const done = act(mid, { type: 'resolveShopDeath' });
    expect(done.board.some((c) => c.uid === 'n')).toBe(false);
    expect(stats(done, 'e')).toEqual([elder.attack + 6, elder.health + 4]);
  });

  it('refused with no aim, on a Beast, on an All-types minion (it is a Beast) and on its own body', () => {
    const s = staged();
    expect(use(s)).toBe(s);
    expect(use(s, 't'), 'a Beast is never the aim').toBe(s);
    expect(use(s, 'e'), 'Pack Elder is a Beast, and the granter').toBe(s);
    const all = play(run([card('n2_paragon', 'p')], [card('b2_packelder', 'e')]), 'e');
    expect(CARD_INDEX['n2_paragon']!.universalTribe).toBe(true);
    expect(use(all, 'p'), 'All types counts as a Beast').toBe(all);
  });

  it('Pack Elder alone with one non-Beast is enough: no third minion is needed', () => {
    const s = play(run([card('nanobot', 'n', { attack: 6, health: 4 })], [card('b2_packelder', 'e')]), 'e');
    expect(stats(use(s, 'n'), 'e')).toEqual([elder.attack + 6, elder.health + 4]);
  });

  it('Gilded Pack Elder takes double the stats', () => {
    const s = play(run([card('nanobot', 'n', { attack: 6, health: 4 })], [card('b2_packelder', 'e', { golden: true })]), 'e');
    const before = stats(s, 'e');
    expect(stats(use(s, 'n'), 'e')).toEqual([before[0]! + 12, before[1]! + 8]);
  });
});

describe('Beastmaster: Equip Call of the Wild (2) (owner 2026-12-10: any Beast, was exactly Tier 6 for 3)', () => {
  it('opens a Discover of Beasts at or below your Shop tier', () => {
    const s = play(run([], [card('b2_beastmaster', 'm')]), 'm');
    const after = use(s);
    expect(after.embers).toBe(s.embers - 2);
    const options = after.discover!;
    expect(options.length).toBeGreaterThan(0);
    for (const id of options) {
      expect(CARD_INDEX[id]!.tier, id).toBeLessThanOrEqual(s.tier);
      expect(CARD_INDEX[id]!.tribe === 'beast' || CARD_INDEX[id]!.tribe2 === 'beast' || CARD_INDEX[id]!.universalTribe, id).toBeTruthy();
    }
  });

  it('a low Shop tier never sees a Tier 6 Beast', () => {
    const base = play(run([], [card('b2_beastmaster', 'm')]), 'm');
    for (let seed = 1; seed <= 12; seed++) {
      const after = use({ ...base, tier: 2, rngCursor: seed * 7919 });
      for (const id of after.discover ?? []) expect(CARD_INDEX[id]!.tier, id).toBeLessThanOrEqual(2);
    }
  });

  it('a Gilded Beastmaster Discovers twice', () => {
    const s = use(play(run([], [card('b2_beastmaster', 'm', { golden: true })]), 'm'));
    expect((s.discover ? 1 : 0) + (s.discoverQueue?.length ?? 0)).toBe(2);
  });
});

describe('Pack Mother: Quest, summon 15 Beasts in combat', () => {
  const armed = (progress: number, golden = false): BoardCard =>
    card('b2_packmother', 'q', { health: 5000, minionQuestOwner: 'q', minionQuestProgress: progress, ...(golden ? { golden: true } : {}) });

  it('a Beast summoned in the fight counts, a completed Quest Discovers a Beast from Tier 5 or 6 at the next Shop, whatever the Shop tier', () => {
    const tiers = new Set<number>();
    for (let seed = 1; seed <= 10; seed++) {
      let s = faceOmen(run([card('b2_trex', 't', { health: 1, keywords: ['T'] }), armed(14)], [], { tier: 2, rngCursor: seed * 104729 }), 5, 5000);
      s = nextShop(s);
      expect(s.phase).toBe('recruit');
      expect(at(s, 'q').minionQuestDone).toBe(true);
      expect(s.tier, 'the range is not the Shop tier').toBeLessThan(5);
      for (const id of s.discover!) {
        expect([5, 6], id).toContain(CARD_INDEX[id]!.tier);
        expect(CARD_INDEX[id]!.tribe === 'beast' || CARD_INDEX[id]!.tribe2 === 'beast' || CARD_INDEX[id]!.universalTribe, id).toBeTruthy();
        tiers.add(CARD_INDEX[id]!.tier);
      }
    }
    expect([...tiers].sort(), 'both tiers are offered across seeds').toEqual([5, 6]);
  });

  it('short of the count it keeps counting; Gilded pays two Discovers', () => {
    const short = nextShop(faceOmen(run([card('b2_trex', 't', { health: 1, keywords: ['T'] }), armed(3)]), 5, 5000));
    expect(at(short, 'q').minionQuestProgress).toBe(4);
    expect(short.discover).toBeUndefined();
    const gilded = nextShop(faceOmen(run([card('b2_trex', 't', { health: 1, keywords: ['T'] }), armed(14, true)]), 5, 5000));
    expect((gilded.discover ? 1 : 0) + (gilded.discoverQueue?.length ?? 0)).toBe(2);
  });
});

describe('Hibernator: Quest, play 6 Beasts, get Griff', () => {
  const armed = (progress: number, golden = false): BoardCard =>
    card('b2_hibernator', 'q', { minionQuestOwner: 'q', minionQuestProgress: progress, ...(golden ? { golden: true } : {}) });

  it('the sixth Beast played puts a Griff in your hand, once', () => {
    let s = play(run([armed(5)], [card('pup', 'b1'), card('stray', 'b2')]), 'b1');
    expect(s.hand.filter((c) => c.cardId === 'b2_griff')).toHaveLength(1);
    expect(s.hand.find((c) => c.cardId === 'b2_griff')!.golden).toBe(false);
    expect(at(s, 'q').cardId, 'a new card, not a transformation').toBe('b2_hibernator');
    s = play(s, 'b2');
    expect(s.hand.filter((c) => c.cardId === 'b2_griff')).toHaveLength(1);
  });

  it('a non-Beast does not count, and a Gilded Hibernator gives one Gilded Griff', () => {
    const none = play(run([armed(5)], [card('nanobot', 'n1')]), 'n1');
    expect(none.hand.some((c) => c.cardId === 'b2_griff')).toBe(false);
    const g = play(run([armed(5, true)], [card('pup', 'b1')]), 'b1');
    const griffs = g.hand.filter((c) => c.cardId === 'b2_griff');
    expect(griffs).toHaveLength(1);
    expect(griffs[0]!.golden).toBe(true);
  });
});

describe('Griff: summons itself from your hand when a friendly Beast dies', () => {
  const hand = (over: Partial<NonNullable<CombatSideState['handMinions']>[number]> = {}): CombatSideState['handMinions'] =>
    [{ uid: 'g', cardId: 'b2_griff', attack: 3, health: 3, keywords: [], golden: false, ...over }];
  const griffSummons = (events: readonly CombatEvent[], side: 'player' | 'enemy' = 'player') =>
    of(events, 'summon').filter((e) => e.side === side && e.minion.cardId === 'b2_griff');
  /** Two 1/1 Beasts die one after the other into a wall that hits back. */
  const beasts = (): BoardMinion[] => [bm('pup', 'p1', 1, 1, { keywords: ['T'] }), bm('pup', 'p2', 1, 1, { keywords: ['T'] }), bm('nanobot', 'k', 1, 5000)];
  const wall = (): BoardMinion[] => [bm('nanobot', 'w', 5, 5000)];

  it('a friendly Beast dying summons a copy of the hand Griff, once per combat, and the card stays in hand', () => {
    const r = fight(beasts(), wall(), { handMinions: hand({ attack: 7, health: 9 }) });
    const summons = griffSummons(r.events);
    expect(summons).toHaveLength(1);
    expect(summons[0]!.fromHandUid).toBe('g');
    expect([summons[0]!.minion.attack, summons[0]!.minion.health], 'the hand card with its hand buffs').toEqual([7, 9]);
    expect(r.playerHandSummoned ?? [], 'a copy: the card is not consumed').toEqual([]);
  });

  it('a non-Beast death does not summon it, and a locked Griff never leaves the hand', () => {
    const r = fight([bm('nanobot', 'n1', 1, 1, { keywords: ['T'] }), bm('nanobot', 'k', 1, 5000)], wall(), { handMinions: hand() });
    expect(griffSummons(r.events)).toHaveLength(0);
    const locked = fight(beasts(), wall(), { handMinions: hand({ locked: true }) });
    expect(griffSummons(locked.events)).toHaveLength(0);
  });

  it("Griff's Nest: twice per combat", () => {
    const r = fight(beasts(), wall(), { handMinions: hand(), questMods: { runeGriffsNest: true } as QuestCombatMods });
    expect(griffSummons(r.events)).toHaveLength(2);
    expect(of(r.events, 'questTrigger').filter((e) => e.flag === 'runeGriffsNest')).toHaveLength(1);
  });

  it('a Gilded Griff in hand summons a Gilded copy', () => {
    const r = fight(beasts(), wall(), { handMinions: hand({ golden: true, attack: 6, health: 6 }) });
    expect(griffSummons(r.events)[0]!.minion.golden).toBe(true);
  });

  it('the summon is a Beast summon: Cluck and a Pack Mother Quest both see it', () => {
    const r = fight([bm('pup', 'p1', 1, 1, { keywords: ['T'] }), bm('b2_cluck', 'c', 1, 5000), bm('b2_packmother', 'q', 1, 5000, { minionQuestProgress: 0 })], wall(), { handMinions: hand() });
    expect(griffSummons(r.events)).toHaveLength(1);
    expect(buffsOn(r.events, uidOf(r, 'b2_cluck'))).toContainEqual([1, 1]);
    expect(r.playerMinionQuests).toContainEqual({ sourceUid: 'q', progress: 1 });
  });

  it('a full board spends nothing: the Griff waits for the next Beast death', () => {
    // Seven bodies. The Rise pup dies and comes straight back (the board is full again), then dies for good.
    const board = [bm('pup', 'p1', 1, 1, { keywords: ['T', 'R'] }), ...Array.from({ length: 6 }, (_, i) => bm('nanobot', `k${i}`, 1, 5000))];
    const r = fight(board, wall(), { handMinions: hand() });
    expect(griffSummons(r.events)).toHaveLength(1);
  });

  it('a Griff on the board does nothing, and the enemy side works the same way', () => {
    const onBoard = fight([bm('pup', 'p1', 1, 1, { keywords: ['T'] }), bm('b2_griff', 'gb', 3, 5000)], wall());
    expect(griffSummons(onBoard.events)).toHaveLength(0);
    const foe = fight(beasts(), wall(), { handMinions: hand() }, 'enemy');
    expect(griffSummons(foe.events, 'enemy')).toHaveLength(1);
    expect(griffSummons(foe.events, 'player')).toHaveLength(0);
  });

  it('through the reducer: the Griff in hand fights, and is still in hand afterwards', () => {
    let s = faceOmen(run([card('pup', 'p1', { keywords: ['T'] }), card('nanobot', 'k', { health: 5000 })], [card('b2_griff', 'g')]), 5, 5000);
    expect(griffSummons(s.lastCombat!.events)).toHaveLength(1);
    s = nextShop(s);
    expect(s.hand.filter((c) => c.cardId === 'b2_griff')).toHaveLength(1);
    expect(s.board.some((c) => c.cardId === 'b2_griff'), 'the copy was combat-only').toBe(false);
  });
});

describe("Griff's Nest (Epic Beast rune)", () => {
  it('Epic pool, The Outskirts and Cascades (owner 2026-12-10), Beast-gated, and the text', () => {
    const r = EPIC_RUNES.find((x) => x.id === 'rune_griffs_nest')!;
    expect([r.name, r.epic, r.tribes, r.sets, r.text]).toEqual(["Griff's Nest", true, ['beast'], ['set2', 'set5'], 'Get a **Griff**. **Griff** can be summoned **twice** per combat.']);
    expect(RUNES.some((x) => x.id === 'rune_griffs_nest')).toBe(false);
  });

  it('the buy hands over a Griff and sets the flag, which rides the combat side and a snapshot', () => {
    const base = run([card('pup', 'p1')]);
    const s = act({ ...base, runeforgeOffer: ['rune_griffs_nest'], runeforgeEpic: true }, { type: 'buyRune', index: 0 });
    expect([...s.hand, ...s.board].filter((c) => c.cardId === 'b2_griff')).toHaveLength(1);
    expect(s.questFlags?.runeGriffsNest).toBe(true);
    const snap = snapshotBoard(s);
    expect(snap.questMods?.runeGriffsNest).toBe(true);
    expect(sideFromSnapshot(snap, 6, []).questMods?.runeGriffsNest).toBe(true);
  });
});

describe('Silverback: Quest, trigger 10 Rallies, evolve into Kong', () => {
  it('the tenth Rally (a Shop Rally counts) evolves it, keeping its stats and adding Flurry, Cleave and the Rally', () => {
    const s = run([card('b2_warcolt', 'w'), card('b2_silverback', 'q', { attack: 20, health: 30, minionQuestOwner: 'q', minionQuestProgress: 9 })]);
    fireShopRally(s, at(s, 'w'));
    const after = act({ ...s, board: [...s.board, card('nanobot', 'poke')] }, { type: 'sell', uid: 'poke' });
    const kong = at(after, 'q');
    expect(kong.cardId).toBe('b2_kong');
    expect([kong.attack, kong.health]).toEqual([20, 30]);
    expect(kong.keywords).toEqual(expect.arrayContaining(['W', 'C', 'RL']));
  });

  it('combat: it evolves mid-fight on the tenth Rally', () => {
    const r = fight([bm('b2_warcolt', 'w', 3, 5000), bm('b2_silverback', 'q', 7, 5000, { minionQuestProgress: 9 })], [bm('nanobot', 'x', 0, 80, { keywords: ['T'] })]);
    expect(of(r.events, 'ascend').some((e) => e.into === 'b2_kong')).toBe(true);
  });

  it("Kong's Rally: your right-most Beast gains +8/+8 (Kong itself when it is the one)", () => {
    const r = fight([bm('b2_kong', 'k', 7, 5000), bm('pup', 'p', 1, 5000), bm('nanobot', 'n', 1, 5000)], [bm('nanobot', 'x', 0, 400, { keywords: ['T'] })]);
    expect(buffsOn(r.events, uidOf(r, 'pup'))[0]).toEqual([8, 8]);
    expect(buffsOn(r.events, uidOf(r, 'nanobot'))).toEqual([]);
    const solo = fight([bm('nanobot', 'n', 1, 5000), bm('b2_kong', 'k', 7, 5000)], [bm('nanobot', 'x', 0, 400, { keywords: ['T'] })]);
    expect(buffsOn(solo.events, uidOf(solo, 'b2_kong'))[0]).toEqual([8, 8]);
    const g = fight([bm('b2_kong', 'k', 7, 5000, { golden: true }), bm('pup', 'p', 1, 5000)], [bm('nanobot', 'x', 0, 400, { keywords: ['T'] })]);
    expect(buffsOn(g.events, uidOf(g, 'pup'))[0]).toEqual([16, 16]);
  });
});

describe('Bloodmoon Alpha: after a friendly Beast attacks, give your Beasts +4/+6', () => {
  const foe = (): BoardMinion[] => [bm('nanobot', 'x', 0, 9000, { keywords: ['T'] })];

  it('every living friendly Beast gains +4/+6 after the swing; a non-Beast gains nothing', () => {
    const r = fight([bm('pup', 'p', 2, 5000), bm('b2_bloodmoon', 'a', 10, 5000), bm('nanobot', 'n', 1, 5000)], foe());
    const pup = uidOf(r, 'pup'), alpha = uidOf(r, 'b2_bloodmoon'), mech = uidOf(r, 'nanobot');
    expect(buffsOn(r.events, pup)[0]).toEqual([4, 6]);
    expect(buffsOn(r.events, alpha)[0]).toEqual([4, 6]);
    expect(buffsOn(r.events, mech)).toEqual([]);
  });

  it('AFTER: the swing that raised it lands at the pre-buff Attack', () => {
    const r = fight([bm('pup', 'p', 2, 5000), bm('b2_bloodmoon', 'a', 10, 5000)], foe());
    const firstAttack = r.events.findIndex((e) => e.type === 'attack' && e.attacker === uidOf(r, 'pup'));
    const firstBuff = r.events.findIndex((e) => e.type === 'buff' && e.target === uidOf(r, 'pup'));
    const firstHit = r.events.findIndex((e, i) => i > firstAttack && e.type === 'dmg');
    expect(firstAttack).toBeGreaterThanOrEqual(0);
    expect(firstHit).toBeGreaterThan(firstAttack);
    expect(firstBuff, 'the buff comes after the hit').toBeGreaterThan(firstHit);
    const hit = r.events[firstHit] as Extract<CombatEvent, { type: 'dmg' }>;
    expect(hit.amount).toBe(2);
  });

  it('a non-Beast attacker does not trigger it, Gilded doubles it, and a dead Alpha pays nothing', () => {
    const none = fight([bm('nanobot', 'n', 1, 5000), bm('b2_bloodmoon', 'a', 0, 5000)], foe());
    expect(of(none.events, 'buff')).toEqual([]);
    const g = fight([bm('pup', 'p', 2, 5000), bm('b2_bloodmoon', 'a', 0, 5000, { golden: true })], foe());
    expect(buffsOn(g.events, uidOf(g, 'pup'))[0]).toEqual([8, 12]);
  });

  it('the enemy side works the same way, and a Shop Rally pays it permanently', () => {
    const r = fight([bm('pup', 'p', 2, 5000), bm('b2_bloodmoon', 'a', 0, 5000)], [bm('whelpling', 'x', 0, 9000, { keywords: ['T'] })], {}, 'enemy');
    expect(buffsOn(r.events, uidOf(r, 'pup', 'enemy'))[0]).toEqual([4, 6]);
    const s = run([card('b2_warcolt', 'w'), card('b2_bloodmoon', 'a'), card('nanobot', 'n')]);
    fireShopRally(s, at(s, 'w'));
    expect(stats(s, 'w')).toEqual([3 + 4, 4 + 6]);
    expect(stats(s, 'a')).toEqual([10 + 4, 8 + 6]);
    expect(stats(s, 'n')).toEqual([CARD_INDEX['nanobot']!.attack, CARD_INDEX['nanobot']!.health]);
  });
});

describe('determinism', () => {
  it('the same seed gives the same fight', () => {
    const go = () => fight(
      [bm('pup', 'p1', 1, 1, { keywords: ['T'] }), bm('b2_cluck', 'c', 1, 50), bm('b2_warcolt', 'w', 3, 40), bm('b2_kong', 'k', 7, 60), bm('b2_bloodmoon', 'a', 10, 30)],
      [bm('nanobot', 'x', 6, 300), bm('nanobot', 'y', 4, 200)],
      { handMinions: [{ uid: 'g', cardId: 'b2_griff', attack: 3, health: 3, keywords: [], golden: false }], tribeUnionPlays: { beast: 3 }, questMods: { runeGriffsNest: true } as QuestCombatMods }, 'player', 9);
    expect(JSON.stringify(go().events)).toBe(JSON.stringify(go().events));
  });
});
