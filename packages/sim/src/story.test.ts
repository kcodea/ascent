/** THE STORYTELLER AND FABLE (owner 2026-12-26): the turn 1 offer, the three-Quest chain, the payouts, the legends, his Ancients. */
import { describe, expect, it } from 'vitest';
import { CARD_INDEX, STORY_ADVENTURES, STORY_GOALS } from '@game/content';
import {
  ancientCombatMods, ancientCounters, ANCIENT_IDS, ancientOfferText, createRun, heroPowerText, powerDiscoverPool, reduce,
  spellCostReduction, storyQuest, type AncientId, type BoardCard, type RunState, type StoryOffer,
} from './index';
import { addBuff, afterShopDestroy } from './recruit';
import { discoverOfferCard } from './discoverPick';
import { body, fight, foes, pickedRun } from './ancientProcs.testkit';

const fableOf = (s: RunState): BoardCard => [...s.hand, ...s.board].find((c) => c.cardId === 'pip')!;
const nextTurn = (s: RunState): RunState => reduce(fight(s).s, { type: 'resolveCombat' });
/** A run on `adventure` with these goals, Fable on the board at `step`, `n` into it. */
const on = (adventure: string, step: 1 | 2 | 3, n: number, goals: StoryOffer['goals'] = [['sell', 2], ['sell', 2], ['sell', 2]], over: Partial<RunState> = {}, golden = false): RunState => {
  const offer: StoryOffer = { adventure, goals };
  const f = body('f', 'pip', { attack: 2, health: 1, golden, minionQuestRolled: storyQuest(offer, step), minionQuestOwner: 'f', minionQuestProgress: n });
  return { ...createRun(7, 'tobin'), phase: 'recruit', embers: 20, questOffer: undefined, hand: [], shop: [], spell: null, ...over, story: { offers: [offer], picked: 0, played: 0 }, board: [f, ...(over.board ?? [])] } as unknown as RunState;
};
const sell = (s: RunState): RunState => reduce({ ...s, board: [...s.board, body('x', 'sandbag')] }, { type: 'sell', uid: 'x' });

describe('the turn 1 offer', () => {
  it('Fable starts in hand as a 2/1; three different adventures, nine different goals, every count straight from the table', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const s = createRun(seed, 'tobin') as RunState;
      expect(fableOf(s)).toMatchObject({ attack: 2, health: 1 });
      const o = s.story!.offers;
      expect(s.questOffer).toEqual(o.map((x) => `story:${x.adventure}`));
      expect(new Set(o.map((x) => x.adventure)).size).toBe(3);
      expect(new Set(o.flatMap((x) => x.goals.map(([g]) => g))).size).toBe(9);
      for (const x of o) { x.goals.forEach(([g, n], q) => expect(n).toBe(STORY_GOALS.find((d) => d.id === g)!.counts[q])); }
    }
  });
  it('a pick puts Fable on its first Quest and closes the offer', () => {
    const s = createRun(7, 'tobin') as RunState;
    const n = reduce(s, { type: 'buyQuest', index: 1 });
    expect(n.questOffer).toBeUndefined();
    expect(fableOf(n).minionQuestRolled).toEqual(storyQuest(s.story!.offers[1]!, 1));
  });
  it('is passive and out of every power pool; every legend and every goal exists', () => {
    expect(powerDiscoverPool('mimic', [], createRun(7, 'tobin').tribes)).not.toContain('tobin');
    expect(powerDiscoverPool('void', [], createRun(7, 'tobin').tribes)).not.toContain('tobin');
    for (const a of STORY_ADVENTURES) expect(CARD_INDEX[a.legend]?.token, a.id).toBe(true);
    expect(STORY_GOALS).toHaveLength(30);
  });
});

describe('the chain', () => {
  it('pays, never grows him, and moves on at the next Start of Turn, never two in one turn', () => {
    const paid = sell(on('road', 1, 1));
    expect(fableOf(paid)).toMatchObject({ attack: 2, health: 1, minionQuestDone: true });
    const more = sell(sell(paid));
    expect(more.embers).toBe(paid.embers + 2); // two sales, no second payout
    const next = nextTurn(more);
    expect(fableOf(next)).toMatchObject({ minionQuestProgress: 0 });
    expect(fableOf(next).minionQuestRolled!.reward).toMatchObject({ kind: 'story', step: 2 });
    const second = sell(sell(next));
    expect(fableOf(second)).toMatchObject({ attack: 2, health: 1, minionQuestDone: true });
    expect(fableOf(nextTurn(second)).minionQuestRolled!.reward).toEqual({ kind: 'evolve', into: 'fable_merchantprince' });
  });
  it('the third makes him the legend at once, stats kept', () => {
    const s = on('crypt', 3, 1); s.board[0]!.attack = 30; s.board[0]!.health = 40;
    const n = sell(s);
    expect(n.board[0]).toMatchObject({ cardId: 'fable_undying', attack: 30, health: 40 });
    expect(n.board[0]!.keywords).toContain('R');
  });
  it('a Gilded Fable pays twice as much for the same goal', () => {
    const plain = sell(on('road', 1, 1)), gild = sell(on('road', 1, 1, undefined, {}, true));
    expect(gild.embers - plain.embers).toBe(4);
  });
  it('his fight goals keep counting after he dies, and pay at the next Start of Turn', () => {
    const s = on('road', 1, 0, [['die', 3], ['sell', 2], ['gold', 90]], { board: [body('a', 'sandbag', { attack: 0, health: 1 }), body('b', 'sandbag', { attack: 0, health: 1 })] });
    const n = nextTurn(s);
    expect(fableOf(n).minionQuestRolled!.reward).toMatchObject({ kind: 'story', step: 2 });
  });
  it('counts Refreshes, spells, plays by Tier, a Shop Tier, types, Attack and buys in one turn', () => {
    const at = (g: string, n: number, over: Partial<RunState> = {}): RunState => on('road', 1, 0, [[g, n], ['sell', 2], ['gold', 90]], over);
    expect(fableOf(reduce(at('refresh', 5), { type: 'roll' })).minionQuestProgress).toBe(1);
    expect(fableOf(reduce(at('cast', 5, { hand: [body('g', 'emberpouch')] }), { type: 'play', uid: 'g' })).minionQuestProgress).toBe(1);
    const t2 = Object.values(CARD_INDEX).find((c) => c.tier === 2 && !c.spell && !c.token && !c.chooseOne && c.effects.length === 0)!;
    expect(fableOf(reduce(at('high', 5, { hand: [body('h', t2.id)] }), { type: 'play', uid: 'h' })).minionQuestProgress).toBe(1);
    expect(fableOf(reduce(at('high', 5, { hand: [body('h', 'sandbag')] }), { type: 'play', uid: 'h' })).minionQuestProgress).toBe(0);
    expect(fableOf(reduce(at('tier', 2, { tier: 2 } as Partial<RunState>), { type: 'roll' })).minionQuestDone).toBe(true);
    let ty = at('types', 5, { hand: [body('x', 'pup'), body('y', 'pack'), body('z', 'sandbag')] }); // two Beasts and a Neutral
    for (const uid of ['x', 'y', 'z']) ty = reduce(ty, { type: 'play', uid });
    expect(fableOf(ty).minionQuestProgress).toBe(1);
    expect(fableOf(reduce(at('big', 30, { board: [body('a', 'sandbag', { attack: 17, health: 5 })] }), { type: 'roll' })).minionQuestProgress).toBe(17);
    const shop = at('spree', 3, { shop: [{ uid: 's1', cardId: 'pup' }, { uid: 's2', cardId: 'pack' }] } as Partial<RunState>);
    const two = reduce(reduce(shop, { type: 'buy', uid: 's1' }), { type: 'buy', uid: 's2' });
    expect(fableOf(two).minionQuestProgress).toBe(2);
    expect(fableOf(reduce(fight(two, foes(1, 1, 1)).s, { type: 'resolveCombat' })).minionQuestProgress).toBe(0); // one turn only
  });
  it('counts buys, plays by class and by two types, Shop Echoes and deaths, cards to hand, buffs and board states', () => {
    const start = (g: StoryOffer['goals'][number], over: Partial<RunState> = {}): RunState => reduce(on('road', 1, 0, [g, ['sell', 9], ['sell', 9]], over), { type: 'freeze' });
    const n = (s: RunState): number => fableOf(s).minionQuestProgress ?? 0;
    const play = (g: StoryOffer['goals'][number], id: string): number => n(reduce(start(g, { hand: [body('h', id)] }), { type: 'play', uid: 'h' }));
    const L = Object.values(CARD_INDEX).filter((c) => !c.spell && !c.token && !c.target && !c.chooseOne);
    const find = (f: (c: (typeof L)[number]) => boolean): string => L.find(f)!.id;
    const shout = find((c) => c.effects.length === 1 && c.effects[0]!.on === 'onPlay');
    const echo = find((c) => c.effects.some((e) => e.on === 'onDeath' && e.do.startsWith('deathrattle')) && !c.effects.some((e) => e.on === 'onPlay'));
    expect(play(['shouts', 9], shout)).toBe(1); expect(play(['shouts', 9], 'sandbag')).toBe(0);
    expect(play(['shout', 9], shout)).toBe(1);
    expect(play(['echoes', 9], echo)).toBe(1); expect(play(['echoes', 9], 'sandbag')).toBe(0);
    expect(play(['summon', 9], 'sandbag')).toBe(1);
    const beast = find((c) => c.tribe === 'beast' && !c.tribe2 && c.effects.length === 0), demon = find((c) => c.tribe === 'demon' && !c.tribe2 && c.effects.length === 0);
    const either: StoryOffer['goals'][number] = ['either', 9, ['beast', 'dragon']];
    expect(play(either, beast)).toBe(1); expect(play(either, demon)).toBe(0);
    const bought = (g: StoryOffer['goals'][number]): number => n(reduce(start(g, { shop: [{ uid: 'o', cardId: 'sandbag' }] as unknown as RunState['shop'] }), { type: 'buy', uid: 'o' }));
    expect(bought(['buy', 9])).toBe(1); expect(bought(['hand', 9])).toBe(1);
    const board = [body('a', 'sandbag', { attack: 30, health: 40 }), body('b', beast, { attack: 10, health: 5 }), body('c', beast, { attack: 10, health: 5 })];
    expect(n(start(['tough', 99], { board }))).toBe(40);
    expect(n(start(['team', 999], { board }))).toBe(52);
    const dead = start(['die', 9], { board }); afterShopDestroy(dead, dead.board.find((c) => c.uid === 'b')!); expect(n(dead)).toBe(1); // a Shop death counts
    const buffed = start(['buff', 9]); addBuff(fableOf(buffed), 'test', 1, 1); expect(n(buffed)).toBe(1);
    expect(n(start(['same', 9], { board, tribes: ['beast', 'demon'] }))).toBe(2);
  });
  it('counts Echoes, deaths on both sides, damage and the end of the turn in a fight', () => {
    const after = (g: StoryOffer['goals'][number], over: Partial<RunState> = {}, foe = foes(1, 1, 1, 3)): number => fableOf(reduce(fight(reduce(on('road', 1, 0, [g, ['sell', 9], ['sell', 9]], over), { type: 'freeze' }), foe).s, { type: 'resolveCombat' })).minionQuestProgress ?? 0;
    const full = Array.from({ length: 6 }, (_, i) => body(`t${i}`, 'sandbag', { attack: 50, health: 500 }));
    expect(after(['enemy', 99], { board: full })).toBeGreaterThan(0);
    expect(after(['damage', 9999], { board: full }, foes(1, 0, 500, 3))).toBeGreaterThan(0);
    expect(after(['buff', 99], { board: full })).toBe(0);
    const echo = Object.values(CARD_INDEX).find((c) => !c.token && c.effects.length === 1 && c.effects[0]!.on === 'onDeath' && c.effects[0]!.do.startsWith('deathrattle'))!.id;
    expect(after(['echo', 99], { board: [body('e', echo, { attack: 1, health: 1 })] }, foes(1, 50, 500, 3))).toBeGreaterThan(0);
    expect(after(['full', 9], { board: full })).toBe(1); expect(after(['full', 9])).toBe(0);
    expect(after(['unspent', 9])).toBe(1); expect(after(['unspent', 9], { embers: 0 })).toBe(0);
  });
  it('every adventure pays both rewards without an error, and something changes', () => {
    for (const a of STORY_ADVENTURES) for (const step of [1, 2] as const) {
      const board = [body('e', 'pack', { attack: 9, health: 9 }), body('l', 'pup', { attack: 1, health: 1 })];
      const s = on(a.id, step, 1, undefined, { board, tier: 4 } as Partial<RunState>); s.story!.played = 9;
      const n = sell(s);
      const moved = !!n.discover || n.hand.length > 0 || n.embers > s.embers + 1 || n.board.slice(1).some((c, i) => c.attack !== s.board[i + 1]!.attack || c.keywords.length !== s.board[i + 1]!.keywords.length);
      if (a.id !== 'song') expect(moved, `${a.id} ${step}`).toBe(true); // nobody here has a Shout
    }
  });
});

describe('the legends', () => {
  const run = (board: BoardCard[], over: Partial<RunState> = {}): RunState => ({ ...createRun(7, 'indy'), phase: 'recruit', embers: 20, shop: [], hand: [], ...over, board } as RunState);
  it('King: a copy of the first minion each turn only', () => {
    const n = reduce(run([body('k', 'fable_king')], { hand: [body('a', 'sandbag'), body('b', 'pup')] }), { type: 'play', uid: 'a' });
    expect(n.hand.filter((c) => c.cardId === 'sandbag')).toHaveLength(1);
    expect(reduce(n, { type: 'play', uid: 'b' }).hand.filter((c) => c.cardId === 'pup')).toHaveLength(0);
  });
  it('Merchant Prince Discovers a Tier 6; Inventor offers three Equipment, free with two uses', () => {
    expect(nextTurn(run([body('m', 'fable_merchantprince', { health: 900 })])).discover!.every((id) => CARD_INDEX[id]!.tier === 6)).toBe(true);
    const o = nextTurn(run([body('i', 'fable_inventor', { health: 900 })], { tier: 5 } as Partial<RunState>));
    expect(o.questOffer).toHaveLength(3);
    const n = reduce(o, { type: 'buyQuest', index: 0 });
    const id = o.questOffer![0]!.slice(6);
    expect(n.equipment!.available.find((g) => g.equipmentId === id)!.grants).toBe(2);
    expect(n.equipmentFreeThisTurn).toContain(id);
  });
  it('Dragonslayer buffs on his attack and the gain is permanent; Avenger brings the strongest back', () => {
    const s = run([body('d', 'fable_dragonslayer', { attack: 1, health: 900, keywords: ['RL'] }), body('a', 'sandbag', { attack: 0, health: 900 })]);
    const back = nextTurn(s);
    expect(back.board.find((c) => c.uid === 'a')!.attack).toBeGreaterThan(0);
    const v = run([body('v', 'fable_avenger', { attack: 0, health: 9000 }), ...[1, 2, 3, 4].map((i) => body(`s${i}`, 'sandbag', { attack: i * 10, health: 1, keywords: ['T'] }))]);
    const f = fight(v, foes(3, 5, 5000));
    expect(f.events.some((e) => e.type === 'summon' && e.side === 'player')).toBe(true);
  });
});

describe('The Storyteller\'s Ancients: each is a Quest of its own', () => {
  const at = (id: AncientId, heroQuest: Record<string, unknown>, over: Partial<RunState> = {}): RunState => {
    const s = pickedRun('tobin', id, over);
    return { ...s, ancients: { ...s.ancients!, heroQuest } } as RunState;
  };
  const buy = (s: RunState, cardId = 'sandbag'): RunState => reduce({ ...s, shop: [{ uid: 'o', cardId }] } as RunState, { type: 'buy', uid: 'o' });
  it('all six are written, with the live count in the text and a counter that leaves when it is complete', () => {
    for (const id of ANCIENT_IDS) {
      expect(ancientOfferText('tobin', id)).toMatch(/^\*\*Quest:\*\*/);
      const s = pickedRun('tobin', id);
      expect(heroPowerText(s)).not.toMatch(/—|--|\{|Oath|climb/);
      expect(heroPowerText(s)).toMatch(/0\/\d+/);
      expect(ancientCounters(s)[0]).toMatchObject({ id: 'heroQuest', now: 0 });
    }
    const done = at('death', { n: 9, done: true });
    expect(heroPowerText(done)).toContain('complete');
    expect(ancientCounters(done)).toEqual([]);
    expect(heroPowerText(pickedRun('tobin', 'war'), 0, { attacks: 4 })).toContain('4/12'); // live in the fight
  });
  it('DEATH: the 9th card bought turns on 2 more triggers for the first Echo of each fight', () => {
    expect(ancientCombatMods(at('death', { n: 8 })).ancientFirstEcho).toBeUndefined();
    expect(ancientCombatMods(buy(at('death', { n: 8 }))).ancientFirstEcho).toEqual({ extra: 2 });
    const pups = (hq: Record<string, unknown>): number =>
      fight(at('death', hq, { board: [body('a', 'pack', { attack: 1, health: 1 })] }), foes(1, 100, 100000)).events.filter((e) => e.type === 'summon' && e.side === 'player').length;
    expect(pups({ n: 0 })).toBe(2);
    expect(pups({ n: 9, done: true })).toBe(6);
  });
  it('FORTUNE: the 6th minion sold takes 1 Gold off Shop spells', () => {
    const s = at('fortune', { n: 5 }, { board: [body('a', 'sandbag')] });
    expect(spellCostReduction(reduce(s, { type: 'sell', uid: 'a' })) - spellCostReduction(s)).toBe(1);
  });
  it('WAR: twelve attacks, across fights, then a Tier 7 Discover at 100/100, once', () => {
    let s = nextTurn(at('war', { n: 0 }, { board: [body('a', 'sandbag', { attack: 1, health: 900 })] }));
    for (let i = 0; i < 14 && !s.discover; i++) s = nextTurn(s);
    expect(s.phase).toBe('recruit');
    expect(s.discover!.every((id) => CARD_INDEX[id]!.tier === 7)).toBe(true);
    expect(discoverOfferCard(s, 0)).toMatchObject({ attack: 100, health: 100 });
    expect(s.ancients!.heroQuest!.done).toBe(true);
  });
  it('GENESIS: the 13th minion summoned opens a Gilded Discover of your most common type; a play is one summon', () => {
    const s = at('genesis', { n: 11 }, { board: [body('b', 'pup'), body('c', 'pup')], hand: [body('h', 'sandbag'), body('i', 'sandbag')] });
    const one = reduce(s, { type: 'play', uid: 'h' });
    expect(one.ancients!.heroQuest!.n).toBe(12);
    const n = reduce(one, { type: 'play', uid: 'i' });
    expect(n.discover!.every((id) => { const d = CARD_INDEX[id]!; return d.tribe === 'beast' || d.tribe2 === 'beast' || d.universalTribe; })).toBe(true);
    expect(discoverOfferCard(n, 0)).toMatchObject({ golden: true });
  });
  it('TIME: the 5th minion bought offers exact copies of your minions, once', () => {
    const big = body('a', 'sandbag', { attack: 40, health: 50, keywords: ['T', 'W'], golden: true });
    const n = buy(at('time', { n: 4 }, { board: [big] }), 'pip');
    expect(n.discover).toEqual(['sandbag']);
    expect(discoverOfferCard(n, 0)).toMatchObject({ attack: 40, health: 50, keywords: ['T', 'W'], golden: true });
    const got = reduce(n, { type: 'discover', index: 0 });
    const copy = got.hand.find((c) => c.cardId === 'sandbag');
    expect(copy).toMatchObject({ attack: 40, health: 50, golden: true });
    expect(copy!.uid).not.toBe('a');
    expect(n.ancients!.heroQuest!.done).toBe(true);
  });
  it('BONDS: five types, then the board and every arrival counts as every type, in combat too', () => {
    const s = pickedRun('tobin', 'bonds', { board: [body('a', 'sandbag')] });
    const types = s.tribes.filter((t) => t !== 'neutral');
    let n: RunState = s;
    types.forEach((t, i) => {
      expect(n.board.every((c) => !c.allTribes)).toBe(true);
      n = reduce({ ...n, board: n.board.slice(0, 1), hand: [body(`h${i}`, 'sandbag', { addedTribes: [t] })] }, { type: 'play', uid: `h${i}` });
    });
    expect(n.ancients!.heroQuest!.done).toBe(true);
    expect(n.board.every((c) => c.allTribes)).toBe(true);
    expect(ancientCombatMods(n).ancientAllTypes).toBe(true);
    expect(fight(n).s.lastCombat!.initial.player.length).toBeGreaterThan(0);
    // A minion in hand is every type too, the moment it is bought; a spell is not (owner 2026-12-27).
    const bought = reduce({ ...n, phase: 'recruit', embers: 20, hand: [body('sp', 'emberpouch')], shop: [{ uid: 'q', cardId: 'sandbag' }] } as RunState, { type: 'buy', uid: 'q' });
    expect(bought.hand.map((c) => [c.cardId, !!c.allTribes])).toEqual([['emberpouch', false], ['sandbag', true]]);
    const same = reduce({ ...s, hand: [body('z', 'sandbag')] }, { type: 'play', uid: 'z' });
    expect(same.ancients!.heroQuest?.n ?? 0).toBe(0); // a typeless minion adds nothing
  });
});

describe('the DEV button (devFableQuest)', () => {
  it('each press finishes the next Quest and pays it, and the third evolves him', () => {
    let s = reduce(on('road', 1, 0), { type: 'devFableQuest', to: 'quest' });
    expect(s.embers).toBe(24);
    expect(fableOf(s).minionQuestDone).toBe(true);
    s = reduce(s, { type: 'devFableQuest', to: 'quest' });
    expect(fableOf(s).minionQuestRolled!.reward).toMatchObject({ kind: 'story', step: 2 });
    s = reduce({ ...s, discover: undefined }, { type: 'devFableQuest', to: 'quest' });
    expect(s.board[0]!.cardId).toBe('fable_merchantprince');
  });
  it('evolves into any legend, from a fresh run with its offer still open, and from another legend', () => {
    let s = createRun(7, 'tobin') as RunState;
    for (const a of STORY_ADVENTURES) {
      s = reduce({ ...s, discover: undefined }, { type: 'devFableQuest', to: 'evolve', adventure: a.id });
      expect(s.board.map((c) => c.cardId)).toEqual([a.legend]);
      expect(s.questOffer).toBeUndefined();
    }
  });
  it('works on every goal', () => {
    for (const g of STORY_GOALS) {
      const s = reduce(on('road', 3, 0, [['sell', 2], ['sell', 2], [g.id, g.counts[2]!]]), { type: 'devFableQuest', to: 'quest' });
      expect(s.board[0]!.cardId, g.id).toBe('fable_merchantprince');
    }
  });
});
