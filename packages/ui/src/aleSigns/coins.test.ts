import { afterEach, describe, expect, it, vi } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { FireBuf } from '../felFire/fireMesh';
import { spellCastMoment } from '../choreo/recruitMoments';
import { type CoinCast, coinEnd, coinHits, coinsFor, COINS_MAX, coinWorth, counterKick, drawCoins } from './coinDraw';
import { isGoldenAle, payCoins, printedGold } from './coinFx';
import { dropGoldHold, holdGold, landGold, shownGold } from './goldHold';
import { SignBuf } from './signMesh';

/** R-FX-GOLDEN-ALE-01: the sign on the mug pays out, a coin for each Gold, into the Gold counter. */
describe('the coins', () => {
  it('one for each Gold: 2 plain, 4 with Edward Keg-hands, 6 Gilded, and never more than the cap', () => {
    expect([0, 2, 4, 6, 50].map(coinsFor)).toEqual([0, 2, 4, 6, COINS_MAX]);
    expect(coinHits(2)).toEqual([560, 640]);
    expect(coinHits(4)).toEqual([560, 620, 680, 740]);
    for (const n of [5, 6, 8]) expect(coinHits(n)[n - 1]).toBeCloseTo(800);
  });
  it('are worth exactly the Gold gained between them', () => {
    for (const gold of [1, 2, 4, 6, 9, 20, 51]) { const w = coinWorth(gold, coinsFor(gold)); expect(w.reduce((a, b) => a + b, 0)).toBe(gold); expect(Math.min(...w)).toBeGreaterThan(0); }
  });
  it('reads its Gold off the card, the Season 1 copy included', () => {
    expect(printedGold('wo_mine')).toBe(2);
    expect(CARD_INDEX.wo_mine?.text).toContain('2 Gold');
    expect([isGoldenAle('wo_mine'), isGoldenAle('wo_reinforcement'), isGoldenAle(null)]).toEqual([true, false, false]);
  });
  it('travel with the cast, whoever repeats it', () => {
    expect(spellCastMoment('wo_mine', { x: 1, y: 2 }, [], 3, { gold: 4 })).toMatchObject({ casts: 3, coins: { gold: 4 } });
    expect(spellCastMoment('growth', { x: 1, y: 2 })).not.toHaveProperty('coins');
  });
});

const cast = (over: Partial<CoinCast> = {}): CoinCast => ({ x: 800, y: 378, n: 2, to: { x: 1452, y: 470 }, rx: 64, seed: 0, ...over });
const shot = (t: number, c = cast()): { signs: SignBuf; under: FireBuf } => { const signs = new SignBuf(), under = new FireBuf(2600); drawCoins(signs, under, t, c); return { signs, under }; };
describe('the picture', () => {
  it('draws the same frame from the same time, and nothing that is not a number', () => {
    for (const c of [cast(), cast({ n: 6 }), cast({ to: null }), cast({ n: 0, to: null }), cast({ x: 1452, y: 470 })]) for (let t = 0; t <= 1300; t += 20) {
      const a = shot(t, c), b = shot(t, c);
      expect(a.signs.v.subarray(0, a.signs.n * 16).every(Number.isFinite) && a.under.v.subarray(0, a.under.n * 20).every(Number.isFinite)).toBe(true);
      expect(a.signs.v).toEqual(b.signs.v); expect(a.under.n).toBe(b.under.n);
    }
  });
  it('one sign, then a coin for each Gold, then nothing', () => {
    expect(shot(200).signs.n).toBe(2); // its light and its body
    expect(shot(450).signs.n).toBe(4);
    expect(shot(450, cast({ n: 4 })).signs.n).toBe(8);
    const end = shot(coinEnd(cast()));
    expect(end.signs.n).toBe(0);
    expect(coinEnd(cast())).toBeLessThanOrEqual(1050);
  });
  it('never darkens the board: every picture under the minions adds light', () => {
    for (let t = 0; t < 1100; t += 20) { const { under } = shot(t); for (let i = 0; i < under.n; i++) expect(under.v[i * 20 + 4]).not.toBe(9); } // 9 = the shadow
  });
  it('a coin stops at the counter\'s rim and never covers its number', () => {
    for (let t = 300; t < 640; t += 4) { const { signs } = shot(t); for (let i = 0; i < signs.n; i++) expect(Math.hypot(signs.v[i * 16]! - 1452, signs.v[i * 16 + 1]! - 470)).toBeGreaterThan(64 * 0.7); }
  });
  it('with no counter the coins stay near where the Ale was cast, and melt', () => {
    const c = cast({ to: null });
    for (let t = 320; t < coinEnd(c); t += 20) { const { signs } = shot(t, c); for (let i = 0; i < signs.n; i++) expect(Math.hypot(signs.v[i * 16]! - c.x, signs.v[i * 16 + 1]! - c.y)).toBeLessThan(80); }
    expect(shot(coinEnd(c), c).signs.n).toBe(0);
  });
  it('leaves the counter at its own size', () => { expect(counterKick(0)).toBeCloseTo(1.2); expect(counterKick(520)).toBeCloseTo(1, 2); });
});

describe('the number on the counter', () => {
  afterEach(() => { dropGoldHold(); vi.useRealTimers(); });
  it('counts the coins in, and is only ever too low', () => {
    holdGold(8, 2);
    expect(shownGold(8)).toBe(6);
    landGold(1); expect(shownGold(8)).toBe(7);
    landGold(1); expect(shownGold(8)).toBe(8);
    landGold(5); expect(shownGold(8)).toBe(8);
  });
  it('shows the truth the moment anything else moves the Gold', () => {
    holdGold(8, 2);
    expect(shownGold(5)).toBe(5); expect(shownGold(11)).toBe(11);
  });
  it('holds two casts in the air at once, but not one that a purchase has overtaken', () => {
    holdGold(8, 2); holdGold(10, 2); expect(shownGold(10)).toBe(6);
    holdGold(9, 2); expect(shownGold(9)).toBe(7);
  });
  it('never sticks: a cast whose coins never come lets go on its own', () => {
    vi.useFakeTimers();
    holdGold(8, 2); vi.advanceTimersByTime(6000);
    expect(shownGold(8)).toBe(8);
  });
  it('lets go at once when the coins cannot be drawn, and the plain cast plays', () => {
    holdGold(8, 2);
    expect(payCoins({ x: 0, y: 0 }, { gold: 2, held: true })).toBeNull();
    expect(shownGold(8)).toBe(8);
  });
});
