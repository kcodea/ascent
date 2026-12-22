import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { FireBuf, frag } from '../felFire/fireMesh';
import { noteRise, riseLoopAngle, RISE_LOOP, RISE_TURN } from '../kwfx/riseClock';
import { VAPOR } from './riseDraw';
import { drawGiven, rimAngle, RISE_GIVEN, riseRoad, type Souls } from './riseGiven';
import { RISE_RIM_FUEL } from './riseGivenFx';

/** GETTING RISE, "Two Souls Set Out" (R-FX-RISE-GIVEN-01, owner 2026-12-22: "A for all 3 rise"). */
const TO = { x: 900, y: 1000 };
const souls = (o: Partial<Souls> = {}, dir: -1 | 1 = -1): Souls => {
  const giver = o.giver ?? { x: 400, y: 1000, card: true };
  return { giver, road: riseRoad(giver, TO, dir), to: TO, now: { ...TO }, dead: false, first: true, phase: 1.3, turn: RISE_TURN, hue: 0, seed: 0, ...o };
};
const draw = (s: Souls, t: number): { low: FireBuf; high: FireBuf } => { const low = new FireBuf(640), high = new FireBuf(480); drawGiven(low, high, s, t, 1, false); return { low, high }; };
const turned = (a: number): number => Math.abs(((a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI);

describe('the road', () => {
  it('runs through the open lane beside the row; only the card next to the receiver is passed close by, underneath', () => {
    for (const dir of [-1, 1] as const) for (const x of [-400, 150, 1500]) {
      const { pts } = riseRoad({ x, y: 1000, card: true }, TO, dir);
      for (let i = 0; i < pts.length; i += 4) {
        const px = pts[i]!, inLane = Math.abs(px - x) > 170 && Math.abs(px - TO.x) > 310;
        if (inLane) expect((pts[i + 1]! - 1000) * dir, `dir ${dir} from ${x} at ${px}`).toBeGreaterThan(110);
      }
    }
  });
  it('takes the same time however far it is', () => { expect(RISE_GIVEN.fly).toBe(380); });
});

describe('the souls become the standing look', () => {
  it('each ends exactly where one of the two souls of the loop is, half a lap apart, and turns as fast', () => {
    for (const phase of [0, 1.3, 2.9, 5.5]) for (const dir of [-1, 1] as const) {
      const s = souls({ phase }, dir), at = (j: number, b: number): number => rimAngle(s, j, b);
      for (const b of [RISE_GIVEN.run, RISE_GIVEN.run + 200]) {
        const loop = phase + b * RISE_TURN;
        for (const j of [0, 1]) expect(Math.min(turned(at(j, b) - loop), turned(at(j, b) - loop - Math.PI))).toBeLessThan(1e-6);
        expect(turned(at(0, b) - at(1, b))).toBeCloseTo(Math.PI, 6);
      }
      // no step anywhere, the hand-over included
      for (const j of [0, 1]) for (let b = 0; b < RISE_GIVEN.run + 100; b += 4) expect(turned(at(j, b + 4) - at(j, b)), `soul ${j} at ${b}`).toBeLessThan(0.14);
      expect(turned(at(0, 0) - s.road.th)).toBeLessThan(1e-6); // and starts where the road meets the rim
    }
  });
  it('knows where the loop is: it carries on while seen, and starts over when it has been out of sight', () => {
    const start = RISE_LOOP.start * RISE_TURN;
    expect(riseLoopAngle('red', 5000)).toBeCloseTo(start);
    noteRise('red', true, 10_000);
    expect(riseLoopAngle('red', 11_000)).toBeCloseTo(start + 1000 * RISE_TURN);
    noteRise('red', false, 12_000);
    expect(riseLoopAngle('red', 13_000)).toBeCloseTo(start + 3000 * RISE_TURN);
    expect(riseLoopAngle('red', 40_000)).toBeCloseTo(start);
    noteRise('red', true, 40_000);
    expect(riseLoopAngle('red', 41_000)).toBeCloseTo(start + 1000 * RISE_TURN);
  });
});

describe('what is drawn', () => {
  it('crossing, everything lies under the cards; only the run round the rim is over one', () => {
    for (let t = 0; t < RISE_GIVEN.fly; t += 20) { const { low, high } = draw(souls(), t); expect([low.n > 0, high.n]).toEqual([true, 0]); }
    expect(draw(souls(), RISE_GIVEN.fly + 120).high.n).toBeGreaterThan(0);
  });
  it('nothing is left when it ends, and no frame overflows its layers', () => {
    for (let t = -RISE_GIVEN.dead; t <= RISE_GIVEN.end + RISE_GIVEN.fly; t += 10) {
      const { low, high } = draw(souls({ dead: true }), t);
      expect(low.n, `under at ${t}`).toBeLessThan(low.max); expect(high.n, `over at ${t}`).toBeLessThan(high.max);
    }
    const { low, high } = draw(souls({ dead: true }), RISE_GIVEN.fly + RISE_GIVEN.end);
    expect([low.n, high.n]).toEqual([0, 0]);
  });
  it('the empty place of a dead giver gathers vapor before the first ones leave it, and only then', () => {
    expect(draw(souls({ dead: true }), -100).low.n).toBeGreaterThan(3);
    expect(draw(souls({ dead: true, first: false }), -100).low.n).toBe(0);
  });
  it('the vapor is in the program that draws over a card, and that program keeps off its numbers', () => {
    expect(frag(RISE_RIM_FUEL)).toContain(`k == ${VAPOR}`);
    expect(frag(RISE_RIM_FUEL)).toContain('uHoles[2]');
  });
});

describe('one way there', () => {
  const read = (p: string): string => readFileSync(new URL(p, import.meta.url), 'utf8');
  it('a spell, a rune and a hero power send the same souls a minion does, and the old beam is gone', () => {
    expect(read('../fx/keywordBeam.ts')).toMatch(/if \(kw === 'R'\) \{[\s\S]*?launchRise\(targetUid, at,/);
    expect(read('../choreo/bindings.json')).not.toContain('rise-beam');
  });
  it('a seek, a new fight and leaving end them with the returns', () => { expect(read('./riseGivenFx.ts')).toContain('onRiseClear(clearRisesGiven);'); });
});
