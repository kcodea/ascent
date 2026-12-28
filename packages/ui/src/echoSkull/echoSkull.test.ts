// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** R-FX-ECHO-SKULL-01: the Echo skull (owner 2026-12-27: "lock in A for echo"). */
type Picture = { draws: ({ in: number; er: number } | null)[]; set: ReturnType<typeof vi.fn> };
type Layer = { holes: Float32Array; buf: { n: number } };
const fx = vi.hoisted(() => ({ ticks: new Set<(dt: number) => void>(), frame: 0, bursts: 0, pictures: [] as unknown[], layers: [] as unknown[] }));
vi.mock('../pixiFx', () => ({
  pixiFx: {
    renderer: {}, rendererFor: () => ({}), getTimeScale: () => 1, frameId: () => fx.frame, ensureUnderSlot: async () => null, onRendererReady: () => {}, mountLayer: () => () => {},
    addUpdater: (fn: (dt: number) => void) => { fx.ticks.add(fn); return () => { fx.ticks.delete(fn); }; },
  },
}));
vi.mock('../felFire/fireMesh', async (real) => {
  const m = await real<typeof import('../felFire/fireMesh')>();
  class FireLayer {
    buf: InstanceType<typeof m.FireBuf>; mesh = {}; holes = new Float32Array(8);
    constructor(_fuel: unknown, max?: number) { this.buf = new m.FireBuf(max); fx.layers.push(this); }
    commit(): void {} clear(): void { this.buf.reset(); } link(): void {} destroy(): void {}
  }
  return { ...m, FireLayer };
});
vi.mock('./echoMesh', () => ({
  upload: () => {},
  EchoPicture: class {
    mesh = {}; draws: unknown[] = []; set = vi.fn();
    constructor() { fx.pictures.push(this); }
    share(): void {} link(): void {} clear(): void {} destroy(): void {}
    draw(_x: number, _y: number, _w: number, _h: number, _r: number, p: unknown): void { this.draws.push(p); }
  },
}));
vi.mock('./skullArt', () => ({ paintSkull: () => null, SKULL_TEX_W: 256, SKULL_TEX_H: 256 }));
vi.mock('../shardStream/cardCut', async (real) => ({ ...(await real<typeof import('../shardStream/cardCut')>()), cardReady: () => true, paintCard: () => document.createElement('canvas') }));
vi.mock('../tribeBuff/frameShape', () => ({ frameShape: () => null, artPicture: () => null }));
vi.mock('../sfx', () => ({ sfx: { skullBurst: () => { fx.bursts++; } } }));
vi.mock('pixi.js', async (real) => ({
  ...(await real<typeof import('pixi.js')>()),
  Container: class { children: unknown[] = []; scale = { set() {} }; addChild(c: unknown): void { this.children.push(c); } addChildAt(c: unknown): void { this.children.unshift(c); } setChildIndex(): void {} destroy(): void {} },
}));

import { FireBuf } from '../felFire/fireMesh';
import { ECHO_BURST_MS } from '../grimSkull/skullTiming';
import { cardPose, drawEchoSkull, numbersAt, ringFront, skullPose } from './echoDraw';
import { clearEchoSkulls, echoSkullsLive, goesIn, playEchoSkull, UNDER_MAX } from './echoSkullFx';
import { ECHO, echoNumberMs } from './echoTiming';

const run = (ms: number): void => { for (let t = 0; t < ms; t += 4) { fx.frame++; for (const f of [...fx.ticks]) f(4); } };
const rect = (left: number, top: number, width: number, height: number): DOMRect => ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) }) as DOMRect;
function card(i = 0): HTMLElement {
  const unit = document.createElement('div'), c = document.createElement('div');
  unit.className = 'unit dying'; c.className = 'card';
  c.getBoundingClientRect = () => rect(100 + i * 210, 500, 190, 230);
  c.animate = vi.fn(() => ({ cancel(): void {} })) as unknown as HTMLElement['animate'];
  for (const [k, x] of [['atk', 100], ['hp', 250]] as const) {
    const b = document.createElement('i'); b.className = `badge ${k}`;
    b.getBoundingClientRect = () => rect(x + i * 210, 690, 40, 40);
    c.appendChild(b);
  }
  unit.appendChild(c); document.body.appendChild(unit);
  return c;
}
const play = (c: HTMLElement, o = {}): void => { const r = c.getBoundingClientRect(); playEchoSkull(r.left + r.width / 2, r.top + r.height / 2, r.width, null, 1, { card: () => c, ...o }); };
/** The skull and the card's copy of every play, in the order they were built. */
const copies = (): Picture[] => (fx.pictures as Picture[]).filter((_, i) => i % 2 === 1);

beforeEach(() => { fx.bursts = 0; for (const p of fx.pictures as Picture[]) { p.draws.length = 0; p.set.mockClear(); } });
afterEach(() => { clearEchoSkulls(); document.body.innerHTML = ''; });

describe('the picture', () => {
  const at = { x: 0, y: 0 };
  const drawn = (b: number, kind: 'pull' | 'lives' | 'none'): { over: FireBuf; under: FireBuf } => { const over = new FireBuf(UNDER_MAX), under = new FireBuf(4000); drawEchoSkull(over, under, b, b, at, at, kind); return { over, under }; };

  it('bursts when it always has, and the card is in the skull by then', () => {
    expect(ECHO.burst).toBe(ECHO_BURST_MS);
    expect(cardPose(ECHO.pull)!.in).toBeLessThan(0.01);
    expect(cardPose(ECHO.burst - 5)!.in).toBeGreaterThan(0.9);
    expect(cardPose(ECHO.gone)).toBeNull();
  });
  it('the card starts to dissolve at about 30 ms, well before the pull, and there is card left to pull in', () => {
    expect(cardPose(ECHO.melt - 1)).toBeNull();
    expect(ECHO.melt).toBeLessThanOrEqual(30);
    expect(cardPose(90)!.er).toBeGreaterThan(0.2); // the first holes show at .2
    expect(cardPose(90)!.in).toBeLessThan(0.001);
    for (let p = ECHO.melt, last = 0; p < ECHO.gone; p += 5) { const { er } = cardPose(p)!; expect(er).toBeGreaterThanOrEqual(last); last = er; }
    expect(cardPose(ECHO.pull)!.er).toBeGreaterThan(0.33);
    expect(cardPose(ECHO.gone - 1)!.er - cardPose(ECHO.pull)!.er).toBeLessThan(0.1);
  });
  it('a card whose picture was late opens its holes from there, and has caught up by the pull', () => {
    expect(cardPose(112, 110)!.er).toBeLessThan(0.05);
    expect(cardPose(ECHO.pull, 110)).toEqual(cardPose(ECHO.pull));
  });
  it('the numbers are gone before the card closes in on them', () => {
    expect(numbersAt(ECHO.numbers)).toBe(1);
    expect(numbersAt(ECHO.numbersGone)).toBe(0);
    expect(cardPose(ECHO.numbersGone)!.in).toBeLessThan(0.3);
  });
  it('the skull never jumps in size as it bursts, and is gone by 620 ms', () => {
    const before = skullPose(ECHO.burst - 0.01, ECHO.burst - 0.01)!, after = skullPose(ECHO.burst, ECHO.burst)!;
    expect(Math.abs(after.s - before.s)).toBeLessThan(0.02);
    expect(skullPose(ECHO.burst + ECHO.skullGone, 999)).toBeNull();
  });
  it('the ring comes out of the skull: it starts in its middle and only rolls outward', () => {
    expect(ringFront(0)).toBeLessThanOrEqual(0.12);
    for (let q = 0, last = 0; q <= ECHO.ring; q += 10) { const f = ringFront(q); expect(f).toBeGreaterThanOrEqual(last); last = f; }
    expect(drawn(ECHO.burst - 1, 'none').under.n).toBe(0); // no ring before the burst
  });
  it('under a minion that lives nothing goes in, and the ring ends up behind it', () => {
    expect(drawn(400, 'pull').under.n).toBeGreaterThan(0);
    expect(drawn(400, 'lives').under.n).toBe(0);
    expect(drawn(ECHO.burst + 300, 'lives').under.n).toBe(2); // the ring's two layers
  });
  it('every picture fits its layer: none is silently dropped', () => {
    for (const kind of ['pull', 'lives', 'none'] as const) for (let b = 1; b < ECHO.end; b += 7) expect(drawn(b, kind).under.n, `${kind} at ${b}`).toBeLessThan(UNDER_MAX);
  });
  it('is over by its end', () => { const { over, under } = drawn(ECHO.end, 'pull'); expect(over.n + under.n).toBe(0); });
});

describe('a play', () => {
  it('sounds its burst once, at the burst, and cleans up after itself', () => {
    const c = card(); play(c);
    run(ECHO.burst - 8); expect(fx.bursts).toBe(0);
    run(16); expect(fx.bursts).toBe(1);
    run(ECHO.end); expect(fx.bursts).toBe(1);
    expect(echoSkullsLive()).toBe(0); expect(fx.ticks.size).toBe(0);
    expect(document.querySelector('[data-echopull]')).toBeNull();
  });
  it('the card leaves once: the real one is hidden from the first hole to the end, so its own death never shows', () => {
    const c = card(); play(c);
    run(ECHO.melt - 5); expect(c.parentElement!.hasAttribute('data-echopull')).toBe(false);
    for (let t = ECHO.melt; t < ECHO.end - 20; t += 40) { run(40); expect(c.parentElement!.hasAttribute('data-echopull'), `${t}`).toBe(true); }
    const drawn = copies().flatMap((p) => p.draws).filter((d) => d !== null);
    expect(drawn.some((d) => d.er > 0.2 && d.in < 0.001)).toBe(true); // coming apart where it stands
    expect(drawn.some((d) => d.er > 0.2 && d.in > 0.5)).toBe(true); // and going in with its holes
    const css = readFileSync('packages/ui/src/styles.css', 'utf8');
    expect(css).toMatch(/\.unit\.dying\[data-echopull\] \.card, [^{]*\{ visibility: hidden; \}/);
  });
  it('a minion that lives is never copied or hidden, and its numbers stay clear', () => {
    const c = card(); c.parentElement!.classList.remove('dying'); play(c, { lives: true });
    run(ECHO.burst + 100);
    expect(copies().some((p) => p.draws.some(Boolean))).toBe(false);
    expect(document.querySelector('[data-echopull]')).toBeNull();
    const kept = (fx.layers as Layer[]).filter((l) => l.holes[2]! > 0 && l.holes[6]! > 0);
    expect(kept.length).toBe(1);
  });
  describe('no trace of the medallions is left in the mist (owner 2026-12-27)', () => {
    /** The holes the light leaves for numbers: the layer in front of the cards of the one play there is. */
    const open = (): number[][] => (fx.layers as Layer[]).flatMap((l) => [0, 4].filter((i) => l.holes[i + 2]! > 0).map((i) => [...l.holes.slice(i, i + 4)]));
    for (const cardRate of [1, 1.5, 2.5]) {
      it(`the mist closes over them as they fade, at ${cardRate}x`, () => {
        play(card(), { cardRate });
        run(60 / cardRate); expect(open().map((h) => h[3])).toEqual([0, 0]);
        for (let b = 60 / cardRate; b < ECHO.end - 20; b += 4) {
          run(4);
          const n = numbersAt(Math.ceil((b + 4) / 4) * 4 * cardRate), holes = open();
          if (n <= 0) expect(holes, `${b}`).toEqual([]); // nothing there: no round place kept clear
          else for (const h of holes) expect(1 - h[3]!).toBeLessThanOrEqual(numbersAt(b * cardRate) + 0.001);
        }
      });
    }
    it('what the Echo summons in its place has its own numbers clear, and only it', () => {
      const c = card(), row = document.createElement('div'); document.body.appendChild(row); row.appendChild(c.parentElement!);
      play(c, { cardRate: 2.5 });
      run(ECHO.burst + 8); expect(open()).toEqual([]);
      const far = card(2); far.parentElement!.className = 'unit summoned'; row.appendChild(far.parentElement!);
      run(20); expect(open()).toEqual([]); // it stands somewhere else
      const near = card(); near.parentElement!.className = 'unit summoned'; row.appendChild(near.parentElement!);
      run(120);
      expect(open()).toHaveLength(2);
      for (const h of open()) expect(h[3]).toBe(0);
      expect(open()[0]![0]).toBeCloseTo(120, 0); // where its Attack is on screen
    });
  });
  it('a card already leaving another way is left to that', () => {
    for (const a of ['data-cut', 'data-blown', 'data-executed', 'data-riseout']) { const c = card(); c.parentElement!.setAttribute(a, ''); expect(goesIn(c), a).toBe(false); }
    const c = card(); c.parentElement!.setAttribute('data-cut', ''); play(c); run(ECHO.burst);
    expect(c.parentElement!.hasAttribute('data-echopull')).toBe(false);
    expect(fx.bursts).toBe(1); // it still has its skull
  });
  it('three at once overlap: one card copied a frame, all three burst together', () => {
    for (let i = 0; i < 3; i++) play(card(i));
    expect(echoSkullsLive()).toBe(3);
    let most = 0, last = 0;
    for (let i = 0; i < 20; i++) { run(4); const n = copies().reduce((s, p) => s + p.set.mock.calls.length, 0); most = Math.max(most, n - last); last = n; }
    expect(last).toBe(3); expect(most).toBe(1);
    run(ECHO.burst - 80 + 8); expect(fx.bursts).toBe(3);
  });
});

it('the killing number has been read and is gone before the burst, at every speed', () => {
  for (const s of [1, 1.5, 2, 2.5]) expect(echoNumberMs(s, false)).toBeLessThan(ECHO.burst);
  expect(echoNumberMs(1, true)).toBe(echoNumberMs(1, false) + 340); // it goes home first, and its skull with it
});
