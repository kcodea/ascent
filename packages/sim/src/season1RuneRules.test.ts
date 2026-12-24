/**
 * SEASON 1 RUNES, second planner pass (set 6, owner planner board 2026-12-21): the changed runes (forks) and the eight new
 * ones, bought through the REAL `buyRune` path and played in every phase each one works in; plus Symphony, Apples and
 * Bulwark. R-S6-RUNE-RULES-01, R-S6-NEW-RUNES-01, R-S6-SYMPHONY-01.
 */
import { describe, expect, it } from 'vitest';
import { combatSide, makeRng, simulate, type BoardMinion, type CardDef, type CombatEvent, type QuestCombatMods } from '@game/core';
import { CARD_INDEX, CardDefSchema, EPIC_RUNES, RUNES, RUNE_INDEX, SETS, poolFor, runeOfferedIn } from '@game/content';
import { createRun, reduce, type Action, type BoardCard, type RunState } from './index';
import { fireShopDamaged, fireShopRally, gildMinion, raiseUndeadAuraShop, socRuneReplaysOf } from './recruit';
import { discoverOfferCard } from './discoverPick';
import { playerCombatSideState } from './reducer';
import { runeLiveStateInCombat, runeLiveStateOfRun } from './runeLiveState';

const card = (id: string, uid: string, over: Partial<BoardCard> = {}): BoardCard => {
  const c = CARD_INDEX[id]!;
  return { uid, cardId: id, tribe: c.tribe, tribe2: c.tribe2, attack: c.attack, health: c.health, keywords: [...c.keywords], golden: false, ...over } as BoardCard;
};
const act = (s: RunState, a: Action): RunState => reduce(s, a);
/** A Season 1 run holding `ids`, each bought at a forge. */
function held(ids: string[], over: Partial<RunState> = {}, keepDiscover = false): RunState {
  let s = { ...createRun(11, 'warden', 'ascent', undefined, 'set6'), phase: 'recruit', tier: 6, embers: 60, board: [], hand: [], shop: [], discover: undefined, discoverQueue: undefined } as unknown as RunState;
  for (const id of ids) {
    s = act({ ...s, embers: 60, runeforgeOffer: [id] }, { type: 'buyRune', index: 0 });
    if (!keepDiscover) s = { ...s, discover: undefined, discoverQueue: undefined };
  }
  return { ...s, embers: 60, runeProcs: undefined, ...over };
}
const PLAIN = Object.values(CARD_INDEX).filter((c) => !c.spell && !c.token && !c.universalTribe && c.tribe === 'neutral' && !c.tribe2 && c.effects.length === 0 && c.keywords.length === 0 && !c.chooseOne)
  .map((c) => c.id).filter((id) => !['sylus', 'chronos', 'yazzus', 'drummer', 'uron', 'zyff'].includes(id) && !id.startsWith('hm_'));
const P = PLAIN[0]!;
/** A plain body; each uid gets its own card id, so no three copies ever triple. */
const plain = (uid: string, over: Partial<BoardCard> = {}): BoardCard => ({ ...card(PLAIN[uid.charCodeAt(0) % PLAIN.length]!, uid), attack: 3, health: 4, ...over });
const BEAST = 'pup', UNDEAD = 'knit';
const at = (s: RunState, uid: string): BoardCard => [...s.board, ...s.hand].find((c) => c.uid === uid)!;
const gain = (s: RunState, uid: string, source: string): [number, number] =>
  (at(s, uid).buffs ?? []).filter((b) => b.source === source).reduce<[number, number]>((t, b) => [t[0] + b.attack, t[1] + b.health], [0, 0]);

const bm = (cardId: string, attack: number, health: number, over: Record<string, unknown> = {}): BoardMinion =>
  ({ cardId, attack, health, keywords: [], golden: false, ...over }) as unknown as BoardMinion;
/** The mods the REAL run threads into combat. */
const modsOf = (s: RunState): QuestCombatMods => playerCombatSideState(s).questMods!;
const fight = (p: BoardMinion[], e: BoardMinion[], mods: object, foeMods: object = {}, seed = 4) =>
  simulate(p, e, makeRng(seed), CARD_INDEX, combatSide({ tier: 6, tribes: [...SETS.set6.tribes], questMods: mods }), combatSide({ tier: 6, tribes: [...SETS.set6.tribes], questMods: foeMods }));
type Buff = Extract<CombatEvent, { type: 'buff' }>;
const buffs = (r: { events: readonly CombatEvent[] }, source: string) => r.events.filter((e): e is Buff => e.type === 'buff' && e.source === source);
const fires = (r: { events: readonly CombatEvent[] }, flag: string) => r.events.filter((e) => e.type === 'questTrigger' && e.flag === flag).length;

const COST: Record<string, [number, boolean]> = {
  s6_rune_food_chain: [3, true], s6_rune_shared_pour: [1, false], s6_rune_pack_tactics: [3, true], s6_rune_overflow: [5, true], s6_rune_twilight: [2, true],
  s6_rune_high_king: [3, true], s6_rune_night_watch: [2, true],
  s6_rune_insatiability: [6, true], s6_rune_grevlin_inc: [5, true], s6_rune_aggressive: [2, false], s6_rune_grim_fate: [3, true],
  s6_rune_discoverability: [2, true], s6_rune_smart_refreshes: [1, true], s6_rune_horned_up: [1, true], s6_rune_armored_hide: [2, false], s6_rune_fated: [3, false],
};
const NEW = ['insatiability', 'grevlin_inc', 'aggressive', 'grim_fate', 'discoverability', 'horned_up', 'armored_hide', 'fated', 'smart_refreshes'].map((x) => `s6_rune_${x}`);
const CHANGED = ['food_chain', 'shared_pour', 'pack_tactics', 'overflow', 'twilight', 'body_counting', 'deep_pockets', 'high_king', 'echoed_arrival', 'golden_handshake', 'bastion', 'bulwark_line', 'warm_up', 'grave_tithe', 'gravedigger', 'night_watch', 'requiem', 'second_wind', 'trade_in'];

describe('the Season 1 rune list', () => {
  it.each(Object.entries(COST))('%s costs %s', (id, [cost, epic]) => {
    expect(RUNE_INDEX[id]).toMatchObject({ cost });
    expect((epic ? EPIC_RUNES : RUNES).some((r) => r.id === id)).toBe(true);
  });
  it('every changed rune is offered in the season instead of its base, and the live set keeps the base', () => {
    for (const x of CHANGED) {
      expect(runeOfferedIn(RUNE_INDEX[`s6_rune_${x}`]!, 'set6'), x).toBe(true);
      expect(runeOfferedIn(RUNE_INDEX[`rune_${x}`]!, 'set6'), x).toBe(false);
      expect(runeOfferedIn(RUNE_INDEX[`s6_rune_${x}`]!, 'set5'), x).toBe(false);
    }
    for (const id of NEW) { expect(runeOfferedIn(RUNE_INDEX[id]!, 'set6'), id).toBe(true); expect(runeOfferedIn(RUNE_INDEX[id]!, 'set5'), id).toBe(false); }
  });
  it('plain player text', () => {
    for (const id of [...NEW, ...CHANGED.map((x) => `s6_rune_${x}`)]) expect(RUNE_INDEX[id]!.text, id).not.toMatch(/—|--|\bOath\b|\bclimb\b/i);
  });
});

describe('changed runes, Shop', () => {
  it('Deep Pockets: every 10 Gold spent gets a Dwarf, with no per-turn limit', () => {
    let s = held(['s6_rune_deep_pockets'], { embers: 90, shop: [] });
    const dwarves = (): number => s.hand.filter((c) => CARD_INDEX[c.cardId]!.tribe === 'dwarf' || CARD_INDEX[c.cardId]!.tribe2 === 'dwarf').length;
    let spent = 0;
    while (spent < 20) { const b = s.embers; s = act({ ...s, freeRolls: 0 }, { type: 'roll' }); spent += b - s.embers; }
    expect(dwarves()).toBe(2);
  });
  it('High King: hands over the Season 1 Brill and nothing else', () => {
    const s = held(['s6_rune_high_king']);
    expect(s.hand.map((c) => c.cardId)).toEqual(['s6_dw_brill']);
    expect(s.questFlags?.runeHighKing).toBeFalsy();
  });
  it('Echoed Arrival: only the turn\'s first Echo minion, and again next turn', () => {
    let s = held(['s6_rune_echoed_arrival'], { board: [], hand: [card('s6_grim', 'a'), card('s6_grim', 'b')] });
    s = act(s, { type: 'play', uid: 'a', toIndex: 0 });
    expect(s.runeProcs?.s6_rune_echoed_arrival).toBe(1);
    s = act(s, { type: 'play', uid: 'b', toIndex: 1 });
    expect(s.runeProcs?.s6_rune_echoed_arrival).toBe(1);
    expect(s.runeEchoedArrival).toMatchObject({ tick: 2, firstEachTurn: true });
  });
  it('Golden Handshake: +3/+2, then +6/+4, and a second copy doubles it', () => {
    const s = held(['s6_rune_golden_handshake'], { board: [plain('a'), card(UNDEAD, 'b')] });
    gildMinion(s.board[0]!, s);
    expect(gain(s, 'b', 'Golden Handshake')).toEqual([3, 2]);
    gildMinion(s.board[1]!, s);
    expect(gain(s, 'a', 'Golden Handshake')).toEqual([9, 6]);
    expect(runeLiveStateOfRun(s).handshake).toBe(2);
    expect(s.runeProcs?.s6_rune_golden_handshake).toBe(2);
    const two = held(['s6_rune_golden_handshake', 's6_rune_golden_handshake'], { board: [plain('a')] });
    gildMinion(two.board[0]!, two);
    expect(gain(two, 'a', 'Golden Handshake')).toEqual([6, 4]);
  });
  it('Warm-Up: every minion carries a Rally that banks 1 Gold for next turn (held, bought and played later)', () => {
    let s = held([], { board: [plain('a')], hand: [plain('h')] });
    s = act({ ...s, runeforgeOffer: ['s6_rune_warm_up'] }, { type: 'buyRune', index: 0 });
    expect(at(s, 'a').keywords).toContain('RL');
    expect(at(s, 'h').keywords).toContain('RL');
    s = act(s, { type: 'play', uid: 'h', toIndex: 1 });
    fireShopRally(s, at(s, 'h'));
    expect(s.bonusEmbersNextTurn).toBe(1);
    expect(s.runeProcs?.s6_rune_warm_up).toBe(1);
  });
  it('Gravedigger +3/+4, Second Wind +3/+2 to everyone, Grave Tithe 1 Gold: a Rise in the Shop', () => {
    let s = held(['s6_rune_gravedigger', 's6_rune_second_wind', 's6_rune_grave_tithe'], { board: [card(UNDEAD, 'u', { keywords: ['R'] }), card(UNDEAD, 'v'), plain('p')] });
    s = act({ ...s, hand: [card('graverobbery', 'k')] }, { type: 'play', uid: 'k', targetUid: 'u' });
    s = act(s, { type: 'resolveShopDeath' });
    expect(gain(s, 'v', 'Gravedigger')).toEqual([3, 4]);
    expect(gain(s, 'p', 'Gravedigger')).toEqual([0, 0]);
    expect(gain(s, 'p', 'Second Wind')).toEqual([3, 2]);
    expect(gain(s, 'v', 'Second Wind')).toEqual([3, 2]);
    expect(s.bonusEmbersNextTurn).toBe(1);
  });
  it('Requiem: every Aura rise pays, with no cap', () => {
    const s = held(['s6_rune_requiem'], { board: [card(UNDEAD, 'u')] });
    for (let i = 0; i < 8; i++) raiseUndeadAuraShop(s, 1);
    expect(gain(s, 'u', 'Requiem')).toEqual([8, 8]);
  });
  it('Trade-In: the 3rd sale makes the next card free, once a turn, credited to the rune', () => {
    let s = held(['s6_rune_trade_in'], { board: ['a', 'b', 'c', 'd', 'e', 'f'].map((u) => plain(u)), shop: [{ uid: 'o', cardId: BEAST }, { uid: 'o2', cardId: BEAST }] });
    for (const u of ['a', 'b']) s = act(s, { type: 'sell', uid: u });
    expect(s.nextCardFree ?? 0).toBe(0);
    for (const u of ['c', 'd', 'e', 'f']) s = act(s, { type: 'sell', uid: u });
    expect(s.nextCardFree).toBe(1);
    const gold = s.embers;
    s = act(s, { type: 'buy', uid: 'o' });
    expect(s.embers).toBe(gold);
    expect(s.runeProcs?.s6_rune_trade_in).toBe(2); // armed, then spent
    s = act(s, { type: 'buy', uid: 'o2' });
    expect(s.embers).toBeLessThan(gold);
  });
  it('Bastion has a Shop twin; Bulwark Line and Night Watch (combat only, R-NIGHTWATCH-ONGOING-01) have none', () => {
    const s = held(['s6_rune_bastion', 's6_rune_night_watch', 's6_rune_bulwark_line'], { board: [plain('a', { keywords: ['DS'] }), card(UNDEAD, 'w'), plain('c')] });
    const reps = socRuneReplaysOf(s);
    expect(reps.map((r) => r.id).sort()).toEqual(['s6_rune_bastion']);
    for (const r of reps) r.fire(s);
    expect(at(s, 'a').keywords).toEqual(['DS', 'RW']);
    expect(at(s, 'w').keywords).toEqual(['DS']);
    expect(at(s, 'c').keywords).toEqual([]);
  });
});

describe('changed runes, combat (the mods come from the real run)', () => {
  it('Golden Handshake: carries the run\'s level in and the new one out, either side', () => {
    const s = held(['s6_rune_golden_handshake'], { season1HandshakeImproves: 1 });
    const mods = { ...modsOf(s), ancientTimeGild: { label: 'Ancient of Time' } };
    const r = fight([bm(P, 1, 50), bm(P, 1, 50)], [bm(P, 0, 5000)], mods);
    expect(buffs(r, 'Golden Handshake').map((b) => [b.attack, b.health])).toEqual([[6, 4], [6, 4]]);
    expect(r.playerShoutCarry?.season1HandshakeImproves).toBe(2);
    expect(runeLiveStateInCombat(runeLiveStateOfRun(s), { triggers: { runeGoldenHandshake: 1 }, deaths: 0 }).handshake).toBe(2);
    const foe = fight([bm(P, 0, 5000)], [bm(P, 1, 50)], {}, mods);
    expect(buffs(foe, 'Golden Handshake')).toHaveLength(1);
  });
  it('Bastion: the 2 left-most get Ward, a Warded one gets Resilient Ward', () => {
    const r = fight([bm(P, 1, 50, { keywords: ['DS'] }), bm(P, 1, 50), bm(P, 1, 50)], [bm(P, 0, 5000)], modsOf(held(['s6_rune_bastion'])));
    const id = (i: number) => r.initial.player[i]!.uid;
    expect(r.events.filter((e) => e.type === 'keyword' && e.keyword === 'RW').map((e) => (e as { target: string }).target)).toEqual([id(0)]);
    expect(r.events.filter((e) => e.type === 'shieldUp').map((e) => (e as { target: string }).target)).toEqual([id(1)]);
  });
  it('Bulwark Line: a lost Ward gives another minion one, 3 times', () => {
    const mods = modsOf(held(['s6_rune_bulwark_line']));
    const r = fight([bm(P, 0, 5000, { keywords: ['DS'] }), bm(P, 0, 5000), bm(P, 0, 5000)], [bm(P, 1, 5000), bm(P, 1, 5000)], mods);
    expect(fires(r, 'runeBulwarkLine')).toBe(3);
    expect(r.events.filter((e) => e.type === 'shieldUp')).toHaveLength(3);
  });
  it('Warm-Up: the board brings its granted Rally, and a swing banks 1 Gold', () => {
    let s = held([], { board: [plain('a', { attack: 9 })] });
    s = act({ ...s, runeforgeOffer: ['s6_rune_warm_up'] }, { type: 'buyRune', index: 0 });
    const side = playerCombatSideState(s);
    expect(side.questMods!.season1Runes).toEqual({ runeWarmUp: true });
    const r = fight([bm(P, 9, 50, { keywords: ['RL'], grantedEffects: at(s, 'a').grantedEffects })], [bm(P, 0, 9)], side.questMods!);
    expect(r.playerBonusGold).toBe(1);
  });
  it('Night Watch: every Spear Warden gets Rise', () => {
    const r = fight([bm(UNDEAD, 1, 50), bm(UNDEAD, 1, 50), bm(P, 1, 50)], [bm(P, 0, 5000)], modsOf(held(['s6_rune_night_watch'])));
    expect(r.events.filter((e) => e.type === 'keyword' && e.keyword === 'R')).toHaveLength(2);
    expect(r.initial.player).toHaveLength(3);
  });
  it('Night Watch: a Spear Warden summoned mid-fight has Rise, Rises once, and never again (either side)', () => {
    const mods = modsOf(held(['s6_rune_night_watch']));
    // The Echo summons a Spear Warden; the wall kills everything that lands beside it.
    const echo = [{ on: 'onDeath', do: 'deathrattleSummon', params: { tokenId: UNDEAD, count: 1 } }];
    const mine = [bm(P, 1, 1, { grantedEffects: echo as never })];
    const foe = [bm(P, 50, 50000)];
    for (const enemy of [false, true]) {
      const r = enemy ? fight(foe, mine, {}, mods) : fight(mine, foe, mods);
      const sum = r.events.filter((e) => e.type === 'summon' && e.minion.cardId === UNDEAD);
      expect(sum, String(enemy)).toHaveLength(1);
      const w = (sum[0] as { minion: { uid: string; keywords: string[] } }).minion;
      expect(w.keywords).toContain('R');
      const back = r.events.filter((e) => e.type === 'reborn' && e.target === w.uid);
      expect(back).toHaveLength(1);
      expect((back[0] as { keywords: string[] }).keywords).not.toContain('R');
    }
    // Without the rune the same Warden stays dead.
    expect(fight(mine, foe, {}).events.some((e) => e.type === 'reborn')).toBe(false);
  });
  it('Night Watch: Twilight does not give a second Rise', () => {
    const r = fight([bm(UNDEAD, 1, 50)], [bm(P, 900, 50000)], modsOf(held(['s6_rune_night_watch', 's6_rune_twilight'])));
    expect(r.events.filter((e) => e.type === 'keyword' && e.keyword === 'R')).toHaveLength(1);
    expect(r.events.filter((e) => e.type === 'reborn')).toHaveLength(1);
  });
  it('Grave Tithe pays per Rise, Second Wind gives everyone +3/+2 for good', () => {
    const r = fight([bm(P, 0, 1, { keywords: ['R', 'T'], sourceUid: 'x' }), bm(P, 0, 1, { keywords: ['R', 'T'], sourceUid: 'y' }), bm(P, 0, 9000, { sourceUid: 'z' })], [bm(P, 900, 90000)], modsOf(held(['s6_rune_grave_tithe', 's6_rune_second_wind'])));
    expect(fires(r, 'runeGraveTithe')).toBe(2);
    expect(r.playerBonusGold).toBe(2);
    expect(r.playerPermaBuffs?.filter((b) => b.sourceUid === 'z').reduce((t, b) => [t[0]! + b.attack, t[1]! + b.health], [0, 0])).toEqual([6, 4]);
  });
  it('Requiem: no cap', () => {
    const mods = modsOf(held(['s6_rune_requiem'], { requiemUsedThisTurn: 5 }));
    const r = fight([...Array(6)].map(() => bm('s6_u_gulaag', 0, 1)).concat(bm(UNDEAD, 0, 9000)), [bm(P, 900, 90000)], mods);
    expect(fires(r, 'runeRequiem')).toBeGreaterThanOrEqual(6);
  });
});

describe('new runes', () => {
  it('Insatiability: a Devour Soul, and it feeds two', () => {
    let s = held(['s6_rune_insatiability']);
    expect(s.hand.map((c) => c.cardId)).toEqual(['devour']);
    s = { ...s, board: [plain('x', { attack: 7, health: 9 }), plain('a'), plain('b'), plain('c')], hand: [card('devour', 'd')] };
    s = act(s, { type: 'play', uid: 'd', targetUid: 'x' });
    const fed = ['a', 'b', 'c'].filter((u) => gain(s, u, 'Devour Soul')[0] === 7);
    expect(fed).toHaveLength(2);
    expect([s.devourFx!.toUid, ...s.devourFx!.alsoTo!].sort()).toEqual(fed);
  });
  it('Grevlin Incorporated: a Grevlin that bites every 2 Sells, and a full meter never pays on the pick', () => {
    let s = held([], { board: [card('dm_grevlin', 'g', { soldProgress: 2 }), plain('a'), plain('b'), plain('c')], shop: [{ uid: 'o', cardId: BEAST }, { uid: 'o2', cardId: BEAST }, { uid: 'o3', cardId: BEAST }] });
    s = act({ ...s, runeforgeOffer: ['s6_rune_grevlin_inc'] }, { type: 'buyRune', index: 0 });
    expect(s.hand.some((c) => c.cardId === 'dm_grevlin')).toBe(true);
    expect(at(s, 'g').soldProgress).toBe(1);
    s = act(s, { type: 'sell', uid: 'a' });
    expect(s.shop).toHaveLength(2);
    s = act(s, { type: 'sell', uid: 'b' });
    expect(s.shop).toHaveLength(2);
    s = act(s, { type: 'sell', uid: 'c' });
    expect(s.shop).toHaveLength(1);
  });
  it('Grim Fate: the Season 1 Grim with Rise', () => {
    const s = held(['s6_rune_grim_fate']);
    expect(s.hand).toHaveLength(1);
    expect(s.hand[0]).toMatchObject({ cardId: 's6_grim' });
    expect(s.hand[0]!.keywords).toContain('R');
  });
  it('Discoverability: opens a Shop spell Discover, shows and gives cards that cast twice', () => {
    let s = held(['s6_rune_discoverability'], {}, true);
    expect(s.discover?.length).toBeGreaterThan(0);
    for (const id of s.discover!) expect(CARD_INDEX[id]!.spell).toBe(true);
    expect(discoverOfferCard(s, 0)!.extraCasts).toBe(1);
    s = act(s, { type: 'discover', index: 0 });
    expect(s.hand[0]!.extraCasts).toBe(1);
    // A Discovered minion is untouched, and the spell really lands twice.
    expect(discoverOfferCard({ ...s, discover: [BEAST] } as RunState, 0)!.extraCasts).toBeUndefined();
    s = act({ ...s, board: [plain('a')], hand: [card('bulwark', 'b', { cardId: 's6_bulwark', extraCasts: 1 })] }, { type: 'play', uid: 'b', targetUid: 'a' });
    expect(at(s, 'a').health).toBe(6);
  });
  it('Horned Up: a Beast attack gives every Beast +3 Attack, both phases, not other types', () => {
    const s = held(['s6_rune_horned_up'], { board: [card(BEAST, 'r', { keywords: ['RL'], grantedEffects: [{ on: 'onAttack', do: 'rallyGoldNextTurn', params: { gold: 1, fixed: true } }] }), card(BEAST, 'q'), plain('p')] });
    fireShopRally(s, at(s, 'r'));
    expect([gain(s, 'r', 'Horned Up'), gain(s, 'q', 'Horned Up'), gain(s, 'p', 'Horned Up')]).toEqual([[3, 0], [3, 0], [0, 0]]);
    const r = fight([bm(BEAST, 1, 900), bm(BEAST, 0, 900), bm(P, 0, 900)], [bm(P, 0, 1)], modsOf(s));
    expect(buffs(r, 'Horned Up').map((b) => [b.target, b.attack])).toEqual([[r.initial.player[0]!.uid, 3], [r.initial.player[1]!.uid, 3]]);
  });
  it('Aggressive + Armored Hide: two hits of 1, +3/+3 each, and every hit wakes the Hide, both phases', () => {
    const s = held(['s6_rune_aggressive', 's6_rune_armored_hide'], { board: [card(BEAST, 'r', { health: 1, keywords: ['RL'], grantedEffects: [{ on: 'onAttack', do: 'rallyGoldNextTurn', params: { gold: 1, fixed: true } }] }), plain('p')] });
    const a0 = at(s, 'r').attack;
    fireShopRally(s, at(s, 'r'));
    expect([at(s, 'r').attack - a0, at(s, 'r').health]).toEqual([10, 1 - 2 + 6 + 4]);
    const r = fight([bm(BEAST, 1, 1)], [bm(P, 0, 9)], modsOf(s));
    expect([fires(r, 'runeAggressive'), fires(r, 'runeArmoredHide')]).toEqual([2, 2]);
    expect(r.events.some((e) => e.type === 'death' && e.target === r.initial.player[0]!.uid)).toBe(false);
    expect(buffs(r, 'Armored Hide').map((b) => [b.attack, b.health])).toEqual([[2, 2], [2, 2]]);
  });
  it('Armored Hide: only Beasts', () => {
    const s = held(['s6_rune_armored_hide'], { board: [card(BEAST, 'r'), plain('p')] });
    fireShopDamaged(s, at(s, 'r'), 1); fireShopDamaged(s, at(s, 'p'), 1);
    expect([gain(s, 'r', 'Armored Hide'), gain(s, 'p', 'Armored Hide')]).toEqual([[2, 2], [0, 0]]);
    const r = fight([bm(P, 1, 50)], [bm(P, 1, 9)], modsOf(s));
    expect(fires(r, 'runeArmoredHide')).toBe(0);
  });
  it('Fated: a Shop spell gives one minion of each type +2/+3', () => {
    let s = held(['s6_rune_fated'], { board: [card(BEAST, 'b1'), card(BEAST, 'b2'), card(UNDEAD, 'u'), plain('p')], hand: [card('s6_bulwark', 'x')] });
    s = act(s, { type: 'play', uid: 'x', targetUid: 'p' });
    expect(gain(s, 'u', 'Fated')).toEqual([2, 3]);
    expect(['b1', 'b2'].filter((u) => gain(s, u, 'Fated')[0] === 2)).toHaveLength(1);
    expect(gain(s, 'p', 'Fated')).toEqual([0, 0]);
  });
  it('Fated in combat, off a Shop spell cast there', () => {
    const cards: Record<string, CardDef> = { ...CARD_INDEX, fated_caster: { id: 'fated_caster', name: 'Caster', tribe: 'neutral', tier: 1, attack: 1, health: 300, keywords: ['RL'], effects: [{ on: 'onAttack', do: 'rallyCastNamedSpell', params: { spellId: 'growth' } }], text: '' } };
    const side = (questMods: object) => combatSide({ tier: 6, tribes: [...SETS.set6.tribes], poolIds: ['growth'], questMods });
    const r = simulate([bm('fated_caster', 1, 300), bm(BEAST, 0, 900), bm(BEAST, 0, 900), bm(UNDEAD, 0, 900)], [bm(P, 0, 1)], makeRng(4), cards, side(modsOf(held(['s6_rune_fated']))), side({}));
    expect(r.events.filter((e) => e.type === 'spellcast' && e.side === 'player')).toHaveLength(1);
    expect(buffs(r, 'Fated').map((b) => [b.attack, b.health])).toEqual([[2, 3], [2, 3]]);
  });
});

describe('Symphony, Apples, Bulwark', () => {
  const TALLY = 's6_n_symphony_played';
  it('is a drawable Tier 3 Neutral 3/3', () => {
    expect(CARD_INDEX['s6_n_symphony']).toMatchObject({ name: 'Symphony', tribe: 'neutral', tier: 3, attack: 3, health: 3 });
    expect(() => CardDefSchema.parse(CARD_INDEX['s6_n_symphony'])).not.toThrow();
    expect(poolFor('set6').buyable.some((c) => c.id === 's6_n_symphony')).toBe(true);
    expect(poolFor('set5').all.some((c) => c.id === 's6_n_symphony')).toBe(false);
  });
  const band = (): BoardCard[] => [card(BEAST, 'b1'), card(BEAST, 'b2'), card(UNDEAD, 'u'), card('dw_brill', 'd', { cardId: 's6_dw_brill' }), plain('p')];
  const total = (s: RunState): number => s.board.reduce((t, c) => t + gain(s, c.uid, 'Symphony')[0], 0);
  it('gives 3 different types +2/+2, then +4/+4, and Gilded doubles the total', () => {
    let s = held([], { board: band(), hand: [card('s6_n_symphony', 's1'), card('s6_n_symphony', 's2', { golden: true })] });
    s = act(s, { type: 'play', uid: 's1', toIndex: 5 });
    expect(['b1', 'b2'].filter((u) => gain(s, u, 'Symphony')[0] === 2)).toHaveLength(1);
    expect([gain(s, 'u', 'Symphony'), gain(s, 'd', 'Symphony'), gain(s, 'p', 'Symphony')]).toEqual([[2, 2], [2, 2], [0, 0]]);
    expect(s.cardBuffs?.[TALLY]).toEqual({ attack: 2, health: 2 });
    s = act(s, { type: 'play', uid: 's2', toIndex: 6 });
    expect(total(s)).toBe(6 + 3 * 8);
    expect(s.cardBuffs?.[TALLY]).toEqual({ attack: 4, health: 4 });
  });
  it('Apples: this Shop +2/+3, or 2 minions +1/+2', () => {
    const a = CARD_INDEX['s6_apples']!;
    expect(a.chooseOne!.map((c) => c.effects[0]!.params)).toEqual([{ attack: 2, health: 3 }, { count: 2, attack: 1, health: 2 }]);
    expect(CARD_INDEX['s6_bulwark']!.text).toBe('Give a minion **+1 Health** and **Taunt**.');
  });
});
