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
const sound = vi.hoisted(() => ({ seeds: vi.fn() }));
vi.mock('../sfx', () => ({ sfx: new Proxy({ growthSeeds: sound.seeds } as Record<string, unknown>, { get: (t, k: string) => t[k] ?? (() => {}) }) }));

import { FireBuf, MAX_PICTURES } from '../felFire/fireMesh';
import { spellCastFxFor } from '../choreo/bindings';
import { playDef } from '../fx/playDef';
import { SEED, type SeedCast, drawSeeds, seedKick } from './seedDraw';
import { clearSeeds, seedsLive, throwSeeds } from './seedFx';

const tick = (dt: number): void => { for (const fn of [...fx.ticks]) fn(dt); };
const run = (ms: number): void => { for (let t = 0; t < ms; t += 16) tick(16); };
const cast = (n = 4, from = 0): SeedCast => ({ x: 900, y: 300, from, seed: 0, bow: 0, targets: Array.from({ length: n }, (_, i) => ({ x: 200 + i * 210, y: 700 })) });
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

describe('Growth\'s seeds: the pictures (R-GROWTH-SEEDS-01)', () => {
  it('the same moment always draws the same pictures', () => {
    const a = new FireBuf(), b = new FireBuf();
    drawSeeds(a, new FireBuf(), 200, cast());
    drawSeeds(new FireBuf(), new FireBuf(), 90, cast());
    drawSeeds(b, new FireBuf(), 200, cast());
    expect(a.n).toBeGreaterThan(0);
    expect([...b.v.subarray(0, 400)]).toEqual([...a.v.subarray(0, 400)]);
  });

  it('the seeds start at the source and end on the two numbers of every minion', () => {
    const head = (t: number): Array<[number, number]> => {
      const o = new FireBuf();
      drawSeeds(o, new FireBuf(), t, { ...cast(1), targets: [{ x: 400, y: 700 }] });
      const out: Array<[number, number]> = [];
      for (let i = 0; i < o.n; i++) if (o.v[i * 20 + 4] === 8 && o.v[i * 20 + 2] === 30) out.push([o.v[i * 20]!, o.v[i * 20 + 1]!]);
      return out;
    };
    const first = head(SEED.throw + 2), last = head(SEED.land - 1);
    expect(first).toHaveLength(2);
    for (const [x, y] of first) { expect(Math.abs(x - 900)).toBeLessThan(12); expect(Math.abs(y - 300)).toBeLessThan(12); }
    expect(last.map(([x]) => Math.round(x)).sort((p, q) => p - q)).toEqual([334, 466]);
    for (const [, y] of last) expect(Math.round(y)).toBe(782);
  });

  it('nothing is drawn before it starts or after it is over, and the ring only comes with the landing', () => {
    const o = new FireBuf(), u = new FireBuf();
    drawSeeds(o, u, 90, cast(4, 100));
    drawSeeds(o, u, 100 + SEED.end + 1, cast(4, 100));
    expect(o.n + u.n).toBe(0);
    drawSeeds(o, u, SEED.land - 10, cast());
    expect(u.n).toBe(0);
    drawSeeds(o, u, SEED.land + 30, cast());
    expect(u.n).toBe(4);
  });

  it('seven minions under four casts at once stay inside the picture budget at every moment', () => {
    let most = 0;
    for (let t = 0; t < SEED.end + 500; t += 8) {
      const o = new FireBuf(), u = new FireBuf();
      for (let k = 0; k < 4; k++) drawSeeds(o, u, t, cast(7, k * 120));
      most = Math.max(most, o.n, u.n);
    }
    expect(most).toBeLessThan(MAX_PICTURES);
  });

  it('the card is at rest before the landing and settles back after it', () => {
    expect(seedKick(-1)).toBe(1);
    expect(seedKick(0)).toBeGreaterThan(1);
    expect(Math.abs(seedKick(700) - 1)).toBeLessThan(0.001);
  });
});

describe('Growth\'s seeds: playing it', () => {
  beforeEach(() => { fx.ticks.clear(); fx.layers = 0; sound.seeds.mockClear(); });
  afterEach(() => { clearSeeds(); document.body.replaceChildren(); });

  it('every Growth cast, from any phase, reaches the seeds through playDef, with its sound', () => {
    row('warband', 4, 800);
    const def = spellCastFxFor('growth')!.def; // the id every phase's Growth call resolves
    expect(def).toBe('growth-effect');
    const at = { x: 900, y: 400 };
    expect(playDef(def, { source: at, target: at, camera: { x: 960, y: 540 } })).not.toBeNull();
    expect(seedsLive()).toBe(1);
    expect(sound.seeds).toHaveBeenCalledTimes(1);
    expect(playDef(def, { source: at, target: at, camera: { x: 960, y: 540 } }, { muteSound: true })).not.toBeNull();
    expect(sound.seeds).toHaveBeenCalledTimes(1);
  });

  it('the seeds land on the caster\'s own side: the enemy row when the caster stands in it', () => {
    const mine = row('warband', 3, 800), theirs = row('tavern', 5, 250);
    const kicked = (els: HTMLElement[]): number => els.filter((u) => (u.firstElementChild as HTMLElement & { kicked?: boolean }).kicked).length;
    for (const u of [...mine, ...theirs]) { const c = u.firstElementChild as HTMLElement & { kicked?: boolean }; c.animate = (() => { c.kicked = true; return {} as Animation; }) as never; }
    playDef('growth-effect', { source: { x: 260, y: 250 }, target: { x: 260, y: 250 } }, { uids: { source: 'tavern0', target: 'tavern0' } });
    run(SEED.land + 40);
    expect([kicked(mine), kicked(theirs)]).toEqual([0, 5]);
    clearSeeds();
    playDef('growth-effect', { source: { x: 260, y: 800 }, target: { x: 260, y: 800 } }, { uids: { source: 'warband0', target: 'warband0' } });
    run(SEED.land + 40);
    expect(kicked(mine)).toBe(3);
  });

  it('one moment is one play however many casts it holds, and everything is given back at the end', async () => {
    const mine = row('warband', 7, 800);
    for (let i = 0; i < 3; i++) expect(throwSeeds({ x: 300 + i * 300, y: 400 }, mine, 0)).not.toBeNull();
    await Promise.resolve();
    expect(seedsLive()).toBe(1);
    expect(fx.layers).toBe(2);
    run(SEED.end + 40);
    expect(seedsLive()).toBe(0);
    expect(fx.layers).toBe(0);
    expect(fx.ticks.size).toBe(0);
  });

  it('two casts from the same spot in one moment follow each other', () => {
    const mine = row('warband', 4, 800);
    throwSeeds({ x: 900, y: 400 }, mine, 0);
    throwSeeds({ x: 900, y: 400 }, mine, 0);
    run(SEED.end + 40);
    expect(seedsLive()).toBe(1); // the second throw left `SEED.again` after the first and is still in the air
    run(SEED.again + 40);
    expect(seedsLive()).toBe(0);
  });

  it('with no minion to land on, or above the top playback speed, nothing is drawn', () => {
    expect(throwSeeds({ x: 900, y: 400 }, [], 0)).toBeNull();
    expect(throwSeeds({ x: 900, y: 400 }, row('warband', 2, 800), 0, 20)).toBeNull();
    expect(seedsLive()).toBe(0);
  });
});
