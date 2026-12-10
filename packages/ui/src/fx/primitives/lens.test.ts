import { describe, expect, it } from 'vitest';
import { lensOpacityAt, lensPrimitive, lensScaleAt, lensZ } from './lens';
import { defaultsOf, validateSpecs } from '../params';
import { layerNaturalSpanMs } from '../playLifetime';
import { PRIMITIVE_COPY } from '../ui/copy';

describe('lens layer (the glass lens in the FX engine)', () => {
  it('declares valid specs and a workbench entry', () => {
    expect(validateSpecs(lensPrimitive.params)).toEqual([]);
    expect(PRIMITIVE_COPY.lens.label).toBe('Glass lens');
  });

  it('grows from its start scale to its end scale across its life', () => {
    expect(lensScaleAt(0, 0.2, 1)).toBeCloseTo(0.2);
    expect(lensScaleAt(0.5, 0.2, 1)).toBeCloseTo(0.6);
    expect(lensScaleAt(1, 0.2, 1)).toBeCloseTo(1);
    expect(lensScaleAt(7, 0.2, 1)).toBeCloseTo(1); // never past the end
  });

  it('fades in, holds, fades out, and is invisible outside its life', () => {
    expect(lensOpacityAt(0, 0.1, 0.4)).toBe(0);
    expect(lensOpacityAt(0.05, 0.1, 0.4)).toBeCloseTo(0.5);
    expect(lensOpacityAt(0.3, 0.1, 0.4)).toBe(1);
    expect(lensOpacityAt(0.8, 0.1, 0.4)).toBeCloseTo(0.5);
    expect(lensOpacityAt(1, 0.1, 0.4)).toBe(0);
    expect(lensOpacityAt(-1, 0.1, 0.4)).toBe(0);
    expect(lensOpacityAt(0, 0, 0)).toBe(1); // no fades: it pops in
  });

  it('sits either side of the main effects canvas, in a run and in the workbench', () => {
    expect(lensZ('underEffects', false)).toBeLessThan(110);
    expect(lensZ('overEffects', false)).toBeGreaterThan(110);
    expect(lensZ('overEffects', false)).toBeLessThan(200); // under the top FX canvas
    expect(lensZ('underEffects', true)).toBeGreaterThanOrEqual(500);
    expect(lensZ('overEffects', true)).toBeGreaterThan(501);
  });

  it('does nothing and throws nothing where there is no page (tests, a browser that cannot bend)', () => {
    const params = defaultsOf(lensPrimitive.params);
    const container = { toGlobal: (_p: unknown, out: { x: number; y: number }) => out };
    const inst = lensPrimitive.spawn({ container, renderer: {}, oneShot: true } as never, params as never);
    inst.setHead?.(100, 100);
    inst.update(16);
    expect(inst.isComplete?.()).toBe(false);
    inst.update(600);
    expect(inst.isComplete?.()).toBe(true);
    inst.destroy();
  });

  it('tells the player how long one play lasts', () => {
    expect(layerNaturalSpanMs({ primitive: 'lens', anchor: 'target', at: 0, params: { lifeMs: 720 } } as never)).toBe(720);
  });
});
