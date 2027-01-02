/**
 * THE GLASS LENS (glassLens.ts) and its first user, the Simple Glass plate spike (glassPlate.ts): the pure parts.
 * The live effect is a browser `backdrop-filter` and cannot be seen from a test.
 */
import { describe, expect, it } from 'vitest';
import { GLASS_PLATE_DEFAULTS, glassPlateRule } from './glassPlate';
import { MAX_LIVE, edgeDistance, edgeMapPixels, lensFilter, lensMarkup, roundMapPixels, spawnLens } from './glassLens';

const W = 40, H = 60;
/** A rectangle inset 5px from every side. */
const box = (): Uint8Array => {
  const a = new Uint8Array(W * H);
  for (let y = 5; y < H - 5; y++) for (let x = 5; x < W - 5; x++) a[y * W + x] = 1;
  return a;
};
const reader = (px: Uint8ClampedArray, w: number) => (x: number, y: number): [number, number] => [px[(y * w + x) * 4]!, px[(y * w + x) * 4 + 1]!];

describe('the Simple Glass plate', () => {
  it('ships on, with the owner\'s values: clear glass, no frost over the bend (R-PLATE-02)', () => {
    // owner 2026-12-15, off the Glass Edge tuner. The frost hid the bend; the colour fringe would triple the cost.
    expect(GLASS_PLATE_DEFAULTS).toEqual({ on: true, refraction: 0.245, reach: 0.67, curve: 2.5, dispersion: 0, blur: 0 });
    expect(glassPlateRule('url(#glass-plate)', GLASS_PLATE_DEFAULTS.blur)).not.toContain('blur(');
  });

  it('bends first and frosts second, on the frosted interior only, and never on the touch layout', () => {
    expect(glassPlateRule('url(#glass-plate)', 7)).toBe(
      'html:not([data-touch-ui]) .card.plated .cardplate.plate-interior.plate-frosted { -webkit-backdrop-filter: url(#glass-plate) blur(7px); backdrop-filter: url(#glass-plate) blur(7px); }');
  });
});

describe('the glass lens maps', () => {
  it('measures distance to the edge: zero outside, growing toward the middle', () => {
    const d = edgeDistance(box(), W, H);
    expect(d[0]).toBe(0);
    const mid = d[30 * W + 20]!, near = d[30 * W + 6]!;
    expect(near).toBeGreaterThan(0);
    expect(mid).toBeGreaterThan(near + 8);
  });

  it('edge, traced: pulls the picture toward the middle near the edge and leaves the middle and the outside alone', () => {
    const at = reader(edgeMapPixels(box(), W, H, 0.4, 1), W);
    expect(at(0, 0)).toEqual([128, 128]); // outside
    expect(at(20, 30)).toEqual([128, 128]); // the middle, past the reach
    expect(at(6, 30)[0]).toBeGreaterThan(150); // left edge: sample from further right
    expect(at(W - 7, 30)[0]).toBeLessThan(105); // right edge: sample from further left
    expect(at(20, 6)[1]).toBeGreaterThan(150); // top edge: sample from further down
    expect(at(20, H - 7)[1]).toBeLessThan(105); // bottom edge: sample from further up
  });

  it('every round shape leaves the corners outside its oval, and its dead centre, alone', () => {
    for (const p of ['edge', 'dome', 'ring'] as const) {
      const at = reader(roundMapPixels(p, 64, 64, 0.3, 1.6, 0.8), 64);
      expect(at(0, 0), p).toEqual([128, 128]);
      expect(at(63, 63), p).toEqual([128, 128]);
      const [r, g] = at(32, 32);
      expect(Math.abs(r - 128) + Math.abs(g - 128), p).toBeLessThan(6);
    }
  });

  it('dome pulls the whole disc toward the centre, more further out', () => {
    const at = reader(roundMapPixels('dome', 64, 64, 0.3, 2, 0.8), 64);
    const near = at(38, 32)[0], far = at(56, 32)[0]; // right of centre: sample from further left
    expect(near).toBeLessThan(128);
    expect(far).toBeLessThan(near - 30);
  });

  it('ring bends only inside its band: out on the inner half, in on the outer half', () => {
    const at = reader(roundMapPixels('ring', 128, 128, 0.3, 1, 0.7), 128);
    expect(at(64 + 20, 64)).toEqual([128, 128]); // well inside the band's inner edge (r 0.31 < 0.55)
    expect(at(64 + 40, 64)[0]).toBeLessThan(120); // r 0.63, inner half
    expect(at(64 + 50, 64)[0]).toBeGreaterThan(136); // r 0.79, outer half
    expect(at(64 + 60, 64)).toEqual([128, 128]); // r 0.95, past the band
  });

  it('uses one pass with no colour fringe and three with (the fringe is the costly part)', () => {
    const count = (s: string): number => s.split('<feDisplacementMap').length - 1;
    expect(count(lensMarkup('a', 0.1, 0, 'm'))).toBe(1);
    expect(count(lensMarkup('a', 0.1, 0.3, 'm'))).toBe(3);
    expect(lensMarkup('a', 0.1, 0, 'm')).toContain('primitiveUnits="objectBoundingBox"'); // sized to whatever wears it
  });
});

describe('the glass lens where the browser cannot bend the page', () => {
  it('gives no filter and spawns nothing, so the effect it decorates still plays', () => {
    // vitest's node environment has no `CSS.supports`, as Safari and Firefox have no SVG `backdrop-filter`
    expect(lensFilter({ profile: 'dome', refraction: 0.1 })).toBe('');
    expect(spawnLens({ profile: 'ring', refraction: 0.1, x: 100, y: 100, width: 200, duration: 300 })).toBeNull();
    expect(MAX_LIVE).toBeLessThanOrEqual(8); // cost follows how many are alive: keep the cap small
  });
});
