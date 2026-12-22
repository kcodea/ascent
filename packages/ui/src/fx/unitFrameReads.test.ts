import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearUnitFrameReads, unitFrameRead } from './unitFrameReads';

// R-PERF-FX-SHARED-READS-01: however many effects ride a card, it is looked up and measured once per frame.
const card = () => {
  const partBox = vi.fn(() => ({ left: 4, top: 4, width: 2, height: 2 }));
  const box = vi.fn(() => ({ left: 0, top: 0, width: 10, height: 20 }));
  const el = { getBoundingClientRect: box, querySelector: vi.fn((s: string) => (s === '.gem' ? { getBoundingClientRect: partBox } : null)) };
  const find = vi.fn((s: string) => (s === '#a' ? el : null));
  vi.stubGlobal('document', { querySelector: find });
  return { box, partBox, find, el };
};
afterEach(() => { clearUnitFrameReads(); vi.unstubAllGlobals(); });

describe('R-PERF-FX-SHARED-READS-01: one reading of a card per frame', () => {
  it('sixteen effects on one card in one frame cost one lookup and one measure', () => {
    const c = card();
    for (let i = 0; i < 16; i++) { const r = unitFrameRead('#a', 1)!; r.parts.getBoundingClientRect(); r.parts.querySelector('.gem')!.getBoundingClientRect(); }
    expect([c.find, c.box, c.partBox, c.el.querySelector].map((f) => f.mock.calls.length)).toEqual([1, 1, 1, 1]);
  });
  it('the next frame reads again, so an effect still follows a moving card', () => {
    const c = card();
    expect(unitFrameRead('#a', 1)!.rect.left).toBe(0);
    c.box.mockReturnValue({ left: 50, top: 0, width: 10, height: 20 });
    expect(unitFrameRead('#a', 1)!.rect.left).toBe(0);
    expect(unitFrameRead('#a', 2)!.rect.left).toBe(50);
  });
  it('a missing card and a missing part are answered once too', () => {
    const c = card();
    unitFrameRead('#gone', 1); expect(unitFrameRead('#gone', 1)).toBeNull();
    const r = unitFrameRead('#a', 1)!; r.parts.querySelector('.none'); expect(r.parts.querySelector('.none')).toBeNull();
    expect(c.find).toHaveBeenCalledTimes(2);
    expect(c.el.querySelector).toHaveBeenCalledTimes(1);
  });
  it('with no frame clock nothing is kept', () => {
    const c = card();
    unitFrameRead('#a', undefined); unitFrameRead('#a', undefined);
    expect(c.box).toHaveBeenCalledTimes(2);
  });
});
