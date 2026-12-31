// @vitest-environment jsdom
/** The Card Effects panel (R-FX-COALESCE-01): what it shows is what ships, what it changes is what plays, and it is never lost or shipped by accident. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FireBuf } from '../felFire/fireMesh';
import { BUILDS, buildOf } from './formConfig';
import { drawForm, FORM_MAX, planForm } from './formDraw';
import { copyFlat, flatOf, flatten, listBuilds, MOMENTS, resetFlat, setFlat, unflatten } from './formTune';

afterEach(() => { for (const [m] of MOMENTS) resetFlat(m); });

describe('the Card Effects panel', () => {
  it('covers every moment, and shows each as it ships: read out and put back, it draws the very same picture', () => {
    expect(MOMENTS.map(([m]) => m).sort()).toEqual(Object.keys(BUILDS).sort());
    for (const [m] of MOMENTS) for (const dir of [1, -1] as const) {
      const a = planForm(BUILDS[m], dir), b = planForm(unflatten(flatten(BUILDS[m]), BUILDS[m]), dir), x = new FireBuf(FORM_MAX), y = new FireBuf(FORM_MAX);
      expect([b.ms, b.artMs]).toEqual([a.ms, a.artMs]);
      for (let t = 0; t < a.ms; t += 40) {
        const spot = { x: 300, y: 300, w: 200, tilt: 0, shape: 'plate' as const, set: 0, seed: 0.4, pattern: 0 };
        x.reset(); y.reset();
        drawForm(x, a, { ...spot }, t); drawForm(y, b, { ...spot }, t);
        expect(y.n).toBe(x.n);
        expect(y.v.slice(0, y.n * 20)).toEqual(x.v.slice(0, x.n * 20));
      }
    }
  });
  it('a change plays at once, for that moment alone, and Reset brings back what ships', () => {
    setFlat('drop', 'smoke', 0); setFlat('drop', 'art', 60);
    expect(buildOf('drop').smoke).toBeUndefined();
    expect(buildOf('drop').art).toBe(60);
    expect(buildOf('hand')).toBe(BUILDS.hand);
    copyFlat('hand', 'drop');
    expect(flatOf('drop')).toEqual(flatOf('hand'));
    resetFlat('drop');
    expect(buildOf('drop')).toBe(BUILDS.drop);
  });
  it('stays after a reload', async () => {
    setFlat('drop', 'sparks', 1); setFlat('drop', 'sparks.amt', 85);
    vi.resetModules();
    await import('./formTune');
    expect((await import('./formConfig')).buildOf('drop').sparks?.amt).toBe(0.85);
  });
  it('copies in the words of his page', () => {
    const drop = listBuilds().split('\n').find((l) => l.startsWith('Drop a minion: '))!;
    expect(drop).toContain('Center outward (edge light 190%, detail 250%)');
    expect(drop).toContain('smoke (strength 135%, speed 185%, start -90 ms, reach 115%, wind 5%, wind direction -55°, randomness 5%, end 865 ms, fade out 315 ms)');
    expect(drop).toContain('Overall speed 90%, art starts 0 ms, art fade 10 ms.');
  });
});
