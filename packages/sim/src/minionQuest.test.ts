/**
 * QUEST, THE MINION KEYWORD: the run half (`minionQuest.ts`), through the real reducer wherever an action exists.
 *
 * One test per goal kind (at the chokepoint that counts it), one per reward kind (plain and Gilded), and the rulings:
 * progress is per board instance, a minion never counts its own play, a Quest pays exactly once, a reward that cannot
 * resolve mid-fight waits for the next Shop, an evolve happens at once, a triple keeps the furthest progress, and the
 * state survives save / restore and replays identically. The combat half is `core/src/combat/minionQuest.test.ts`.
 * The real Quest cards are another PR's: these are test-only fixture defs added to the global index.
 */
import { describe, expect, it } from 'vitest';
import type { CardDef, CombatEvent, MinionQuestDef, Tribe } from '@game/core';
import { CARD_INDEX, CardDefSchema } from '@game/content';
import { createRun, deserialize, opponentBoard, reduce, serialize, snapshotBoard, type BoardCard, type BoardSnapshot, type RunState } from './index';
import { addBuff, fireShopRally, mintRubies, noteFodderConsumed, restoreVaultkeeper, stampVaultkeeper } from './recruit';
import { minionQuestGildCarry, minionQuestArmed, settleMinionQuests, syncMinionQuests } from './minionQuest';

const SET = 'set2';
const fresh = (): RunState => createRun(11, 'warden', 'ascent', undefined, SET);
/** A tribe this seed's run really sells, so a tribe-scoped Discover has a pool. */
const RUN_TRIBE: Tribe = fresh().tribes.find((t) => t !== 'neutral')!;

const fixture = (id: string, quest: MinionQuestDef | undefined, over: Partial<CardDef> = {}): CardDef => ({
  id, name: id, tribe: 'neutral', tier: 1, attack: 3, health: 50, keywords: [], effects: [], text: '', token: true,
  ...(quest ? { quest } : {}), ...over,
} as CardDef);
const EVOLVE = { kind: 'evolve', into: 'sq_big' } as const;
const FIXTURES: CardDef[] = [
  fixture('sq_griff', undefined, { name: 'Griff', tribe: 'beast', attack: 4, health: 4 }),
  fixture('sq_big', undefined, { name: 'Quest Big', keywords: ['T'] }),
  fixture('sq_filler', undefined, { attack: 1, health: 1 }),
  fixture('sq_beast', undefined, { tribe: 'beast', attack: 1, health: 1 }),
  fixture('sq_rallier', undefined, { keywords: ['RL'], effects: [{ on: 'onAttack', do: 'rallyBuffSelfPerTribe', params: { tribe: 'beast', attack: 1, health: 0 } }] }),
  // One fixture per goal kind.
  fixture('sq_play', { goal: { kind: 'play', count: 2, tribe: 'beast' }, reward: { kind: 'card', cardId: 'sq_griff' } }, { tribe: 'beast' }),
  fixture('sq_own', { goal: { kind: 'play', count: 2, ownType: true }, reward: { kind: 'tripleReward' } }),
  fixture('sq_sell', { goal: { kind: 'sell', count: 2 }, reward: EVOLVE }),
  fixture('sq_consume', { goal: { kind: 'consume', count: 2 }, reward: { kind: 'discover', tier: 4, tribe: RUN_TRIBE } }),
  fixture('sq_gold', { goal: { kind: 'goldSpent', count: 3 }, reward: { kind: 'maxGold', amount: 2 } }),
  fixture('sq_rubies', { goal: { kind: 'rubies', count: 3 }, reward: { kind: 'discover', tier: 3 } }),
  fixture('sq_buffed', { goal: { kind: 'buffed', count: 2 }, reward: EVOLVE }, { tribe: 'beast' }),
  fixture('sq_buffer', undefined, { effects: [{ on: 'onPlay', do: 'battlecryBuffRandomTribeBoardAndHand', params: { tribe: 'beast', attack: 1, health: 1 } }] }),
  fixture('sq_shout', { goal: { kind: 'shout', count: 1 }, reward: EVOLVE }),
  fixture('sq_rally', { goal: { kind: 'rally', count: 1 }, reward: { kind: 'shopBuff', attack: 7, health: 5 } }),
  fixture('sq_turns', { goal: { kind: 'turns', count: 2 }, reward: { kind: 'discover', tier: 6 } }),
  fixture('sq_dmg', { goal: { kind: 'damageDealt', count: 6 }, reward: EVOLVE }),
  fixture('sq_dmg_disc', { goal: { kind: 'damageDealt', count: 6 }, reward: { kind: 'discover', tier: 2 } }),
  fixture('sq_triple', { goal: { kind: 'sell', count: 1 }, reward: { kind: 'tripleReward' } }),
];
for (const c of FIXTURES) CARD_INDEX[c.id] = c;

const card = (id: string, uid: string, over: Partial<BoardCard> = {}): BoardCard => {
  const c = CARD_INDEX[id]!;
  return { uid, cardId: id, tribe: c.tribe, attack: c.attack, health: c.health, keywords: [...c.keywords], golden: false, ...over } as BoardCard;
};
/** A Quest minion already standing on the board, counting, at `progress`. */
const armed = (id: string, uid: string, progress = 0, over: Partial<BoardCard> = {}): BoardCard =>
  card(id, uid, { minionQuestOwner: uid, minionQuestProgress: progress, ...over });
const run = (board: BoardCard[], hand: BoardCard[] = [], over: Partial<RunState> = {}): RunState =>
  ({ ...fresh(), phase: 'recruit', embers: 60, discover: undefined, discoverQueue: undefined, board, hand, ...over } as RunState);
const at = (s: RunState, uid: string): BoardCard => [...s.board, ...s.hand].find((c) => c.uid === uid)!;
const play = (s: RunState, uid: string): RunState => reduce(s, { type: 'play', uid, toIndex: s.board.length });
const sell = (s: RunState, uid: string): RunState => reduce(s, { type: 'sell', uid });
/** Any successful action reaches the boundary that pays: sell a filler. */
const poke = (s: RunState): RunState => sell({ ...s, board: [...s.board, card('sq_filler', 'poke')] }, 'poke');
const foe = (s: RunState, attack: number, health: number): BoardSnapshot => ({
  v: 1, wave: s.wave, heroId: 'indy', resolve: 30, tier: 1, triples: 0, tribes: [], threat: 'glass', power: 1,
  minions: [{ cardId: 'sandbag', attack, health, keywords: ['T'] }], seed: 1, origin: 'self',
} as BoardSnapshot);
const faceOmen = (s: RunState, attack = 0, health = 400): RunState => reduce({ ...s, servedBoards: { [s.wave]: foe(s, attack, health) } }, { type: 'faceOmen' });
const nextShop = (s: RunState): RunState => reduce(s, { type: 'resolveCombat' });
const discovers = (s: RunState): number => (s.discover ? 1 : 0) + (s.discoverQueue?.length ?? 0);

describe('minion Quest: the fixtures are valid card data', () => {
  it('every goal and reward kind passes the content schema', () => {
    for (const c of FIXTURES) expect(() => CardDefSchema.parse(c), c.id).not.toThrow();
    expect(() => CardDefSchema.parse({ ...FIXTURES[5]!, quest: { goal: { kind: 'play', count: 0 }, reward: EVOLVE } })).toThrow();
    expect(() => CardDefSchema.parse({ ...FIXTURES[5]!, quest: { goal: { kind: 'nope', count: 1 }, reward: EVOLVE } })).toThrow();
  });
});

describe('minion Quest: progress is per board instance', () => {
  it('arms at 0 when it enters the board, and its own play does not count', () => {
    const s = play(run([], [card('sq_play', 'q')]), 'q'); // a Beast whose Quest is "play 2 Beasts"
    expect(at(s, 'q')).toMatchObject({ minionQuestOwner: 'q', minionQuestProgress: 0 });
    expect(minionQuestArmed(at(s, 'q'))).toBe(true);
  });
  it('does not count in hand, and a copy (another uid) starts its own Quest at 0', () => {
    const inHand = play(run([], [card('sq_play', 'q'), card('sq_beast', 'b')]), 'b');
    expect(at(inHand, 'q').minionQuestProgress, 'not on the board, not counting').toBeUndefined();
    const copy = { ...armed('sq_play', 'q', 1), uid: 'copy' }; // what `{ ...card, uid }` copy sites produce
    const s = run([copy]);
    expect(minionQuestArmed(copy), 'a copy never counts on the original\'s progress').toBe(false);
    syncMinionQuests(s);
    expect(s.board[0]).toMatchObject({ minionQuestOwner: 'copy', minionQuestProgress: 0 });
  });
  it('persists across turns and fights', () => {
    let s = run([armed('sq_play', 'q', 1)]);
    s = nextShop(faceOmen(s));
    expect(at(s, 'q').minionQuestProgress).toBe(1);
  });
});

describe('minion Quest: each goal kind counts at its own chokepoint', () => {
  it('play: minions of the named type played from hand, then pays', () => {
    let s = run([armed('sq_play', 'q')], [card('sq_beast', 'b1'), card('sq_filler', 'n'), card('sq_beast', 'b2')]);
    s = play(s, 'b1');
    expect(at(s, 'q').minionQuestProgress).toBe(1);
    s = play(s, 'n');
    expect(at(s, 'q').minionQuestProgress, 'a non-Beast does not count').toBe(1);
    s = play(s, 'b2');
    expect(at(s, 'q')).toMatchObject({ minionQuestProgress: 2, minionQuestDone: true });
    expect(s.hand.map((c) => c.cardId)).toEqual(['sq_griff']);
  });
  it('play (ownType): rolls a type from the run on entering the board and counts only that type', () => {
    let s = play(run([], [card('sq_own', 'q')]), 'q');
    const rolled = at(s, 'q').minionQuestTribe!;
    expect(s.tribes).toContain(rolled);
    const other = s.tribes.find((t) => t !== rolled && t !== 'neutral')!;
    CARD_INDEX['sq_rolled'] = fixture('sq_rolled', undefined, { tribe: rolled });
    CARD_INDEX['sq_other'] = fixture('sq_other', undefined, { tribe: other });
    s = play({ ...s, hand: [card('sq_other', 'o'), card('sq_rolled', 'r')] }, 'o');
    expect(at(s, 'q').minionQuestProgress).toBe(0);
    s = play(s, 'r');
    expect(at(s, 'q').minionQuestProgress).toBe(1);
    // Same seed, same roll.
    expect(at(play(run([], [card('sq_own', 'q')]), 'q'), 'q').minionQuestTribe).toBe(rolled);
  });
  it('sell: each minion sold', () => {
    let s = run([armed('sq_sell', 'q'), card('sq_filler', 'a'), card('sq_filler', 'b')]);
    s = sell(s, 'a');
    expect(at(s, 'q').minionQuestProgress).toBe(1);
    s = sell(s, 'b');
    expect(at(s, 'q').cardId, 'two sales: it evolves at once').toBe('sq_big');
  });
  it('consume: each minion Consumed', () => {
    const s = run([armed('sq_consume', 'q')]);
    noteFodderConsumed(s, 1, 1);
    expect(at(s, 'q').minionQuestProgress).toBe(1);
  });
  it('goldSpent: Gold spent through the one spend chokepoint (a Refresh)', () => {
    const before = run([armed('sq_gold', 'q')]);
    const s = reduce(before, { type: 'roll' });
    const spent = (s.goldSpent ?? 0) - (before.goldSpent ?? 0);
    expect(spent).toBeGreaterThan(0);
    expect(at(s, 'q').minionQuestProgress).toBe(spent);
  });
  it('rubies: each Ruby that lands in hand', () => {
    const s = run([armed('sq_rubies', 'q')]);
    mintRubies(s, 2);
    expect(at(s, 'q').minionQuestProgress).toBe(2);
  });
  it('buffed: each stat gain landing on it while on the board (never a Gild, never a hand copy)', () => {
    const s = run([armed('sq_buffed', 'q')], [card('sq_buffed', 'h')]);
    const prev = stampVaultkeeper(s); // what the reducer does on entry: `addBuff` reads the live board through it
    addBuff(at(s, 'q'), 'Test', 1, 1);
    addBuff(at(s, 'q'), 'Gild', 3, 50);
    addBuff(at(s, 'q'), 'Test', 0, 0);
    addBuff(at(s, 'h'), 'Test', 1, 1);
    restoreVaultkeeper(prev);
    expect(at(s, 'q').minionQuestProgress).toBe(1);
    expect(at(s, 'h').minionQuestProgress).toBeUndefined();
  });
  it('buffed: through the real reducer, a Shout that buffs it counts (and a second one evolves it)', () => {
    let s = run([armed('sq_buffed', 'q')], [card('sq_buffer', 'x'), card('sq_buffer', 'y')]);
    s = play(s, 'x');
    expect(at(s, 'q')).toMatchObject({ cardId: 'sq_buffed', minionQuestProgress: 1 });
    s = play(s, 'y');
    expect(at(s, 'q').cardId).toBe('sq_big');
  });
  it('shout: each Shout fire in the Shop', () => {
    const s = play(run([armed('sq_shout', 'q')], [card('alley', 'p')]), 'p'); // Pennycat has a Shout
    expect(s.lastShoutFires).toBeGreaterThan(0);
    expect(at(s, 'q').cardId, 'one Shout: it evolves').toBe('sq_big');
  });
  it('rally: a Shop Rally is a Rally trigger', () => {
    const s = run([armed('sq_rally', 'q'), card('sq_rallier', 'r')]);
    fireShopRally(s, at(s, 'r'));
    expect(s.lastRallyFires).toBeGreaterThan(0);
    expect(at(s, 'q').minionQuestProgress).toBe(s.lastRallyFires);
  });
  it('turns: one per turn it survives on the board, and the reward is a Start of Turn beat', () => {
    let s = run([armed('sq_turns', 'q')]);
    s = nextShop(faceOmen(s, 0, 1)); // a foe that falls to the first hit: the minion survives
    expect(at(s, 'q')).toMatchObject({ minionQuestProgress: 1 });
    expect(discovers(s)).toBe(0);
    s = nextShop(faceOmen({ ...s, sotBeatFx: undefined }, 0, 1));
    expect(at(s, 'q')).toMatchObject({ minionQuestProgress: 2, minionQuestDone: true });
    expect(discovers(s)).toBe(1);
    expect((s.sotBeatFx ?? []).some((b) => b.source.kind === 'minion' && b.source.uid === 'q'), 'its own Start of Turn beat').toBe(true);
  });
});

describe('minion Quest: combat progress comes home', () => {
  it('damage dealt in the fight is written back, and an evolve carries onto the board card with its stats and buffs', () => {
    let s = run([armed('sq_dmg', 'q', 0, { attack: 5, health: 60, golden: true, buffs: [{ source: 'Growth', attack: 2, health: 10, count: 1 }] })]);
    s = faceOmen(s);
    const evs = s.lastCombat!.events as CombatEvent[];
    expect(evs.some((e) => e.type === 'minionQuestComplete'), 'it completed mid-fight').toBe(true);
    expect(evs.some((e) => e.type === 'ascend' && e.into === 'sq_big'), 'and evolved on the combat instance').toBe(true);
    s = reduce(s, { type: 'settleCombat' });
    const q = at(s, 'q');
    expect(q).toMatchObject({ cardId: 'sq_big', attack: 5, health: 60, golden: true });
    expect(q.buffs).toEqual([{ source: 'Growth', attack: 2, health: 10, count: 1 }]);
    expect(q.keywords, 'the new form brings its keywords').toContain('T');
  });
  it('an evolve the fight showed is not stamped for the Shop, however the fight is left (R-EVOLVE-ART-01)', () => {
    const start = run([armed('sq_dmg', 'q', 0, { attack: 5, health: 60 })]);
    const fought = faceOmen(start);
    expect((fought.lastCombat!.events as CombatEvent[]).some((e) => e.type === 'ascend')).toBe(true);
    // Left before the settle (Skip, or End Combat during the hero strike): the settle and the next Shop are one commit.
    const early = nextShop(fought);
    // Left after it.
    const late = nextShop(reduce(fought, { type: 'settleCombat' }));
    for (const s of [early, late]) {
      expect(s.phase).toBe('recruit');
      expect(at(s, 'q').cardId, 'the board already holds the new form').toBe('sq_big');
      expect(s.minionQuestFxSeq, 'so nothing tells the Shop to put the old card back').toBe(fought.minionQuestFxSeq);
    }
  });
  it('a reward that cannot resolve mid-fight is paid at the start of the next Shop, once, and the Quest resets there', () => {
    let s = faceOmen(run([armed('sq_dmg_disc', 'q')]));
    s = reduce(s, { type: 'settleCombat' });
    expect(at(s, 'q')).toMatchObject({ minionQuestProgress: 6 });
    expect(at(s, 'q').minionQuestDone, 'not paid while the fight is on screen').toBeFalsy();
    expect(discovers(s)).toBe(0);
    s = nextShop(s);
    expect(discovers(s)).toBe(1);
    // Paid, then reset on the same Start of Turn (owner 2026-12-19, R-MINIONQUEST-RESET-01): it counts from 0 again.
    expect(at(s, 'q').minionQuestProgress).toBe(0);
    expect(at(s, 'q').minionQuestDone).toBeUndefined();
  });
  it('a Quest minion that dies keeps what it counted, and stops there', () => {
    let s = run([armed('sq_dmg', 'q', 0, { health: 1 })]);
    s = nextShop(faceOmen(s, 5, 400));
    expect(at(s, 'q')).toMatchObject({ cardId: 'sq_dmg', minionQuestProgress: 3 });
  });
  it('End of Turn fills it: the evolve happens before the fight is prepared', () => {
    // Full on the board when the turn ends (the stand-in for an End of Turn tick): the fight starts on the new form.
    const s = faceOmen(run([armed('sq_dmg', 'q', 6)]));
    expect(s.lastCombat!.initial.player[0]!.cardId).toBe('sq_big');
    expect(at(s, 'q').cardId).toBe('sq_big');
  });
});

describe('minion Quest: each reward kind, plain and Gilded', () => {
  const full = (id: string, golden = false): RunState => run([armed(id, 'q', CARD_INDEX[id]!.quest!.goal.count, { golden })]);
  it('card: one plain copy; a Gilded Quest minion gives ONE Gilded copy, not two plain ones', () => {
    const plain = poke(full('sq_play'));
    expect(plain.hand.map((c) => [c.cardId, c.golden])).toEqual([['sq_griff', false]]);
    const gilded = poke(full('sq_play', true));
    expect(gilded.hand.map((c) => [c.cardId, c.golden])).toEqual([['sq_griff', true]]);
    expect([gilded.hand[0]!.attack, gilded.hand[0]!.health], 'a real Gilded body (double the printed stats)').toEqual([8, 8]);
  });
  it('discover: the exact tier and tribe; Gilded doubles the Discovers', () => {
    const plain = poke(full('sq_consume'));
    expect(discovers(plain)).toBe(1);
    expect(plain.discover!.length).toBeGreaterThan(0);
    for (const id of plain.discover!) {
      expect(CARD_INDEX[id]!.tier, id).toBe(4);
      expect([CARD_INDEX[id]!.tribe, CARD_INDEX[id]!.tribe2].includes(RUN_TRIBE) || !!CARD_INDEX[id]!.universalTribe, id).toBe(true);
    }
    expect(discovers(poke(full('sq_consume', true)))).toBe(2);
  });
  it('evolve: becomes the named form at once, keeping its stats; its Quest state is cleared', () => {
    const s = poke(run([armed('sq_buffed', 'q', 2, { attack: 9, health: 9 })]));
    expect(at(s, 'q')).toMatchObject({ cardId: 'sq_big', attack: 9, health: 9 });
    expect(at(s, 'q').minionQuestOwner).toBeUndefined();
    expect(s.minionQuestFx).toEqual([{ uid: 'q', cardId: 'sq_big', reward: 'evolve', from: 'sq_buffed' }]);
  });
  it('shopBuff: minions in the Shop get the stats for good; Gilded doubles', () => {
    const base = full('sq_rally').tavernBuyBonus;
    const plain = poke(full('sq_rally')).tavernBuyBonus;
    expect([plain.atk - base.atk, plain.hp - base.hp]).toEqual([7, 5]);
    const gilded = poke(full('sq_rally', true)).tavernBuyBonus;
    expect([gilded.atk - base.atk, gilded.hp - base.hp]).toEqual([14, 10]);
  });
  it('maxGold: +2 max Gold; Gilded +4', () => {
    expect(poke(full('sq_gold')).maxGoldBonus ?? 0).toBe(2);
    expect(poke(full('sq_gold', true)).maxGoldBonus ?? 0).toBe(4);
  });
  it('tripleReward: what a triple gives (the Triple Reward card); Gilded gives two', () => {
    const rewards = (s: RunState): number => s.hand.filter((c) => c.cardId === 'discoverspell').length;
    expect(rewards(poke(full('sq_triple')))).toBe(1);
    expect(rewards(poke(full('sq_triple', true)))).toBe(2);
  });
  it('pays once per completion: more of the same behaviour before the reset pays nothing (R-MINIONQUEST-OVERFLOW-01)', () => {
    let s = poke(full('sq_gold'));
    expect(at(s, 'q').minionQuestDone).toBe(true);
    s = reduce(reduce(s, { type: 'roll' }), { type: 'roll' });
    s = poke(s);
    expect(s.maxGoldBonus).toBe(2);
    expect(minionQuestArmed(at(s, 'q'))).toBe(false);
  });
  it('with the Shop closed only an evolve resolves; the rest stays due', () => {
    const s = full('sq_gold');
    settleMinionQuests(s, { shop: false, tripleReward: () => undefined });
    expect(s.maxGoldBonus ?? 0).toBe(0);
    expect(at(s, 'q').minionQuestDone).toBeFalsy();
    settleMinionQuests(s, { shop: true, tripleReward: () => undefined });
    expect(s.maxGoldBonus).toBe(2);
  });
});

describe('minion Quest: Gilded combine', () => {
  const triple = (a: Partial<BoardCard>, b: Partial<BoardCard>): RunState =>
    play(run([card('sq_gold', 'a', { minionQuestOwner: 'a', ...a }), card('sq_gold', 'b', { minionQuestOwner: 'b', ...b })], [card('sq_gold', 'c')]), 'c');
  const golden = (s: RunState): BoardCard => [...s.hand, ...s.board].find((c) => c.cardId === 'sq_gold' && c.golden)!;
  it('three copies make a Gilded one at the furthest progress, which it keeps when played', () => {
    let s = triple({ minionQuestProgress: 1 }, { minionQuestProgress: 2 });
    const g = golden(s);
    expect(g, 'the three combined').toBeDefined();
    expect(g).toMatchObject({ minionQuestProgress: 2, minionQuestOwner: g.uid });
    expect(g.minionQuestDone).toBeFalsy();
    s = play(s, g.uid);
    expect(at(s, g.uid).minionQuestProgress, 'not reset by entering the board').toBe(2);
    // The goal count does not change; the Gilded reward is doubled.
    s = reduce(s, { type: 'roll' });
    expect(at(s, g.uid).minionQuestDone).toBe(true);
    expect(s.maxGoldBonus).toBe(4);
  });
  it('a copy that already paid is skipped: complete + 1 away makes a Gilded one that is 1 away (owner 2026-12-25)', () => {
    let s = triple({ minionQuestProgress: 3, minionQuestDone: true }, { minionQuestProgress: 2 });
    const g = golden(s);
    expect(g.minionQuestDone).toBeFalsy();
    expect(g.minionQuestProgress).toBe(2);
    s = reduce(play(s, g.uid), { type: 'roll' });
    expect(at(s, g.uid).minionQuestDone).toBe(true);
    expect(s.maxGoldBonus).toBe(4);
  });
  it('a copy that never stood on the board counts as unfinished at 0', () => {
    const g = golden(triple({ minionQuestProgress: 3, minionQuestDone: true }, { minionQuestProgress: 3, minionQuestDone: true }));
    expect(g.minionQuestDone).toBeFalsy();
    expect(g.minionQuestProgress).toBe(0);
  });
  it('only when every copy had paid is the Gilded one complete', () => {
    const paid = (uid: string): BoardCard => card('sq_gold', uid, { minionQuestOwner: uid, minionQuestProgress: 3, minionQuestDone: true });
    expect(minionQuestGildCarry(CARD_INDEX.sq_gold!, [paid('a'), paid('b'), paid('c')], 'g')).toMatchObject({ minionQuestOwner: 'g', minionQuestProgress: 3, minionQuestDone: true });
  });
});

describe('minion Quest: save, snapshot and replay', () => {
  const script = (s: RunState, midway?: (x: RunState) => RunState): RunState => {
    s = play(s, 'b1');
    s = reduce(s, { type: 'roll' });
    if (midway) s = midway(s);
    s = nextShop(faceOmen(s));
    while (s.discover) s = reduce(s, { type: 'discover', index: 0 }); // take the Discovers the Quests paid
    s = play(s, 'b2');
    return s;
  };
  const start = (): RunState => run(
    [armed('sq_play', 'p'), armed('sq_gold', 'g'), armed('sq_dmg_disc', 'd'), armed('sq_turns', 't')],
    [card('sq_beast', 'b1'), card('sq_beast', 'b2')],
  );
  it('survives save and restore: every Quest field round-trips and the run continues identically', () => {
    const q = armed('sq_own', 'q', 1, { minionQuestTribe: 'beast', minionQuestDone: true });
    const back = deserialize(serialize(run([q])));
    expect(back.board[0]).toMatchObject({ minionQuestOwner: 'q', minionQuestProgress: 1, minionQuestTribe: 'beast', minionQuestDone: true });
    const straight = script(start());
    const restored = script(start(), (x) => deserialize(serialize(x)));
    expect(restored.board.map((c) => [c.uid, c.cardId, c.minionQuestProgress, !!c.minionQuestDone]))
      .toEqual(straight.board.map((c) => [c.uid, c.cardId, c.minionQuestProgress, !!c.minionQuestDone]));
    expect(restored.hand.map((c) => c.cardId)).toEqual(straight.hand.map((c) => c.cardId));
  });
  it('replays identically: the same seed and actions give the same run', () => {
    const a = script(start());
    const b = script(start());
    expect(JSON.stringify(a.board)).toBe(JSON.stringify(b.board));
    expect(JSON.stringify(a.hand)).toBe(JSON.stringify(b.hand));
    expect(a.rngCursor).toBe(b.rngCursor);
    // And the script really exercised the feature.
    expect(at(a, 'p')).toMatchObject({ minionQuestProgress: 2, minionQuestDone: true });
    // Filled in the fight, paid at the next Start of Turn and reset there (owner 2026-12-19, R-MINIONQUEST-RESET-01).
    expect(at(a, 'd')).toMatchObject({ minionQuestProgress: 0 });
  });
  it('a board snapshot carries the counter, so a served copy keeps counting; a hand copy carries nothing', () => {
    const s = run([armed('sq_dmg', 'q', 4), card('sq_dmg', 'unarmed')]);
    const served = opponentBoard(snapshotBoard(s));
    expect(served[0]).toMatchObject({ minionQuestProgress: 4 });
    expect(served[1]!.minionQuestProgress).toBeUndefined();
  });
});
