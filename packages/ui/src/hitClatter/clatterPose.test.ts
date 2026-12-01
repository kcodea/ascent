import { describe, expect, it } from 'vitest';
import {
  HIT_CLATTER_DEFAULTS, HIT_CLATTER_RANGES, deathWaitMs, dustScale, getHitClatterConfig, hitPowerFor, hitStrength, hitTier,
  resetHitClatterConfig, setHitClatterValue,
} from './hitClatterConfig';
import { clatterLengthMs, clatterPose, clatterSeed, clatterSlaps } from './clatterPose';

describe('hit tiers', () => {
  it('splits damage at 50 / 150 / 500 (owner 2026-11-30)', () => {
    expect([0, 49, 50, 149, 150, 499, 500, 9999].map(hitTier))
      .toEqual(['small', 'small', 'medium', 'medium', 'large', 'large', 'massive', 'massive']);
  });
  it('strength climbs with damage and caps', () => {
    expect(hitStrength(0)).toBe(0);
    expect(hitStrength(5)).toBeCloseTo(0.21, 2);
    expect(hitStrength(500)).toBeCloseTo(0.73, 2);
    expect(hitStrength(5000)).toBe(1);
    expect(hitStrength(99999)).toBe(1);
  });
  it('the death wait starts at large and grows', () => {
    expect([0, 149, 150, 500, 5000, 90000].map(deathWaitMs)).toEqual([0, 0, 150, 350, 450, 450]);
    expect(deathWaitMs(300)).toBeGreaterThan(150);
    expect(deathWaitMs(300)).toBeLessThan(350);
  });
  it('the hit effects step up in size with each hit size', () => {
    expect([0, 1, 50, 150, 500, 5000, 90000].map(hitPowerFor)).toEqual([0.45, 0.45, 0.65, 1, 1.3, 1.7, 1.7]);
    expect(hitPowerFor(20)).toBeGreaterThan(0.45);
    expect(hitPowerFor(20)).toBeLessThan(0.65);
    expect(hitPowerFor(5000)).toBeCloseTo(1.7, 5);
  });
  it('dust steps up by tier', () => {
    expect((['small', 'medium', 'large', 'massive'] as const).map(dustScale)).toEqual([1, 1.25, 1.6, 2]);
  });
  it('every dial has a range that holds its default, and a set value resets', () => {
    for (const k of Object.keys(HIT_CLATTER_DEFAULTS) as (keyof typeof HIT_CLATTER_DEFAULTS)[]) {
      const [lo, hi] = HIT_CLATTER_RANGES[k];
      expect(HIT_CLATTER_DEFAULTS[k], k).toBeGreaterThanOrEqual(lo);
      expect(HIT_CLATTER_DEFAULTS[k], k).toBeLessThanOrEqual(hi);
    }
    setHitClatterValue('tiltMax', 12);
    expect(getHitClatterConfig().tiltMax).toBe(12);
    resetHitClatterConfig();
    expect(getHitClatterConfig()).toEqual(HIT_CLATTER_DEFAULTS);
  });
});

const IN = { strength: 0.8, dir: { x: 0, y: -1 }, lever: { x: 0, y: 0 }, seed: 7 };
const REST = { x: 0, y: 0, rx: 0, ry: 0, rz: 0, scale: 1, stretch: 1 };

describe('clatterPose', () => {
  it('is exactly at rest at both ends', () => {
    for (const t of [0, clatterLengthMs(0.8), clatterLengthMs(0.8) + 50]) expect(clatterPose(t, 200, IN)).toEqual(REST);
  });
  it('moves on all three axes, hardest in the first 120 ms', () => {
    const peak = (from: number, to: number, k: 'rx' | 'ry' | 'rz'): number => {
      let m = 0;
      for (let t = from; t <= to; t += 4) m = Math.max(m, Math.abs(clatterPose(t, 200, IN)[k]));
      return m;
    };
    for (const k of ['rx', 'ry', 'rz'] as const) {
      expect(peak(1, 120, k), k).toBeGreaterThan(1);
      expect(peak(1, 120, k), k).toBeGreaterThan(peak(300, 900, k) * 3);
    }
  });
  it('rings longer with strength and never tips past its cap', () => {
    expect(clatterLengthMs(0.2)).toBeLessThan(clatterLengthMs(1));
    for (let seed = 0; seed < 20; seed++) {
      for (let t = 0; t < 900; t += 4) {
        const p = clatterPose(t, 200, { ...IN, strength: 1, seed });
        expect(Math.hypot(p.rx, p.ry)).toBeLessThanOrEqual(HIT_CLATTER_DEFAULTS.tiltMax * 1.2);
      }
    }
  });
  it('more strength tilts further', () => {
    const peak = (strength: number): number => {
      let m = 0;
      for (let t = 0; t < 900; t += 4) m = Math.max(m, Math.abs(clatterPose(t, 200, { ...IN, strength }).rx));
      return m;
    };
    expect(peak(0.2)).toBeLessThan(peak(0.6));
    expect(peak(0.6)).toBeLessThan(peak(1));
  });
  it('is repeatable, and the seed varies it', () => {
    expect(clatterPose(60, 200, IN)).toEqual(clatterPose(60, 200, IN));
    expect(clatterPose(60, 200, { ...IN, seed: 8 })).not.toEqual(clatterPose(60, 200, IN));
  });
  it('tips away from the push', () => {
    const at = (dir: { x: number; y: number }): ReturnType<typeof clatterPose> => clatterPose(25, 200, { ...IN, dir });
    expect(at({ x: 0, y: -1 }).rx).toBeGreaterThan(0); // pushed up the screen: the top edge tips away
    expect(at({ x: 0, y: 1 }).rx).toBeLessThan(0);
    expect(at({ x: 1, y: 0 }).ry).toBeGreaterThan(0); // pushed right: the right edge tips away
    expect(at({ x: -1, y: 0 }).ry).toBeLessThan(0);
  });
  it('a corner contact twists the card', () => {
    const rz = (lever: { x: number; y: number }): number => clatterPose(25, 200, { ...IN, lever }).rz;
    expect(Math.abs(rz({ x: 1, y: -1 }) - rz({ x: -1, y: -1 }))).toBeGreaterThan(1);
  });
  it('is knocked back along the blow at once, then comes home', () => {
    const up = clatterPose(22, 200, IN);
    expect(up.y).toBeLessThan(-12);
    expect(Math.abs(up.x)).toBeLessThan(1);
    expect(clatterPose(22, 200, { ...IN, dir: { x: 1, y: 0 } }).x).toBeGreaterThan(12);
    expect(Math.abs(clatterPose(450, 200, IN).y)).toBeLessThan(2);
    expect(Math.abs(clatterPose(22, 200, { ...IN, strength: 0.2 }).y)).toBeLessThan(Math.abs(up.y));
  });
  it('the slam: smeared along the blow and squashed flat for the first instant, and only then lifted off the table', () => {
    const at = (t: number): ReturnType<typeof clatterPose> => clatterPose(t, 200, IN);
    expect(at(10).stretch).toBeGreaterThan(1.05);
    expect(at(60).stretch).toBeLessThan(1.01);
    for (const t of [10, 20, 30]) expect(at(t).scale, String(t)).toBeLessThan(0.9); // a slammed-flat frame exists
    let lift = 1;
    for (let t = 60; t < 400; t += 4) lift = Math.max(lift, at(t).scale);
    expect(lift).toBeGreaterThan(1.04);
  });
  it('rocks in sharp contacts that get quicker, and is nearly still by half its length', () => {
    const strong = { ...IN, strength: 1 };
    const end = clatterLengthMs(1);
    const flips: number[] = [];
    let prev = clatterPose(9, 200, strong).rx;
    for (let t = 10; t < end * 0.8; t += 1) {
      const cur = clatterPose(t, 200, strong).rx;
      if ((prev < 0) !== (cur < 0)) flips.push(t);
      prev = cur;
    }
    expect(flips.length).toBeGreaterThanOrEqual(6);
    expect(flips[flips.length - 1]! - flips[flips.length - 2]!).toBeLessThan(flips[1]! - flips[0]!);
    const peak = (from: number, to: number): number => {
      let m = 0;
      for (let t = from; t < to; t += 2) m = Math.max(m, Math.abs(clatterPose(t, 200, strong).rx));
      return m;
    };
    expect(peak(end / 2, end)).toBeLessThan(peak(0, end / 2) * 0.2);
  });
  it('slaps: each gap shorter and each slap quieter, capped, and even a tap is heard once', () => {
    const slaps = clatterSlaps({ ...IN, strength: 1 });
    expect(slaps.length).toBe(HIT_CLATTER_DEFAULTS.clackMax);
    const gaps = slaps.slice(1).map((s, i) => s.t - slaps[i]!.t);
    for (let i = 1; i < gaps.length; i++) expect(gaps[i]).toBeLessThan(gaps[i - 1]!);
    for (let i = 1; i < slaps.length; i++) expect(slaps[i]!.gain).toBeLessThan(slaps[i - 1]!.gain);
    expect(slaps[0]!.gain).toBeLessThanOrEqual(1);
    expect(slaps[slaps.length - 1]!.t).toBeLessThan(clatterLengthMs(1));
    expect(clatterSlaps({ ...IN, strength: 1 }, 2)).toHaveLength(2);
    const tap = clatterSlaps({ ...IN, strength: hitStrength(5) }, 1);
    expect(tap).toHaveLength(1);
    expect(tap[0]!.gain).toBeGreaterThan(0.4);
    expect(clatterSlaps({ ...IN, strength: 0 })).toEqual([]);
    expect(clatterSlaps({ ...IN, strength: 1 })).toEqual(clatterSlaps({ ...IN, strength: 1 }));
  });
  it('a massive hit moves several times harder than a small one, not just longer', () => {
    const travel = (strength: number): number => {
      let m = 0;
      for (let t = 0; t < 900; t += 4) { const p = clatterPose(t, 200, { ...IN, strength }); m = Math.max(m, Math.abs(p.y) + Math.abs(p.rz) + (p.scale - 1) * 100); }
      return m;
    };
    expect(travel(hitStrength(2000))).toBeGreaterThan(travel(hitStrength(20)) * 4);
    expect(travel(hitStrength(20))).toBeGreaterThan(2); // a small hit still visibly ticks
  });
  it('gives stable integer seeds', () => {
    expect(clatterSeed('m1', 4)).toBe(clatterSeed('m1', 4));
    expect(clatterSeed('m1', 4)).not.toBe(clatterSeed('m2', 4));
    expect(Number.isInteger(clatterSeed('m1', 4))).toBe(true);
  });
});
