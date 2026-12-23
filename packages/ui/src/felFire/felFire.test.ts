// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fx = vi.hoisted(() => ({ ticks: new Set<(dt: number) => void>(), layers: 0, scale: 1 }));
vi.mock('../pixiFx', () => ({
  pixiFx: {
    renderer: {}, getTimeScale: () => fx.scale, ensureUnderSlot: async () => null, onRendererReady: () => {},
    mountLayer: () => { fx.layers++; return () => { fx.layers--; }; },
    addUpdater: (fn: (dt: number) => void) => { fx.ticks.add(fn); return () => { fx.ticks.delete(fn); }; },
  },
}));
vi.mock('./fireMesh', async (real) => {
  const m = await real<typeof import('./fireMesh')>();
  class FireLayer { buf = new m.FireBuf(); mesh = {}; commit(): void {} clear(): void { this.buf.reset(); } link(): void {} destroy(): void {} }
  return { ...m, FireLayer };
});
vi.mock('pixi.js', async (real) => ({ ...(await real<typeof import('pixi.js')>()), Container: class { scale = { set() {} }; addChild(): void {} destroy(): void {} } }));

import { FireBuf, MAX_PICTURES } from './fireMesh';
import { BURN, GASKET_TAIL, burnOpen, burnPose, drawBurnthrough, drawGasket, gasketPlan, type GasketScene } from './felFireDraw';
import { clearFelFire, felFireLive, FEL_FIRE_MAX_SPEED, gasketInhale, gasketLand, playThrown, THROWN_IMPACT_MS, thrownLand, type GasketBodies } from './felFireFx';

const tick = (dt: number): void => { for (const fn of [...fx.ticks]) fn(dt); };
const at = (x: number, y: number): Element => {
  const el = document.createElement('div');
  el.getBoundingClientRect = () => ({ left: x, top: y, width: 150, height: 150, right: x + 150, bottom: y + 150, x, y, toJSON() {} }) as DOMRect;
  document.body.append(el);
  return el;
};
const hit = (uid: string): Element => { const el = at(0, 0); el.className = 'unit'; (el as HTMLElement).dataset.uid = uid; const row = document.createElement('div'); row.dataset.zone = 'tavern'; document.body.append(row); row.append(el); return el; };
/** A full board: Gasket and six friends below, seven foes above. */
const FULL: GasketScene = { S: { x: 100, y: 500 }, victims: Array.from({ length: 13 }, (_, i) => (i < 7 ? { x: 100 + i * 163, y: 250 } : { x: 263 + (i - 7) * 163, y: 500 })), spared: [] };

describe('fel fire: the pictures (R-FELFIRE-FX-01)', () => {
  it('the same moment always draws the same pictures', () => {
    const a = new FireBuf(), b = new FireBuf(), u = new FireBuf(), plan = gasketPlan(650);
    drawGasket(a, u, 700, FULL, plan);
    drawGasket(new FireBuf(), new FireBuf(), 300, FULL, plan); // a frame in between changes nothing
    drawGasket(b, new FireBuf(), 700, FULL, plan);
    expect(a.n).toBeGreaterThan(0);
    expect(b.n).toBe(a.n);
    expect([...b.v.subarray(0, 400)]).toEqual([...a.v.subarray(0, 400)]);
  });

  it('the widest pass, and a Gilded Backdraft, stay inside the picture budget at every moment', () => {
    const plan = gasketPlan(650);
    let most = 0;
    for (let t = 0; t < 650 + GASKET_TAIL; t += 8) {
      const o = new FireBuf(), u = new FireBuf();
      drawGasket(o, u, t, FULL, plan);
      most = Math.max(most, o.n, u.n);
    }
    for (let t = 0; t < BURN.end; t += 8) {
      const o = new FireBuf(), u = new FireBuf();
      for (const i of [0, 1]) drawBurnthrough(o, u, t, { x: 0, y: 500 }, { x: i * 300, y: 250, close: 0 }, i);
      most = Math.max(most, o.n, u.n);
    }
    expect(most).toBeLessThan(MAX_PICTURES);
  });

  it('the card starts and ends whole and still, and a dying card shuts its hole', () => {
    expect(burnOpen(0)).toBe(0);
    expect(burnOpen(BURN.impact)).toBeGreaterThan(0.6);
    expect(burnOpen(BURN.sealed)).toBe(0);
    expect(burnOpen(BURN.impact, 1)).toBe(0);
    expect(burnPose(0)).toEqual({ x: 0, y: 0, s: 1 });
    expect(burnPose(BURN.end).s).toBeCloseTo(1, 2);
  });

  it('a pass draws in, goes quiet, then roars to arrive with the damage, however short the wait', () => {
    for (const land of [650, 420, 120, 1]) {
      const p = gasketPlan(land);
      expect(p.pullFrom).toBeGreaterThanOrEqual(0);
      expect(p.quietFrom).toBeGreaterThan(p.pullFrom);
      expect(p.roarFrom).toBeGreaterThan(p.quietFrom);
      expect(p.land).toBe(land);
    }
  });

  it('nothing on the front layer is centred on a spared minion', () => {
    const spared = [{ x: 589, y: 500 }], sc = { ...FULL, victims: FULL.victims.filter((v) => v.x !== 589 || v.y !== 500), spared }, plan = gasketPlan(650);
    for (let t = 600; t < 650 + GASKET_TAIL; t += 16) {
      const o = new FireBuf();
      drawGasket(o, new FireBuf(), t, sc, plan);
      for (let i = 0; i < o.n; i++) {
        const x = o.v[i * 20]!, y = o.v[i * 20 + 1]!;
        expect(Math.abs(x - 589) < 50 && Math.abs(y - 500) < 60).toBe(false);
      }
    }
  });
});

describe('fel fire: when it plays, and giving everything back', () => {
  let bodies: GasketBodies;
  beforeEach(() => { vi.useFakeTimers(); fx.scale = 1; bodies = { source: at(0, 400), victims: [at(0, 100), at(200, 100)], spared: [] }; });
  afterEach(() => { clearFelFire(); vi.useRealTimers(); document.body.innerHTML = ''; });

  it('Backdraft runs its length and leaves nothing mounted', () => {
    expect(THROWN_IMPACT_MS.burnthrough).toBe(BURN.impact);
    playThrown('burnthrough', null, [hit('v')], 1);
    expect([felFireLive(), fx.layers]).toEqual([1, 2]);
    tick(BURN.impact + 50); thrownLand(['v']);
    tick(16); // the landing frame
    tick(BURN.end - BURN.impact - 10); expect(felFireLive()).toBe(1);
    tick(20);
    expect([felFireLive(), fx.layers, fx.ticks.size]).toEqual([0, 0, 0]);
  });

  it('two Demons dying: the damage beat bursts every ember flying at what it struck, and only those', () => {
    playThrown('burnthrough', null, [hit('a')], 1);
    playThrown('burnthrough', null, [hit('b')], 1);
    tick(BURN.impact - 30);
    thrownLand(['a']);
    tick(16); tick(300);
    thrownLand(['b']); // its own beat, later: it was waiting
    tick(1); tick(BURN.end - BURN.impact - 299);
    expect(felFireLive()).toBe(1); // the first is over, the second still burns
  });

  it('each Gilded pass has its own roar, and a landed pass is not landed twice', () => {
    gasketInhale(1, () => bodies, 650);
    tick(650);
    gasketLand(1, () => bodies);
    gasketInhale(2, () => bodies, 700);
    expect(felFireLive()).toBe(2);
    tick(1); tick(GASKET_TAIL); expect(felFireLive()).toBe(1);
    gasketLand(2, () => bodies);
    tick(1); tick(GASKET_TAIL + 1); expect(felFireLive()).toBe(0);
  });

  it('a late damage beat is waited for, then given up on; the same key re-times instead of stacking', () => {
    gasketInhale(1, () => bodies, 300);
    gasketInhale(1, () => bodies, 300);
    expect(felFireLive()).toBe(1);
    tick(310); tick(300); expect(felFireLive()).toBe(1);
    tick(200); expect(felFireLive()).toBe(0);
  });

  it('a pass told in pieces roars once', () => {
    gasketInhale(1, () => bodies, 650); tick(650); gasketLand(1, () => bodies);
    gasketInhale(1, () => bodies, 400); gasketLand(1, () => bodies);
    expect(felFireLive()).toBe(1);
  });

  it('a pass nobody drew in for still lands', () => {
    gasketLand(9, () => bodies);
    expect(felFireLive()).toBe(1);
  });

  it('a Skip draws nothing, and a clear ends everything at once', () => {
    playThrown('burnthrough', null, [at(0, 0)], FEL_FIRE_MAX_SPEED + 1);
    gasketInhale(1, () => bodies, 650, FEL_FIRE_MAX_SPEED + 1);
    expect(felFireLive()).toBe(0);
    playThrown('burnthrough', null, [at(0, 0)], 1);
    gasketInhale(1, () => bodies, 650);
    clearFelFire();
    expect([felFireLive(), fx.layers, fx.ticks.size]).toEqual([0, 0, 0]);
  });

  it('a hidden tab (no frame clock) cannot strand a play', () => {
    playThrown('burnthrough', null, [at(0, 0)], 1);
    vi.advanceTimersByTime(BURN.end + 400 + 801);
    expect([felFireLive(), fx.layers]).toEqual([0, 0]);
  });

  it('when the clock already races, only the launch speed is added', () => {
    fx.scale = 3;
    playThrown('burnthrough', null, [hit('v')], 3);
    tick(BURN.impact); thrownLand(['v']); tick(1);
    tick(BURN.end - BURN.impact - 10); expect(felFireLive()).toBe(1);
    tick(20); expect(felFireLive()).toBe(0);
  });
});
