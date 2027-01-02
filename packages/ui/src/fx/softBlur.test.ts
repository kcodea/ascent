// @vitest-environment jsdom
import { BlurFilter, Container, type Filter } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import landingDust from './defs/landing-dust.json';
import { BLUR_PASSES, blurResolution, FilterStack, FULL_BLUR_PASSES } from './filterStack';
import { FILTERS } from './filterRegistry';

/** R-PERF-FX-BLUR-01: what is soft is drawn small. */
const flat = [[0, 1], [1, 1]];
const blurOf = (params: Record<string, unknown>, tight = true, progress = 1): BlurFilter => {
  const c = new Container();
  new FilterStack(c, FILTERS, tight).frame(params, progress, 0.016);
  return (c.filters as readonly Filter[]).find((f): f is BlurFilter => f instanceof BlurFilter)!;
};

describe('a wide blur on a particle layer', () => {
  it('is drawn smaller the wider it is, and sharp while it is narrow', () => {
    expect([0, 2.9, 3, 5.9, 6, 20].map(blurResolution)).toEqual([1, 1, 1 / 2, 1 / 2, 1 / 3, 1 / 3]);
    const f = blurOf({ blur: 12, blurCurve: flat });
    expect([f.strength, f.resolution, f.quality]).toEqual([12, 1 / 3, BLUR_PASSES]);
  });

  it('covers the dust under every card a Refresh deals', () => {
    for (const l of landingDust.layers) {
      const p = l.params as Record<string, unknown>;
      expect(blurOf(p, true, 0).resolution, l.name).toBe(1); // it starts sharp
      expect(blurOf(p, true, 1).resolution, l.name).toBe(1 / 3);
    }
  });

  it('stays full size beside another filter, and on a layer that is not particles', () => {
    for (const f of [blurOf({ blur: 12, blurCurve: flat, glowOn: true }), blurOf({ blur: 12, blurCurve: flat }, false)]) {
      expect([f.resolution, f.quality]).toEqual([1, FULL_BLUR_PASSES]);
    }
  });
});
