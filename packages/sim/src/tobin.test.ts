/** TOBIN TALLOW + PIP (owner 2026-12-25): the 1/1 that rolls Quests, the reroll, and his six Ancient Quests. */
import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import type { MinionQuestDef } from '@game/core';
import {
  activePowers, ancientCombatMods, ancientCounters, ANCIENT_IDS, ancientOfferText, createRun, heroPowerText, powerDiscoverPool, reduce,
  spellCostReduction, type AncientId, type BoardCard, type RunState,
} from './index';
import { discoverOfferCard } from './discoverPick';
import { body, fight, foes, pickedRun } from './ancientProcs.testkit';
import { minionQuestGildCarry } from './minionQuest';

const run = (seed = 7, over: Partial<RunState> = {}): RunState => ({ ...createRun(seed, 'tobin'), phase: 'recruit', embers: 20, ...over } as RunState);
const pipOf = (s: RunState): BoardCard => [...s.hand, ...s.board].find((c) => c.cardId === 'pip')!;
const Q = (goal: MinionQuestDef['goal'], reward: MinionQuestDef['reward']): MinionQuestDef => ({ goal, reward });
const pip = (q: MinionQuestDef, n = 0, over: Partial<BoardCard> = {}): BoardCard =>
  body('pip', 'pip', { minionQuestRolled: q, minionQuestOwner: 'pip', minionQuestProgress: n, ...over });
const withPip = (q: MinionQuestDef, n = 0, over: Partial<RunState> = {}): RunState => run(7, { hand: [], board: [pip(q, n)], shop: [], ...over });
const SELL = { kind: 'sell', count: 3 } as const;
const sellOne = (s: RunState): RunState => reduce({ ...s, board: [...s.board, body('x', 'sandbag')] }, { type: 'sell', uid: 'x' });
const nextTurn = (s: RunState): RunState => reduce(fight(s).s, { type: 'resolveCombat' });

describe('Pip', () => {
  it('starts in hand as a 1/1 neutral with a Quest already rolled, and is never drawable', () => {
    const p = pipOf(run());
    expect(p).toMatchObject({ attack: 1, health: 1, tribe: 'neutral' });
    expect(p.minionQuestRolled).toBeDefined();
    expect(CARD_INDEX['pip']!.token).toBe(true);
    expect(pipOf({ ...createRun(7, 'indy') } as RunState)).toBeUndefined();
  });
  it('the same seed rolls the same Quest; seeds differ; every goal and reward comes up; a type goal names a type in the game', () => {
    expect(pipOf(run(3)).minionQuestRolled).toEqual(pipOf(run(3)).minionQuestRolled);
    const seen = Array.from({ length: 120 }, (_, i) => ({ q: pipOf(run(i + 1)).minionQuestRolled!, t: run(i + 1).tribes }));
    expect(new Set(seen.map((x) => `${x.q.goal.kind}${x.q.goal.count}`)).size).toBe(5);
    expect(new Set(seen.map((x) => x.q.reward.kind)).size).toBe(5);
    for (const { q, t } of seen) if (q.goal.kind === 'play' && q.goal.count === 2) expect(t).toContain(q.goal.tribe);
  });
  it('counts the ROLLED goal and pays the ROLLED reward, once', () => {
    let s = withPip(Q(SELL, { kind: 'gold', amount: 3 }), 1);
    s = sellOne(s);
    const before = s.embers;
    const sale = sellOne(s);
    expect(sale.embers - before).toBe(3 + (s.embers - sellOne(withPip(Q({ kind: 'gainCard', count: 4 }, { kind: 'gold', amount: 3 }), 0, { embers: s.embers })).embers) * -1);
    expect(pipOf(sale).minionQuestDone).toBe(true);
    expect(sellOne(sale).embers - sale.embers).toBeLessThan(3);
  });
  it('the board buff reaches your minions, the Shop buff the Shop, and both Discovers open', () => {
    const pay = (reward: MinionQuestDef['reward']) => sellOne(withPip(Q(SELL, reward), 2, { shop: [{ uid: 'o', cardId: 'sandbag' }] as RunState['shop'] }));
    expect(pipOf(pay({ kind: 'boardBuffImprove', attack: 1, health: 1, improve: 0 }))).toMatchObject({ attack: 2, health: 2 });
    expect(pay({ kind: 'shopBuff', attack: 2, health: 2 }).tavernBuyBonus).toMatchObject({ atk: 2, hp: 2 });
    expect(pay({ kind: 'discover' }).discover!.every((id) => !CARD_INDEX[id]!.spell)).toBe(true);
    expect(pay({ kind: 'discoverSpell' }).discover!.every((id) => CARD_INDEX[id]!.spell)).toBe(true);
  });
  it('a paid Quest is a DIFFERENT goal and reward next turn, from 0; an open one keeps its Quest and count', () => {
    for (let i = 0; i < 12; i++) {
      const q = Q(SELL, { kind: 'gold', amount: 3 });
      const n = pipOf(nextTurn({ ...withPip(q, 3), rngCursor: 100 + i, board: [pip(q, 3, { minionQuestDone: true })] }));
      expect(n.minionQuestDone).toBeFalsy();
      expect(n.minionQuestProgress).toBe(0);
      expect(n.minionQuestRolled!.goal.kind).not.toBe('sell');
      expect(n.minionQuestRolled!.reward.kind).not.toBe('gold');
    }
    expect(pipOf(nextTurn(withPip(Q(SELL, { kind: 'gold', amount: 3 }), 2)))).toMatchObject({ minionQuestProgress: 2, minionQuestRolled: Q(SELL, { kind: 'gold', amount: 3 }) });
  });
  it('can be sold', () => { expect(reduce(withPip(Q(SELL, { kind: 'discover' })), { type: 'sell', uid: 'pip' }).board).toHaveLength(0); });
  it('a Gilded Pip keeps the furthest copy\'s Quest', () => {
    const a = pip(Q(SELL, { kind: 'discover' }), 1), b = { ...pip(Q({ kind: 'goldSpent', count: 12 }, { kind: 'gold', amount: 3 }), 9), uid: 'b', minionQuestOwner: 'b' };
    expect(minionQuestGildCarry(CARD_INDEX['pip']!, [a, b], 'g')).toMatchObject({ minionQuestProgress: 9, minionQuestRolled: b.minionQuestRolled });
  });
});

describe('Tagalong', () => {
  it('1 Gold: a new goal and reward from 0, once per turn, on the board or in hand', () => {
    for (const where of ['board', 'hand'] as const) {
      const p = pip(Q(SELL, { kind: 'gold', amount: 3 }), 2);
      const s = run(7, { hand: [], board: [], [where]: [p] });
      const n = reduce(s, { type: 'heroPower' });
      expect(n.embers).toBe(s.embers - 1);
      expect(pipOf(n)).toMatchObject({ minionQuestProgress: 0 });
      expect(pipOf(n).minionQuestRolled!.goal.kind).not.toBe('sell');
      expect(reduce(n, { type: 'heroPower' }).embers).toBe(n.embers);
    }
  });
  it('refused with no Pip, or once its Quest is complete: no Gold, no charge', () => {
    const none = run(7, { hand: [], board: [] });
    expect(reduce(none, { type: 'heroPower' })).toMatchObject({ embers: none.embers, heroReady: true });
    const done = run(7, { hand: [], board: [pip(Q(SELL, { kind: 'discover' }), 3, { minionQuestDone: true })] });
    expect(reduce(done, { type: 'heroPower' })).toMatchObject({ embers: done.embers, heroReady: true });
  });
  it('Mimic, Void and Power Shifter never find it', () => {
    expect(powerDiscoverPool('mimic', [])).not.toContain('tobin');
    expect(powerDiscoverPool('void', [])).not.toContain('tobin');
    expect(activePowers(run())[0]!.kind).toBe('tagalong');
  });
});

describe('Tobin\'s Ancients: each is a Quest of its own', () => {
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
    expect(heroPowerText(pickedRun('tobin', 'war'), 0, { attacks: 4 })).toContain('4/10'); // live in the fight
  });
  it('DEATH: the 9th card bought turns on 2 more triggers for the first Echo of each fight', () => {
    expect(ancientCombatMods(at('death', { n: 8 })).ancientFirstEcho).toBeUndefined();
    expect(ancientCombatMods(buy(at('death', { n: 8 }))).ancientFirstEcho).toEqual({ extra: 2 });
    const pups = (hq: Record<string, unknown>): number =>
      fight(at('death', hq, { board: [body('a', 'pack', { attack: 1, health: 1 })] }), foes(1, 100, 100000)).events.filter((e) => e.type === 'summon' && e.side === 'player').length;
    expect(pups({ n: 0 })).toBe(2);
    expect(pups({ n: 9, done: true })).toBe(6);
  });
  it('FORTUNE: the 6th Shop spell takes 1 Gold off Shop spells', () => {
    const s = at('fortune', { n: 5 }, { board: [body('a', 'sandbag')], hand: [body('g', 'emberpouch')] });
    const n = reduce(s, { type: 'play', uid: 'g' });
    expect(spellCostReduction(n) - spellCostReduction(s)).toBe(1);
  });
  it('FORTUNE: a Shop spell a minion casts in combat counts too, live on the text', () => {
    const s = at('fortune', { n: 1 }, { board: [body('v', 's6_dm_voxus', { attack: 1, health: 900 })] });
    const f = fight(s).s;
    const casts = f.lastCombat!.events.filter((e) => e.type === 'shopSpellTally' && e.side === 'player').length;
    expect(casts).toBeGreaterThan(0);
    expect(heroPowerText(s, 0, { shopSpellTally: 2 })).toContain('3/6');
    expect(reduce(f, { type: 'resolveCombat' }).ancients!.heroQuest!.n).toBe(1 + casts);
  });
  it('WAR: ten attacks, across fights, then a Tier 7 Discover at 100/100, once', () => {
    let s = nextTurn(at('war', { n: 0 }, { board: [body('a', 'sandbag', { attack: 1, health: 900 })] }));
    for (let i = 0; i < 12 && !s.discover; i++) s = nextTurn(s);
    expect(s.phase).toBe('recruit');
    expect(s.discover!.every((id) => CARD_INDEX[id]!.tier === 7)).toBe(true);
    expect(discoverOfferCard(s, 0)).toMatchObject({ attack: 100, health: 100 });
    expect(s.ancients!.heroQuest!.done).toBe(true);
  });
  it('GENESIS: the 12th minion played opens two Tier 7 Discovers', () => {
    const n = reduce(at('genesis', { n: 11 }, { hand: [body('h', 'sandbag')] }), { type: 'play', uid: 'h' });
    expect(n.discover!.every((id) => CARD_INDEX[id]!.tier === 7)).toBe(true);
    expect(n.discoverQueue).toHaveLength(1);
  });
  it('TIME: the 5th minion bought offers exact copies of your minions, and it counts again after', () => {
    const big = body('a', 'sandbag', { attack: 40, health: 50, keywords: ['T', 'W'], golden: true });
    const n = buy(at('time', { n: 4 }, { board: [big] }), 'pip');
    expect(n.discover).toEqual(['sandbag']);
    expect(discoverOfferCard(n, 0)).toMatchObject({ attack: 40, health: 50, keywords: ['T', 'W'], golden: true });
    const got = reduce(n, { type: 'discover', index: 0 });
    const copy = got.hand.find((c) => c.cardId === 'sandbag');
    expect(copy).toMatchObject({ attack: 40, health: 50, golden: true });
    expect(copy!.uid).not.toBe('a');
    expect(n.ancients!.heroQuest).toEqual({ n: 0 });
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
    const same = reduce({ ...s, hand: [body('z', 'sandbag')] }, { type: 'play', uid: 'z' });
    expect(same.ancients!.heroQuest?.n ?? 0).toBe(0); // a typeless minion adds nothing
  });
});
