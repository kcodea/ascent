import { describe, expect, it } from 'vitest';
import { cutAt, momentAt, riftTime, ringsAt, rushAt, rushWounds, T_RIPS, T_SEALED, T_START, T_ZERO, woundsAt } from './riftTimeline';
import { positions } from './riftStage';
import { RIFT_X0, RIFT_X1 } from './riftShaders';

/** How much of the seam's length the open spots cover. */
const openLength = (w: readonly [number, number, number][]): number => {
  let n = 0;
  for (let x = RIFT_X0; x <= RIFT_X1; x += 4) if (w.some(([c, half]) => Math.abs(x - c) < half)) n++;
  return n;
};

describe('the failing seal (R-RIFT-01): one clock, one story', () => {
  it('lands every beat on the turn clock: rip in at 0:21, seal from 0:20, sealed at 0:06, open at 0:00', () => {
    for (const len of [21, 30, 45, 80]) {
      expect(riftTime(21, len)).toBe(T_START);
      expect(riftTime(20, len)).toBe(0);
      expect(riftTime(6, len)).toBe(T_SEALED);
      expect(riftTime(5, len)).toBe(T_RIPS);
      expect(riftTime(0, len)).toBe(T_ZERO);
    }
  });
  it('plays the whole story on a turn shorter than the countdown, and never runs backwards', () => {
    for (const len of [10, 14, 18, 20]) {
      expect(riftTime(len, len)).toBe(T_START);
      expect(riftTime(5, len)).toBe(T_RIPS);
      let was = -Infinity;
      for (let left = len; left >= 0; left -= 0.05) { const t = riftTime(left, len); expect(t).toBeGreaterThanOrEqual(was); was = t; }
    }
  });
  it('fires one beam only: never again once the crack is sealed', () => {
    expect(cutAt(5).on).toBeGreaterThan(0.9);
    for (let t = T_SEALED + 0.6; t < T_ZERO + 4; t += 0.05) expect(momentAt(t).cut.on, `t=${t}`).toBeLessThan(0.02);
  });
  it('seals from left to right without stepping back', () => {
    let was = 0;
    for (let t = 0.2; t < T_SEALED; t += 0.1) { const x = cutAt(t).sealed; expect(x).toBeGreaterThanOrEqual(was); was = x; }
  });
  it('shows no opening before 0:05, then a longer one on every tick', () => {
    for (let t = 0; t < T_RIPS; t += 0.1) expect(openLength(woundsAt(t)), `t=${t}`).toBe(0);
    let was = 0;
    for (let n = 0; n < 5; n++) { const now = openLength(woundsAt(T_RIPS + n + 0.9)); expect(now, `tick ${n}`).toBeGreaterThan(was); was = now; }
  });
  it('holds: a held clock gives the same seam, with the beam out', () => {
    const a = momentAt(6), b = momentAt(6, null, 1, 0);
    expect(b.cut.sealed).toBe(a.cut.sealed); expect(b.T).toBe(a.T); expect(b.hold).toBe(1); expect(b.beat).toBe(0);
  });
});

describe('ending the turn early (R-RIFT-01)', () => {
  it('opens within a second from any moment, sooner the later it is pressed', () => {
    let was = Infinity;
    for (const from of [-1, 0, 6, 12, 15, 19]) { const { tot } = rushAt(from, 0); expect(tot).toBeLessThan(1); expect(tot).toBeLessThanOrEqual(was); was = tot; }
  });
  it('starts from what is on screen and only ever goes forward and wider', () => {
    for (const from of [-1, 3, 12, 15.5, 18.2]) {
      let was = rushAt(from, 0).v, len = 0;
      expect(was).toBeCloseTo(Math.max(from, T_START), 5);
      for (let tau = 0; tau < 1.2; tau += 0.01) {
        const { v, tot } = rushAt(from, tau); expect(v).toBeGreaterThanOrEqual(was - 1e-9); was = v;
        if (tau < tot && v < T_ZERO) { const l = openLength(rushWounds(Math.max(from, T_START), tau)); expect(l).toBeGreaterThanOrEqual(len); len = l; }
      }
      expect(was).toBeGreaterThan(T_ZERO);
    }
  });
  it('gives finite rings at every moment', () => {
    for (let t = -1; t < 26; t += 0.25) for (const r of ringsAt(momentAt(t))) for (const v of r) expect(Number.isFinite(v)).toBe(true);
  });
});

it('reads the board art position the way CSS does', () => {
  expect(positions('50% calc(50% + 3.75px)', -620, -340)).toEqual([-310, -166.25]);
  expect(positions('10px 0%', 5, 5)).toEqual([10, 0]);
});
