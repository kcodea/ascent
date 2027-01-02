// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// R-FX-ARROW-DISSOLVE-01 (owner 2027-01-02, "these are perfect"): an aimed card burns into the point its arrow grows from.
const h = vi.hoisted(() => ({ tick: null as ((dt: number) => void) | null, draws: [] as [number, number][], off: 0 }));
vi.mock('../pixiFx', () => ({ pixiFx: { renderer: {}, mountLayer: () => () => { h.off++; }, addUpdater: (f: (dt: number) => void) => { h.tick = f; return () => { h.tick = null; }; }, onRendererReady: () => undefined } }));
vi.mock('./arrowDraw', async (real) => ({ ...(await real<typeof import('./arrowDraw')>()), ArrowLayer: class { mesh = {}; draw(_d: unknown, card: number, loose: number): void { h.draws.push([card, loose]); } clear(): void { /* nothing */ } link(): void { /* nothing */ } } }));
vi.mock('pixi.js', async (real) => ({ ...(await real<typeof import('pixi.js')>()), Container: class { addChild(): void { /* nothing */ } destroy(): void { /* nothing */ } } }));
import { ARROW, burnAt, frontAt, HALF_H, HALF_W, keepAt, LOOSE_MS, TAIL_MS } from './arrowDraw';
import { arrowsLive, clearArrows, intoArrow, outOfArrow } from './arrowFx';
import { stepOf } from './arrowMask';

const src = (f: string): string => readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', f), 'utf8');
const card = (cls: string, x = 500): HTMLElement => {
  const el = document.createElement('div');
  el.className = cls;
  el.innerHTML = '<div class="card" data-uid="a"><img class="cardplate" src="plate.webp"></div>';
  el.querySelector('.cardplate')!.getBoundingClientRect = () => new DOMRect(x, 400, 224, 354);
  document.body.appendChild(el);
  return el;
};
const go = (ms: number): void => { for (let t = 0; t < ms; t += 10) h.tick?.(10); };
const copies = (): number => document.querySelectorAll('.formcopy').length;
const aim = (held: HTMLElement): boolean => intoArrow({ uid: 'a', at: { x: 620, y: 560 }, ruby: false, held, slot: null });

beforeEach(() => { vi.useFakeTimers(); h.draws.length = 0; });
afterEach(() => { clearArrows(); document.body.innerHTML = ''; vi.useRealTimers(); });

describe('the numbers', () => {
  it('are the ones he locked', () => {
    expect(ARROW).toEqual({ ms: 120, wait: 0, reach: 40, edge: 0.7, detail: 0.7, pull: 0.5, twist: 0.15, light: 0.5, glow: 1, smoke: 0.9, smokeReach: 0.5, curl: 1.2, core: 0.8, coreSize: 1, ripple: 0.2, rippleSize: 1.15, rippleSpeed: 1.55, motes: 1, moteSize: 1, moteReach: 1, moteMs: 750 });
  });
  it('the card burns from the outside in, whichever way you look, and is all there at the start and all gone at the end', () => {
    const flat = (): number => 0.5, left = (k: number, u: number): number => keepAt(burnAt(k * HALF_W, 0, frontAt(u), flat), frontAt(u)), up = (k: number, u: number): number => keepAt(burnAt(0, k * HALF_H, frontAt(u), flat), frontAt(u));
    for (const at of [left, up]) { expect(at(1, 0)).toBe(1); expect(at(0.95, 0.4)).toBe(0); expect(at(0.1, 0.4)).toBe(1); expect(at(0, 1)).toBe(0); }
    expect([stepOf(frontAt(0)), stepOf(frontAt(1))]).toEqual([0, 31]);
  });
});

describe('a card that goes into its arrow', () => {
  it('leaves a copy that is gone when the burn is, and its motes play to their end', () => {
    expect(aim(card('dragcard'))).toBe(true);
    expect(copies()).toBe(1);
    expect(document.querySelector('.formcopy .dragcard')!.hasAttribute('data-copy')).toBe(true); // never taken for the held card
    expect(document.querySelector('.formcopy [data-uid]')).toBeNull();
    go(ARROW.ms);
    expect(document.querySelector<HTMLElement>('.formcopy')!.style.display).toBe('none');
    go(200);
    expect(arrowsLive()).toBe(1);
    go(TAIL_MS);
    expect([arrowsLive(), copies(), h.tick]).toEqual([0, 0, null]);
  });
  it('taken back, runs the other way onto the real card, which then shows', () => {
    aim(card('dragcard'));
    go(60);
    const real = card('dragcard', 300);
    outOfArrow('a', real);
    expect(real.style.opacity).toBe('0');
    h.draws.length = 0;
    h.tick!(10);
    expect(h.draws[0]![0]).toBeLessThan(60);
    go(60);
    expect([real.style.opacity, copies(), arrowsLive()]).toEqual(['', 0, 0]);
  });
  it('taken back late, lets what had come off it finish', () => {
    aim(card('dragcard'));
    go(LOOSE_MS + 60);
    const real = card('dragcard', 300);
    outOfArrow('a', real);
    go(100);
    expect([real.style.opacity, copies(), arrowsLive()]).toEqual(['', 0, 1]);
  });
  it('never strands the real card: frames that stop, a new aim and a reset all show it', () => {
    for (const how of [() => { vi.advanceTimersByTime(TAIL_MS + 1000); }, () => { aim(card('dragcard')); }, clearArrows]) {
      aim(card('dragcard'));
      go(60);
      const real = card('dragcard', 300);
      outOfArrow('a', real);
      how();
      expect(real.style.opacity).toBe('');
      clearArrows();
    }
  });
});

describe('it is wired', () => {
  const r = src('Recruit.tsx');
  it('starts as aiming starts, from where the card was pressed, before the card leaves the screen', () => {
    const publish = r.slice(r.indexOf('const publish = (next: DragState'), r.indexOf('const flushMove'));
    expect(publish).toContain('if (casting && !castAimRef.current.casting) intoArrow({ uid: next.uid, at: { x: next.startX, y: next.startY }, ruby: !!castDefId');
    expect(publish.indexOf('intoArrow(')).toBeLessThan(publish.indexOf('dragStore.set('));
  });
  it('a card that was not cast comes back: below the line onto the floating card, let go into the hand', () => {
    expect(r).toContain('if (!castingSpell && d?.active && dragCardRef.current) outOfArrow(d.uid, dragCardRef.current);');
    expect(r).toContain('run.hand.some((c) => c.uid === drag.uid)) outOfArrow(drag.uid, handCardEl(drag.uid));');
  });
  it('the arrow grows out to the pointer for a card alone; every other aim is there at once', () => {
    expect(r.match(/pixiFx\.setAimLine\([^\n]*ARROW\.reach\)/g)?.length).toBe(2);
    expect(src('hardAim/engine.ts')).toContain('set(from: Pt, to: Pt, look: AimLook, reach = 0)');
  });
});
