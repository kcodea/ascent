import { describe, expect, it, vi } from 'vitest';
import gsap from 'gsap';
import { playLunge, DECOY_TURN_MS } from '../choreo/channels/lunge';
import { getLungeConfig } from '../lungeConfig';
import { CHARGE, DECOY, chargeCone, chargeCues, chargeEnd, chargeSquash, decoyOutline, decoyTurnDeg } from './chargeDecoyPlan';
import { drawCharge, type ChargeGeo, type FxSink } from './chargeDecoyFx';

/**
 * CHARGE "Flare" + DECOY "Warm Outline" (R-CHARGE-01 / R-DECOY-01, the owner's picks 2026-12-19): the timing table, the
 * lunge's Decoy re-aim and the Charge picture as a fold of time.
 */
const fakeEl = (): Element => ({
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 80, height: 100 }),
  classList: { contains: () => false },
  querySelector: () => null,
}) as unknown as Element;
const base = () => ({
  attacker: fakeEl(), dx: 0, dy: -300, speed: 1,
  strike: { x: 0, y: -206 }, strikeDur: 0.16, leadTilt: 7, attackerRebound: 5,
  onContact: () => {},
});

describe('Charge timing', () => {
  const rel = 540, tc = 890;
  it('the cone is dark through most of the wind-up, full at the release, gone after contact', () => {
    expect(chargeCone(0, rel, tc)).toBe(0);
    expect(chargeCone(rel - CHARGE.coneLead - 1, rel, tc)).toBe(0);
    expect(chargeCone(rel, rel, tc)).toBeCloseTo(1, 5);
    expect(chargeCone(tc, rel, tc)).toBeCloseTo(1, 5);
    expect(chargeCone(tc + CHARGE.fadeTo, rel, tc)).toBe(0);
    expect(chargeEnd(tc)).toBeGreaterThanOrEqual(tc + CHARGE.fadeTo);
  });
  it('the card squashes into the release and springs back right after', () => {
    expect(chargeSquash(rel - CHARGE.squashLead - 1, rel)).toBe(0);
    expect(chargeSquash(rel, rel)).toBeCloseTo(CHARGE.squash, 5);
    expect(chargeSquash(rel + CHARGE.squashBack, rel)).toBeCloseTo(0, 5);
  });
  it('sounds: build, flare and swish on the release; the deflect only when the defender hits back', () => {
    expect(chargeCues(rel, tc, true).map((c) => c.clip)).toEqual(['build', 'flare', 'swish', 'deflect']);
    expect(chargeCues(rel, tc, false).map((c) => c.clip)).toEqual(['build', 'flare', 'swish']);
    expect(chargeCues(rel, tc, true).find((c) => c.clip === 'deflect')!.at).toBe(tc + CHARGE.deflectAt);
  });
});

describe('Charge picture', () => {
  const geo = (hitBack: boolean): ChargeGeo => ({ a: -Math.PI / 2, hp: { x: 60, y: 80 }, rel: 540, tc: 890, hitBack });
  const count = (t: number, hitBack = true) => {
    const q: Array<[number, number, number]> = [];
    const sink: FxSink = { q: (pic, x, y, _w, _h, _r, alpha) => { if (alpha > 0.003) q.push([pic, x, y]); } };
    drawCharge(sink, t, { x: 500, y: 400, s: 1, rot: 0 }, geo(hitBack));
    return q;
  };
  it('draws nothing early in the wind-up', () => expect(count(100)).toHaveLength(0));
  it('the cone sits on the LEADING side of the card (above it for an upward attack)', () => {
    const q = count(540);
    expect(q.length).toBeGreaterThan(0);
    for (const [pic, , y] of q.filter((e) => e[0] === 0)) expect(y, `band ${pic}`).toBeLessThan(400);
  });
  it('the deflect sparks only when the defender hits back', () => {
    const sparkAt = (hitBack: boolean) => count(890 + CHARGE.deflectAt + 60, hitBack).filter((e) => e[0] === 2).length;
    expect(sparkAt(true)).toBeGreaterThan(0);
    expect(sparkAt(false)).toBe(0);
  });
  it('is a pure fold of time: the same t draws the same sprites', () => expect(count(700)).toEqual(count(700)));
});

describe('Decoy re-aim in the lunge', () => {
  it('turns toward the Decoy: right of a straight-up swing is a clockwise (positive) turn; mirrored for a downward one', () => {
    expect(decoyTurnDeg(200, -300)).toBeGreaterThan(0);
    expect(decoyTurnDeg(-200, -300)).toBeLessThan(0);
    expect(decoyTurnDeg(200, 300)).toBeLessThan(0);
    expect(decoyTurnDeg(0, -300)).toBeCloseTo(0, 6);
  });
  it('the outline warms once and is gone after its length', () => {
    expect(decoyOutline(0)).toBeCloseTo(0, 6);
    expect(decoyOutline(DECOY.outlineMs / 2)).toBeCloseTo(DECOY.outlineAlpha, 5);
    expect(decoyOutline(DECOY.outlineMs)).toBeCloseTo(0, 6);
  });
  it('leans back from the FIRST target, fires the turn cue inside the wind-up, holds, then strikes the Decoy', () => {
    const c = getLungeConfig();
    const el = fakeEl();
    const onAimTurn = vi.fn();
    let marks = { releaseS: 0, contactS: 0 };
    let contactAt = -1;
    const tl = playLunge({
      ...base(), attacker: el, dx: 200, dy: -300, strike: { x: 140, y: -206 },
      aimFrom: { dx: -200, dy: -300, tilt: -7 }, aimTurnDeg: 30, aimHoldMs: DECOY.holdMs, onAimTurn,
      onTimeline: (_tl, m) => { marks = m; },
      onContact: () => { contactAt = tl.time(); },
    });
    // Early in the wind-up, before the turn: leaning back AWAY from the first target (it sits up-left, so right + down).
    tl.time(c.windupDur * 0.3);
    expect(Number(gsap.getProperty(el, 'x'))).toBeGreaterThan(0);
    expect(Number(gsap.getProperty(el, 'y'))).toBeGreaterThan(0);
    expect(onAimTurn).not.toHaveBeenCalled();
    tl.time((c.windupDur * DECOY_TURN_MS[1]) / 540);
    expect(onAimTurn).toHaveBeenCalledTimes(1);
    expect(Number(gsap.getProperty(el, 'rotation'))).toBeGreaterThan(20); // turned onto the Decoy (right)
    // The release waits the hold; contact is after it, at the Decoy.
    expect(marks.releaseS).toBeCloseTo(c.windupDur + DECOY.holdMs / 1000, 5);
    tl.time(marks.releaseS + 0.16);
    expect(Number(gsap.getProperty(el, 'x'))).toBeCloseTo(140, 0);
    expect(contactAt).toBeGreaterThan(marks.releaseS);
    tl.progress(1);
    expect(Number(gsap.getProperty(el, 'rotation'))).toBeCloseTo(0, 1);
  });
  it('an ordinary swing reports its marks with no hold', () => {
    const c = getLungeConfig();
    let marks = { releaseS: -1, contactS: -1 };
    playLunge({ ...base(), onTimeline: (_tl, m) => { marks = m; } });
    expect(marks.releaseS).toBeCloseTo(c.windupDur, 5);
    expect(marks.contactS).toBeCloseTo(c.windupDur + 0.16 - c.smackLead, 5);
  });
});
