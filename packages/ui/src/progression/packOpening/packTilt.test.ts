import { describe, expect, it } from 'vitest';
import {
  aimInto, cornerCalm, glossBandInto, glossD, glossSpecAlpha, glossStripU, newGlossBand, newTilt, newTiltPose, setTiltPose, stepTilt,
  tiltEaseK, tiltInto, tiltTargetInto, tiltedCornerHit, untiltInto, tearGrabHit, TEAR_GRAB_R_SEALED, TEAR_REGRAB_R,
} from './packTilt';

const W = 300, PH = 450;
const DIVE = { tiltMax: 16, tiltEase: 0.4, perspective: 600 }; // the owner's drag dive (dragFeel.ts)

describe('the sealed tilt: pointer position to angles', () => {
  it('normalises the pointer about the pack centre and clamps it', () => {
    const a = { x: 0, y: 0 };
    expect(aimInto(a, W / 2, PH / 2, W, PH)).toEqual({ x: 0, y: 0 });
    expect(aimInto(a, W, PH, W, PH)).toEqual({ x: 1, y: 1 });
    expect(aimInto(a, -500, 9999, W, PH)).toEqual({ x: -1, y: 1 });
    expect(aimInto(a, W * 0.75, PH * 0.25, W, PH)).toEqual({ x: 0.5, y: -0.5 });
  });

  it('targets tiltMax x packTilt at the edge, clamped there, with the drag dive signs', () => {
    const t = { rx: 0, ry: 0 };
    tiltTargetInto(t, 1, 0, DIVE.tiltMax, 0.6, true);
    expect(t.ry).toBeCloseTo(9.6); // aim right: rotY > 0, the right edge recedes (the dive's east)
    expect(t.rx).toBeCloseTo(0);
    tiltTargetInto(t, 0, 1, DIVE.tiltMax, 0.6, true);
    expect(t.rx).toBeCloseTo(-9.6); // aim down: rotX < 0, the bottom edge recedes (the dive's south)
    tiltTargetInto(t, 5, -5, DIVE.tiltMax, 1.5, true); // an out-of-range aim still stops at the ceiling
    expect(t.ry).toBe(24);
    expect(t.rx).toBe(24);
    tiltTargetInto(t, 0.5, 0.5, DIVE.tiltMax, 0, true);
    expect([t.rx, t.ry]).toEqual([0, 0]);
  });

  it('is flat outside the sealed phase', () => {
    const t = { rx: 3, ry: 3 };
    tiltTargetInto(t, 1, 1, DIVE.tiltMax, 1.5, false);
    expect([t.rx, t.ry]).toEqual([0, 0]);
  });
});

describe('the calm zone round the tear corner', () => {
  it('is flat at the corner, full tilt far away, and eases between', () => {
    expect(cornerCalm(0, 50, 0, 50, 60, 170)).toBe(0);
    expect(cornerCalm(40, 70, 0, 50, 60, 170)).toBe(0); // inside the grab ring's margin
    expect(cornerCalm(300, 450, 0, 50, 60, 170)).toBe(1);
    const mid = cornerCalm(115, 50, 0, 50, 60, 170);
    expect(mid).toBeGreaterThan(0.4); expect(mid).toBeLessThan(0.6);
  });

  it('scales the tilt target, so reaching for the corner settles the pack square', () => {
    const t = { rx: 0, ry: 0 };
    tiltTargetInto(t, -1, -1, DIVE.tiltMax, 0.6, true, 0);
    expect([t.rx, t.ry]).toEqual([0, 0]);
    tiltTargetInto(t, 1, 0, DIVE.tiltMax, 0.6, true, 0.5);
    expect(t.ry).toBeCloseTo(4.8);
  });
});

describe('the sealed tilt: easing', () => {
  it('uses the drag dive ease (tiltEase per 60 Hz frame, frame-rate independent)', () => {
    expect(tiltEaseK(0.4, 16.667)).toBeCloseTo(0.4);
    expect(tiltEaseK(1, 5)).toBe(1);
    // two half frames = one full frame
    const half = tiltEaseK(0.4, 16.667 / 2);
    expect(1 - (1 - half) * (1 - half)).toBeCloseTo(0.4);
  });

  it('converges on the target and then reports settled', () => {
    const s = newTilt();
    const k = tiltEaseK(DIVE.tiltEase, 16.667);
    let frames = 0;
    while (stepTilt(s, 1, 0, 0, 9.6, k) && frames < 200) frames++;
    expect(frames).toBeLessThan(40);
    expect(s.ry).toBe(9.6);
    expect(s.ax).toBe(1);
    expect(stepTilt(s, 1, 0, 0, 9.6, k)).toBe(false);
  });

  it('eases flat within ~150 ms once the opening begins', () => {
    const s = newTilt();
    s.rx = -9.6; s.ry = 9.6;
    const k = tiltEaseK(DIVE.tiltEase, 16.667);
    for (let f = 0; f < 9; f++) stepTilt(s, 1, 1, 0, 0, k); // 9 frames = 150 ms at 60 Hz
    expect(Math.abs(s.ry)).toBeLessThan(0.15);
    expect(Math.abs(s.rx)).toBeLessThan(0.15);
    for (let f = 0; f < 30; f++) stepTilt(s, 1, 1, 0, 0, k);
    expect([s.rx, s.ry]).toEqual([0, 0]);
  });
});

describe('the sealed tilt: projection', () => {
  it('a flat pose is the identity', () => {
    const p = setTiltPose(newTiltPose(), 0, 0, W / 2, PH / 2, 470);
    expect(p.flat).toBe(true);
    const o = { x: 0, y: 0 };
    expect(tiltInto(o, 12, 34, 0, p)).toEqual({ x: 12, y: 34 });
  });

  it('the edge nearest the cursor recedes (shrinks toward the pivot), the far edge comes forward', () => {
    const p = setTiltPose(newTiltPose(), 0, 9.6, W / 2, PH / 2, DIVE.perspective / 1.3);
    const r = tiltInto({ x: 0, y: 0 }, W, 0, 0, p), l = tiltInto({ x: 0, y: 0 }, 0, 0, 0, p);
    expect(r.x).toBeGreaterThan(W / 2); // still right of centre
    expect(r.x - W / 2).toBeLessThan(W / 2); // the right edge moved in
    expect(W / 2 - l.x).toBeGreaterThan(W / 2); // the left edge moved out
    expect(Math.abs(r.y - PH / 2)).toBeLessThan(Math.abs(l.y - PH / 2)); // and the right edge is shorter (farther)
    const down = setTiltPose(newTiltPose(), -9.6, 0, W / 2, PH / 2, 470);
    const b = tiltInto({ x: 0, y: 0 }, W / 2, PH, 0, down);
    expect(b.y - PH / 2).toBeLessThan(PH / 2); // the bottom edge recedes
  });
});

describe('the gloss band', () => {
  it('the strip lookup is exactly the old one with no gloss', () => {
    for (const th of [0, 0.3, 1, 2.5, Math.PI]) expect(glossStripU(th, 0, 0)).toBe(Math.min(0.999, th / Math.PI));
  });

  it('peaks on the spec glint at the band centre and fades to the plain lookup at its edges', () => {
    expect(glossStripU(0, 0, 0.25)).toBeCloseTo(0.25);
    expect(glossStripU(0, 1, 0.25)).toBe(0);
    expect(glossStripU(0, -1.4, 0.25)).toBe(0);
  });

  it('slides with the aim and the tilt; sharpness narrows it; no gloss puts nothing on the strip', () => {
    const b = newGlossBand();
    glossBandInto(b, 0.6, 0.5, 0, 0, 0, 0, 16, W, PH);
    expect(b.centre).toBeCloseTo(W / 2);
    expect(glossD(b, W / 2, PH / 2)).toBeCloseTo(0); // through the pack's centre at rest
    const rest = b.centre, satin = newGlossBand(), glassy = newGlossBand();
    glossBandInto(b, 0.6, 0.5, 1, 0, 0, 0, 16, W, PH);
    expect(b.centre).toBeLessThan(rest); // a reflection moves against the hand
    const aimOnly = b.centre;
    glossBandInto(b, 0.6, 0.5, 1, 0, 0, 9.6, 16, W, PH);
    expect(b.centre).toBeLessThan(aimOnly); // and further with the tilt
    glossBandInto(satin, 0.6, 0, 0, 0, 0, 0, 16, W, PH);
    glossBandInto(glassy, 0.6, 1, 0, 0, 0, 0, 16, W, PH);
    expect(glassy.halfWidth).toBeLessThan(satin.halfWidth);
    expect(glassy.alpha).toBeGreaterThan(satin.alpha);
    glossBandInto(b, 0, 1, 0, 0, 0, 0, 16, W, PH);
    expect(b.stripAmp).toBe(0);
    expect(b.alpha).toBe(0);
  });

  it('the strip spec brightens with the gloss and is the Highlight knob without it', () => {
    expect(glossSpecAlpha(0.65, 0)).toBe(0.65);
    expect(glossSpecAlpha(0.65, 0.6)).toBeGreaterThan(0.65);
    expect(glossSpecAlpha(1, 1.5)).toBe(1);
  });
});

describe('grabbing the tilted pack (fix round 1)', () => {
  const GRAB_R = TEAR_GRAB_R_SEALED;
  const D = 490; // the dive's 600 px at the pack's usual on-stage scale
  const corner = { x: 4, y: 2 }; // the sealed strip's held corner, near the pack's top-left
  const worst = (packTilt: number) => {
    const max = 16 * packTilt;
    return setTiltPose(newTiltPose(), max, -max, W / 2, PH / 2, D); // cursor at the top-left: that corner dips furthest
  };

  it('the inverse tilt undoes the tilt on the pack plane', () => {
    const p = worst(1.5), o = { x: 0, y: 0 }, back = { x: 0, y: 0 };
    for (const [x, y] of [[0, 0], [W, 0], [W, PH], [37, 410], [W / 2, PH / 2]] as const) {
      tiltInto(o, x, y, 0, p);
      untiltInto(back, o.x, o.y, p);
      expect(back.x).toBeCloseTo(x, 6);
      expect(back.y).toBeCloseTo(y, 6);
    }
  });

  it.each([0.6, 1.5])('a click on the drawn pinch ring grabs at packTilt %s', (packTilt) => {
    const pose = worst(packTilt), s = { x: 0, y: 0 };
    const ring = tiltInto({ x: 0, y: 0 }, corner.x + 6, corner.y + 6, 0, pose); // where packScene draws the ring
    expect(tiltedCornerHit(ring.x, ring.y, corner.x, corner.y, pose, GRAB_R, s)).toBe(true);
    // and the untilted test the bug used would have missed at 1.5
    if (packTilt === 1.5) expect(Math.hypot(ring.x - corner.x, ring.y - corner.y)).toBeGreaterThan(GRAB_R);
  });

  it('the hand ends under the finger once the tilt has settled flat', () => {
    const pose = worst(1.5), flat = setTiltPose(newTiltPose(), 0, 0, W / 2, PH / 2, D);
    const finger = tiltInto({ x: 0, y: 0 }, corner.x + 6, corner.y + 6, 0, pose); // grabbed on the ring
    const f = untiltInto({ x: 0, y: 0 }, finger.x, finger.y, pose);
    const off = { x: corner.x - f.x, y: corner.y - f.y }; // packScene's grabOff
    expect(Math.hypot(off.x, off.y)).toBeLessThan(10); // the ring's own 6,6 nudge, not the tilt's ~90
    // settled: the finger has not moved; the hand target is the un-tilted finger plus the offset, drawn flat
    const g = untiltInto({ x: 0, y: 0 }, finger.x, finger.y, flat);
    const hand = { x: g.x + off.x, y: g.y + off.y };
    expect(Math.hypot(hand.x - finger.x, hand.y - finger.y)).toBeLessThan(10);
    // a grab exactly on the drawn corner leaves no offset at all
    const exact = tiltInto({ x: 0, y: 0 }, corner.x, corner.y, 0, pose);
    const e = untiltInto({ x: 0, y: 0 }, exact.x, exact.y, pose);
    expect(Math.hypot(corner.x - e.x, corner.y - e.y)).toBeLessThan(1e-6);
  });
});

describe('R-PROG-PACK-20: re-grabbing a let-go tear has a much wider hitbox', () => {
  const flat = setTiltPose(newTiltPose(), 0, 0, W / 2, PH / 2, 490);
  const s = { x: 0, y: 0 };
  const SH = 50; // a strip height in base units
  const corner = { x: 180, y: -60 }; // a flap let go mid-tear, its corner up and off the strip

  it('a press 100 units from the flap corner catches it once started, but not while sealed', () => {
    expect(tearGrabHit(corner.x + 100, corner.y, corner.x, corner.y, flat, true, W, SH, s)).toBe(true);
    expect(tearGrabHit(corner.x + 100, corner.y, corner.x, corner.y, flat, false, W, SH, s)).toBe(false);
  });

  it('anywhere over the started strip band catches the flap, far from its corner', () => {
    expect(tearGrabHit(W - 5, SH + 20, corner.x, corner.y, flat, true, W, SH, s)).toBe(true);
    expect(tearGrabHit(-30, -80, corner.x, corner.y, flat, true, W, SH, s)).toBe(true);
  });

  it('a press well down on the pack body still misses (it is not the flap)', () => {
    expect(tearGrabHit(W / 2, SH + 200, corner.x, corner.y, flat, true, W, SH, s)).toBe(false);
  });

  it('the sealed ring is unchanged', () => {
    expect(TEAR_GRAB_R_SEALED).toBe(45);
    expect(tearGrabHit(corner.x + 44, corner.y, corner.x, corner.y, flat, false, W, SH, s)).toBe(true);
    expect(TEAR_REGRAB_R).toBeGreaterThanOrEqual(2 * TEAR_GRAB_R_SEALED);
  });
});
