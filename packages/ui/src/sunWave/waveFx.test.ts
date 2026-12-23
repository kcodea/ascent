// @vitest-environment jsdom
/** R-FX-SUNMANE-WAVE-01: the Solar Wave's picture is a fold of time, its stage is pooled and warmed at boot. */
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../pixiFx', async (orig) => {
  const real = await orig<typeof import('../pixiFx')>();
  real.pixiFx.onRendererReady = () => undefined as never;
  return real;
});

import { sfx } from '../sfx';
import { drawSolarWave, solarWaveLength, solarWavePooled, warmSolarWave, type PlacedWave, type WaveSink } from './waveFx';
import { WAVE } from './wavePlan';

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

const wave: PlacedWave = { start: 0, src: { x: 0, y: 0 }, far: 800, lands: [{ c: { x: 300, y: 100 }, hit: 240, m: 1 }] };
const draw = (t: number): number[] => {
  const pics: number[] = [];
  const sink: WaveSink = { q: (pic) => { pics.push(pic); } };
  drawSolarWave(sink, t, [wave]);
  return pics;
};

describe('Solar Wave: the picture', () => {
  it('a sun first, then the ring, then the Beast lights: no light on it before the ring arrives', () => {
    expect(draw(-WAVE.lead)).toEqual([]); // the play starts with the arc's flare (a DOM cue) and nothing drawn yet
    expect(draw(0)).toContain(0); // the sun is forming
    expect(draw(0)).not.toContain(1); // no ring yet
    expect(draw(WAVE.go + 10)).toContain(1); // the ring is out
    const before = draw(239), after = draw(250);
    expect(before.filter((p) => p === 2 || p === 4)).toEqual([]);
    expect(after).toEqual(expect.arrayContaining([2, 4])); // its ring and its soft wash
  });
  it('ends once the ring has passed the last Beast and its light has faded', () => {
    expect(solarWaveLength([wave])).toBeGreaterThanOrEqual(240 + WAVE.flash);
    expect(draw(solarWaveLength([wave]) + 1)).toEqual([]);
  });
});

describe('Solar Wave: the boot warm-up', () => {
  it('finishes without an error and leaves one stage ready, its sprites already made', () => {
    vi.useFakeTimers();
    vi.spyOn(sfx, 'warmClips').mockImplementation(() => undefined as never);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    warmSolarWave();
    expect(() => vi.runAllTimers()).not.toThrow();
    expect(solarWavePooled()).toBe(1);
    expect((window as unknown as { __swSprites: () => number }).__swSprites()).toBeGreaterThan(20);
  });
});
