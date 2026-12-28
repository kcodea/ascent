/** THE STORYTELLER AND FABLE (owner 2026-12-26): the turn 1 offer, his one Quest, the legends, his Ancients. */
import { describe, expect, it } from 'vitest';
import { isEvolveMinion, isQuestMinion, NOOP_COLLECTOR } from '@game/core';
import { CARD_INDEX, STORY_ADVENTURES, STORY_GOALS } from '@game/content';
import {
  ancientCombatMods, ancientCounters, ANCIENT_IDS, ancientOfferText, createRun, heroPowerText, powerDiscoverPool, reduce,
  spellCostReduction, storyQuest, type AncientId, type BoardCard, type RunState, type StoryOffer,
} from './index';
import { addBuff, afterShopDestroy, destroyMinionInShop, consumeShopMinion, restoreVaultkeeper, stampVaultkeeper } from './recruit';
import { discoverOfferCard } from './discoverPick';
import { body, fight, foes, pickedRun } from './ancientProcs.testkit';

const fableOf = (s: RunState): BoardCard => [...s.hand, ...s.board].find((c) => c.cardId === 'pip')!;
const nextTurn = (s: RunState): RunState => reduce(fight(s).s, { type: 'resolveCombat' });
type Goal = StoryOffer['goal'];
/** A run on `adventure` with this goal, Fable on the board `n` into it. */
const on = (adventure: string, n: number, goal: Goal = ['sell', 2], over: Partial<RunState> = {}): RunState => {
  const offer: StoryOffer = { adventure, goal };
  const f = body('f', 'pip', { attack: 2, health: 1, minionQuestRolled: storyQuest(offer), minionQuestOwner: 'f', minionQuestProgress: n });
  return { ...createRun(7, 'tobin'), phase: 'recruit', embers: 20, questOffer: undefined, hand: [], shop: [], spell: null, ...over, story: { offers: [offer], picked: 0 }, board: [f, ...(over.board ?? [])] } as unknown as RunState;
};
const sell = (s: RunState): RunState => reduce({ ...s, board: [...s.board, body('x', 'sandbag')] }, { type: 'sell', uid: 'x' });

describe('the turn 1 offer', () => {
  it('Fable starts in hand as a 2/1; three different adventures, three different goals, every count straight from the table', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const s = createRun(seed, 'tobin') as RunState;
      expect(fableOf(s)).toMatchObject({ attack: 2, health: 1 });
      const o = s.story!.offers;
      expect(s.questOffer).toEqual(o.map((x) => `story:${x.adventure}`));
      expect(new Set(o.map((x) => x.adventure)).size).toBe(3);
      expect(new Set(o.map((x) => x.goal[0])).size).toBe(3);
      for (const x of o) expect(x.goal[1]).toBe(STORY_GOALS.find((d) => d.id === x.goal[0])!.count);
    }
  });
  it('a pick puts Fable on its Quest and closes the offer', () => {
    const s = createRun(7, 'tobin') as RunState;
    const n = reduce(s, { type: 'buyQuest', index: 1 });
    expect(n.questOffer).toBeUndefined();
    expect(fableOf(n).minionQuestRolled).toEqual(storyQuest(s.story!.offers[1]!));
  });
  it('is passive and out of every power pool; every legend and every goal exists', () => {
    expect(powerDiscoverPool('mimic', [], createRun(7, 'tobin').tribes)).not.toContain('tobin');
    expect(powerDiscoverPool('void', [], createRun(7, 'tobin').tribes)).not.toContain('tobin');
    for (const a of STORY_ADVENTURES) expect(CARD_INDEX[a.legend]?.token, a.id).toBe(true);
    expect(STORY_GOALS).toHaveLength(25);
  });
});

describe('his one Quest', () => {
  it('finishing it makes him the legend at once, with his stats and Gilded kept; every adventure', () => {
    for (const a of STORY_ADVENTURES) {
      const s = on(a.id, 1); Object.assign(s.board[0]!, { attack: 30, health: 40, golden: true });
      expect(sell(s).board[0], a.id).toMatchObject({ cardId: a.legend, attack: 30, health: 40, golden: true });
    }
    expect(sell(on('crypt', 1)).board[0]!.keywords).toEqual([]); // no Rise (owner 2026-12-28)
  });
  it('not a moment before, and it never resets with the turn', () => {
    const s = sell(on('road', 0, ['sell', 3]));
    expect(fableOf(s).minionQuestProgress).toBe(1);
    expect(fableOf(nextTurn(s)).minionQuestProgress).toBe(1);
  });
  it('is an Evolve minion like the others, so nothing that reads Quest minions sees him', () => {
    expect(isEvolveMinion(CARD_INDEX.pip)).toBe(true); expect(isQuestMinion(CARD_INDEX.pip)).toBe(false);
  });
  it('his fight goals keep counting after he dies, and he comes back as the legend', () => {
    const s = on('road', 0, ['die', 3], { board: [body('a', 'sandbag', { attack: 0, health: 1 }), body('b', 'sandbag', { attack: 0, health: 1 })] });
    expect(nextTurn(s).board[0]!.cardId).toBe('fable_merchantprince');
  });
  it('a run saved while an adventure still had three Quests opens and plays on', () => {
    const s = on('road', 0); s.story = { offers: [{ adventure: 'road', goals: [['sell', 2]] }], picked: 0 } as unknown as RunState['story'];
    s.board[0]!.minionQuestRolled = { goal: { kind: 'sell', count: 2 }, reward: { kind: 'story', adventure: 'road', step: 1 } } as never;
    expect(fableOf(reduce(s, { type: 'freeze' })).minionQuestRolled).toMatchObject({ goal: { kind: 'play', count: 20 }, reward: { kind: 'evolve' } });
  });
  it('counts Refreshes, spells, plays by Tier, a Shop Tier and Attack', () => {
    const at = (g: string, n: number, over: Partial<RunState> = {}): RunState => on('road', 0, [g, n], over);
    expect(fableOf(reduce(at('refresh', 5), { type: 'roll' })).minionQuestProgress).toBe(1);
    expect(fableOf(reduce(at('cast', 5, { hand: [body('g', 'emberpouch')] }), { type: 'play', uid: 'g' })).minionQuestProgress).toBe(1);
    const t4 = Object.values(CARD_INDEX).find((c) => c.tier === 4 && !c.spell && !c.token && !c.chooseOne && !c.target && !c.quest && !c.effects.some((e) => e.on === 'onPlay'))!;
    expect(fableOf(reduce(at('high', 5, { hand: [body('h', t4.id)] }), { type: 'play', uid: 'h' })).minionQuestProgress).toBe(1);
    expect(fableOf(reduce(at('high', 5, { hand: [body('h', 'sandbag')] }), { type: 'play', uid: 'h' })).minionQuestProgress).toBe(0);
    expect(reduce(at('tier', 2, { tier: 2 } as Partial<RunState>), { type: 'roll' }).board[0]!.cardId).toBe('fable_merchantprince');
    expect(fableOf(reduce(at('big', 30, { board: [body('a', 'sandbag', { attack: 17, health: 5 })] }), { type: 'roll' })).minionQuestProgress).toBe(17);
  });
  it('counts buys, plays by class, Shop Echoes and deaths, cards to hand, buffs and board states', () => {
    const start = (g: Goal, over: Partial<RunState> = {}): RunState => reduce(on('road', 0, g, over), { type: 'freeze' });
    const n = (s: RunState): number => fableOf(s).minionQuestProgress ?? 0;
    const play = (g: Goal, id: string): number => n(reduce(start(g, { hand: [body('h', id)] }), { type: 'play', uid: 'h' }));
    const L = Object.values(CARD_INDEX).filter((c) => !c.spell && !c.token && !c.target && !c.chooseOne);
    const find = (f: (c: (typeof L)[number]) => boolean): string => L.find(f)!.id;
    const shout = find((c) => c.effects.length === 1 && c.effects[0]!.on === 'onPlay');
    const echo = find((c) => c.effects.some((e) => e.on === 'onDeath' && e.do.startsWith('deathrattle')) && !c.effects.some((e) => e.on === 'onPlay'));
    expect(play(['shouts', 9], shout)).toBe(1); expect(play(['shouts', 9], 'sandbag')).toBe(0);
    expect(play(['shout', 9], shout)).toBe(1);
    expect(play(['echoes', 9], echo)).toBe(1); expect(play(['echoes', 9], 'sandbag')).toBe(0);
    expect(play(['summon', 9], 'sandbag')).toBe(1);
    const beast = find((c) => c.tribe === 'beast' && !c.tribe2 && c.effects.length === 0);
    const bought = (g: Goal): number => n(reduce(start(g, { shop: [{ uid: 'o', cardId: 'sandbag' }] as unknown as RunState['shop'] }), { type: 'buy', uid: 'o' }));
    expect(bought(['buy', 9])).toBe(1); expect(bought(['hand', 9])).toBe(1);
    const board = [body('a', 'sandbag', { attack: 30, health: 40 }), body('b', beast, { attack: 10, health: 5 }), body('c', beast, { attack: 10, health: 5 })];
    expect(n(start(['tough', 99], { board }))).toBe(40);
    expect(n(start(['team', 999], { board }))).toBe(52);
    const dead = start(['die', 9], { board }); afterShopDestroy(dead, dead.board.find((c) => c.uid === 'b')!); expect(n(dead)).toBe(1); // a Shop death counts
    const buffed = start(['buff', 9]); addBuff(fableOf(buffed), 'test', 1, 1); expect(n(buffed)).toBe(1);
  });
  it('counts Echoes, deaths on both sides, damage and the end of the turn in a fight', () => {
    const after = (g: Goal, over: Partial<RunState> = {}, foe = foes(1, 1, 1, 3)): number => fableOf(reduce(fight(reduce(on('road', 0, g, over), { type: 'freeze' }), foe).s, { type: 'resolveCombat' })).minionQuestProgress ?? 0;
    const full = Array.from({ length: 6 }, (_, i) => body(`t${i}`, 'sandbag', { attack: 50, health: 500 }));
    expect(after(['enemy', 99], { board: full })).toBeGreaterThan(0);
    expect(after(['damage', 9999], { board: full }, foes(1, 0, 500, 3))).toBeGreaterThan(0);
    expect(after(['buff', 99], { board: full })).toBe(1); // his own End of Turn growth
    const echo = Object.values(CARD_INDEX).find((c) => !c.token && c.effects.length === 1 && c.effects[0]!.on === 'onDeath' && c.effects[0]!.do.startsWith('deathrattle'))!.id;
    expect(after(['echo', 99], { board: [body('e', echo, { attack: 1, health: 1 })] }, foes(1, 50, 500, 3))).toBeGreaterThan(0);
    expect(after(['unspent', 9])).toBe(1); expect(after(['unspent', 9], { embers: 0 })).toBe(0);
  });
});

describe('the legends', () => {
  const run = (board: BoardCard[], over: Partial<RunState> = {}): RunState => ({ ...createRun(7, 'indy'), phase: 'recruit', embers: 20, shop: [], hand: [], ...over, board } as RunState);
  const cast = (s: RunState, uid: string, targetUid?: string): RunState => reduce(s, { type: 'play', uid, targetUid } as never);
  it('Dragonslayer: a Shop spell gives him +5/+5, the 5th one +10/+10; a Ruby gives nothing; Gilded doubles', () => {
    const go = (golden: boolean, spells: string[]): number[] => {
      let s = run([body('m', 'fable_dragonslayer', { attack: 0, health: 1, golden }), body('n', 'sandbag')], { hand: spells.map((id, i) => body(`h${i}`, id)) });
      return spells.map((id, i) => { const was = s.board[0]!.attack; s = cast(s, `h${i}`, id === 'ruby' ? 'n' : undefined); return s.board[0]!.attack - was; });
    };
    const five = Array.from({ length: 5 }, () => 'emberpouch');
    expect(go(false, five)).toEqual([5, 5, 5, 5, 10]); expect(go(true, five)).toEqual([10, 10, 10, 10, 20]);
    expect(go(false, ['ruby'])).toEqual([0]);
  });
  it('Dragonslayer in a fight: a Shop spell cast there gives him the stats and counts for good', () => {
    const f = fight(run([body('m', 'fable_dragonslayer', { attack: 1, health: 9000 }), body('c', 'd2_flamebeat', { attack: 1, health: 9000 })]), foes(1, 1, 100000));
    const casts = f.events.filter((e) => e.type === 'buff' && e.target === 'm0' && e.attack === 5).length;
    expect(casts).toBeGreaterThan(0);
    expect(reduce(f.s, { type: 'resolveCombat' }).board[0]!.spellProgress).toBeGreaterThanOrEqual(casts);
  });
  it('Archmage: Avenge (3), your Shop spells gain +2/+2 for the rest of the run', () => {
    const dead = (n: number, golden = false): RunState => nextTurn(run([body('m', 'fable_archmage', { attack: 0, health: 9000, golden }), ...Array.from({ length: n }, (_, i) => body(`s${i}`, 'sandbag', { attack: 0, health: 1, keywords: ['T'] }))]));
    const power = (s: RunState): number[] => [s.spellBonus.attack, s.spellBonus.health];
    expect(power(dead(2))).toEqual([0, 0]); expect(power(dead(3))).toEqual([2, 2]); expect(power(dead(3, true))).toEqual([4, 4]);
  });
  it('Gem Baron: one Ruby on himself for each spell, a Ruby you cast included, and his own never wakes him', () => {
    const up = (golden: boolean, spell: string): number => { const s = cast(run([body('m', 'fable_gembaron', { attack: 1, health: 1, golden }), body('n', 'sandbag')], { hand: [body('sp', spell)] }), 'sp', spell === 'ruby' ? 'n' : undefined); return s.board[0]!.attack - 1; };
    expect([up(false, 'emberpouch'), up(true, 'emberpouch'), up(false, 'ruby')]).toEqual([1, 2, 1]);
  });
  it('Gem Baron in a fight: a spell cast there puts a Ruby on him too', () => {
    const f = fight(run([body('m', 'fable_gembaron', { attack: 1, health: 9000 }), body('c', 'd2_flamebeat', { attack: 1, health: 9000 })]), foes(1, 1, 100000));
    expect(f.events.filter((e) => e.type === 'buff' && e.target === 'm0').length).toBeGreaterThan(0);
  });
  it('Innkeeper: every 4 Gold spent', () => {
    let s = run([body('m', 'fable_innkeeper', { attack: 1, health: 1 }), body('n', 'sandbag', { attack: 1, health: 1 })]);
    for (let i = 0; i < 4; i++) { expect(s.board[1]!.attack).toBe(1); s = reduce({ ...s, embers: 20 }, { type: 'roll' }); }
    expect(s.board.map((c) => [c.attack, c.health])).toEqual([[4, 5], [4, 5]]);
  });
  it('World Eater: gains what another minion gains from a Shop minion it Consumes, and nothing extra from his own', () => {
    const go = (eater: string): RunState => { const s = run([body('m', 'fable_worldeater', { attack: 1, health: 1 }), body('n', 'sandbag', { attack: 1, health: 1 })], { shop: [{ uid: 'o', cardId: 'pup' }] as RunState['shop'] }); const prev = stampVaultkeeper(s); try { consumeShopMinion(s, s.board.find((c) => c.uid === eater)!, 0); } finally { restoreVaultkeeper(prev); } return s; };
    const other = go('n'), own = go('m');
    expect(other.board[1]!.attack).toBeGreaterThan(1);
    expect([other.board[0]!.attack, other.board[0]!.health]).toEqual([other.board[1]!.attack, other.board[1]!.health]);
    expect(own.board[0]!.attack).toBe(other.board[1]!.attack); expect(own.board[1]!.attack).toBe(1);
  });
  it('Fable gains +1/+1 at the End of Turn until he Evolves', () => {
    const s = on('road', 0, ['play', 90]); s.board[0]!.uid = 'f';
    const n = nextTurn(s); expect([n.board[0]!.attack, n.board[0]!.health]).toEqual([3, 2]);
    expect(CARD_INDEX.fable_merchantprince!.effects.some((e) => e.on === 'endOfTurn')).toBe(false);
  });
  it('King: one who Evolves mid turn copies the next minion played, and each King counts his own', () => {
    const s = on('crown', 0, ['play', 1]); s.hand = [body('a', 'sandbag'), body('b', 'pup'), body('c', 'pack')];
    const one = reduce(s, { type: 'play', uid: 'a' });
    expect(one.board.some((c) => c.cardId === 'fable_king')).toBe(true); expect(one.hand.map((c) => c.cardId)).toEqual(['pup', 'pack']);
    const two = reduce(one, { type: 'play', uid: 'b' });
    expect(two.hand.map((c) => c.cardId)).toEqual(['pack', 'pup']);
    expect(reduce(two, { type: 'play', uid: 'c' }).hand.map((c) => c.cardId)).toEqual(['pup']);
  });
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
  it('Avenger: Avenge (5) brings the strongest back', () => {
    const v = run([body('v', 'fable_avenger', { attack: 0, health: 9000 }), ...[1, 2, 3, 4, 5].map((i) => body(`s${i}`, 'sandbag', { attack: i * 10, health: 1, keywords: ['T'] }))]);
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
    expect(heroPowerText(pickedRun('tobin', 'war'), 0, { attacks: 4 })).toContain('4/13'); // live in the fight
  });
  it('DEATH: the 9th card bought turns on 2 more triggers for the first Echo of each turn, in the Shop or the fight', () => {
    expect(ancientCombatMods(at('death', { n: 8 })).ancientFirstEcho).toBeUndefined();
    expect(ancientCombatMods(buy(at('death', { n: 8 }))).ancientFirstEcho).toEqual({ extra: 2 });
    const pups = (hq: Record<string, unknown>): number =>
      fight(at('death', hq, { board: [body('a', 'pack', { attack: 1, health: 1 })] }), foes(1, 100, 100000)).events.filter((e) => e.type === 'summon' && e.side === 'player').length;
    expect(pups({ n: 0 })).toBe(2);
    expect(pups({ n: 9, done: true })).toBe(6);
    const s = at('death', { n: 9, done: true }, { board: [body('a', 'pack'), body('b', 'pack')] });
    const kill = (uid: string): number => { const was = s.board.filter((c) => c.cardId === 'pup').length, prev = stampVaultkeeper(s); try { destroyMinionInShop({ state: s, collector: NOOP_COLLECTOR } as never, s.board.find((c) => c.uid === uid)!); } finally { restoreVaultkeeper(prev); } return s.board.filter((c) => c.cardId === 'pup').length - was; };
    expect(kill('a')).toBeGreaterThan(2); s.board = s.board.filter((c) => c.cardId !== 'pup'); expect(kill('b')).toBe(2);
    expect(ancientCombatMods(s).ancientFirstEcho).toBeUndefined(); // spent this turn
    expect(ancientCombatMods({ ...s, wave: s.wave + 1 } as RunState).ancientFirstEcho).toEqual({ extra: 2 });
  });
  it('FORTUNE: the 9th minion sold takes 1 Gold off Shop spells', () => {
    const s = at('fortune', { n: 8 }, { board: [body('a', 'sandbag')] });
    expect(spellCostReduction(reduce(s, { type: 'sell', uid: 'a' })) - spellCostReduction(s)).toBe(1);
  });
  it('WAR: thirteen attacks, across fights, then a Tier 7 Discover at 100/100, once', () => {
    let s = nextTurn(at('war', { n: 0 }, { board: [body('a', 'sandbag', { attack: 1, health: 900 })] }));
    for (let i = 0; i < 15 && !s.discover; i++) s = nextTurn(s);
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
  it('TIME: the 6th minion bought offers exact copies of your minions, once', () => {
    const big = body('a', 'sandbag', { attack: 40, health: 50, keywords: ['T', 'W'], golden: true });
    const n = buy(at('time', { n: 5 }, { board: [big] }), 'pip');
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
  it('one press finishes the Quest and evolves him', () => {
    expect(reduce(on('road', 0), { type: 'devFableQuest' }).board[0]!.cardId).toBe('fable_merchantprince');
  });
  it('evolves into any legend, from a fresh run with its offer still open, and from another legend', () => {
    let s = createRun(7, 'tobin') as RunState;
    for (const a of STORY_ADVENTURES) {
      s = reduce({ ...s, discover: undefined }, { type: 'devFableQuest', adventure: a.id });
      expect(s.board.map((c) => c.cardId)).toEqual([a.legend]);
      expect(s.questOffer).toBeUndefined();
    }
  });
  it('works on every goal', () => {
    for (const g of STORY_GOALS) {
      const s = reduce(on('road', 0, [g.id, g.count]), { type: 'devFableQuest' });
      expect(s.board[0]!.cardId, g.id).toBe('fable_merchantprince');
    }
  });
});
