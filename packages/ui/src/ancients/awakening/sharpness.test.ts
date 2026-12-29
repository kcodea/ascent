import { describe, expect, it } from 'vitest';
import { canvasScale, sheetScale, STEPS } from './sharpness';

/** R-ANCIENT-SHARP-01: the Calling is drawn at the screen's own size, and its sheets are loaded at the size it needs. */
describe('the awakening is drawn as sharp as the screen', () => {
  it.each([[1920, 1080, 1], [2560, 1440, 1], [3840, 2160, 1], [1920, 1080, 2], [1707, 960, 1.5]])('%i x %i at %f draws every device pixel', (w, h, dpr) => {
    expect(canvasScale(w, h, dpr, 0)).toBeCloseTo(dpr, 5);
  });
  it('never draws more than a 4K screen of pixels', () => {
    const k = canvasScale(5120, 2880, 1, 0);
    expect(5120 * k * 2880 * k).toBeLessThanOrEqual(3840 * 2160 + 1);
  });
  it('a machine that cannot keep up steps down, on 4K to well under a 1080p screen', () => {
    for (let i = 1; i < STEPS.length; i++) expect(STEPS[i]!).toBeLessThan(STEPS[i - 1]!);
    expect(2160 * canvasScale(3840, 2160, 1, STEPS.length - 1)).toBeLessThan(700);
  });
  it('loads the sheets no larger than the screen shows them', () => {
    expect(sheetScale(2160)).toBe(1);
    expect(sheetScale(1440)).toBeCloseTo(2 / 3, 5);
    expect(sheetScale(1080)).toBe(0.5);
    expect(sheetScale(600)).toBe(0.5);
    expect(sheetScale(4320)).toBe(1);
  });
});
