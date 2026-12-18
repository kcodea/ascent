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
const sound = vi.hoisted(() => ({ stars: vi.fn() }));
vi.mock('../sfx', () => ({ sfx: new Proxy({ riftStars: sound.stars } as Record<string, unknown>, { get: (t, k: string) => t[k] ?? (() => {}) }) }));

import { FireBuf, MAX_PICTURES } from '../felFire/fireMesh';
import { spellCastFxFor } from '../choreo/bindings';
import { playDef } from '../fx/playDef';
import { STAR, type StarCast, drawStars, starEnd, starKick, starLandsAt } from './starDraw';
import { clearStars, dropStars, starsLive } from './starFx';

const tick = (dt: number): void => { for (const fn of [...fx.ticks]) fn(dt); };
const run = (ms: number): void => { for (let t = 0; t < ms; t += 16) tick(16); };
const cast = (n = 4, from = 0): StarCast => ({ from, targets: Array.from({ length: n }, (_, i) => ({ x: 200 + i * 210, y: 700 })) });
/** Lay out a row of minions the way the game does: `[data-zone] .row > [data-uid] > .card`. */
function row(zone: 'warband' | 'tavern', n: number, y: number): HTMLElement[] {
  const z = document.createElement('div'), r = document.createElement('div');
  z.dataset.zone = zone; r.className = 'row';
  r.getBoundingClientRect = () => ({ left: 100, right: 1800, top: y - 90, bottom: y + 90, width: 1700, height: 180, x: 100, y: y - 90, toJSON: () => ({}) });
  const out: HTMLElement[] = [];
  for (let i = 0; i < n; i++) {
    const u = document.createElement('div'), c = document.createElement('div');
    u.dataset.uid = `${zone}${i}`; c.className = 'card';
    c.getBoundingClientRect = () => ({ left: 200 + i * 200, right: 320 + i * 200, top: y - 72, bottom: y + 72, width: 120, height: 144, x: 200 + i * 200, y: y - 72, toJSON: () => ({}) });
    u.append(c); r.append(u); out.push(u);
  }
  z.append(r); document.body.append(z);
  return out;
}

describe('Waking Rift\'s stars: the pictures (R-WAKING-RIFT-STARFALL-01)', () => {
  it('the same moment always draws the same pictures', () => {
    const a = new FireBuf(), b = new FireBuf();
    drawStars(a, new FireBuf(), 120, cast());
    drawStars(new FireBuf(), new FireBuf(), 40, cast());
    drawStars(b, new FireBuf(), 120, cast());
    expect(a.n).toBeGreaterThan(0);
    expect([...b.v.subarray(0, 400)]).toEqual([...a.v.subarray(0, 400)]);
  });

  it('a blue star lands on each minion down the row, then a gold one: two landings each', () => {
    expect([0, 1, 2].map((j) => starLandsAt(j, 0))).toEqual([STAR.land, STAR.land + STAR.step, STAR.land + 2 * STAR.step]);
    expect(starLandsAt(0, 1) - starLandsAt(0, 0)).toBe(STAR.again);
    // One ring leaves the rim per landing, behind the card.
    const rings = (t: number): number => {
      const u = new FireBuf();
      drawStars(new FireBuf(), u, t, cast(1));
      let n = 0;
      for (let i = 0; i < u.n; i++) if (u.v[i * 20 + 4] === 4) n++;
      return n;
    };
    expect(rings(STAR.land - 5)).toBe(0);
    expect(rings(STAR.land + 20)).toBe(1);
    expect(rings(starLandsAt(0, 1) + 20)).toBe(1);
  });

  it('a falling star shrinks onto the card: bigger means further up', () => {
    const size = (t: number): number => { const o = new FireBuf(); drawStars(o, new FireBuf(), t, cast(1)); return o.v[2]!; };
    expect(size(20)).toBeGreaterThan(size(100));
    expect(size(100)).toBeGreaterThan(size(STAR.land - 2));
  });

  it('nothing is drawn before it starts or after it is over', () => {
    const o = new FireBuf(), u = new FireBuf();
    drawStars(o, u, 90, cast(4, 100));
    drawStars(o, u, 100 + starEnd(4) + 1, cast(4, 100));
    expect(o.n + u.n).toBe(0);
  });

  it('seven minions under two casts stay inside the picture budget at every moment', () => {
    let most = 0;
    for (let t = 0; t < starEnd(7) + 700; t += 8) {
      const o = new FireBuf(), u = new FireBuf();
      for (let k = 0; k < 2; k++) drawStars(o, u, t, cast(7, k * 600));
      most = Math.max(most, o.n, u.n);
    }
    expect(most).toBeLessThan(MAX_PICTURES);
  });

  it('the card is at rest before the landing, pressed by it, and settles back', () => {
    expect(starKick(-1)).toBe(1);
    expect(starKick(0)).toBeLessThan(1);
    expect(Math.abs(starKick(700) - 1)).toBeLessThan(0.001);
  });
});

describe('Waking Rift\'s stars: playing it', () => {
  beforeEach(() => { fx.ticks.clear(); fx.layers = 0; sound.stars.mockClear(); });
  afterEach(() => { clearStars(); document.body.replaceChildren(); });

  it('every Waking Rift cast, from any phase, reaches the stars through playDef, with its sound', () => {
    row('warband', 4, 800);
    const def = spellCastFxFor('sparkplug')!.def; // the id every phase's Waking Rift call resolves
    expect(def).toBe('waking-rift-fx');
    const at = { x: 900, y: 400 };
    expect(playDef(def, { source: at, target: at, camera: { x: 960, y: 540 } })).not.toBeNull();
    expect(starsLive()).toBe(1);
    expect(sound.stars).toHaveBeenCalledWith(4);
    expect(playDef(def, { source: at, target: at, camera: { x: 960, y: 540 } }, { muteSound: true })).not.toBeNull();
    expect(sound.stars).toHaveBeenCalledTimes(1);
  });

  it('the stars land on the caster\'s own side, and press every card twice', () => {
    const mine = row('warband', 3, 800), theirs = row('tavern', 5, 250);
    const hits = (els: HTMLElement[]): number[] => els.map((u) => (u.firstElementChild as HTMLElement & { hits?: number }).hits ?? 0);
    for (const u of [...mine, ...theirs]) { const c = u.firstElementChild as HTMLElement & { hits?: number }; c.animate = (() => { c.hits = (c.hits ?? 0) + 1; return {} as Animation; }) as never; }
    playDef('waking-rift-fx', { source: { x: 260, y: 250 }, target: { x: 260, y: 250 } }, { uids: { source: 'tavern0', target: 'tavern0' } });
    run(starEnd(5) + 40);
    expect(hits(mine)).toEqual([0, 0, 0]);
    expect(hits(theirs)).toEqual([2, 2, 2, 2, 2]);
    expect(starsLive()).toBe(0);
    expect(fx.layers).toBe(0);
    expect(fx.ticks.size).toBe(0);
  });

  it('two casts in one moment are one play, and the second follows the first', async () => {
    const mine = row('warband', 4, 800);
    expect(dropStars(mine)).not.toBeNull();
    expect(dropStars(mine)).not.toBeNull();
    await Promise.resolve();
    expect(starsLive()).toBe(1);
    expect(fx.layers).toBe(2);
    run(starEnd(4) + 40);
    expect(starsLive()).toBe(1);
    run(2 * STAR.again + 40);
    expect(starsLive()).toBe(0);
  });

  it('with no minion to land on, or above the top playback speed, nothing is drawn', () => {
    expect(dropStars([])).toBeNull();
    expect(dropStars(row('warband', 2, 800), 20)).toBeNull();
    expect(starsLive()).toBe(0);
  });
});
