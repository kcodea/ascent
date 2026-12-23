/** SMART REFRESHES (Season 1 Epic, R-S6-SMART-REFRESH-01): "Your Refreshes are occasionally helpful." Through the real `buyRune` + `roll`. */
import { describe, expect, it } from 'vitest';
import { CARD_INDEX, GIFT_IDS } from '@game/content';
import { SMART_REFRESH } from '@game/core';
import { createRun, reduce, type BoardCard, type RunState } from './index';
import { poolOf } from './cardPool';
import { helpfulRefresh, runeRewardMinions, type HelpfulKind } from './helpfulRefresh';
import { defIsTribe, hasBattlecry } from './recruit';

const ID = 's6_rune_smart_refreshes';
const card = (id: string, uid: string, over: Partial<BoardCard> = {}): BoardCard => {
  const c = CARD_INDEX[id]!;
  return { uid, cardId: id, tribe: c.tribe, tribe2: c.tribe2, attack: c.attack, health: c.health, keywords: [...c.keywords], golden: false, ...over } as BoardCard;
};
function start(seed: number, over: Partial<RunState> = {}, copies = 1): RunState {
  let s = { ...createRun(seed, 'warden', 'ascent', undefined, 'set6'), phase: 'recruit', tier: 4, embers: 60, board: [], hand: [] } as unknown as RunState;
  for (let i = 0; i < copies; i++) s = reduce({ ...s, runeforgeOffer: [ID] }, { type: 'buyRune', index: 0 });
  return { ...s, embers: 60, runeProcs: undefined, ...over };
}
const roll = (s: RunState): RunState => reduce({ ...s, embers: 60 }, { type: 'roll' });
const minions = (s: RunState) => s.shop.filter((o) => !CARD_INDEX[o.cardId]!.spell);
/** Refreshes until the outcome is `kind`, over many seeds. Each visit is one real Refresh. */
function until(kind: HelpfulKind, over: (s: RunState) => Partial<RunState>, ok: (s: RunState) => boolean = () => true): RunState {
  for (let seed = 1; seed < 60; seed++) {
    let s = start(seed); s = { ...s, ...over(s) };
    for (let i = 0; i < 12; i++) { const n = s.helpfulRefresh?.shown?.n ?? 0; s = roll(s); if ((s.helpfulRefresh?.shown?.n ?? 0) > n && s.helpfulRefresh!.last === kind && ok(s)) return s; }
  }
  throw new Error(`never saw ${kind}`);
}
const buyable = (s: RunState, f: (id: string) => boolean = () => true) => poolOf(s).buyable.filter((c) => !c.spell && !c.ruby && f(c.id));
const special = (id: string) => CARD_INDEX[id]!.token || CARD_INDEX[id]!.tier === 7;

describe('Smart Refreshes', () => {
  it('without the rune nothing changes; with it about 1 in 4 helps, never more than 6 apart, never the same twice in a row', () => {
    let plain = createRun(3, 'warden', 'ascent', undefined, 'set6'); plain = roll({ ...plain, phase: 'recruit' } as RunState);
    expect(plain.helpfulRefresh).toBeUndefined();
    let helped = 0, gap = 0; const N = 1200; let s = start(5); let last: string | undefined;
    for (let i = 0; i < N; i++) {
      const n = s.helpfulRefresh?.shown?.n ?? 0; s = roll(s); gap++;
      if ((s.helpfulRefresh?.shown?.n ?? 0) > n) { helped++; expect(gap).toBeLessThanOrEqual(6); gap = 0; expect(s.helpfulRefresh!.last).not.toBe(last); last = s.helpfulRefresh!.last; }
    }
    // 1 in 4 with a certain 6th is one every 3.3 Refreshes.
    expect(helped / N).toBeGreaterThan(0.26); expect(helped / N).toBeLessThan(0.35);
  });
  it('a second copy doubles the odds and is certain by the 3rd', () => {
    let s = start(9, {}, 2), gap = 0;
    for (let i = 0; i < 200; i++) { const n = s.helpfulRefresh?.shown?.n ?? 0; s = roll(s); gap++; if ((s.helpfulRefresh?.shown?.n ?? 0) > n) gap = 0; expect(gap).toBeLessThan(3); }
  });
  it('Triple Finder: the third copy of a pair you hold', () => {
    const s = until('triple', (r) => { const id = buyable(r, (x) => CARD_INDEX[x]!.tier === 2)[0]!.id; return { board: [card(id, 'a')], hand: [card(id, 'b')] }; });
    expect(s.shop.some((o) => o.cardId === s.board[0]!.cardId && o.contraband)).toBe(true);
  });
  it('Mirror: plain copies of your board', () => {
    const s = until('mirror', (r) => ({ board: buyable(r).slice(0, 7).map((c, i) => card(c.id, `m${i}`, { attack: 50, golden: true })) }));
    const mine = new Set(s.board.map((c) => c.cardId));
    for (const o of minions(s)) if (!special(o.cardId)) { expect(mine.has(o.cardId)).toBe(true); expect(o.golden).toBeUndefined(); }
  });
  it('Kin, High Shelf and Shout fill the whole row', () => {
    const kin = until('kin', (r) => ({ board: buyable(r, (x) => CARD_INDEX[x]!.tribe === r.tribes[0] && !CARD_INDEX[x]!.tribe2).slice(0, 3).map((c, i) => card(c.id, `k${i}`)) }));
    const t = kin.helpfulRefresh!.shown!.tribe!;
    for (const o of minions(kin)) if (!special(o.cardId)) expect(defIsTribe(CARD_INDEX[o.cardId], t, kin)).toBe(true);
    const shelf = until('shelf', () => ({}));
    for (const o of minions(shelf)) if (!special(o.cardId)) expect(CARD_INDEX[o.cardId]!.tier).toBe(shelf.tier + 1);
    const shout = until('shout', () => ({}));
    for (const o of minions(shout)) if (!special(o.cardId)) expect(hasBattlecry(CARD_INDEX[o.cardId]!)).toBe(true);
  });
  it('Blessed: each of the five bonuses is really on the row and is bought', () => {
    const got = (b: string) => until('blessed', () => ({}), (s) => s.helpfulRefresh!.shown!.bonus === b);
    const stats = got('stats'); for (const o of minions(stats)) expect(o.buffs?.find((x) => x.source === 'Smart Refreshes')).toMatchObject({ attack: 4, health: 4 });
    for (const [b, kw] of [['ward', 'DS'], ['rise', 'R']] as const) {
      const s = got(b); for (const o of minions(s)) expect([...CARD_INDEX[o.cardId]!.keywords, ...(o.keywords ?? [])]).toContain(kw);
      const bought = reduce({ ...s, embers: 60 }, { type: 'buy', uid: minions(s)[0]!.uid });
      expect(bought.hand.at(-1)!.keywords).toContain(kw);
    }
    expect(minions(got('gilded')).filter((o) => o.golden)).toHaveLength(1);
    const cheap = got('cheap'); const before = cheap.embers;
    expect(before - reduce(cheap, { type: 'buy', uid: minions(cheap)[0]!.uid }).embers).toBe(2);
  });
  it('the extras: a Tier 7 minion, rarely a rune-only minion, and a free Gift in the spell slot', () => {
    let s = start(21), helped = 0, t7 = 0, rune = 0, gift = 0;
    const rewards = new Set(runeRewardMinions(s).map((c) => c.id));
    expect(rewards.size).toBeGreaterThan(10);
    for (const id of rewards) expect(CARD_INDEX[id]!.tribe === 'neutral' || s.tribes.includes(CARD_INDEX[id]!.tribe) || s.tribes.includes(CARD_INDEX[id]!.tribe2!)).toBe(true);
    for (let i = 0; i < 6000; i++) {
      const n = s.helpfulRefresh?.shown?.n ?? 0; s = roll(s); if ((s.helpfulRefresh?.shown?.n ?? 0) === n) { expect(s.shop.some((o) => rewards.has(o.cardId))).toBe(false); continue; }
      helped++; if (s.shop.some((o) => CARD_INDEX[o.cardId]!.tier === 7)) t7++; if (s.shop.some((o) => rewards.has(o.cardId))) rune++; if (s.spell && GIFT_IDS.includes(s.spell.cardId)) gift++;
    }
    expect(Math.abs(t7 / helped - SMART_REFRESH.tier7Chance)).toBeLessThan(0.04);
    expect(Math.abs(rune / helped - SMART_REFRESH.rewardChance)).toBeLessThan(0.025);
    expect(Math.abs(gift / helped - SMART_REFRESH.giftChance)).toBeLessThan(0.05);
  });
  it('a rune-only minion and a Gift can both be bought', () => {
    let s = start(33);
    for (let i = 0; i < 4000; i++) { s = roll(s); if (s.spell && GIFT_IDS.includes(s.spell.cardId)) break; }
    const gift = s.spell!; const b = reduce(s, { type: 'buy', uid: gift.uid });
    expect(b.hand.at(-1)!.cardId).toBe(gift.cardId); expect(b.embers).toBe(s.embers);
    const r = runeRewardMinions(s)[0]!.id; const t = reduce({ ...s, shop: [{ uid: 'x', cardId: r }] }, { type: 'buy', uid: 'x' });
    expect(t.hand.at(-1)!.cardId).toBe(r);
  });
  it('keeps the pool honest, leaves kept offers and the Shop\'s own buffs alone', () => {
    let s = start(41);
    const total = (r: RunState) => Object.values(r.pool).reduce((a, b) => a + b, 0) + minions(r).filter((o) => o.cardId in r.pool).length;
    const t0 = total(s);
    for (let i = 0; i < 400; i++) { s = roll(s); expect(total(s)).toBe(t0); }
    const kept = { ...s.shop[0]!, kept: true }; const one = { ...structuredClone(s), helpfulRefresh: { misses: 5 }, shop: [kept, ...s.shop.slice(1).map((o) => ({ ...o, atk: 2, hp: 2 }))] } as RunState;
    helpfulRefresh(one);
    expect(one.shop[0]).toMatchObject({ uid: kept.uid, cardId: kept.cardId });
    for (const o of one.shop.slice(1)) expect(o.atk).toBeGreaterThanOrEqual(2);
  });
  it('a Muster or Candle Refresh neither helps nor counts, and the same seed gives the same Shop', () => {
    const c = start(7, { runeGuidingCandle: { count: 1, tier: 6, left: 1 }, helpfulRefresh: { misses: 5 } });
    expect(roll(c).helpfulRefresh).toEqual({ misses: 5 });
    const m = start(7, { runeMuster: 1, board: [card('pup', 'p')], helpfulRefresh: { misses: 5 } });
    expect(roll(m).helpfulRefresh).toEqual({ misses: 5 });
    const s = start(7, { helpfulRefresh: { misses: 5 } });
    expect(roll(s).shop).toEqual(roll(structuredClone(s)).shop);
    expect(roll(s).runeProcs?.[ID]).toBe(1);
  });
  it('records the changed offers as they were drawn, and lets go of them on the next ordinary Refresh', () => {
    for (let seed = 1; seed < 25; seed++) {
      const s = start(seed); const a: RunState = structuredClone({ ...s, helpfulRefresh: { misses: 5 } });
      const drawn = new Map([...a.shop, ...(a.spell ? [a.spell] : [])].map((o) => [o.uid, structuredClone(o)]));
      helpfulRefresh(a);
      const now = [...a.shop, ...(a.spell ? [a.spell] : [])];
      const was = a.helpfulRefresh!.was ?? [];
      const changed = now.filter((o) => JSON.stringify(o) !== JSON.stringify(drawn.get(o.uid))).map((o) => o.uid);
      expect(was.map((o) => o.uid)).toEqual(changed);
      for (const o of was) expect(o).toEqual(drawn.get(o.uid));
    }
    let s = roll(start(7, { helpfulRefresh: { misses: 5 } }));
    expect(s.helpfulRefresh!.was?.length).toBeGreaterThan(0);
    while (s.helpfulRefresh!.misses === 0) s = roll(s);
    expect(s.helpfulRefresh!.was).toBeUndefined();
  });
});
