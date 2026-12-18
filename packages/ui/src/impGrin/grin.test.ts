// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fx = vi.hoisted(() => ({ ticks: new Set<(dt: number) => void>(), layers: 0 }));
const snickers = vi.hoisted(() => ({ n: 0 }));
vi.mock('../sfx', async (real) => {
  const m = await real<typeof import('../sfx')>();
  return { ...m, sfx: { ...m.sfx, impSnicker: () => { snickers.n++; } } };
});
vi.mock('../pixiFx', () => ({
  pixiFx: {
    renderer: {}, getTimeScale: () => 1, ensureUnderSlot: async () => null, onRendererReady: () => {},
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
import { drawFlare, drawGrin, GRIN, grinEnd, grinStep, type Grinner } from './grinDraw';
import { clearGrins, grin, grinAlone, grinsLive } from './grinFx';

const tick = (dt: number): void => { for (const fn of [...fx.ticks]) fn(dt); };
const run = (ms: number): void => { for (let t = 0; t < ms; t += 16) tick(16); };
const card = (x: number, y = 500): { el: Element; move(to: number): void } => {
  let left = x;
  const el = document.createElement('div');
  el.getBoundingClientRect = () => ({ left, top: y, width: 190, height: 216, right: left + 190, bottom: y + 216, x: left, y, toJSON() {} }) as DOMRect;
  document.body.append(el);
  return { el, move: (to) => { left = to; } };
};
const board = (n: number, lands: number[] = [GRIN.hit]): Grinner[] => Array.from({ length: n }, (_, i) => ({ x: 100 + i * 200, y: 500, k: 1, from: { x: 0, y: 500 }, lands }));

describe('the wicked grin: the pictures (R-IMP-GRIN-01)', () => {
  it('the same moment always draws the same pictures', () => {
    const a = new FireBuf(), b = new FireBuf(), u = new FireBuf(), T = board(1)[0]!;
    drawGrin(a, u, 350, T, 0);
    drawGrin(new FireBuf(), new FireBuf(), 120, T, 0);
    drawGrin(b, new FireBuf(), 350, T, 0);
    expect(a.n).toBeGreaterThan(0);
    expect(b.n).toBe(a.n);
    expect([...b.v.subarray(0, 400)]).toEqual([...a.v.subarray(0, 400)]);
  });

  it('a full board of Imps, hit many times over, stays inside the picture budget at every moment', () => {
    const imps = board(7, [520, 630, 740, 850, 960]);
    let most = 0;
    for (let t = 0; t < grinEnd(imps[0]!); t += 8) {
      const o = new FireBuf(), u = new FireBuf();
      drawFlare(o, u, t, { x: 0, y: 500 });
      imps.forEach((T, i) => drawGrin(o, u, t, T, i));
      most = Math.max(most, o.n, u.n);
    }
    expect(most).toBeLessThan(MAX_PICTURES);
  });

  it('a buff while the face is up joins it and lands after the one before; a later one starts a new grin', () => {
    expect(grinStep(null)).toEqual({ fresh: true, land: GRIN.hit });
    const second = grinStep(0);
    expect(second.fresh).toBe(false);
    expect(second.land).toBeGreaterThan(GRIN.hit);
    expect(grinStep(0, second.land).land).toBeGreaterThan(second.land);
    expect(grinStep(GRIN.hit)).toEqual({ fresh: true, land: GRIN.hit });
  });
});

describe('the wicked grin: playing it', () => {
  beforeEach(() => { fx.ticks.clear(); fx.layers = 0; });
  afterEach(() => { clearGrins(); document.body.replaceChildren(); });

  it('one moment is one play however many Imps it buffs, and everything is given back at the end', async () => {
    for (let i = 0; i < 7; i++) expect(grin(`i${i}`, card(i * 200).el, { x: 0, y: 0 })).toBe(GRIN.hit);
    await Promise.resolve();
    expect(grinsLive()).toBe(1);
    run(GRIN.hit + GRIN.tail + 40);
    expect(grinsLive()).toBe(0);
    expect(fx.layers).toBe(0);
    expect(fx.ticks.size).toBe(0);
  });

  it('a second buff on the same Imp joins its face, and the answer is the wait until its own landing', async () => {
    const c = card(0).el;
    grin('i', c, null);
    await Promise.resolve();
    run(160);
    const wait = grin('i', c, null);
    expect(grinsLive()).toBe(1);
    expect(wait).toBe(grinStep(160).land - 160);
    run(GRIN.hit);
    grin('i', c, null); // the face has sunk: a new one
    expect(grinsLive()).toBe(2);
  });

  it('the face follows its card while the row makes room', () => {
    const c = card(0), spy = vi.spyOn(c.el, 'getBoundingClientRect');
    grin('i', c.el, null);
    c.move(-100);
    tick(16);
    const early = spy.mock.calls.length;
    expect(early).toBeGreaterThan(1);
    run(GRIN.hit); // a still row is only glanced at
    expect(spy.mock.calls.length - early).toBeLessThan(26);
    const done = spy.mock.calls.length;
    run(200);
    expect(spy.mock.calls.length).toBe(done); // and never once the face has sunk
  });

  it('above the top playback speed nothing is drawn, and the number still lands on time', () => {
    expect(grin('i', card(0).el, null, 20)).toBe(GRIN.hit);
    expect(grinsLive()).toBe(0);
  });

  it('a burst of grins is one snicker', () => {
    const before = snickers.n;
    grin('s1', card(0).el, null);
    grin('s2', card(1).el, null);
    expect(snickers.n - before).toBeLessThanOrEqual(1);
  });

  it('with no Imp on the board an Imp card fades in beside the giver for the grin to land on, and is gone after', async () => {
    vi.useFakeTimers();
    try {
      const giver = card(0).el.getBoundingClientRect();
      grinAlone('ghost', giver, 1, { before: { attack: 1, health: 1 }, after: { attack: 3, health: 2 } });
      expect(document.querySelectorAll('.grinimp').length).toBe(1);
      expect(grinsLive()).toBe(1);
      clearGrins();
      await vi.runAllTimersAsync();
      expect(document.querySelectorAll('.grinimp').length).toBe(0);
    } finally { vi.useRealTimers(); }
  });

  it('with no Imp on the board the grin shows beside the giver, one at a time for each side', async () => {
    const giver = card(0).el.getBoundingClientRect();
    grinAlone('player', giver);
    await Promise.resolve();
    grinAlone('player', giver);
    expect(grinsLive()).toBe(1);
    grinAlone('enemy', giver);
    expect(grinsLive()).toBe(2);
  });
});
