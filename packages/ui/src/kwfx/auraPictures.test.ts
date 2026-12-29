// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuraPictures, pictureFault, RECHECK, type AuraFault, type PictureDeps } from './auraPictures';

/** R-FX-AURA-SEEN-01: an aura is never an empty box. A moving picture that loads but does not draw gives way to its still. */
const IDS = ['rise', 'rise-blue', 'flurry'];
type Pic = { src: string };

function setup() {
  const bad = new Map<string, AuraFault>(); // a file name -> what is wrong with it
  const queue: { fn: () => void; ms: number }[] = [];
  const report = vi.fn<PictureDeps<Pic>['report']>(), changed = vi.fn();
  const opened: string[] = [];
  const all = new AuraPictures<Pic>(IDS, '/kwfx/', {
    open: async (src) => { opened.push(src.slice(6)); const f = src.slice(6).split('?')[0]!; if (bad.get(f) === 'load') throw new Error(src); return { src: f }; },
    fault: async (img) => { const f = bad.get(img.src); return f === 'decode' || f === 'blank' ? f : null; },
    later: (fn, ms) => { queue.push({ fn, ms }); },
    changed, report,
  });
  const flush = async (): Promise<void> => { for (let i = 0; i < 30; i++) await Promise.resolve(); };
  /** Run what is waiting until the next wait is a real one again. */
  const recheck = async (): Promise<number> => {
    do { queue.shift()!.fn(); await flush(); } while (queue[0]!.ms === 0);
    return queue[0]!.ms;
  };
  return { all, bad, queue, report, changed, opened, recheck };
}

describe('the pictures of the keyword auras', () => {
  it('all well: every aura moves, nothing is reported, and it looks again only now and then', async () => {
    const t = setup();
    expect(t.all.of('rise')).toBe('live');
    await t.all.load();
    expect([t.all.of('rise'), t.all.of('flurry')]).toEqual(['moving', 'moving']);
    expect(t.report).not.toHaveBeenCalled();
    expect(t.changed).toHaveBeenCalledTimes(1);
    expect(t.queue.map((q) => q.ms)).toEqual([RECHECK.good]);
    expect(await t.recheck()).toBe(RECHECK.good);
    expect(t.changed).toHaveBeenCalledTimes(1); // no card is asked to render again
    expect(t.opened).toHaveLength(IDS.length * 2); // and nothing is fetched again
  });

  it.each(['decode', 'blank', 'load'] as const)('a moving picture that fails (%s) gives way to its still, that aura alone', async (fault) => {
    const t = setup();
    t.bad.set('flurry.avif', fault);
    await t.all.load();
    expect([t.all.of('rise'), t.all.of('flurry')]).toEqual(['moving', 'still']);
    expect(t.report.mock.calls).toEqual([['flurry', fault, 'load']]);
    expect(t.queue[0]!.ms).toBe(RECHECK.bad);
  });

  it('one colour of an aura failing stills the whole aura', async () => {
    const t = setup();
    t.bad.set('rise-blue.avif', 'blank');
    await t.all.load();
    expect(t.all.of('rise')).toBe('still');
  });

  it('it heals: once the picture draws again, the aura moves again', async () => {
    const t = setup();
    t.bad.set('rise.avif', 'decode');
    await t.all.load();
    expect(t.all.of('rise')).toBe('still');
    expect(await t.recheck()).toBe(RECHECK.bad * 2); // a device that never draws it is asked less and less often
    expect(t.all.of('rise')).toBe('still');
    t.bad.clear();
    expect(await t.recheck()).toBe(RECHECK.good);
    expect(t.all.of('rise')).toBe('moving');
    expect(t.changed).toHaveBeenCalledTimes(2);
  });

  it('a new try uses a new address, and that is the one to show (the browser keeps the bad picture under the old one)', async () => {
    const t = setup();
    t.bad.set('rise.avif', 'blank');
    await t.all.load();
    await t.recheck();
    const tries = t.opened.filter((f) => f.startsWith('rise.avif'));
    expect(new Set(tries).size).toBe(tries.length);
    expect(t.all.source('rise')).toBe(`/kwfx/${tries.at(-1)}`);
    expect(t.all.source('flurry')).toBeUndefined();
  });

  it('a picture that stops drawing later is caught too, and a session reports once', async () => {
    const t = setup();
    await t.all.load();
    t.bad.set('rise.avif', 'blank').set('flurry.avif', 'blank');
    await t.recheck();
    expect([t.all.of('rise'), t.all.of('flurry')]).toEqual(['still', 'still']);
    expect(t.report.mock.calls).toEqual([['rise', 'blank', 'recheck']]);
  });

  it('one bad answer is not enough: it is fetched afresh and asked again', async () => {
    let asked = 0;
    const report = vi.fn();
    const all = new AuraPictures<Pic>(['rise'], '/', { open: async (src) => ({ src }), fault: async () => (asked++ === 0 ? 'decode' : null), later: () => {}, changed: () => {}, report });
    await all.load();
    expect(all.of('rise')).toBe('moving');
    expect(report).not.toHaveBeenCalled();
  });

  it('with no still to show, the authored aura stays, and the still is asked for again', async () => {
    const t = setup();
    t.bad.set('rise-still.webp', 'load');
    await t.all.load();
    expect(t.all.of('rise')).toBe('live');
    t.bad.clear();
    await t.recheck();
    expect(t.all.of('rise')).toBe('moving');
  });
});

describe('does a picture draw?', () => {
  afterEach(() => { vi.restoreAllMocks(); vi.resetModules(); });
  const looked = async (alpha: (i: number) => number, decode: () => Promise<void> = async () => {}): Promise<string | null> => {
    vi.resetModules();
    const ctx = { clearRect: () => {}, drawImage: () => {}, getImageData: () => { const data = new Uint8ClampedArray(32 * 32 * 4); for (let i = 0; i < 1024; i++) data[i * 4 + 3] = alpha(i); return { data }; } };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as never);
    return (await import('./auraPictures')).pictureFault({ decode } as HTMLImageElement);
  };
  it('a decode that fails, a picture of nothing, and one that shows', async () => {
    expect(await looked(() => 255, () => Promise.reject(new Error('EncodingError')))).toBe('decode');
    expect(await looked(() => 0)).toBe('blank');
    expect(await looked((i) => (i < 200 ? 60 : 0))).toBeNull();
  });
  it('a browser that gives no way to look is not a fault', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    expect(await pictureFault({ decode: async () => {} } as HTMLImageElement)).toBeNull();
  });
});
