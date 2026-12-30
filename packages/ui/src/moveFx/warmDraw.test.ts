// @vitest-environment jsdom
/** R-PERF-FX-FIRST-DRAW-01: a board effect's program is drawn once at boot, after its link, so a session's first play never waits for the driver. */
import { afterEach, expect, it, vi } from 'vitest';

type Box = { children: Array<{ visible: boolean; geometry: { instanceCount: number } }> };
const h = vi.hoisted(() => ({ order: [] as string[], drained: [] as Array<() => void>, up: new Map<unknown, string>(), ticks: new Set<() => void>() }));
vi.mock('../pixiFx', () => ({ pixiFx: {
  renderer: null, rendererFor: () => null, getTimeScale: () => 1,
  addUpdater: (f: () => void) => { h.ticks.add(f); return () => { h.ticks.delete(f); }; },
  mountLayer: (box: unknown, slot = 'over') => { h.up.set(box, slot); return () => { h.up.delete(box); }; },
  onRendererReady: (cb: (r: unknown, slot: string) => void) => { for (const slot of ['over', 'under', 'above']) cb({ slot }, slot); return () => {}; },
} }));
vi.mock('../fx/shaderPool', async (orig) => ({ ...(await orig<object>()), linkShader: (r: { slot: string }) => { h.order.push(`link ${r.slot}`); } }));
vi.mock('../fx/backgroundLink', async (orig) => ({ ...(await orig<object>()), whenLinksDrained: () => new Promise<void>((r) => { h.drained.push(r); }) }));

import { warmLooks, whenLooksDrawn } from './moveFx';

/** One frame as `pixiFx` runs it: the updaters, then every canvas drawn. */
const frame = (): void => {
  for (const f of [...h.ticks]) f();
  for (const [box, slot] of h.up) for (const m of (box as Box).children) if (m.visible) h.order.push(`draw ${slot} x${m.geometry.instanceCount}`);
};

afterEach(() => { vi.useRealTimers(); });

it('draws one speck on every real canvas once its program is linked, takes it away again, and tells the splash', async () => {
  vi.useFakeTimers();
  let told = false;
  void whenLooksDrawn().then(() => { told = true; });
  warmLooks();
  await vi.advanceTimersByTimeAsync(50);
  frame();
  expect(h.order).toEqual(['link over', 'link under', 'link above']); // the driver is still at work: nothing is drawn yet
  h.order.length = 0;
  for (const r of h.drained) r();
  await vi.advanceTimersByTimeAsync(0);
  frame();
  expect(h.order.sort()).toEqual(['draw above x1', 'draw over x1', 'draw under x1']);
  await vi.advanceTimersByTimeAsync(0);
  expect(told).toBe(false);
  frame(); frame();
  await vi.advanceTimersByTimeAsync(0);
  expect(told).toBe(true);
  expect([h.up.size, h.ticks.size]).toEqual([0, 0]); // nothing left on the board
});
