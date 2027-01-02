// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

vi.setConfig({ testTimeout: 30_000 }); // every case loads the effects afresh
/** R-PERF-FX-STAGE-REUSE-01 and R-PERF-FX-UNDER-IDLE-01: the drawing stages behind the board's own looks. */
const fx = vi.hoisted(() => ({
  ticks: new Set<(dt: number) => void>(), mounted: [] as string[], log: [] as string[], built: 0, destroyed: 0, lite: false,
  /** The most pictures any layer behind the cards was asked to draw since the last reset. */
  underMost: 0,
}));
vi.mock('../pixiFx', () => ({
  pixiFx: {
    renderer: {}, rendererFor: () => ({}), getTimeScale: () => 1, onRendererReady: () => {},
    mountLayer: (_c: unknown, slot = 'over') => { fx.mounted.push(slot); fx.log.push(slot); return () => { fx.mounted.splice(fx.mounted.indexOf(slot), 1); }; },
    addUpdater: (fn: (dt: number) => void) => { fx.ticks.add(fn); return () => { fx.ticks.delete(fn); }; },
  },
}));
vi.mock('../phoneArt', async (real) => ({ ...(await real<typeof import('../phoneArt')>()), get LITE_ART() { return fx.lite; } }));
vi.mock('../felFire/fireMesh', async (real) => {
  const m = await real<typeof import('../felFire/fireMesh')>();
  let n = 0;
  class FireLayer {
    buf = new m.FireBuf(); mesh = {}; private under = n++ % 2 === 1; // a stage builds front, behind, front mist, behind mist
    constructor() { fx.built += 0.25; }
    commit(): void { if (this.under) fx.underMost = Math.max(fx.underMost, this.buf.n); }
    clear(): void { this.buf.reset(); } link(): void {} destroy(): void { fx.destroyed += 0.25; }
  }
  return { ...m, FireLayer };
});
vi.mock('pixi.js', async (real) => ({ ...(await real<typeof import('pixi.js')>()), Container: class { scale = { set() {} }; children = []; addChild(): void {} addChildAt(): void {} destroy(): void {} } }));

const load = async (lite = false) => { vi.resetModules(); fx.lite = lite; return { ...(await import('./moveFx')), ...(await import('./looks')) }; };
const tick = (dt: number): void => { for (const fn of [...fx.ticks]) fn(dt); };
const from = { x: 200, y: 600 };
/** Minion `i` of a row, a card on the page. */
const at = (i: number) => {
  let card = document.querySelector<HTMLElement>(`[data-uid="m${i}"]`);
  if (!card) {
    card = document.createElement('div');
    card.className = 'card'; card.dataset.uid = `m${i}`;
    card.getBoundingClientRect = () => ({ left: 300 + i * 160, top: 400, width: 120, height: 150, right: 420 + i * 160, bottom: 550, x: 300 + i * 160, y: 400, toJSON() {} }) as DOMRect;
    document.body.append(card);
  }
  return { x: 360 + i * 160, y: 475, card };
};
beforeAll(async () => { HTMLCanvasElement.prototype.getContext = () => null; await load(); }, 60_000);
afterEach(() => { expect(fx.ticks.size).toBe(0); expect(fx.mounted).toEqual([]); fx.log = []; fx.built = fx.destroyed = fx.underMost = 0; });

/** One rune that buffs seven minions, as it is played: a trail to each, and a burst on four of them still running. */
const gift = (m: Awaited<ReturnType<typeof load>>): void => {
  for (let i = 0; i < 7; i++) expect(m.playLook('rune-buff-trail', { from, to: [at(i)] })).not.toBeNull();
  for (let i = 0; i < 4; i++) expect(m.playLook('rune-buff-unit', { to: [at(i)] })).not.toBeNull();
};

describe('R-PERF-FX-STAGE-REUSE-01: a full board of looks reuses its drawing stages', () => {
  it('the second gift of eleven looks builds nothing and throws nothing away', async () => {
    const m = await load();
    gift(m); tick(16); m.clearLooks();
    expect([fx.built, fx.destroyed]).toEqual([11, 0]);
    gift(m); tick(16); m.clearLooks();
    expect([fx.built, fx.destroyed]).toEqual([11, 0]);
  });
  it('a storm keeps sixteen, no more', async () => {
    const m = await load();
    for (let i = 0; i < 20; i++) m.playLook('rune-buff-trail', { from, to: [at(i)] });
    m.clearLooks();
    expect(m.POOL_MAX).toBe(16);
    expect([fx.built, fx.destroyed]).toEqual([20, 4]);
  });
  it('a phone keeps three', async () => {
    const m = await load(true);
    gift(m); m.clearLooks();
    expect(m.POOL_MAX).toBe(3);
    expect([fx.built, fx.destroyed]).toEqual([11, 8]);
  });
  it('a fuel\'s shader text is put together once', async () => {
    const { frag, FEL, IMP } = await import('../felFire/fireMesh');
    let reads = 0;
    const fuel = { ...FEL, get dark() { reads++; return FEL.dark; } };
    const text = frag(fuel);
    expect(reads).toBe(1);
    expect(frag(fuel)).toBe(text);
    expect(reads).toBe(1);
    expect(frag(IMP)).not.toBe(text);
  });
});

describe('R-PERF-FX-UNDER-IDLE-01: a look that draws nothing behind the cards leaves that canvas alone', () => {
  it('a rune\'s trail takes only the front canvas, its burst both', async () => {
    const m = await load();
    m.playLook('rune-buff-trail', { from, to: [at(0)] });
    expect(fx.mounted).toEqual(['over']);
    m.clearLooks();
    m.playLook('rune-buff-unit', { to: [at(0)] }); // on the stage the trail gave back
    expect(fx.mounted).toEqual(['over', 'under']);
    m.playLook('rune-buff-unit', { to: [at(1)], front: true });
    expect(fx.mounted).toEqual(['over', 'under', 'over']);
    m.clearLooks();
  });
  it('no look ever draws behind the cards without its canvas', async () => {
    const m = await load();
    const without: string[] = [], drew: string[] = [];
    for (const id of Object.keys(m.LOOKS) as (keyof typeof m.LOOKS)[]) {
      const look: import('./look').Look = m.LOOKS[id];
      if (look.above) continue; // both of its layers are on the canvas over the dialog
      fx.underMost = 0; fx.log = [];
      const stop = m.playLook(id, { from, to: [at(0), at(1)] });
      if (!stop) throw new Error(`${id} did not play`);
      for (let t = 0; t < Math.min(6000, (look.lasts ? 1500 : look.ms / look.pace + 400)); t += 24) tick(24);
      stop();
      if (fx.underMost > 0) drew.push(id);
      if (!fx.log.includes('under')) { without.push(id); expect(fx.underMost, id).toBe(0); }
    }
    expect(without.length).toBeGreaterThan(40);
    expect(drew.length).toBeGreaterThan(40);
  }, 60_000);
});
