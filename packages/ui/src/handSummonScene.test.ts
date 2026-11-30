/**
 * The summon-from-hand Pixi scene, headless (R-HANDSUMMON-FX-01, round 5). Pinned: it is pooled (a fixed set of sprites
 * for its whole life, nothing allocated per play); the throw is ONE motion (it is moving on every frame from the peel to
 * the impact, never hovering, and it never waits as a finished oval: arrival IS the impact); the impact flash is full
 * for two frames and gone soon after; the rays and sparks keep off the stat badges; the rings and dust play on the board
 * (under the cards); the tribe colour reaches the light; reduced motion drops the travel and the particles.
 */
import { describe, expect, it } from 'vitest';
import { Texture } from 'pixi.js';
import {
  BLOOM_END_MS, BLOOM_HOLD_MS, HandSummonScene, accentOf, clearAngles, cubicBezier, launchPoint, streakPoint, streakProgress, type HandSummonShot,
} from './handSummonScene';
import type { HandSummonTextures } from './handSummonTextures';
import { HAND_SUMMON_LAND_TAIL_MS } from './handSummonConfig';

const T = Texture.WHITE;
const tex: HandSummonTextures = { glow: T, aura: [T, T], fill: [T, T], rim: [T, T], flash: T, sheen: T, spark: T, wave: T, puff: [T, T, T] };
const shot = (over: Partial<HandSummonShot> = {}): HandSummonShot => ({
  from: { x: 900, y: 1000 }, fromW: 140, fromH: 200, poseX: 900, poseY: 984, fireScale: 1.06, to: { x: 700, y: 600 }, w: 120, h: 160, lift: 1,
  rimAt: 130, peelMs: 50, departAt: 210, landAt: 490, arcPx: 24, carrierSize: 1, arriveScale: 0.9, accent: 0x4ea83b, accentLight: 0xa0d896, art: null,
  rimFlash: 1, landGlow: 1, landWave: 1, sparks: 12, dust: 4, ...over,
});
const visible = (s: HandSummonScene, layer: 'over' | 'under'): number => s[layer].children.filter((c) => c.visible).length;
/** The travelling card's sprites: the two auras, the two faces, the art ghost, the two rims (in that order). */
const carrier = (s: HandSummonScene) => s.over.children.filter((c) => c.visible && (c as { texture?: Texture }).texture === T && Math.abs(c.scale.x) > 0 && c.alpha > 0.2);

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

  it('the throw is one motion: it accelerates off the card, brakes into the slot, never stands still, arrives ON the impact', () => {
    const sh = shot();
    let prev = streakPoint(sh, streakProgress(sh.departAt, sh.departAt, sh.landAt));
    const steps: number[] = [];
    for (let t = sh.departAt + 16; t <= sh.landAt; t += 16) {
      const p = streakPoint(sh, streakProgress(t, sh.departAt, sh.landAt));
      steps.push(Math.hypot(p.x - prev.x, p.y - prev.y));
      prev = p;
    }
    // moving on every frame but the very last brake
    expect(steps.slice(0, -1).every((d) => d > 0.5)).toBe(true);
    // accelerates, then brakes: the fastest frame is in the middle, the first and last are slow
    const max = Math.max(...steps), at = steps.indexOf(max);
    expect(at).toBeGreaterThan(2);
    expect(at).toBeLessThan(steps.length - 3);
    expect(steps[0]!).toBeLessThan(max * 0.35);
    expect(steps[steps.length - 1]!, 'still moving on the impact frame (no empty oval waiting)').toBeGreaterThan(max * 0.1);
    expect(steps[steps.length - 1]!, 'but braking').toBeLessThan(max * 0.5);
    expect(streakPoint(sh, 1)).toEqual(sh.to);
    // the bow: some 20 px off the straight line at its middle
    const mid = streakPoint(sh, 0.5), a = { x: sh.poseX, y: sh.poseY - 8 }, b = sh.to;
    const off = Math.abs((b.x - a.x) * (a.y - mid.y) - (a.x - mid.x) * (b.y - a.y)) / Math.hypot(b.x - a.x, b.y - a.y);
    expect(off).toBeGreaterThan(15);
    expect(off).toBeLessThan(35);
  });

  it('the CSS curve is solved right', () => {
    const e = cubicBezier(0.55, 0, 0.2, 1);
    expect(e(0)).toBe(0);
    expect(e(1)).toBeCloseTo(1, 5);
    expect(e(0.2)).toBeLessThan(0.12);
    expect(e(0.8)).toBeGreaterThan(0.9);
  });

  it('no finished empty oval waits in the slot: the card is still travelling until the impact frame, then gone', () => {
    const sh = shot();
    const s = new HandSummonScene(tex, 3);
    s.play(sh);
    s.update(sh.landAt - 20);
    expect(carrier(s).length).toBeGreaterThan(0);
    s.update(20);
    // the impact frame: the flash, no travelling card
    s.update(1);
    const flashOn = s.over.children.some((c) => c.visible && c.alpha > 0.99);
    expect(flashOn).toBe(true);
  });

  it('the impact flash is full for two frames and gone five frames later', () => {
    const sh = shot();
    const s = new HandSummonScene(tex, 3);
    s.play(sh);
    s.update(sh.landAt + 1);
    expect(s.over.children.some((c) => c.visible && c.alpha > 0.99)).toBe(true);
    s.update(BLOOM_HOLD_MS - 2);
    expect(s.over.children.some((c) => c.visible && c.alpha > 0.99)).toBe(true);
    s.update(BLOOM_END_MS);
    // only sparks (thin streaks) remain over the cards by now
    expect(s.over.children.filter((c) => c.visible).every((c) => Math.abs(c.scale.y) <= 0.45)).toBe(true);
  });

  it('rays and sparks leave between the stat badges, never toward them', () => {
    let seed = 1;
    const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (const n of [12, 12, 8]) {
      for (const a of clearAngles(n, R)) {
        for (const badge of [Math.PI / 4, (3 * Math.PI) / 4]) expect(Math.abs(Math.atan2(Math.sin(a - badge), Math.cos(a - badge)))).toBeGreaterThan(0.4);
      }
    }
  });

  it('the rings and the dust play on the board (under the cards), after the impact', () => {
    const sh = shot();
    const s = new HandSummonScene(tex, 3);
    s.play(sh);
    let under = 0;
    for (let t = 0; t < sh.landAt + 400; t += 8) { s.update(8); if (s.time < sh.landAt) expect(visible(s, 'under')).toBe(0); else under += visible(s, 'under'); }
    expect(under).toBeGreaterThan(0);
  });

  it('the ribbon is tied to the hand card edge and the light starts on the card', () => {
    const sh = shot();
    const e = launchPoint(sh);
    expect(e.y).toBeCloseTo(sh.poseY - (sh.fromH * sh.fireScale) / 2, 5);
    expect(streakPoint(sh, 0)).toEqual({ x: sh.poseX, y: sh.poseY - 8 });
  });

  it('the tribe colour reaches the light; neutral (or no hue) is gold', () => {
    expect(accentOf('#4ea83b').accent).toBe(0x4ea83b);
    expect(accentOf('#9a8d79').accent).toBe(0xffc64a);
    expect(accentOf(undefined).accent).toBe(0xffc64a);
    const s = new HandSummonScene(tex, 3);
    s.play(shot());
    expect(s.over.children.some((c) => (c as { tint?: number }).tint === 0x4ea83b)).toBe(true);
  });

  it('is deterministic: the same seed draws the same frames', () => {
    const pose = (seed: number): string => {
      const s = new HandSummonScene(tex, seed);
      s.play(shot());
      const out: string[] = [];
      for (let i = 0; i < 50; i++) { s.update(16); for (const c of [...s.over.children, ...s.under.children]) out.push(c.visible ? `${c.x.toFixed(2)},${c.y.toFixed(2)},${c.alpha.toFixed(3)}` : '-'); }
      return out.join('|');
    };
    expect(pose(4)).toBe(pose(4));
  });

  it('reduced motion: no travel and no particles', () => {
    const s = new HandSummonScene(tex, 3);
    s.play(shot({ quiet: true }));
    for (let t = 0; t < 1000; t += 8) {
      s.update(8);
      expect(visible(s, 'under')).toBe(0);
      // at most the hand card's glow, and the flash's two sprites
      expect(visible(s, 'over')).toBeLessThanOrEqual(2);
    }
  });
});
