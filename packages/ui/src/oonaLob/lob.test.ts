// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fx = vi.hoisted(() => ({ ticks: new Set<(dt: number) => void>(), layers: 0, scale: 1, renderer: {} as unknown, art: true }));
vi.mock('../pixiFx', () => ({
  pixiFx: {
    get renderer() { return fx.renderer; }, rendererFor: () => fx.renderer, getTimeScale: () => fx.scale, frameId: () => 0, ensureUnderSlot: async () => null, ensureAboveSlot: async () => null, onRendererReady: () => {},
    mountLayer: () => { fx.layers++; return () => { fx.layers--; }; },
    addUpdater: (fn: (dt: number) => void) => { fx.ticks.add(fn); return () => { fx.ticks.delete(fn); }; },
  },
}));
vi.mock('./lobArt', async () => {
  const { Texture } = await import('pixi.js');
  const all = new Proxy({}, { get: () => new Proxy([], { get: () => Texture.WHITE }) });
  return { lobArt: () => (fx.art ? all : null), loadLobArt: async () => {}, uploadLobArt: async () => {} };
});

import '../fx/primitives';
import { projectileImpactMs } from '../useCombatReplay';
import { bindingFor } from '../choreo/bindings';
import { getDef } from '../fx/fxDefs';
import { playDef } from '../fx/playDef';
import { LAYER, LOB, STEPS, drawLob, hitKick, lobPose, muzzle, shotKick, type Lob, type Pic, type Sink } from './lobDraw';
import { clearLobs, lobsLive, throwLob } from './lobFx';

interface Drawn { layer: number; pic: Pic; cell: number; x: number; y: number; w: number; alpha: number; flip: boolean }
const lob = (over: Partial<Lob> = {}): Lob => ({ from: { x: 900, y: 600 }, oona: { x: 900, y: 600 }, to: { x: 500, y: 600 }, s: 1, tilt: 0, n: 0, shield: false, ...over });
function frame(t: number, l = lob()): Drawn[] {
  const out: Drawn[] = [];
  const q: Sink = (layer, pic, cell, x, y, w, _h, _r, alpha, flip) => { if (alpha > 0.004) out.push({ layer, pic, cell, x, y, w, alpha, flip }); };
  drawLob(q, t, l);
  return out;
}
const tick = (ms: number): void => { for (let t = 0; t < ms; t += 16) for (const fn of [...fx.ticks]) fn(16); };

describe('King Oona\'s banana: the picture (R-OONA-BANANA-01)', () => {
  it('lands when the def says it does, which is when the number goes up', () => {
    expect(projectileImpactMs('oona-banana')).toBe(LOB.hit);
  });

  it('leaves the mouth of her cannon, climbs over the row and comes down on the Beast', () => {
    const m = muzzle({ x: 900, y: 600 }), to = { x: 500, y: 600 };
    const a = lobPose(0, m, to), mid = lobPose(330, m, to), z = lobPose(LOB.hit, m, to);
    expect([a.x, a.y]).toEqual([m.x, m.y]);
    expect([z.x, z.y]).toEqual([to.x, to.y]);
    expect(mid.up).toBeGreaterThan(0.95);
    expect(mid.s).toBeGreaterThan(1.7);
    expect(z.up).toBeLessThan(0.05);
  });

  it('tumbles end over end twice, forward the way it is going, never rolling flat', () => {
    const m = { x: 500, y: 600 }, left = lobPose(LOB.hit, m, { x: 100, y: 600 }), right = lobPose(LOB.hit, m, { x: 900, y: 600 });
    expect(left.turn).toBeCloseTo(Math.PI * 4);
    expect(right.turn).toBeCloseTo(-Math.PI * 4);
    // Its lean on the screen hardly changes: the turning is the banana's own.
    expect(Math.abs(left.rot - lobPose(0, m, { x: 100, y: 600 }).rot)).toBeLessThan(0.36);
    const seen = new Set<number>();
    for (let t = 0; t < LOB.hit; t += 2) for (const d of frame(t)) if (d.pic === 'tumble') seen.add(d.cell);
    expect(seen.size).toBe(STEPS);
  });

  it('the banana is gone and the splat is there from the landing on, with nothing drawn outside its time', () => {
    const pics = (t: number): Set<Pic> => new Set(frame(t).map((d) => d.pic));
    expect(frame(-1)).toHaveLength(0);
    expect(frame(LOB.end)).toHaveLength(0);
    expect(pics(LOB.hit - 1).has('splat')).toBe(false);
    expect(pics(LOB.hit - 1).has('tumble')).toBe(true);
    const hit = pics(LOB.hit + 40);
    for (const p of ['splat', 'pulp', 'aura', 'ring', 'drop'] as const) expect(hit.has(p)).toBe(true);
    expect(hit.has('tumble')).toBe(false);
    expect(frame(LOB.end - 1)).toHaveLength(0); // it has all faded by itself, so nothing pops off
  });

  it('what spreads lies behind the cards, and the face of the Beast is clear again in a fifth of a second', () => {
    for (let b = 200; b < 700; b += 10) {
      for (const d of frame(LOB.hit + b)) if (d.layer >= LAYER.PULP) expect(['glow', 'core']).toContain(d.pic);
    }
  });

  it('a second banana on the same Beast is its own, mirrored splat, and a Taunt Beast is lit in its own shape', () => {
    const splat = (n: number): Drawn => frame(LOB.hit + 100, lob({ n })).find((d) => d.pic === 'splat')!;
    expect([splat(0).flip, splat(1).flip]).toEqual([false, true]);
    expect(splat(1).w).toBeGreaterThan(splat(0).w);
    const ring = (shield: boolean): number => frame(LOB.hit + 60, lob({ shield })).find((d) => d.pic === 'ring')!.cell;
    expect([ring(false), ring(true)]).toEqual([0, 1]);
  });

  it('both cards settle back to rest', () => {
    for (const k of [shotKick(420), hitKick(380, 1)]) { expect(Math.abs(k.s - 1)).toBeLessThan(0.003); expect(Math.abs(k.x) + Math.abs(k.y)).toBeLessThan(0.3); expect(Math.abs(k.rot)).toBeLessThan(0.002); }
  });
});

describe('King Oona\'s banana: playing it', () => {
  beforeEach(() => { fx.ticks.clear(); fx.layers = 0; fx.scale = 1; fx.renderer = {}; fx.art = true; });
  afterEach(() => { clearLobs(); vi.useRealTimers(); });
  const from = { x: 900, y: 600 }, to = { x: 500, y: 600 }, none = { oona: () => null, beast: () => null };
  const anchors = { source: from, target: to, camera: { x: 960, y: 540 } };

  it('her binding reaches it through playDef, and the def keeps its three sounds as they were', () => {
    const done = vi.fn(), def = (bindingFor('b2_oona', 'buffWave') as { def: string }).def;
    expect(playDef(def, anchors, { onDone: done })).not.toBeNull();
    expect(lobsLive()).toBe(1);
    tick(LOB.end + 32);
    expect(lobsLive()).toBe(0);
    expect(done).toHaveBeenCalledTimes(1);
    const sounds = getDef('oona-banana')!.layers.filter((l) => l.primitive === 'sound').map((l) => [l.at, (l.params as { gain: number }).gain]);
    expect(sounds).toEqual([[0, 0.304], [650, 0.136], [650, 0.56]]);
  });

  it('any number of bananas share one scene, and everything is handed back after the last', () => {
    const done = vi.fn();
    for (let i = 0; i < 6; i++) throwLob(from, { x: 200 + i * 150, y: 600 }, { ...none, onDone: done });
    expect([lobsLive(), fx.layers, fx.ticks.size]).toEqual([6, 2, 1]);
    tick(LOB.end + 32);
    expect([lobsLive(), fx.layers, fx.ticks.size, done.mock.calls.length]).toEqual([0, 0, 0, 6]);
  });

  it('it follows the place the Beast is settling into until it lands', () => {
    let at = { x: 500, y: 600 }, asked = 0;
    throwLob(from, to, { ...none, target: () => { asked++; return at; } });
    tick(320); at = { x: 420, y: 600 }; tick(320);
    const before = asked;
    expect(before).toBeGreaterThan(30);
    tick(400);
    expect(asked - before).toBeLessThan(6); // from the landing on it follows the Beast itself
  });

  it('a cancel, a hard stop and a hidden tab all end it, once', () => {
    vi.useFakeTimers();
    const done = vi.fn();
    const cancel = throwLob(from, to, { ...none, onDone: done })!;
    cancel(); cancel();
    expect(done).toHaveBeenCalledTimes(1);
    throwLob(from, to, { ...none, onDone: done }); clearLobs();
    expect(done).toHaveBeenCalledTimes(2);
    throwLob(from, to, { ...none, onDone: done }); vi.advanceTimersByTime(6001);
    expect([done.mock.calls.length, lobsLive(), fx.layers]).toEqual([3, 0, 0]);
  });

  it('a Skip draws nothing but still reports back, and without a canvas or its pictures it says so', () => {
    const done = vi.fn();
    fx.scale = 20;
    expect(throwLob(from, to, { ...none, onDone: done })).not.toBeNull();
    expect([lobsLive(), done.mock.calls.length]).toEqual([0, 1]);
    fx.scale = 1; fx.art = false;
    expect(throwLob(from, to, none)).toBeNull();
    fx.art = true; fx.renderer = null;
    expect(throwLob(from, to, none)).toBeNull();
  });
});
