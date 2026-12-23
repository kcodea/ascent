import { describe, expect, it } from 'vitest';
import * as sim from '@game/sim';
import type { Action, RunState } from '@game/sim';
import { PROBE, RESOLVE_CHOICES, UNMEASURED_SCENES } from './perfGauntletPage';
import { foldRuns, framesByScene, glLine, sceneStats, type SceneGl } from './perfGauntletStats';

// R-PERF-GAUNTLET-01: the code the perf gauntlet runs inside the game's page, run here against the real sim and a fake
// frame clock (scripts/perf-gauntlet.mjs drives the real one).

interface Dump { t: number[]; dropped: number; marks: [number, string, number][]; hidden: [number, number][]; gl: Record<string, SceneGl> }
/** The marks as the reader wants them (the third column, the running draw count, is for the raw files). */
const times = (d: Dump) => d.marks.map(([at, s]) => [at, s] as const);
interface Pg { mark: (s: string) => void; dump: () => Dump }

/** The PROBE installed on a fake page: `frame(ms, draws, binds)` runs one frame that issues that much WebGL work. */
function page() {
  let now = 0; let raf: ((t: number) => void) | null = null;
  class Gl { drawElements(): void { /* counted by the probe */ } bindFramebuffer(): void { /* counted by the probe */ } }
  const window = { WebGL2RenderingContext: Gl } as { __pg?: Pg; WebGL2RenderingContext: typeof Gl };
  const run = new Function('window', 'performance', 'document', 'requestAnimationFrame', 'PerformanceObserver', PROBE) as (...a: unknown[]) => void;
  run(window, { now: () => now }, { hidden: false, addEventListener: () => {} }, (cb: (t: number) => void) => { raf = cb; }, class { observe(): void { /* no LoAF here */ } });
  const gl = new Gl();
  return {
    pg: window.__pg!,
    /** The rAF callback at `now`, then the frame's own GPU work, then `ms` go by. */
    frame(ms: number, draws = 0, binds = 0) {
      const cb = raf!; raf = null; cb(now);
      for (let i = 0; i < draws; i++) gl.drawElements();
      for (let i = 0; i < binds; i++) gl.bindFramebuffer();
      now += ms;
    },
    at: (offset: number) => { now += offset; },
  };
}

describe('the frame recorder (R-PERF-GAUNTLET-01)', () => {
  it('records nothing in the fast-forward, however long it is, and still times every measured frame', () => {
    const p = page();
    p.pg.mark('title');
    for (let i = 0; i < 10; i++) p.frame(3);
    p.pg.mark('ff');
    for (let i = 0; i < 300_000; i++) p.frame(3); // more than the buffer holds (1 << 18)
    p.pg.mark('combat');
    for (let i = 0; i < 20; i++) p.frame(4);
    p.pg.mark('end');
    p.frame(4); p.frame(4);
    const d = p.pg.dump();
    expect(d.dropped).toBe(0);
    expect(d.t.length).toBeLessThan(50);
    const { by } = framesByScene(d.t, times(d), d.hidden, UNMEASURED_SCENES);
    expect([...by.keys()]).toEqual(['title', 'combat']);
    expect(by.get('title')).toEqual(Array(10).fill(3)); // the gap is never read as one huge title frame
    expect(by.get('combat')!.length).toBeGreaterThanOrEqual(19);
    expect(Math.max(...by.get('combat')!)).toBe(4);
  });

  it('closes the last measured frame when its callback carries a time from just before the mark', () => {
    const p = page();
    p.pg.mark('drag');
    p.frame(3); p.frame(3);
    p.pg.mark('ff');
    p.at(-0.5); // rAF hands out the frame's START, which can be earlier than the mark that ran just before it
    p.frame(3);
    for (let i = 0; i < 1000; i++) p.frame(3);
    p.pg.mark('return'); p.frame(3); p.frame(3); p.frame(3);
    const d = p.pg.dump();
    const { by } = framesByScene(d.t, times(d), d.hidden, UNMEASURED_SCENES);
    expect(Math.max(...by.get('drag')!)).toBeLessThan(4);
    expect(Math.max(...by.get('return')!)).toBeLessThan(4);
  });
});

describe('WebGL work per scene (R-PERF-GAUNTLET-01)', () => {
  it('reports draw calls and passes per frame, mean and p95, and leaves the fast-forward out', () => {
    const p = page();
    p.pg.mark('shop-idle');
    for (let i = 0; i < 90; i++) p.frame(3, 10, 2);
    for (let i = 0; i < 10; i++) p.frame(3, 110, 22); // one frame in ten is heavy
    p.pg.mark('ff');
    for (let i = 0; i < 50; i++) p.frame(3, 999, 999);
    p.pg.mark('combat');
    for (let i = 0; i < 10; i++) p.frame(3, 7, 1);
    p.frame(3);
    const { gl } = p.pg.dump();
    expect(Object.keys(gl)).toEqual(['shop-idle', 'combat']);
    expect(gl['shop-idle']!.draws).toBeCloseTo(20, 0);
    expect(gl['shop-idle']!.drawsP95).toBe(110);
    expect(gl['shop-idle']!.binds).toBeCloseTo(4, 0);
    expect(gl['shop-idle']!.bindsP95).toBe(22);
    expect(gl.combat!.drawsP95).toBe(7);
    // ...and the report prints them, per scene.
    const stats = sceneStats([3, 3], 3, { task: 0, script: 0, style: 0, layout: 0 }, [], 4.17, { frames: 100, draws: 20, drawsP95: 110, binds: 4, bindsP95: 22 });
    expect(glLine(foldRuns([{ s: stats }], ['s']).s!)).toBe('draws/frame mean 20.0 p95 110   passes/frame mean 4.0 p95 22');
  });

  it('hands back folded numbers only: the dump does not grow with the frames measured', () => {
    const size = (frames: number) => { const p = page(); p.pg.mark('combat'); for (let i = 0; i < frames; i++) p.frame(3, i % 40, i % 9); return JSON.stringify(p.pg.dump().gl).length; };
    expect(size(20_000)).toBeLessThan(size(200) + 50);
  });
});

describe('open choices (R-PERF-GAUNTLET-01)', () => {
  /** The walk's handler over the real reducer, as the page runs it. */
  const walk = (run: RunState) => {
    const window = {} as { __pgChoiceOpen: (s: typeof sim, r: RunState) => boolean; __pgResolveWith: (s: typeof sim, S: () => unknown, wait: () => Promise<void>) => Promise<number> };
    (new Function('window', RESOLVE_CHOICES) as (w: unknown) => void)(window);
    const store = { run, dispatch: (a: Action) => { store.run = sim.reduce(store.run, a); } };
    return { store, open: () => window.__pgChoiceOpen(sim, store.run), resolve: () => window.__pgResolveWith(sim, () => store, () => Promise.resolve()) };
  };
  /** A run whose Ancient has just awakened, through the real reducer (a meter one point short, then one Refresh). */
  const awakened = (): RunState => {
    const s = sim.releaseAncients(sim.createLobbyRun(7, 'indy', {}, 'lobby', undefined, 'set2'), true);
    return sim.reduce({ ...s, phase: 'recruit', embers: 60, ancients: { ...s.ancients!, points: s.ancients!.cost - 1 } }, { type: 'roll' });
  };

  it('answers the Ancient awakening, which no modal check reports and which refuses End Turn', async () => {
    const run = awakened();
    const first = run.ancients!.offer![0];
    expect(sim.modalOpen(run)).toBe(false);
    expect(sim.reduce(run, { type: 'faceOmen' })).toBe(run); // End Turn does nothing: this is what stalled the walk
    const w = walk(run);
    expect(w.open()).toBe(true);
    expect(await w.resolve()).toBe(1);
    expect(w.open()).toBe(false);
    expect(w.store.run.ancients!.picked).toBe(first);
    expect(sim.reduce(w.store.run, { type: 'faceOmen' })).not.toBe(w.store.run);
  });

  it('answers an awakening that shares the screen with a Discover: both, in whichever order the game allows', async () => {
    const run = awakened();
    const w = walk({ ...run, discover: run.shop.map((c) => c.cardId).slice(0, 3) });
    expect(sim.modalOpen(w.store.run)).toBe(true);
    await w.resolve();
    expect(w.open()).toBe(false);
    expect(w.store.run.discover).toBeFalsy();
    expect(w.store.run.ancients!.picked).toBeTruthy();
  });
});
