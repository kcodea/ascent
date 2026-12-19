// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fx = vi.hoisted(() => ({ ticks: new Set<(dt: number) => void>(), layers: 0 }));
vi.mock('../pixiFx', () => ({
  pixiFx: {
    renderer: {}, rendererFor: () => ({}), getTimeScale: () => 1, ensureUnderSlot: async () => null, ensureAboveSlot: async () => null, onRendererReady: () => {},
    mountLayer: () => { fx.layers++; return () => { fx.layers--; }; },
    addUpdater: (fn: (dt: number) => void) => { fx.ticks.add(fn); return () => { fx.ticks.delete(fn); }; },
  },
}));
vi.mock('../felFire/fireMesh', async (real) => {
  const m = await real<typeof import('../felFire/fireMesh')>();
  class FireLayer { buf = new m.FireBuf(); mesh = {}; commit(): void {} clear(): void { this.buf.reset(); } link(): void {} destroy(): void {} }
  return { ...m, FireLayer };
});
vi.mock('pixi.js', async (real) => ({ ...(await real<typeof import('pixi.js')>()), Container: class { scale = { set() {} }; addChild(): void {} destroy(): void {} } }));

import { FireBuf, MAX_PICTURES } from '../felFire/fireMesh';
import { spellCastFanOutFor } from '../choreo/bindings';
import { playDef } from '../fx/playDef';
import { BREATH, type Breath, breathKick, drawBreath } from './breathDraw';
import { breathe, breathsLive, clearBreaths } from './breathFx';

const tick = (dt: number): void => { for (const fn of [...fx.ticks]) fn(dt); };
const run = (ms: number): void => { for (let t = 0; t < ms; t += 16) tick(16); };
const one = (x = 400, from = 0): Breath => ({ x, y: 500, dir: -1, from, seed: 1 });

describe('Dragonflame\'s breath: the pictures (R-DRAGONFLAME-BREATH-01)', () => {
  it('the same moment always draws the same pictures', () => {
    const a = new FireBuf(), b = new FireBuf();
    drawBreath(a, new FireBuf(), 150, one());
    drawBreath(new FireBuf(), new FireBuf(), 60, one());
    drawBreath(b, new FireBuf(), 150, one());
    expect(a.n).toBeGreaterThan(0);
    expect([...b.v.subarray(0, 400)]).toEqual([...a.v.subarray(0, 400)]);
  });

  it('the fire runs up the screen for your minions and down it for the enemy\'s', () => {
    const ys = (dir: 1 | -1, t: number): number => {
      const o = new FireBuf();
      drawBreath(o, new FireBuf(), t, { ...one(), dir });
      let sum = 0;
      for (let i = 0; i < o.n - 1; i++) sum += o.v[i * 20 + 1]!;
      return sum / (o.n - 1);
    };
    expect(ys(-1, 220)).toBeLessThan(ys(-1, 60));
    expect(ys(1, 220)).toBeGreaterThan(ys(1, 60));
  });

  it('nothing is drawn before it starts or after it is over, and the ring only comes with the landing', () => {
    const o = new FireBuf(), u = new FireBuf();
    drawBreath(o, u, 90, one(400, 100));
    drawBreath(o, u, 100 + BREATH.end + 1, one(400, 100));
    expect(o.n + u.n).toBe(0);
    drawBreath(o, u, BREATH.land - 10, one());
    expect(u.n).toBe(0);
    drawBreath(o, u, BREATH.land + 30, one());
    expect(u.n).toBe(1);
  });

  it('seven minions breathed on four times each stay inside the picture budget at every moment', () => {
    const all = Array.from({ length: 28 }, (_, i) => one(100 + (i % 7) * 200, Math.floor(i / 7) * BREATH.again));
    let most = 0;
    for (let t = 0; t < BREATH.end + 300; t += 8) {
      const o = new FireBuf(), u = new FireBuf();
      for (const b of all) drawBreath(o, u, t, b);
      most = Math.max(most, o.n, u.n);
    }
    expect(most).toBeLessThan(MAX_PICTURES);
  });

  it('the card is at rest before the landing and settles back after it', () => {
    expect(breathKick(-1)).toBe(1);
    expect(breathKick(0)).toBeLessThan(1);
    expect(Math.abs(breathKick(600) - 1)).toBeLessThan(0.001);
  });
});

describe('Dragonflame\'s breath: playing it', () => {
  beforeEach(() => { fx.ticks.clear(); fx.layers = 0; });
  afterEach(() => { clearBreaths(); document.body.replaceChildren(); });

  it('every Dragonflame buff, from any phase, reaches the breath through playDef', () => {
    const at = { x: 300, y: 700 };
    const def = spellCastFanOutFor('sp_dragonflame')!.def; // the id every phase's Dragonflame call resolves
    expect(def).toBe('dragonflame');
    expect(playDef(def, { source: at, target: at })).not.toBeNull();
    expect(breathsLive()).toBe(1);
  });

  it('one moment is one play however many minions it buffs, and everything is given back at the end', async () => {
    for (let i = 0; i < 7; i++) expect(breathe({ x: 100 + i * 200, y: 700 }, null, -1)).not.toBeNull();
    await Promise.resolve();
    expect(breathsLive()).toBe(1);
    expect(fx.layers).toBe(2);
    run(BREATH.end + 40);
    expect(breathsLive()).toBe(0);
    expect(fx.layers).toBe(0);
    expect(fx.ticks.size).toBe(0);
  });

  it('breaths on the same minion in one moment follow each other, and the play lasts until the last', () => {
    for (let i = 0; i < 3; i++) breathe({ x: 300, y: 700 }, null, -1);
    run(BREATH.end + 40);
    expect(breathsLive()).toBe(1);
    run(2 * BREATH.again + 40);
    expect(breathsLive()).toBe(0);
  });

  it('a minion already waiting on many breaths takes no more', () => {
    for (let i = 0; i < 30; i++) breathe({ x: 300, y: 700 }, null, -1);
    run(BREATH.end + 7 * BREATH.again + 80);
    expect(breathsLive()).toBe(0);
  });

  it('above the top playback speed nothing is drawn', () => {
    expect(breathe({ x: 300, y: 700 }, null, -1, 20)).toBeNull();
    expect(breathsLive()).toBe(0);
  });
});
