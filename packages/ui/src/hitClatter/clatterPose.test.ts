import { describe, expect, it } from 'vitest';
import {
  HIT_CLATTER_DEFAULTS, HIT_CLATTER_RANGES, deathWaitMs, dustScale, getHitClatterConfig, hitPowerFor, hitStrength, hitTier,
  resetHitClatterConfig, setHitClatterValue,
} from './hitClatterConfig';
import { clatterLandings, clatterLengthMs, clatterPose, clatterSeed, clatterSlaps } from './clatterPose';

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
  it('the death wait: a short lethal hold under 150 (R-HIT-OOMPH-01), then the ring-out grows', () => {
    const d = HIT_CLATTER_DEFAULTS;
    expect([0, 1, 50, 150, 500, 5000, 90000].map(deathWaitMs)).toEqual([0, d.lethalSmall, d.lethalMedium, 130, 190, 320, 320]);
    expect(deathWaitMs(20)).toBeGreaterThan(d.lethalSmall);
    expect(deathWaitMs(149)).toBeLessThanOrEqual(130);
    expect(deathWaitMs(300)).toBeGreaterThan(130);
    expect(deathWaitMs(300)).toBeLessThan(190);
  });
  it('the hit effects step up in size with each hit size', () => {
    const d = HIT_CLATTER_DEFAULTS;
    expect([0, 1, 50, 150, 500, 5000, 90000].map(hitPowerFor)).toEqual([d.powerSmall, d.powerSmall, d.powerMedium, d.powerLarge, d.powerMassive, d.powerMax, d.powerMax]);
    expect(hitPowerFor(20)).toBeGreaterThan(d.powerSmall);
    expect(hitPowerFor(20)).toBeLessThan(d.powerMedium);
  });
  it('dust steps up by tier', () => {
    expect((['small', 'medium', 'large', 'massive'] as const).map(dustScale)).toEqual([1, 1.25, 1.6, 2.6]);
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
      expect(peak(1, 160, k), k).toBeGreaterThan(peak(300, 900, k) * 1.5);
    }
  });
  it('rings longer with strength and never tips past its cap', () => {
    expect(clatterLengthMs(0.2)).toBeLessThan(clatterLengthMs(1));
    for (let seed = 0; seed < 20; seed++) {
      for (let t = 0; t < 900; t += 4) {
        const p = clatterPose(t, 200, { ...IN, strength: 1, seed });
        expect(Math.hypot(p.rx, p.ry)).toBeLessThanOrEqual(HIT_CLATTER_DEFAULTS.tiltMax * HIT_CLATTER_DEFAULTS.throwTilt * 1.15);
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
    expect(Math.abs(clatterPose(560, 200, IN).y)).toBeLessThan(2);
    expect(Math.abs(clatterPose(22, 200, { ...IN, strength: 0.2 }).y)).toBeLessThan(Math.abs(up.y));
  });
  it('the instant of the hit: smeared along the blow and pressed a little flat, never shrunk like rubber', () => {
    const at = (t: number): ReturnType<typeof clatterPose> => clatterPose(t, 200, IN);
    expect(at(10).stretch).toBeGreaterThan(1.03);
    expect(at(80).stretch).toBeLessThan(1.01);
    for (let t = 1; t < clatterLengthMs(0.8); t += 3) {
      expect(at(t).scale, String(t)).toBeGreaterThan(0.9);
      expect(at(t).scale, String(t)).toBeLessThan(1 + HIT_CLATTER_DEFAULTS.bounce * HIT_CLATTER_DEFAULTS.throwTilt + 0.01);
    }
  });
  it('rocks edge to edge: flat at every landing, tipped the other way after each, smaller every time', () => {
    for (const [k, v] of [['rockFirst', 0.2], ['rockGap', 0.2], ['rockQuicken', 0.8], ['rockFade', 0.7]] as const) setHitClatterValue(k, v);
    const strong = { ...IN, strength: 1 };
    const lands = clatterLandings(strong);
    expect(lands.length).toBeGreaterThanOrEqual(5);
    const peaks: number[] = [];
    let from = 0;
    for (const to of lands) {
      expect(Math.abs(clatterPose(to, 200, strong).rx), `flat at ${to}`).toBeLessThan(0.5);
      peaks.push(clatterPose((from + to) / 2, 200, strong).rx);
      from = to;
    }
    for (let i = 1; i < peaks.length; i++) {
      expect(Math.sign(peaks[i]!)).toBe(-Math.sign(peaks[i - 1]!));
      expect(Math.abs(peaks[i]!)).toBeLessThan(Math.abs(peaks[i - 1]!));
    }
    const gaps = lands.slice(1).map((t, i) => t - lands[i]!);
    for (let i = 1; i < gaps.length; i++) expect(gaps[i]).toBeLessThan(gaps[i - 1]!);
    resetHitClatterConfig();
    expect(clatterLandings(strong).length).toBeGreaterThanOrEqual(2); // the shipped dials still rock
  });
  it('rocks shorter than the cut-off are not played: the fast wiggle at the end can be dialled out', () => {
    for (const [k, v] of [['rockFirst', 0.2], ['rockGap', 0.2], ['rockQuicken', 0.8]] as const) setHitClatterValue(k, v);
    const strong = { ...IN, strength: 1 };
    const all = clatterLandings(strong);
    setHitClatterValue('rockMinMs', 120);
    const cut = clatterLandings(strong);
    resetHitClatterConfig();
    expect(cut.length).toBeLessThan(all.length);
    expect(cut).toEqual(all.slice(0, cut.length));
    const gaps = cut.slice(1).map((t, i) => t - cut[i]!);
    for (const g of gaps.slice(0, -1)) expect(g).toBeGreaterThanOrEqual(120);
  });
  it('a massive hit is still visibly rocking a quarter of a second in', () => {
    const big = { ...IN, strength: hitStrength(2000) };
    let m = 0;
    for (let t = 230; t < 330; t += 4) m = Math.max(m, Math.abs(clatterPose(t, 200, big).rx));
    expect(m).toBeGreaterThan(5);
  });
  it('the slaps ARE the landings: what is heard is what is seen', () => {
    const strong = { ...IN, strength: 1 };
    const slaps = clatterSlaps(strong);
    expect(slaps.length).toBe(Math.min(HIT_CLATTER_DEFAULTS.clackMax, clatterLandings(strong).length));
    expect(slaps.length).toBeGreaterThanOrEqual(2);
    expect(slaps.map((s) => s.t)).toEqual(clatterLandings(strong).slice(0, slaps.length).map(Math.round));
    for (let i = 1; i < slaps.length; i++) expect(slaps[i]!.gain).toBeLessThan(slaps[i - 1]!.gain);
    expect(slaps[0]!.gain).toBeLessThanOrEqual(1);
    expect(clatterSlaps(strong, 2)).toHaveLength(2);
    const tap = clatterSlaps({ ...IN, strength: hitStrength(5) }, 1);
    expect(tap).toHaveLength(1);
    expect(tap[0]!.gain).toBeGreaterThan(0.4);
    expect(clatterSlaps({ ...IN, strength: 0 })).toEqual([]);
  });
  it('a massive hit moves several times harder than a small one, not just longer', () => {
    const travel = (strength: number): number => {
      let m = 0;
      for (let t = 0; t < 900; t += 4) { const p = clatterPose(t, 200, { ...IN, strength }); m = Math.max(m, Math.abs(p.y) + Math.abs(p.rz) + (p.scale - 1) * 100); }
      return m;
    };
    expect(travel(hitStrength(2000))).toBeGreaterThan(travel(hitStrength(20)) * 2);
    expect(travel(hitStrength(20))).toBeGreaterThan(2); // a small hit still visibly ticks
  });
  it('gives stable integer seeds', () => {
    expect(clatterSeed('m1', 4)).toBe(clatterSeed('m1', 4));
    expect(clatterSeed('m1', 4)).not.toBe(clatterSeed('m2', 4));
    expect(Number.isInteger(clatterSeed('m1', 4))).toBe(true);
  });
});
