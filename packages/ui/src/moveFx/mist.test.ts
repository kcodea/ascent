import { describe, expect, it } from 'vitest';
import { FireBuf, frag } from '../felFire/fireMesh';
import { Pen } from '../tribeBuff/tribeMesh';
import { type Look, LOOKS } from './looks';
import { MIST_MAX, MIST_SCALE, sendMist } from './lookStage';
import { MOVES } from './moves';
import type { Ctx, Move } from './moveKit';
import { isMist, MIST_FUEL, MOVE_FUEL } from './moveMesh';

const W = 1920, H = 1080, STRIDE = 20;
const X: Ctx = { bend: () => undefined, play: 3, lite: false, was: () => null };
/** One frame of a look on `n` things, drawn into a full size layer and its mist layer. */
function frame(look: Look, t: number, n = 1): { full: FireBuf; mist: FireBuf } {
  const full = new FireBuf(), mist = new FireBuf(MIST_MAX), pen = new Pen();
  sendMist(full, mist);
  pen.buf = full;
  for (let i = 0; i < n; i++) look.steps.forEach((s, j) => {
    const m = MOVES[s.move] as Move, b = t - s.at - s.gap * i;
    if (m.kind === 'draw' && b >= 0 && b < s.p.ms!) m.f(pen, b, { x: 960 + (i - (n - 1) / 2) * 200, y: 170, rx: look.size[0], ry: look.size[1], k: 1 }, s.p, j, X);
  });
  return { full, mist };
}
const kinds = (b: FireBuf): number[] => Array.from({ length: b.n }, (_, i) => b.v[i * STRIDE + 4]!);
/** How many times over a layer's pictures cover the screen. */
const cover = (b: FireBuf): number => {
  let a = 0;
  for (let o = 0; o < b.n * STRIDE; o += STRIDE) {
    const [x, y, w, h] = [b.v[o]!, b.v[o + 1]!, b.v[o + 2]!, b.v[o + 3]!];
    a += Math.max(0, Math.min(W, x + w) - Math.max(0, x - w)) * Math.max(0, Math.min(H, y + h) - Math.max(0, y - h));
  }
  return a / (W * H);
};

describe('R-PERF-FX-MIST-01: mist is drawn small, and everything with an edge at full size', () => {
  const freeze = LOOKS['freeze-blast'] as Look, thaw = LOOKS['freeze-break'] as Look;
  it('every picture of mist, and nothing else, goes to the small layer', () => {
    for (const [look, n] of [[freeze, 1], [thaw, 7]] as const) for (let t = 20; t < look.ms; t += 40) {
      const { full, mist } = frame(look, t, n);
      expect(kinds(full).some(isMist)).toBe(false);
      expect(kinds(mist).every(isMist)).toBe(true);
      expect(mist.n).toBeLessThan(MIST_MAX); // none is left out
    }
  });
  it('a Freeze never fills more than two screens of full size pixels in a frame', () => {
    let before = 0, now = 0;
    for (let t = 20; t < freeze.ms; t += 20) {
      const { full, mist } = frame(freeze, t);
      before = Math.max(before, cover(full) + cover(mist));
      now = Math.max(now, cover(full) + cover(mist) * MIST_SCALE ** 2);
    }
    expect(before).toBeGreaterThan(3); // what it was with the mist at full size
    expect(now).toBeLessThan(2); // one of them is the thin ring;
  });
  it('the mist has a program of its own that can draw its two shapes, much shorter than the one it left', () => {
    const src = frag(MIST_FUEL);
    expect(src).toContain('k == 10');
    expect(src).toContain('k == 22');
    expect(src.length).toBeLessThan(frag(MOVE_FUEL).length * 0.75);
  });
});
