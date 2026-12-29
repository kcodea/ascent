import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FireBuf } from '../felFire/fireMesh';
import { type CoinPose, coinAt, COUNTER_R, drawLight, FOUNTAIN, FOUNTAIN_KICK_MS, FOUNTAIN_MAX, fountainCoins, fountainEnd, fountainKick, FRAMES, numberKick, throwCoins } from './fountainDraw';
import { playGoldFountain } from './fountainFx';

const src = (f: string): string => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const pose = (): CoinPose => ({ x: 0, y: 0, r: 0, rot: 0, frame: 0, front: false, glint: 0 });

/** R-FX-GOLD-FOUNTAIN-01: coins leap out of the Gold counter and fall. */
describe('the Gold counter\'s fountain', () => {
  it('keeps the owner\'s dials', () => { expect(FOUNTAIN).toEqual({ size: 1, amount: 1.1, height: 0.8, gravity: 1.2 }); });
  it('throws more for a sale that pays more, up to a cap', () => {
    expect([1, 3].map(fountainCoins)).toEqual([17, 24]);
    expect(fountainCoins(0)).toBe(17);
    expect(fountainCoins(99)).toBeLessThanOrEqual(FOUNTAIN_MAX);
  });
  it('every coin rises from behind the counter, then falls in front of it past the bottom of the screen', () => {
    for (let seed = 0; seed < 7; seed++) {
      const coins = throwCoins(1, seed), end = fountainEnd(coins, 362), p = pose();
      expect(end).toBeLessThan(1500);
      for (const c of coins) {
        expect(coinAt(c, c.t0 - 1, p)).toBe(false);
        coinAt(c, c.t0, p); expect(p.front).toBe(false); expect(Math.hypot(p.x, p.y)).toBeLessThan(COUNTER_R);
        let was = false;
        for (let t = c.t0; t <= end; t += 10) { coinAt(c, t, p); expect(was && !p.front).toBe(false); was = p.front; expect(p.frame).toBeGreaterThanOrEqual(0); expect(p.frame).toBeLessThan(FRAMES); }
        coinAt(c, end, p); expect(p.front).toBe(true); expect(p.y).toBeGreaterThan(362 + p.r);
      }
    }
  });
  it('a falling coin stays clear of the number', () => {
    const p = pose();
    for (let seed = 0; seed < 7; seed++) for (const c of throwCoins(3, seed)) for (let t = c.t0; t < 1500; t += 8) if (coinAt(c, t, p) && p.front && Math.abs(p.y) < 20) expect(Math.abs(p.x) - p.r).toBeGreaterThan(12);
  });
  it('the light only adds, and is gone within the second', () => {
    for (let t = 0; t < 1200; t += 20) {
      const over = new FireBuf(200), under = new FireBuf(40); drawLight(over, under, t);
      for (const b of [over, under]) { expect(b.v.subarray(0, b.n * 20).every(Number.isFinite)).toBe(true); for (let i = 0; i < b.n; i++) expect(b.v[i * 20 + 4]).not.toBe(9); } // 9 = the shadow
      if (t > 900) expect(over.n + under.n).toBe(0);
    }
  });
  it('leaves the counter and its number at their own size', () => { for (const f of [fountainKick, numberKick]) { expect(f(0)).toBeCloseTo(1); expect(f(FOUNTAIN_KICK_MS)).toBeCloseTo(1, 2); } });
  it('says so when it cannot be drawn, and both callers then play the plain burst', () => {
    expect(playGoldFountain({ left: 0, top: 0, width: 100, height: 100 }, 1)).toBe(false);
    const r = src('Recruit.tsx');
    expect(r).toMatch(/if \(gr && !playGoldFountain\(gr, a\.amount\)\) \{\n[^\n]*\n\s+playDef\('coin'/);
    expect(r).toMatch(/if \(playGoldFountain\(gr, 1\)\) return;\n[^\n]*\n\s+playDef\('coin'/);
  });
});

/** R-GOLD-COUNTER-COIN-01: the counter is a plain gold coin. */
describe('the Gold counter', () => {
  it('is the painted coin, solid, with no blur behind it', () => {
    const rule = /^\.goldpill \{ position: fixed;[^}]*\}/m.exec(src('styles.css'))![0];
    expect(rule).toContain("url('./goldFountain/counter.webp')");
    expect(rule).not.toContain('backdrop-filter');
    expect(rule).toMatch(/[^-]border: 0;/);
  });
  it('has its number stamped into it: a dark edge, a lighter floor, a bright lip', () => {
    const rule = /^\.goldpill-v \{[^}]*\}/m.exec(src('styles.css'))![0];
    for (const part of ['background-clip: text', 'text-shadow:', '#7d4708', '#fff3bd']) expect(rule).toContain(part);
  });
  it('jumps from its middle and keeps its own shift, on a phone too', () => {
    const j = src('aleSigns/counterJump.ts');
    expect(j).toContain('x: m.e, y: m.f');
    expect(j).toContain('transformOrigin');
  });
});
