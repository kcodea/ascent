// @vitest-environment jsdom
/** SHARD STREAM, the Consume effect (R-FX-CONSUME-SHARDS-01). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fx = vi.hoisted(() => ({ ticks: new Set<(dt: number) => void>(), layers: 0, sounds: 0, stopped: 0 }));
vi.mock('../sfx', async (real) => {
  const m = await real<typeof import('../sfx')>();
  return { ...m, sfx: { ...m.sfx, warmConsume: () => {}, consumeStream: () => { fx.sounds++; return { stop: () => { fx.stopped++; } }; } } };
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
vi.mock('pixi.js', async (real) => ({ ...(await real<typeof import('pixi.js')>()), Container: class { scale = { set() {} }; addChild(): void {} removeChild(): void {} destroy(): void {} } }));
vi.mock('./cardCut', async (real) => {
  const m = await real<typeof import('./cardCut')>();
  class CutCard { mesh = {}; setCard(): void {} drawLit(): void {} drawPieces(): void {} clear(): void {} destroy(): void {} link(): void {} }
  return { ...m, CutCard, paintCard: () => null };
});

import { FireBuf, MAX_PICTURES } from '../felFire/fireMesh';
import { CONSUME_DUCK, CONSUME_MIX } from '../sfx';
import { biteOf, drawEater, drawMeal, eaterOf, eaterPose, mealPose, PIECES, piecePose, SHARD, type PiecePose } from './shardDraw';
import { clearShardStreams, playShardStream, shardStreamsLive } from './shardFx';

const tick = (dt: number): void => { for (const fn of [...fx.ticks]) fn(dt); };
const run = (ms: number): void => { for (let t = 0; t < ms; t += 16) tick(16); };
const card = (x: number, y: number): HTMLElement => {
  const el = document.createElement('div');
  el.getBoundingClientRect = () => ({ left: x, top: y, width: 149, height: 149, right: x + 149, bottom: y + 149, x, y, toJSON() {} }) as DOMRect;
  document.body.append(el);
  return el;
};
const scene = (meals: number, eaters: number) => {
  const bites = Array.from({ length: meals }, (_, i) => biteOf({ x: i * 200, y: 0 }, { x: (i % eaters) * 200, y: 320 }, i, Math.ceil(meals / eaters)));
  const eats = Array.from({ length: eaters }, (_, i) => eaterOf({ x: i * 200, y: 320 }, bites.filter((_b, j) => j % eaters === i), i));
  return { bites, eats };
};

describe('shard stream: the pictures (R-FX-CONSUME-SHARDS-01)', () => {
  it('the same moment always draws the same pictures', () => {
    const shot = (t: number): number[] => {
      const { bites, eats } = scene(1, 1), o = new FireBuf(), u = new FireBuf();
      drawMeal(o, u, t, bites[0]!); drawEater(o, u, t, eats[0]!);
      return [o.n, u.n, ...o.v.subarray(0, 600)];
    };
    const first = shot(450);
    shot(100);
    expect(first[0]).toBeGreaterThan(0);
    expect(shot(450)).toEqual(first);
  });

  it('a whole Shop eaten at once stays inside the picture budget at every moment', () => {
    let most = 0;
    for (const [m, e] of [[7, 1], [7, 7], [4, 4]] as const) {
      const { bites, eats } = scene(m, e);
      for (let t = 0; t < SHARD.end; t += 8) {
        const o = new FireBuf(), u = new FireBuf();
        for (const b of bites) drawMeal(o, u, t, b, m > 5 ? { mist: 4, sparks: 2 } : undefined);
        for (const ea of eats) drawEater(o, u, t, ea);
        most = Math.max(most, o.n, u.n);
      }
    }
    expect(most).toBeLessThan(MAX_PICTURES);
  });

  it('every shard is gone before the meal’s slot is given back, and the hit comes after that', () => {
    const { bites } = scene(1, 1), out: PiecePose = { x: 0, y: 0, r: 0, s: 0, er: 0, flash: 0 };
    const left = (t: number): number => PIECES.filter((_, j) => piecePose(t, j, bites[0]!, out)).length;
    expect(left(SHARD.burst + 20)).toBe(PIECES.length);
    expect(left(SHARD.slotFree)).toBe(0);
    expect(SHARD.slotFree).toBeLessThan(SHARD.hit);
  });

  it('the meal starts still, and the eater starts and ends exactly where it stands', () => {
    const ea = scene(1, 1).eats[0]!;
    expect(mealPose(0)).toMatchObject({ x: 0, y: 0, s: 1 });
    for (const t of [0, SHARD.end]) {
      const p = eaterPose(t, ea);
      expect(Math.hypot(p.x, p.y)).toBeLessThan(0.5);
      expect(p.s).toBeCloseTo(1, 2);
    }
    expect(Math.min(...Array.from({ length: 60 }, (_, i) => eaterPose(i * 10, ea).y)), 'it lurches at the meal above it').toBeLessThan(-20);
  });
});

describe('shard stream: the sound is the approved page’s, line for line', () => {
  it('same clips, moments, levels and speeds', () => {
    expect(CONSUME_MIX).toEqual([
      [0, 'runeselectimplosion', 0.5, 1.35, 0, false, 0], [145, 'flurrylunge', 0.5, 1.25, 0.15, false, 0],
      [160, 'triggerglow', 0.45, 1.1, 0, false, 0], [180, 'rebornshatter', 0.6, 1.1, 0, false, 0],
      [280, 'fuseappear', 0.35, 0.9, 0.15, false, 3000], [390, 'spirittendril', 0.6, 1, 0.3, true, 4500],
      [460, 'consume', 1, 1, 0, false, 0], [592, 'smack3', 0.55, 0.85, 0, false, 0],
    ]);
    expect(CONSUME_DUCK).toEqual({ mix: [1, 0.85, 0.75, 0.7], gulp: [1, 0.6, 0.45, 0.4], withinMs: 1600 });
  });
});

describe('shard stream: one play', () => {
  beforeEach(() => { vi.useFakeTimers(); fx.ticks.clear(); fx.layers = 0; fx.sounds = 0; fx.stopped = 0; document.body.replaceChildren(); });
  afterEach(() => { clearShardStreams(); vi.useRealTimers(); });

  it('the copy of the meal stays until the burst, then its pieces take over, and everything is given back', () => {
    const ghost = card(400, 200);
    playShardStream([{ ghost, eater: card(400, 500) }]);
    run(SHARD.burst - 40);
    expect(ghost.style.visibility).toBe('');
    run(80);
    expect(ghost.style.visibility).toBe('hidden');
    expect(shardStreamsLive()).toBe(1);
    run(SHARD.end);
    expect([shardStreamsLive(), fx.layers, fx.ticks.size]).toEqual([0, 0, 0]);
  });

  it('several meals at one moment are one play with one sound', () => {
    const eater = card(400, 500);
    playShardStream([0, 1, 2, 3].map((i) => ({ ghost: card(200 + i * 160, 200), eater })));
    expect([shardStreamsLive(), fx.sounds]).toEqual([1, 1]);
  });

  it('two Consumes that overlap both play out', () => {
    playShardStream([{ ghost: card(200, 200), eater: card(200, 500) }]);
    run(400);
    playShardStream([{ ghost: card(600, 200), eater: card(600, 500) }]);
    expect(shardStreamsLive()).toBe(2);
    run(SHARD.end - 350);
    expect(shardStreamsLive()).toBe(1);
  });

  it('called off, it ends at once, with its sound; a page with no frames still ends it', () => {
    const ghost = card(200, 200);
    const stop = playShardStream([{ ghost, eater: null }]);
    stop();
    expect([shardStreamsLive(), fx.layers, fx.stopped, ghost.style.visibility]).toEqual([0, 0, 1, 'hidden']);
    playShardStream([{ ghost: card(200, 200), eater: null }]);
    vi.advanceTimersByTime(SHARD.end + 1000);
    expect([shardStreamsLive(), fx.layers]).toEqual([0, 0]);
  });
});
