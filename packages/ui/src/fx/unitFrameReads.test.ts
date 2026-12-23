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

// R-PERF-FX-READS-FIRST-01: a frame's cards are all measured before any of its effects moves something.
describe('R-PERF-FX-READS-FIRST-01: a frame measures its cards first', () => {
  const board = () => {
    const log: string[] = [];
    const make = (id: string) => ({
      getBoundingClientRect: () => { log.push(id); return { left: 0, top: 0, width: 10, height: 20 }; },
      querySelector: (s: string) => ({ getBoundingClientRect: () => { log.push(`${id}${s}`); return { left: 1, top: 1, width: 2, height: 2 }; } }),
    });
    const cards: Record<string, ReturnType<typeof make>> = { '#a': make('#a'), '#b': make('#b') };
    vi.stubGlobal('document', { querySelector: (s: string) => cards[s] ?? null });
    return { log, cards };
  };
  const effect = (sel: string, frame: number, log: string[]): void => { unitFrameRead(sel, frame)?.parts.querySelector('.gem'); log.push('move'); };

  it('from the second frame on, every read comes before the first move', () => {
    const { log } = board();
    effect('#a', 1, log); effect('#b', 1, log);
    log.length = 0;
    effect('#a', 2, log); effect('#b', 2, log);
    expect(log).toEqual(['#a', '#a.gem', '#b', '#b.gem', 'move', 'move']);
  });
  it('a card or part no effect asks for any more is let go', () => {
    const { log } = board();
    effect('#a', 1, log); effect('#b', 1, log);
    effect('#a', 2, log);
    unitFrameRead('#a', 3);
    log.length = 0;
    unitFrameRead('#a', 4);
    expect(log).toEqual(['#a']);
  });
  it('a card that left the board reads as gone', () => {
    const { log, cards } = board();
    effect('#a', 1, log);
    delete cards['#a'];
    expect(unitFrameRead('#a', 2)).toBeNull();
  });
});
