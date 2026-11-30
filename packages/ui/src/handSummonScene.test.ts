/**
 * The summon-from-hand Pixi scene, headless (R-HANDSUMMON-FX-01). Pinned: it is pooled (a fixed set of sprites for
 * its whole life, nothing allocated per play), nothing it draws over the cards outlives the landing flash, everything
 * that lingers is under the cards, the light arrives straight into the slot (never across the neighbours), and
 * reduced motion keeps only the light behind the cards.
 */
import { describe, expect, it } from 'vitest';
import { Texture } from 'pixi.js';
import { BLOOM_END_MS, BLOOM_HOLD_MS, HandSummonScene, launchPoint, streakPoint, streakProgress, type HandSummonShot } from './handSummonScene';
import type { HandSummonTextures } from './handSummonTextures';
import { HAND_SUMMON_LAND_TAIL_MS } from './handSummonConfig';

const T = Texture.WHITE;
const tex: HandSummonTextures = { glow: T, card: T, oval: T, rim: T, comet: T, spark: T, wave: T, puff: [T, T, T] };
const shot = (over: Partial<HandSummonShot> = {}): HandSummonShot => ({
  from: { x: 900, y: 1000 }, fromW: 140, fromH: 200, to: { x: 700, y: 600 }, w: 120, h: 160, lift: 1, liftPx: 16, fireScale: 1.06, fireAt: 170,
  departAt: 270, landAt: 700, arc: 0, carrierSize: 1, rimFlash: 1, landGlow: 1, landWave: 0.85, sparks: 8, dust: 6, ...over,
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

  it('nothing over the cards lingers on the token: after the bloom only sparks, and only OUTSIDE its outline', () => {
    const sh = shot();
    const s = new HandSummonScene(tex, 3);
    s.play(sh);
    let lateUnder = 0, sparks = 0;
    for (let t = 0; t < 1400; t += 8) {
      s.update(8);
      if (s.time > sh.landAt + BLOOM_END_MS) {
        for (const c of s.over.children) {
          if (!c.visible) continue;
          sparks++;
          // outside the token's oval: (dx/rx)^2 + (dy/ry)^2 > 1
          const dx = (c.x - sh.to.x) / (sh.w / 2), dy = (c.y - sh.to.y) / (sh.h / 2);
          expect(dx * dx + dy * dy, `an over-layer sprite on the token at ${s.time} ms`).toBeGreaterThan(1);
        }
      }
      if (s.time > sh.landAt + 100) lateUnder += visible(s, 'under');
    }
    expect(sparks, 'sparks are thrown out past the outline').toBeGreaterThan(0);
    expect(lateUnder, 'the ring, glow and dust play under the cards').toBeGreaterThan(0);
  });

  it('the impact bloom is token-sized and held at full strength for two frames', () => {
    const sh = shot();
    const s = new HandSummonScene(tex, 3);
    s.play(sh);
    s.update(sh.landAt + 1);
    const full = s.over.children.filter((c) => c.visible && c.alpha > 0.99);
    expect(full.length).toBeGreaterThan(0);
    s.update(BLOOM_HOLD_MS - 2);
    expect(s.over.children.some((c) => c.visible && c.alpha > 0.99)).toBe(true);
  });

  it('the light leaves the hand card and arrives straight into the slot, never across the row', () => {
    const sh = shot();
    const a = streakPoint(sh, 0), b = streakPoint(sh, 1), near = streakPoint(sh, 0.92);
    expect(a.x).toBeCloseTo(sh.from.x, 5);
    expect(a).toEqual(launchPoint(sh));
    expect(a.y, 'it leaves from the card edge, above its art').toBeLessThan(sh.from.y - sh.fromH / 2);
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

  it('reduced motion: no travel and no particles', () => {
    const s = new HandSummonScene(tex, 3);
    s.play(shot({ quiet: true }));
    const moving = 1 + 4 + 1; // the tether, the card and oval plates (4), the bloom; sparks follow
    for (let t = 0; t < 1200; t += 8) { s.update(8); expect(s.over.children.slice(1, 1 + moving).every((c) => !c.visible)).toBe(true); expect(s.over.children.slice(1 + moving).every((c) => !c.visible)).toBe(true); }
  });
});
