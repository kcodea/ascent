import { describe, expect, it } from 'vitest';
import { bandRevealMask, lensOpacityAt, lensPrimitive, lensScaleAt, lensZ } from './lens';
import { bandMapPixels } from '../../glassLens';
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

describe('lens band (the bend that runs along a path)', () => {
  const stops = (mask: string): number[] => [...mask.matchAll(/(-?[\d.]+)px/g)].map((m) => Number(m[1]));

  it('bends only within the band, away from the path on both sides, and not on it', () => {
    const w = 64, h = 32;
    const px = bandMapPixels([{ x: 0, y: 16 }, { x: 64, y: 16 }], w, h, 8, 'tube', 1.6, 0);
    const at = (x: number, y: number): [number, number] => [px[(y * w + x) * 4]! - 128, px[(y * w + x) * 4 + 1]! - 128];
    expect(at(32, 2)).toEqual([0, 0]); // outside the band
    expect(at(32, 29)).toEqual([0, 0]);
    expect(Math.abs(at(32, 15)[1])).toBeLessThan(12); // next to the path: almost nothing
    const above = at(32, 11), below = at(32, 20);
    expect(Math.abs(above[0])).toBeLessThanOrEqual(1); // a level path bends straight up and down
    expect(above[1] * below[1]).toBeLessThan(0); // opposite ways either side of the path
    expect(Math.abs(above[1])).toBeGreaterThan(20);
  });

  it('eases the bend to nothing at both ends of the path', () => {
    const w = 100, h = 32;
    const px = bandMapPixels([{ x: 0, y: 16 }, { x: 100, y: 16 }], w, h, 8, 'tube', 1, 0.2);
    const g = (x: number): number => Math.abs(px[(11 * w + x) * 4 + 1]! - 128);
    expect(g(2)).toBeLessThan(g(10));
    expect(g(10)).toBeLessThan(g(50));
    expect(g(97)).toBeLessThan(g(50));
  });

  it('a wake pushes one way near the path and the other way further off', () => {
    const w = 64, h = 48;
    const px = bandMapPixels([{ x: 0, y: 24 }, { x: 64, y: 24 }], w, h, 16, 'wake', 1, 0);
    const g = (y: number): number => px[(y * w + 32) * 4 + 1]! - 128;
    expect(g(20) * g(12)).toBeLessThan(0);
  });

  it('uncovers the box up to the head, and covers it again behind a short segment', () => {
    const box = { left: 100, top: 100, width: 400, height: 80 };
    const s = { x: 120, y: 140 }, t = { x: 480, y: 140 };
    const early = stops(bandRevealMask(box, s, t, 0.25, 1, 20));
    const late = stops(bandRevealMask(box, s, t, 0.75, 1, 20));
    expect(late[3]!).toBeGreaterThan(early[3]!); // the leading edge advances with the head
    expect(early[0]!).toBeLessThan(0); // a full segment never covers the start again
    const short = stops(bandRevealMask(box, s, t, 0.75, 0.25, 20));
    expect(short[0]!).toBeGreaterThan(early[0]!); // a short one trails the head
    for (const m of [early, late, short]) expect([...m].sort((a, b) => a - b)).toEqual(m); // stops stay in order
    expect(bandRevealMask(box, s, t, 0.5, 1, 20)).toMatch(/^linear-gradient\(90\.00deg/); // left to right
    expect(bandRevealMask(box, s, s, 0.5, 1, 20)).toBe(''); // no chord, no mask
  });

  it('a band with no staged ends does nothing and throws nothing', () => {
    const params = { ...defaultsOf(lensPrimitive.params), shape: 'band' };
    const container = { toGlobal: (_p: unknown, out: { x: number; y: number }) => out };
    const inst = lensPrimitive.spawn({ container, renderer: {}, oneShot: true } as never, params as never);
    inst.update(16);
    inst.setAim?.(0, 0, 300, 0);
    inst.setHead?.(150, 0);
    inst.update(16);
    inst.update(600);
    expect(inst.isComplete?.()).toBe(true);
    inst.destroy();
  });
});

describe('lens band following a Beam', () => {
  it('waits for a sibling beam to publish its path, and survives one that never does', async () => {
    const { publishPath, retirePath } = await import('../pathShare');
    const params = { ...defaultsOf(lensPrimitive.params), shape: 'band', follow: 'beam' };
    const container = { toGlobal: (_p: unknown, out: { x: number; y: number }) => out };
    const effectRoot = {}, beam = {};
    const inst = lensPrimitive.spawn({ container, renderer: {}, oneShot: true, effectRoot } as never, params as never);
    inst.update(16); // nothing published yet
    publishPath(effectRoot, beam, 0, 0, 300, 0, 0.24, 0.4);
    inst.update(16);
    retirePath(effectRoot, beam); // the beam ends first
    inst.update(16);
    inst.update(600);
    expect(inst.isComplete?.()).toBe(true);
    inst.destroy();
  });
});
