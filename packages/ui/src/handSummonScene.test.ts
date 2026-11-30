/**
 * The summon-from-hand Pixi scene, headless (R-HANDSUMMON-FX-01). Pinned: it is pooled (a fixed set of sprites for
 * its whole life, nothing allocated per play), nothing it draws over the cards outlives the landing flash, everything
 * that lingers is under the cards, the light arrives straight into the slot (never across the neighbours), and
 * reduced motion keeps only the light behind the cards.
 */
import { describe, expect, it } from 'vitest';
import { Texture } from 'pixi.js';
import { HandSummonScene, streakPoint, streakProgress, type HandSummonShot } from './handSummonScene';
import type { HandSummonTextures } from './handSummonTextures';
import { HAND_SUMMON_LAND_TAIL_MS } from './handSummonConfig';

const T = Texture.WHITE;
const tex: HandSummonTextures = { glow: T, comet: T, spark: T, wave: T, puff: [T, T, T] };
const shot = (over: Partial<HandSummonShot> = {}): HandSummonShot => ({
  from: { x: 900, y: 1000 }, fromH: 200, to: { x: 700, y: 600 }, w: 120, h: 160, lift: 1, liftPx: 12,
  departAt: 70, landAt: 320, arc: 0, streakSize: 1, landGlow: 0.6, landWave: 0.7, sparks: 7, dust: 6, ...over,
});
const visible = (s: HandSummonScene, layer: 'over' | 'under'): number => s[layer].children.filter((c) => c.visible).length;

describe('HandSummonScene', () => {
  it('is pooled: the same sprites play after play, and it ends with nothing showing', () => {
    const s = new HandSummonScene(tex, 3);
    const n = s.spriteCount;
    for (let k = 0; k < 3; k++) {
      s.play(shot());
      let t = 0;
      while (s.update(16)) t += 16;
      expect(t).toBeLessThanOrEqual(shot().landAt + HAND_SUMMON_LAND_TAIL_MS);
      expect(s.spriteCount).toBe(n);
      expect(visible(s, 'over') + visible(s, 'under')).toBe(0);
      s.reset();
    }
  });

  it('nothing OVER the cards outlives the landing flash: what lingers is under them', () => {
    const s = new HandSummonScene(tex, 3);
    s.play(shot());
    let lateUnder = 0;
    for (let t = 0; t < 1200; t += 8) {
      s.update(8);
      if (s.time > shot().landAt + 60) expect(visible(s, 'over'), `over-layer sprite at ${s.time} ms`).toBe(0);
      if (s.time > shot().landAt + 100) lateUnder += visible(s, 'under');
    }
    expect(lateUnder, 'the landing (glow, wave, sparks, dust) plays under the cards').toBeGreaterThan(0);
  });

  it('the light leaves the hand card and arrives straight into the slot, never across the row', () => {
    const sh = shot();
    const a = streakPoint(sh, 0), b = streakPoint(sh, 1), near = streakPoint(sh, 0.92);
    expect(a.x).toBeCloseTo(sh.from.x, 5);
    expect(a.y).toBeCloseTo(sh.from.y - sh.liftPx, 5);
    expect(b).toEqual(sh.to);
    // The last stretch is close to vertical: it drifts sideways less than a fifth of a card across its final 8 %.
    expect(Math.abs(near.x - b.x)).toBeLessThan(sh.w * 0.2);
    expect(streakProgress(sh.departAt, sh.departAt, sh.landAt)).toBe(0);
    expect(streakProgress(sh.landAt, sh.departAt, sh.landAt)).toBe(1);
    // the foe's hand is above its board: the same rule, mirrored
    const e = shot({ from: { x: 1200, y: 80 }, to: { x: 700, y: 330 }, lift: -1 });
    expect(Math.abs(streakPoint(e, 0.92).x - e.to.x)).toBeLessThan(e.w * 0.2);
  });

  it('is deterministic: the same seed draws the same frames', () => {
    const pose = (seed: number): string => {
      const s = new HandSummonScene(tex, seed);
      s.play(shot());
      const out: string[] = [];
      for (let i = 0; i < 40; i++) { s.update(16); for (const c of [...s.over.children, ...s.under.children]) out.push(c.visible ? `${c.x.toFixed(2)},${c.y.toFixed(2)},${c.alpha.toFixed(3)}` : '-'); }
      return out.join('|');
    };
    expect(pose(4)).toBe(pose(4));
  });

  it('reduced motion: no travel and no particles, only the soft light', () => {
    const s = new HandSummonScene(tex, 3);
    s.play(shot({ quiet: true }));
    for (let t = 0; t < 1000; t += 8) { s.update(8); expect(visible(s, 'over')).toBe(0); }
  });
});
