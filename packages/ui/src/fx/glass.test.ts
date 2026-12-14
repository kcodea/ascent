import { describe, expect, it } from 'vitest';
import { GLASS_PARAM_SPECS, GLASS_PULSE_SPECS, GlassPath, GlassRing, lensZ, revealMask } from './glass';
import { defaultsOf, isParamEnabled, validateSpecs } from './params';
import { getPrimitive } from './registry';
import './primitives/beam';
import './primitives/ribbon';
import './primitives/shockwave';
import './primitives/burst';

const stops = (mask: string): number[] => [...mask.matchAll(/(-?[\d.]+)px/g)].map((m) => Number(m[1]));
const ctx = { container: { toGlobal: (_p: unknown, out: { x: number; y: number }) => out }, renderer: {} } as never;

describe('glass built into a layer', () => {
  it('is off by default, and every other glass knob is greyed out until Refraction is raised', () => {
    expect(validateSpecs({ ...GLASS_PARAM_SPECS, ...GLASS_PULSE_SPECS })).toEqual([]);
    const off = defaultsOf(GLASS_PARAM_SPECS) as Record<string, unknown>;
    expect(off.glass).toBe(0);
    for (const [key, spec] of Object.entries({ ...GLASS_PARAM_SPECS, ...GLASS_PULSE_SPECS })) {
      if (key === 'glass') continue;
      expect(isParamEnabled(spec, off), key).toBe(false);
      expect(isParamEnabled(spec, { ...off, glass: 0.1 }), key).toBe(true);
    }
  });

  it('every layer that draws a line or a ring carries the glass knobs', () => {
    for (const id of ['beam', 'ribbon', 'shockwave', 'burst']) {
      const specs = getPrimitive(id)!.params;
      for (const key of Object.keys(GLASS_PARAM_SPECS)) expect(specs[key], `${id}.${key}`).toBeDefined();
    }
    expect(getPrimitive('burst')!.params.glassSize).toBeDefined(); // a burst has no outline: its glass is a pulse
    expect(getPrimitive('beam')!.params.glassSize).toBeUndefined();
  });

  it('with Refraction at 0 a layer builds nothing and asks for no rebuild', () => {
    const p = defaultsOf(GLASS_PARAM_SPECS);
    const path = new GlassPath(ctx);
    expect(path.moved(p, 20, 0, 0, 100, 0, 0.2)).toBe(false);
    path.show(0, 1, 1);
    path.destroy();
    const ring = new GlassRing(ctx);
    ring.frame(p, 0, 0, 200, 0.3, 0.5, 1);
    ring.destroy();
  });

  it('asks for a rebuild only when the path really changed: the ends by half a pixel, or the arc', () => {
    const p = { ...defaultsOf(GLASS_PARAM_SPECS), glass: 0.2 };
    const path = new GlassPath(ctx);
    expect(path.moved(p, 20, 0, 0, 100, 0, 0.2)).toBe(true);
    expect(path.moved(p, 20, 0, 0, 100, 0, 0.2)).toBe(false);
    expect(path.moved(p, 20, 0.3, 0, 100, 0, 0.2)).toBe(false); // sub-pixel jitter: no rebuild
    expect(path.moved(p, 20, 0, 0, 104, 0, 0.2)).toBe(true); // an end moved
    expect(path.moved(p, 20, 0, 0, 104, 0, -0.11)).toBe(true); // a re-rolled arc: the randomised Beam case
    expect(path.moved({ ...p, glassWidth: 5 }, 20, 0, 0, 104, 0, -0.11)).toBe(true); // a tuned look
    path.destroy();
  });

  it('uncovers the stretch between tail and head, in order, along the chord', () => {
    const box = { left: 100, top: 100, width: 400, height: 80 };
    const s = { x: 120, y: 140 }, t = { x: 480, y: 140 };
    const early = stops(revealMask(box, s, t, 0, 0.25, 20));
    const late = stops(revealMask(box, s, t, 0, 0.75, 20));
    expect(late[3]!).toBeGreaterThan(early[3]!);
    expect(early[0]!).toBeLessThan(0); // from the very start: the start is never covered
    const seg = stops(revealMask(box, s, t, 0.5, 0.75, 20));
    expect(seg[0]!).toBeGreaterThan(early[0]!); // a tail that has moved up covers the start again
    for (const m of [early, late, seg]) expect([...m].sort((a, b) => a - b)).toEqual(m);
    expect(revealMask(box, s, s, 0, 0.5, 20)).toBe('');
  });

  it('sits either side of the main effects canvas, in a run and in the workbench', () => {
    expect(lensZ('underEffects', false)).toBeLessThan(110);
    expect(lensZ('overEffects', false)).toBeGreaterThan(110);
    expect(lensZ('overEffects', true)).toBeGreaterThan(501);
  });
});
