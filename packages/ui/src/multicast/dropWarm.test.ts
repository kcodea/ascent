// @vitest-environment jsdom
/** R-FX-MULTICAST-DROP-01: the effect is really prepared at boot, so a session's first play does not build it mid-frame. */
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../pixiFx', async (orig) => {
  const real = await orig<typeof import('../pixiFx')>();
  real.pixiFx.ensureUnderSlot = async () => undefined as never;
  real.pixiFx.onRendererReady = () => undefined as never;
  return real;
});

import { sfx } from '../sfx';
import { multicastDropPooled, warmMulticastDrop } from './dropFx';

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe('Multicast Drop In: the boot warm-up', () => {
  it('finishes without an error and leaves one stage ready, its sprites already made', () => {
    vi.useFakeTimers();
    vi.spyOn(sfx, 'warmClips').mockImplementation(() => undefined as never);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    warmMulticastDrop();
    expect(() => vi.runAllTimers()).not.toThrow();
    expect(multicastDropPooled()).toBe(1);
    expect((window as unknown as { __mcSprites: () => number }).__mcSprites()).toBeGreaterThan(20);
  });
});
