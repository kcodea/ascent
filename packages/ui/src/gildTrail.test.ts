// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fx = vi.hoisted(() => ({ renderer: {} as object | null, tick: [] as ((dt: number) => void)[], sounds: [] as number[][], gone: false }));
vi.mock('./pixiFx', () => ({
  pixiFx: {
    get renderer() { return fx.renderer; }, getTimeScale: () => 1, mountLayer: () => () => undefined, onRendererReady: () => undefined,
    addUpdater: (f: (dt: number) => void) => { fx.tick.push(f); return () => { fx.tick = fx.tick.filter((x) => x !== f); }; },
  },
}));
vi.mock('./sfx', () => ({ sfx: { gildBraid: (n: number, after: number) => { fx.sounds.push([n, after]); return null; }, warmGildBraid: () => undefined } }));
vi.mock('./felFire/fireMesh', async (load) => {
  const real = await load<typeof import('./felFire/fireMesh')>();
  return { ...real, FireLayer: class { buf = new real.FireBuf(1000); mesh = { destroy: () => undefined }; commit(): void { /* */ } clear(): void { /* */ } destroy(): void { /* */ } } };
});
vi.mock('pixi.js', async (load) => ({ ...(await load<object>()), Container: class { scale = { set: () => undefined }; addChild(): void { /* */ } destroy(): void { /* */ } } }));
vi.mock('./cardFollow', () => ({ CardFollow: { of: () => ({ now: { x: 160, y: 280, s: 1, tilt: 0 }, get gone() { return fx.gone; }, update() { return this; } }) } }));

import { braidsLive, clearBraids } from './gildBraid/braidFx';
import { BRAID_SPEED } from './gildBraid/braidConfig';
import { braidTimes } from './gildBraid/braidDraw';
import { playGildTrail } from './gildTrail';

const rect = { left: 100, top: 200, width: 120, height: 160 } as DOMRect;
function goldCard(): HTMLElement {
  const zone = document.createElement('div'), el = document.createElement('div'), plate = document.createElement('img');
  zone.dataset.zone = 'hand'; plate.className = 'cardplate'; el.dataset.uid = 'g1';
  Object.defineProperty(plate, 'offsetWidth', { value: 224 });
  el.getBoundingClientRect = plate.getBoundingClientRect = () => rect;
  el.appendChild(plate); zone.appendChild(el); document.body.appendChild(zone);
  return el;
}
const THREE = [{ x: 10, y: 10 }, { x: 20, y: 20 }, { x: 30, y: 30 }];
const hidden = (el: HTMLElement): boolean => el.style.getPropertyValue('opacity') === '0';
const run = (ms: number): void => { for (let i = 0; i < ms; i += 5) for (const f of [...fx.tick]) f(5); };

beforeEach(() => { vi.useFakeTimers(); fx.renderer = {}; fx.sounds = []; fx.gone = false; });
afterEach(() => { clearBraids(); vi.useRealTimers(); document.body.innerHTML = ''; });

describe('playGildTrail (R-FX-TRIPLE-BRAID-01)', () => {
  const gold = braidTimes(3).gild;
  it('keeps the Gilded card out of sight until the lights meet, then shows it', () => {
    const el = goldCard();
    expect(playGildTrail(THREE, el)).toBe(true);
    expect(hidden(el)).toBe(true);
    run(gold - 15); expect(hidden(el)).toBe(true);
    run(30); expect(hidden(el)).toBe(false);
    run(800); expect(braidsLive()).toBe(0);
  });
  it('a second set of the same action waits its turn, out of sight all the while, and its sounds wait with it', () => {
    const a = goldCard(), b = goldCard();
    playGildTrail(THREE, a, 0); playGildTrail(THREE, b, 1);
    run(gold + 15); expect([hidden(a), hidden(b)]).toEqual([false, true]);
    run(BRAID_SPEED.next); expect(hidden(b)).toBe(false);
    expect(fx.sounds).toEqual([[3, 0], [3, BRAID_SPEED.next]]);
  });
  it('a stopped clock, leaving the Shop, a tap and the card being played each end with the card in sight', () => {
    const wall = goldCard(); playGildTrail(THREE, wall); vi.advanceTimersByTime(6000); expect(hidden(wall)).toBe(false);
    const left = goldCard(); playGildTrail(THREE, left); clearBraids(); expect(hidden(left)).toBe(false);
    const tap = goldCard(); playGildTrail(THREE, tap); tap.dispatchEvent(new Event('pointerdown')); expect(hidden(tap)).toBe(false); clearBraids();
    const gone = goldCard(); playGildTrail(THREE, gone); fx.gone = true; run(300); expect(hidden(gone)).toBe(false); expect(braidsLive()).toBe(0);
  });
  it('never touches the card when nothing can be drawn', () => {
    fx.renderer = null;
    const el = goldCard();
    expect(playGildTrail(THREE, el)).toBe(false);
    expect(playGildTrail([], el)).toBe(false);
    expect(hidden(el)).toBe(false);
  });
});
