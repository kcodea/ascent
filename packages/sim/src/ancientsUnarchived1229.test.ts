/**
 * THE SIX HEROES BROUGHT BACK 2026-12-29 (owner: "build the heroes that have 6/6"): Fibbsy, Tiff, Runesmith, Guardian
 * (`runeguard`), Harlan and Odelle, each with its six Ancient pairings, in the phase(s) each one fires in. The rules they pin:
 * R-ANCFIBBSY / R-ANCTIFF / R-ANCRUNESMITH / R-ANCGUARDIAN / R-ANCHARLAN / R-ANCODELLE, and R-HERO-TRIBE-01.
 */
import { describe, expect, it } from 'vitest';
import { CARD_INDEX, EPIC_RUNES, RUNES } from '@game/content';
import type { Tribe } from '@game/core';
import {
  ANCIENT_IDS, ancientAvengeCountdown, ancientOfferText, buyoutCostOf, createRun, dragonTamerCostOf, handCap, heroPowerText,
  offerBuyPrice, playableHeroes, practiceHeroes, powerDiscoverPool, reduce, rubyStatBonus, type AncientId, type BoardCard, type RunState,
} from './index';
import { applyEndOfTurn, defIsTribe, destroyMinionInShop, handCardLocked, makeContext } from './recruit';
import { ancientSocShopReplays, ancientStartOfTurn } from './ancients';
import { body, fight, foes, pickedRun } from './ancientProcs.testkit';

const HEROES = ['fibbsy', 'tiff', 'runesmith', 'runeguard', 'harlan', 'odelle'] as const;
const DRAGON = 'd2_towncrier', DRAGON2 = 'd2_mirrorwing', BEAST = 'b2_packmother', KOBOLD = 's6_k_rookieminer', KOBOLD2 = 'k3_splitpick', DEMON = 's6_dm_moshmellows';
const ECHO = 'deathlesshand'; // its Echo summons
const plain = (c: (typeof CARD_INDEX)[string]) => !!c && !c.spell && !c.ruby && !c.token && c.effects.length === 0 && c.keywords.length === 0 && !c.universalTribe;
const N = (i: number): string => Object.values(CARD_INDEX).filter((c) => plain(c) && c.tribe === 'neutral' && !c.tribe2 && !c.henchman)[i]!.id;
const at = (s: RunState, uid: string): BoardCard => [...s.board, ...s.hand].find((c) => c.uid === uid)!;
const stats = (c: BoardCard): [number, number] => [c.attack, c.health];
const offer = (uid: string, cardId: string, over = {}): RunState['shop'][number] => ({ uid, cardId, ...over } as RunState['shop'][number]);
const BASIC = RUNES.slice(0, 3).map((r) => r.id);
const EPIC = EPIC_RUNES[0]!.id;
const run = (hero: string, id: AncientId, over: Partial<RunState> = {}): RunState =>
  pickedRun(hero, id, { board: [], shop: [], spell: null, runeforgeOffer: undefined, discover: undefined, ...over } as Partial<RunState>);
const die = (s: RunState, n = 1): RunState => { const c = structuredClone(s); for (let i = 0; i < n; i++) destroyMinionInShop(makeContext(c), c.board[0]!); return c; };
const eot = (s: RunState): RunState => { const c = structuredClone(s); applyEndOfTurn(c); return c; };
const sot = (s: RunState): RunState => { const c = structuredClone(s); ancientStartOfTurn(c); return c; };
const prowess = (s: RunState): RunState => { const c = structuredClone(s); for (const r of ancientSocShopReplays(c)) r.fire(c); return c; };
const frail = (n: number): BoardCard[] => Array.from({ length: n }, (_, i) => body(`f${i}`, N(i), { attack: 1, health: 1 }));
const use = (s: RunState): RunState => reduce(s, { type: 'heroPower' } as never);
const rubies = (s: RunState): BoardCard[] => s.hand.filter((c) => CARD_INDEX[c.cardId]?.ruby);
/** The combat buffs the board minion in slot `i` gained in the last fight. */
const myBuffs = (s: RunState, i: number): { attack: number; health: number } => {
  let attack = 0, health = 0;
  const uid = s.lastCombat!.initial.player[i]!.uid;
  for (const e of s.lastCombat!.events) if (e.type === 'buff' && e.target === uid) { attack += e.attack; health += e.health; }
  return { attack, health };
};

describe('all six are back, with six pairings each', () => {
  it('offered in Play and Practice, every pairing written in plain player text', () => {
    for (const h of HEROES) {
      expect(playableHeroes().some((x) => x.id === h), h).toBe(true);
      expect(practiceHeroes().some((x) => x.id === h), h).toBe(true);
      for (const id of ANCIENT_IDS) {
        const t = ancientOfferText(h, id);
        expect(t, `${h}.${id}`).not.toBe('Not written yet.');
        expect(t).not.toMatch(/—|--|[Rr]ecruit phase/);
        const live = heroPowerText(run(h, id));
        expect(live, `${h}.${id} leaves a placeholder`).not.toMatch(/[{}]/);
      }
    }
  });
  it('Tiff is offered only where Dragons are active, Fibbsy only where Kobolds are (owner 2026-12-29)', () => {
    const with_ = (...tribes: Tribe[]): string[] => playableHeroes(tribes).map((h) => h.id);
    expect(with_('beast', 'demon')).not.toContain('tiff');
    expect(with_('beast', 'demon')).not.toContain('fibbsy');
    expect(with_('dragon')).toContain('tiff');
    expect(with_('dragon')).not.toContain('fibbsy');
    expect(with_('kobold')).toContain('fibbsy');
    expect(practiceHeroes(['beast']).map((h) => h.id)).not.toContain('fibbsy');
    expect(powerDiscoverPool('mimic', [], ['beast'])).not.toContain('fibbsy');
    expect(with_('beast')).toEqual(expect.arrayContaining(['runesmith', 'runeguard', 'harlan', 'odelle']));
  });
});

describe('FIBBSY', () => {
  it('DEATH: Avenge (3) gets 2 Rubies, in the Shop and in combat', () => {
    const s = run('fibbsy', 'death', { board: frail(4) });
    expect(ancientAvengeCountdown(s)).toBe(3);
    expect(rubies(die(s, 2)).length).toBe(0);
    expect(rubies(die(s, 3)).length).toBe(2);
    const f = reduce(fight(s, foes(s.wave, 100, 10000)).s, { type: 'resolveCombat' });
    expect(rubies(f).length).toBe(2);
  });
  it('FORTUNE: Ruby Wealth is free', () => {
    const s = run('fibbsy', 'fortune', { embers: 0 });
    expect(rubies(use(use(s))).length).toBe(4);
  });
  it('WAR: the 3rd attack casts a permanent Ruby on the attacker; the count carries over', () => {
    const s = run('fibbsy', 'war', { board: [body('a', N(0), { attack: 60, health: 500 })] });
    const f = fight({ ...s, ancients: { ...s.ancients!, gorunAttacks: 2 } }, foes(s.wave, 1, 100)).s;
    const after = reduce(f, { type: 'resolveCombat' });
    expect(stats(at(after, 'a'))).toEqual([61 + rubyStatBonus(s).attack, 501 + rubyStatBonus(s).health]);
    expect(after.ancients!.gorunAttacks! % 3).toBe(0);
    const one = reduce(fight(s, foes(s.wave, 1, 100)).s, { type: 'resolveCombat' });
    expect(one.ancients!.gorunAttacks).toBe(1);
  });
  it('GENESIS: 1 Special Ruby and 1 Ruby', () => {
    const got = rubies(use(run('fibbsy', 'genesis'))).map((c) => c.cardId);
    expect(got.length).toBe(2);
    expect(got.filter((id) => id === 'ruby').length).toBe(1);
  });
  it('TIME: End of Turn casts a Ruby on each minion', () => {
    const s = run('fibbsy', 'time', { board: [body('a', N(0)), body('b', N(1))] });
    const e = eot(s), rb = rubyStatBonus(s);
    for (const u of ['a', 'b']) expect(stats(at(e, u))).toEqual([at(s, u).attack + 1 + rb.attack, at(s, u).health + 1 + rb.health]);
  });
  it('BONDS: a Ruby cast from hand also lands on one neighbour, on the board and in the Shop row', () => {
    const s = run('fibbsy', 'bonds', { board: [body('a', N(0)), body('b', N(1)), body('c', N(2))], hand: [body('r', 'ruby')] });
    const p = reduce(s, { type: 'play', uid: 'r', targetUid: 'b' } as never);
    const hit = ['a', 'b', 'c'].filter((u) => at(p, u).attack > at(s, u).attack);
    expect(hit).toContain('b');
    expect(hit.length).toBe(2);
    const shop = run('fibbsy', 'bonds', { shop: [offer('o0', N(0)), offer('o1', N(1))], hand: [body('r', 'ruby')] });
    const q = reduce(shop, { type: 'play', uid: 'r', targetUid: 'o0' } as never);
    expect(q.shop.map((o) => o.atk)).toEqual([1, 1]);
  });
  // R-RUBY-ALSO-CASTS-01 (owner 2026-12-31): the neighbour gets the right number of casts, and every one is counted.
  describe('BONDS: the casts on the neighbour', () => {
    const HOT = 'k_hothands', DANNY = 's6_k_danny', FIEND = 'k_gemgorge';
    const rubyOn = (s: RunState, u: string): number => at(s, u).buffs?.find((b) => b.source === 'Ruby')?.attack ?? 0;
    const cast = (ids: string[], target: string, extra: number, over: Partial<RunState> = {}): RunState => reduce(
      run('fibbsy', 'bonds', { board: ids.map((id) => body(id, id)), hand: [body('r', 'ruby')], rubyExtraCasts: extra, ...over }),
      { type: 'play', uid: 'r', targetUid: target } as never);
    it('one Ruby is 2 casts: 1 on the target, 1 on the neighbour', () => {
      const s = cast([N(0), HOT], N(0), 0);
      expect([rubyOn(s, N(0)), rubyOn(s, HOT), at(s, HOT).rubyCastTick, s.rubyCasts]).toEqual([1, 1, 2, 2]);
    });
    it('with Resonance: 2 and 2, so Hot Hands counts 4 and fires', () => {
      const s = cast([N(0), HOT, 's6_k_rookieminer'], N(0), 1);
      expect([rubyOn(s, N(0)), at(s, HOT).rubyCastTick, s.rubyCasts]).toEqual([2, 4, 4]);
      expect(rubyOn(s, 's6_k_rookieminer'), 'the 4th cast reached the Kobold').toBe(1);
      expect(rubyOn(s, HOT), 'the 4th cast was on Hot Hands itself, which takes it once').toBe(2);
    });
    it('Danny as the target or as the neighbour, with Resonance: 4 on him, 2 on the other, 6 counted', () => {
      const t = cast([DANNY, N(0)], DANNY, 1);
      expect([rubyOn(t, DANNY), rubyOn(t, N(0)), t.rubyCasts]).toEqual([4, 2, 6]);
      const n = cast([N(0), DANNY], N(0), 1);
      expect([rubyOn(n, DANNY), rubyOn(n, N(0)), n.rubyCasts]).toEqual([4, 2, 6]);
    });
    it('Hot Hands counts all 6, Danny takes the 4th cast\'s copy only when it was not his', () => {
      const s = cast([N(0), DANNY, HOT], N(0), 1); // neutral, Danny x2, neutral, Danny x2: the 4th is the neutral's
      expect([rubyOn(s, N(0)), at(s, HOT).rubyCastTick, rubyOn(s, HOT)]).toEqual([2, 6, 1]);
      expect(rubyOn(s, DANNY), '4 of his own + the Hot Hands copy, which repeats on him').toBe(6);
    });
    it('Cavern Fiend hears the neighbour\'s cast', () => {
      expect(at(cast([N(0), FIEND], N(0), 0), FIEND).rubyCastTick).toBe(2);
    });
    it('in the Shop row the neighbour\'s casts count too', () => {
      const s = cast([HOT], 'o0', 1, { shop: [offer('o0', N(0)), offer('o1', N(1))] });
      expect(s.shop.map((o) => o.atk)).toEqual([2, 2]);
      expect([at(s, HOT).rubyCastTick, s.rubyCasts]).toEqual([4, 4]);
    });
  });
});

describe('TIFF', () => {
  const isDragon = (s: RunState, id: string): boolean => defIsTribe(CARD_INDEX[id], 'dragon', s);
  it('DEATH: Avenge (4) gets a Dragon, in the Shop and in combat', () => {
    const s = run('tiff', 'death', { board: frail(5) });
    expect(die(s, 3).hand.length).toBe(0);
    const d = die(s, 4);
    expect(d.hand.length).toBe(1);
    expect(isDragon(d, d.hand[0]!.cardId)).toBe(true);
    const f = reduce(fight(s, foes(s.wave, 100, 10000)).s, { type: 'resolveCombat' });
    expect(f.hand.filter((c) => isDragon(f, c.cardId)).length).toBe(1);
  });
  it('FORTUNE: Dragon Tamer starts at 2 Gold', () => {
    const s = run('tiff', 'fortune');
    expect(dragonTamerCostOf(s)).toBe(2);
    expect(dragonTamerCostOf({ ...s, tiffDiscount: 1 })).toBe(1);
    expect(dragonTamerCostOf(run('tiff', 'war'))).toBe(5);
  });
  it('WAR: +3/+3 per Dragon played this game, counted before the pick too, Dragons only', () => {
    const s0 = run('tiff', 'war', { board: [body('d', DRAGON, { health: 300 }), body('n', N(0), { health: 300 })] });
    const s = { ...s0, ancients: { ...s0.ancients!, dragonsPlayed: 2 } };
    expect(heroPowerText(s)).toContain('**+6/+6**');
    const f = fight(s).s;
    expect(myBuffs(f, 0)).toEqual({ attack: 6, health: 6 });
    expect(myBuffs(f, 1)).toEqual({ attack: 0, health: 0 });
    const played = reduce(run('tiff', 'war', { hand: [body('h', DRAGON), body('h2', N(1))] }), { type: 'play', uid: 'h' });
    expect(played.ancients!.dragonsPlayed).toBe(1);
    expect(reduce(played, { type: 'play', uid: 'h2' }).ancients!.dragonsPlayed).toBe(1);
  });
  it('GENESIS: the pick also gives a plain copy of a Dragon you did not pick, locked for 1 turn', () => {
    const s = use(run('tiff', 'genesis', { tier: 4 }));
    const options = [...s.discover!];
    const p = reduce(s, { type: 'discover', index: 0 });
    expect(p.hand.length).toBe(2);
    const copy = p.hand.find((c) => c.lockedUntilWave)!;
    expect(options.slice(1)).toContain(copy.cardId);
    expect(copy.golden).toBe(false);
    expect(handCardLocked(p, copy)).toBe(true);
    expect(handCardLocked({ ...p, wave: p.wave + 1 }, copy)).toBe(false);
  });
  it('TIME: passive; Start of Turn Discovers a Dragon of exactly your tier', () => {
    const s = run('tiff', 'time', { tier: 4 });
    expect(use(s)).toBe(s);
    const t = sot(s);
    expect(t.discover!.length).toBeGreaterThan(0);
    for (const id of t.discover!) { expect(isDragon(t, id)).toBe(true); expect(CARD_INDEX[id]!.tier).toBe(4); }
  });
  it('BONDS: playing a Dragon gives your other Dragons +2/+2', () => {
    const s = run('tiff', 'bonds', { board: [body('d', DRAGON), body('n', N(0))], hand: [body('h', DRAGON2)] });
    const p = reduce(s, { type: 'play', uid: 'h' });
    expect(stats(at(p, 'd'))).toEqual([at(s, 'd').attack + 2, at(s, 'd').health + 2]);
    expect(stats(at(p, 'n'))).toEqual(stats(at(s, 'n')));
    expect(stats(at(p, 'h'))).toEqual(stats(at(s, 'h')));
  });
});

describe('RUNESMITH', () => {
  it('DEATH: Start of Combat triggers the left-most Echo, twice with 3 runes; Combat Prowess replays it in the Shop', () => {
    const summons = (runes: string[]): number => {
      const s = run('runesmith', 'death', { ownedRunes: runes, board: [body('n', N(0), { health: 500 }), body('e', ECHO, { health: 500 }), body('e2', ECHO, { health: 500 })] });
      const f = fight(s, foes(s.wave, 0, 1));
      const left = f.s.lastCombat!.initial.player[1]!.uid;
      return f.events.filter((e) => e.type === 'sc' && e.source === left && /Echo/.test(e.text)).length;
    };
    expect(summons([])).toBe(1);
    expect(summons(BASIC.slice(0, 2))).toBe(1);
    expect(summons(BASIC)).toBe(2);
    const s = run('runesmith', 'death', { ownedRunes: BASIC, board: [body('e', ECHO)] });
    expect(prowess(s).board.length).toBe(3);
  });
  it('FORTUNE: End of Turn banks 1 Gold a rune for next turn', () => {
    const s = run('runesmith', 'fortune', { ownedRunes: BASIC, board: [body('n', N(0))] });
    expect(eot(s).bonusEmbersNextTurn ?? 0).toBe((s.bonusEmbersNextTurn ?? 0) + 3);
    expect(heroPowerText(s)).toContain('**3 Gold**');
  });
  it('WAR: Start of Combat +4/+4 a rune', () => {
    const s = run('runesmith', 'war', { ownedRunes: BASIC.slice(0, 2), board: [body('a', N(0), { health: 300 })] });
    expect(myBuffs(fight(s).s, 0)).toEqual({ attack: 8, health: 8 });
    expect(heroPowerText(s)).toContain('**+8/+8**');
    expect(prowess(s).board[0]!.attack).toBe(s.board[0]!.attack + 8);
  });
  it('GENESIS: the third rune Discovers a Gilded minion, once; at once when 3 are owned at the pick', () => {
    const s = run('runesmith', 'genesis', { ownedRunes: BASIC.slice(0, 2), tier: 3, shop: [offer('o', N(0))] });
    expect(s.discover).toBeFalsy();
    const third = reduce({ ...s, ownedRunes: BASIC }, { type: 'roll' });
    expect(third.discover!.length).toBeGreaterThan(0);
    const got = reduce(third, { type: 'discover', index: 0 });
    expect(got.hand[0]!.golden).toBe(true);
    const later = reduce({ ...got, ownedRunes: [...BASIC, EPIC] }, { type: 'roll' });
    expect(later.discover).toBeFalsy();
    expect(run('runesmith', 'genesis', { ownedRunes: BASIC }).discover!.length).toBeGreaterThan(0);
  });
  it('TIME: Start of Turn, a Shop spell a rune', () => {
    const t = sot(run('runesmith', 'time', { ownedRunes: BASIC }));
    expect(t.hand.length).toBe(3);
    expect(t.hand.every((c) => CARD_INDEX[c.cardId]!.spell)).toBe(true);
    expect(sot(run('runesmith', 'time')).hand.length).toBe(0);
  });
  it('BONDS: playing a minion gives your others of its type +1/+1 a rune; a Neutral gives nothing', () => {
    const s = run('runesmith', 'bonds', { ownedRunes: BASIC, board: [body('d', DRAGON), body('b', BEAST), body('n', N(0))], hand: [body('h', DRAGON2), body('h2', N(1))] });
    const p = reduce(s, { type: 'play', uid: 'h' });
    expect(at(p, 'd').attack).toBe(at(s, 'd').attack + 3);
    expect(at(p, 'b').attack).toBe(at(s, 'b').attack);
    const q = reduce(p, { type: 'play', uid: 'h2' });
    expect(at(q, 'n').attack).toBe(at(s, 'n').attack);
  });
  it('no pairing opens a Runeforge: the visits are the same with every Ancient', () => {
    for (const id of ANCIENT_IDS) for (const hero of ['runesmith', 'runeguard']) {
      const s = run(hero, id);
      expect(s.runeforgeOffer, `${hero}.${id}`).toBeUndefined();
      expect(s.epicForgeWave).toBe(createRun(7, hero).epicForgeWave);
    }
  });
});

describe('GUARDIAN', () => {
  it('DEATH: Avenge (3) gives a minion Ward, in the Shop and in combat', () => {
    const s = run('runeguard', 'death', { board: frail(4) });
    expect(die(s, 2).board.some((c) => c.keywords.includes('DS'))).toBe(false);
    expect(die(s, 3).board.map((c) => c.keywords.includes('DS'))).toEqual([true]);
    const f = fight(s, foes(s.wave, 100, 10000));
    expect(f.events.filter((e) => e.type === 'shieldUp').length).toBe(1);
  });
  it('FORTUNE: one minion a turn costs 1 Gold for each rune you own', () => {
    let s = run('runeguard', 'fortune', { ownedRunes: BASIC.slice(0, 2), shop: [offer('a', N(0)), offer('b', N(1)), offer('c', N(2))] });
    expect(heroPowerText(s)).toContain('**2** of **2** left this turn');
    for (const uid of ['a', 'b']) { expect(offerBuyPrice(s, s.shop.find((o) => o.uid === uid)!).cost).toBe(1); s = reduce(s, { type: 'buy', uid }); }
    expect(offerBuyPrice(s, s.shop[0]!).cost).toBeGreaterThan(1);
    expect(offerBuyPrice({ ...s, ownedRunes: BASIC }, s.shop[0]!).cost, 'a third rune opens a third buy').toBe(1);
    expect(offerBuyPrice(run('runeguard', 'fortune'), { cardId: N(0) }).cost).toBeGreaterThan(1);
  });
  it('WAR: the left-most minion gains Taunt and +10/+10 a rune at Start of Combat', () => {
    const s = run('runeguard', 'war', { ownedRunes: BASIC.slice(0, 2), board: [body('a', N(0), { health: 300 }), body('b', N(1), { health: 300 })] });
    const f = fight(s);
    expect(myBuffs(f.s, 0)).toEqual({ attack: 20, health: 20 });
    expect(myBuffs(f.s, 1)).toEqual({ attack: 0, health: 0 });
    expect(f.events.some((e) => e.type === 'keyword' && e.target === f.s.lastCombat!.initial.player[0]!.uid && e.keyword === 'T')).toBe(true);
    expect(prowess(s).board[0]!.keywords).toContain('T');
  });
  it('GENESIS: a Tier 7 Discover, locked until an Epic rune is owned', () => {
    const s = run('runeguard', 'genesis', { ownedRunes: BASIC.slice(0, 1), shop: [offer('o', N(0))] });
    expect(s.discover!.every((id) => CARD_INDEX[id]!.tier === 7)).toBe(true);
    const p = reduce(s, { type: 'discover', index: 0 });
    const c = p.hand[0]!;
    expect(c.lockedUntilEpicRune).toBe(true);
    expect(reduce(p, { type: 'play', uid: c.uid }).board.length).toBe(0);
    expect(heroPowerText(p)).toContain('(locked)');
    const open = reduce({ ...p, ownedRunes: [...p.ownedRunes!, EPIC] }, { type: 'roll' });
    expect(open.hand[0]!.lockedUntilEpicRune).toBeUndefined();
    expect(reduce(run('runeguard', 'genesis', { ownedRunes: [EPIC] }), { type: 'discover', index: 0 }).hand[0]!.lockedUntilEpicRune).toBeUndefined();
  });
  it('TIME: Start of Turn, 2 free Refreshes a rune', () => {
    const s = run('runeguard', 'time', { ownedRunes: BASIC.slice(0, 2) });
    expect(sot(s).freeRolls ?? 0).toBe((s.freeRolls ?? 0) + 4);
  });
  it('BONDS: End of Turn, one minion of each type gains +3/+3 a rune', () => {
    const s = run('runeguard', 'bonds', { ownedRunes: BASIC.slice(0, 2), board: [body('d', DRAGON), body('b', BEAST), body('n', N(0))] });
    const e = eot(s);
    expect(at(e, 'd').attack).toBe(at(s, 'd').attack + 6);
    expect(at(e, 'b').health).toBe(at(s, 'b').health + 6);
    expect(at(e, 'n').attack).toBe(at(s, 'n').attack);
  });
});

describe('HARLAN', () => {
  it('DEATH: each Avenge (5) takes 1 Gold off Buyout, in the Shop and in combat, until it is used', () => {
    const s = run('harlan', 'death', { board: frail(6), shop: [offer('o', N(0))] });
    expect(buyoutCostOf(s)).toBe(11);
    const d = die(s, 5);
    expect(buyoutCostOf(d)).toBe(10);
    expect(heroPowerText(d)).toContain('costs **10** Gold now');
    const f = reduce(fight(s, foes(s.wave, 100, 10000)).s, { type: 'resolveCombat' });
    expect(buyoutCostOf(f), 'a turn passed (1) and one Avenge (1)').toBe(9);
    expect(buyoutCostOf(use(d))).toBe(11);
  });
  it('FORTUNE: Buyout starts at 8', () => {
    expect(buyoutCostOf(run('harlan', 'fortune'))).toBe(8);
    expect(buyoutCostOf({ ...run('harlan', 'fortune'), wave: 3 })).toBe(6);
  });
  it('WAR: your minions gain +2/+2 for each card taken', () => {
    const s = run('harlan', 'war', { board: [body('a', N(0))], shop: [offer('o0', N(1)), offer('o1', N(2)), offer('o2', N(3))] });
    expect(heroPowerText(s)).toContain('**+6/+6** right now');
    const u = use(s);
    expect(stats(at(u, 'a'))).toEqual([s.board[0]!.attack + 6, s.board[0]!.health + 6]);
  });
  it('GENESIS: a plain copy of the highest-Tier minion taken; ties take the left-most', () => {
    const s = run('harlan', 'genesis', { shop: [offer('o0', KOBOLD), offer('o1', DEMON, { golden: true }), offer('o2', BEAST)] });
    const u = use(s);
    expect(u.hand.map((c) => c.cardId)).toEqual([KOBOLD, DEMON, BEAST, DEMON]);
    expect(u.hand[3]!.golden).toBe(false);
  });
  it('TIME: End of Turn takes the highest-Tier minion in the Shop for free; Buyout is unchanged; a full hand takes none', () => {
    const s = run('harlan', 'time', { embers: 0, shop: [offer('o0', KOBOLD), offer('o1', DEMON), offer('o2', BEAST)] });
    const e = eot(s);
    expect(e.hand.map((c) => c.cardId)).toEqual([DEMON]);
    expect(e.shop.map((o) => o.uid)).toEqual(['o0', 'o2']);
    expect(e.embers).toBe(0);
    const full = { ...s, hand: Array.from({ length: handCap(s) }, (_, i) => body(`h${i}`, N(i % 3))) };
    expect(eot(full).shop.length).toBe(3);
    expect(use({ ...s, embers: 20 }).hand.length).toBe(3);
  });
  it('BONDS: the Shop after a Buyout is your most common type', () => {
    const u = use(run('harlan', 'bonds', { tier: 4, board: [body('a', DRAGON), body('b', DRAGON2)], shop: [offer('o', N(0))] }));
    expect(u.shop.length).toBeGreaterThan(0);
    for (const o of u.shop) expect(defIsTribe(CARD_INDEX[o.cardId], 'dragon', u), o.cardId).toBe(true);
    // A type that is not active in this game cannot fill a Shop: an ordinary one, and the Ancient does not fire.
    const s = run('harlan', 'bonds', { tier: 4, tribes: ['beast', 'demon'], board: [body('a', DRAGON)], shop: [offer('o', N(0))] });
    const off = use(s);
    expect(off.shop.length).toBeGreaterThan(0);
    expect(off.ancients!.procs ?? 0).toBe(s.ancients!.procs ?? 0);
  });
});

describe('ODELLE', () => {
  const show = (id: AncientId, middle: string = BEAST, over: Partial<RunState> = {}): { s: RunState; p: RunState } => {
    const s = run('odelle', id, { board: [body('l', DRAGON), body('r', KOBOLD), body('x', KOBOLD2)], hand: [body('m', middle)], ...over });
    return { s, p: reduce(s, { type: 'play', uid: 'm', toIndex: 1 }) };
  };
  it('DEATH: the middle minion triggers its Echo; without one nothing more happens', () => {
    const { p } = show('death', ECHO);
    expect(p.board.length).toBe(5);
    expect(show('death').p.board.length).toBe(4);
  });
  it('FORTUNE: 1 Gold an Exhibition, up to 3 a turn', () => {
    const { s, p } = show('fortune');
    expect(p.embers).toBe(s.embers + 1);
    expect(heroPowerText(p)).toContain('**2** left this turn');
    const capped = show('fortune', BEAST);
    const c = reduce({ ...capped.s, ancients: { ...capped.s.ancients!, exhibitionGold: { wave: capped.s.wave, n: 3 } } }, { type: 'play', uid: 'm', toIndex: 1 });
    expect(c.embers).toBe(capped.s.embers);
  });
  it('WAR: the middle minion gains Ward, its neighbours do not', () => {
    const { p } = show('war');
    expect(at(p, 'm').keywords).toContain('DS');
    expect(at(p, 'l').keywords).not.toContain('DS');
  });
  it('GENESIS: the first Exhibition each turn gets a minion of a type you do not control', () => {
    const { p } = show('genesis');
    expect(p.hand.length).toBe(1);
    const got = CARD_INDEX[p.hand[0]!.cardId]!;
    const mine: (Tribe | undefined)[] = ['dragon', 'kobold', 'beast'];
    expect([got.tribe, got.tribe2].some((t) => t && t !== 'neutral' && !mine.includes(t))).toBe(true);
    const again = reduce({ ...p, hand: [body('m2', DEMON)] }, { type: 'play', uid: 'm2', toIndex: 1 });
    expect(again.hand.length).toBe(0);
  });
  it('TIME: End of Turn triggers Exhibition for each qualifying middle', () => {
    const s = run('odelle', 'time', { board: [body('l', DRAGON), body('m', BEAST), body('r', KOBOLD), body('d', DEMON)] });
    expect(heroPowerText(s)).toContain('**2** right now');
    const e = eot(s);
    expect(['l', 'm', 'r', 'd'].map((u) => at(e, u).attack - at(s, u).attack)).toEqual([1, 2, 2, 1]);
  });
  it('BONDS: Exhibition hits all your minions; without it only the three', () => {
    const gain = (r: { s: RunState; p: RunState }): number => at(r.p, 'x').attack - at(r.s, 'x').attack;
    expect(gain(show('bonds'))).toBe(1);
    expect(gain(show('war'))).toBe(0);
  });
});
