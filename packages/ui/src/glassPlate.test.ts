/**
 * GLASS PLATE REFRACTION (DEV spike, glassPlate.ts): the pure parts. The live effect is a browser `backdrop-filter`
 * and cannot be seen from a test.
 */
import { describe, expect, it } from 'vitest';
import { GLASS_PLATE_DEFAULTS, edgeDistance, glassPlateMarkup, plateMapPixels } from './glassPlate';

const W = 40, H = 60;
/** A rectangle inset 5px from every side. */
const box = (): Uint8Array => {
  const a = new Uint8Array(W * H);
  for (let y = 5; y < H - 5; y++) for (let x = 5; x < W - 5; x++) a[y * W + x] = 1;
  return a;
};

describe('the glass plate refraction map', () => {
  it('is off by default, so nothing changes until the tuner switch is turned on', () => {
    expect(GLASS_PLATE_DEFAULTS.on).toBe(false);
    expect(GLASS_PLATE_DEFAULTS.blur).toBe(7); // the shipped frost
  });

  it('measures distance to the edge: zero outside, growing toward the middle', () => {
    const d = edgeDistance(box(), W, H);
    expect(d[0]).toBe(0);
    const mid = d[30 * W + 20]!, near = d[30 * W + 6]!;
    expect(near).toBeGreaterThan(0);
    expect(mid).toBeGreaterThan(near + 8);
  });

  it('pulls the picture toward the middle near the edge and leaves the middle and the outside alone', () => {
    const px = plateMapPixels(box(), W, H, 0.4, 1);
    const at = (x: number, y: number): [number, number] => [px[(y * W + x) * 4]!, px[(y * W + x) * 4 + 1]!];
    expect(at(0, 0)).toEqual([128, 128]); // outside
    expect(at(20, 30)).toEqual([128, 128]); // the middle, past the reach
    expect(at(6, 30)[0]).toBeGreaterThan(150); // left edge: sample from further right
    expect(at(W - 7, 30)[0]).toBeLessThan(105); // right edge: sample from further left
    expect(at(20, 6)[1]).toBeGreaterThan(150); // top edge: sample from further down
    expect(at(20, H - 7)[1]).toBeLessThan(105); // bottom edge: sample from further up
  });

  it('uses one pass with no colour fringe and three with (the fringe is the costly part)', () => {
    const count = (s: string): number => s.split('<feDisplacementMap').length - 1;
    expect(count(glassPlateMarkup({ ...GLASS_PLATE_DEFAULTS, dispersion: 0 }, 'm'))).toBe(1);
    expect(count(glassPlateMarkup({ ...GLASS_PLATE_DEFAULTS, dispersion: 0.3 }, 'm'))).toBe(3);
  });
});
