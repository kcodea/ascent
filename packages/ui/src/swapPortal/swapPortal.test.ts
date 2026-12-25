import { describe, expect, it } from 'vitest';
import { FireBuf, RAMP_STEP } from '../felFire/fireMesh';
import { drawCrossing, drawGate, drawRim, landScale, newPose, oldPose, PORTAL, PORTAL_FUEL, portalAt, seedOf } from './portalDraw';
import { PORTAL_MIX } from './portalMix';

/** R-FX-SWAP-PORTAL-01: in through one portal, out of the other. */
describe('a swap', () => {
  it('there is never a moment with both cards, and only a short one with neither', () => {
    let empty = 0;
    for (let t = 0; t < PORTAL.land; t += 5) { const a = oldPose(t), b = newPose(t); expect(a && b).toBeFalsy(); if (!a && !b) empty += 5; }
    expect(empty).toBeLessThanOrEqual(50);
  });
  it('the old card starts exactly as it stood; the new one has landed, flat and full size, at 400 ms', () => {
    expect(oldPose(0)).toMatchObject({ s: 1, rot: 0, twist: 0, flash: 0, al: 1 });
    expect(oldPose(0)!.pinch).toBeCloseTo(0);
    const p = newPose(PORTAL.land)!;
    expect(p.s).toBeCloseTo(1); expect(p.al).toBe(1);
    for (const v of [p.rot, p.twist, p.pinch, p.flash]) expect(Math.abs(v)).toBeLessThan(0.01);
    expect(landScale(260)).toBeCloseTo(1, 2);
  });
  it('is violet for the spell and gold for Darah', () => {
    expect(PORTAL_FUEL.ramps).toHaveLength(2);
    expect(seedOf('rift')).toBe(0); expect(seedOf('holy')).toBe(RAMP_STEP);
  });
  it('fits its surfaces and leaves nothing behind', () => {
    const low = new FireBuf(), rim = new FireBuf(200), top = new FireBuf(), at = [{ x: 0, y: 0 }, { x: 90, y: 260 }] as const;
    let most = [0, 0, 0];
    for (let t = 0; t <= PORTAL.end; t += 5) {
      for (const b of [low, rim, top]) b.reset();
      at.forEach((p, i) => { drawGate(low, t, i, p, 0); drawRim(rim, t, i, p, 0); });
      drawCrossing(top, t, at, 0);
      most = [Math.max(most[0]!, low.n), Math.max(most[1]!, rim.n), Math.max(most[2]!, top.n)];
    }
    expect(most[0]).toBeGreaterThan(100); expect(most[0]).toBeLessThan(low.max);
    expect(most[1]).toBeGreaterThan(50); expect(most[1]).toBeLessThan(rim.max); expect(most[2]).toBeLessThan(top.max);
    expect([low.n, rim.n]).toEqual([0, 0]); expect(portalAt(PORTAL.end, 0).a).toBeLessThan(0.01);
  });
  it('the thump is on the landing', () => expect(Math.abs(PORTAL_MIX.at(-1)![0] - PORTAL.land)).toBeLessThan(20));
});
