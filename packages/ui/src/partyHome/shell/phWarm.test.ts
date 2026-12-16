// @vitest-environment jsdom
/**
 * THE PAGE WARM-UP STOPS WHEN ITS PAGE IS GONE (R-PAGE-WARM-TEARDOWN-01). The warm-up loads one page per idle slot and
 * asks for the next slot when a load settles. In CI a load could settle AFTER the test environment was torn down, so it
 * asked a missing window for `requestIdleCallback`: "ReferenceError: window is not defined", an unhandled rejection that
 * failed a shard with every test green (phInfoPages.test.tsx, kcodea/ascent#3204).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Warm = typeof import('./phWarm').warmPhPages;
let warmPhPages: Warm;
let slots: (() => void)[] = [];
const runSlot = (): void => { slots.shift()?.(); };
const flush = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

beforeEach(async () => {
  // The warm-up runs once per module load, so each test takes a fresh module.
  vi.resetModules();
  ({ warmPhPages } = await import('./phWarm'));
  slots = [];
  (window as unknown as { requestIdleCallback: unknown }).requestIdleCallback = (fn: () => void): number => slots.push(fn);
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete (window as unknown as { requestIdleCallback?: unknown }).requestIdleCallback;
});

describe('warmPhPages', () => {
  it('loads every page once, in order, one per idle slot, past a failed load', async () => {
    const loaded: string[] = [];
    const page = (name: string, ok = true) => (): Promise<unknown> => { loaded.push(name); return ok ? Promise.resolve() : Promise.reject(new Error(name)); };
    const pages = { a: page('a'), b: page('b', false), c: page('c') };
    warmPhPages(pages);
    warmPhPages(pages);
    for (const want of [['a'], ['a', 'b'], ['a', 'b', 'c']]) {
      expect(slots).toHaveLength(1);
      runSlot();
      await flush();
      expect(loaded).toEqual(want);
    }
    runSlot();
    await flush();
    expect(loaded).toEqual(['a', 'b', 'c']);
    expect(slots).toHaveLength(0);
  });

  it('a load that settles after the window is gone ends the warm-up quietly', async () => {
    let settle: () => void = () => undefined;
    const second = vi.fn(() => Promise.resolve());
    warmPhPages({ first: () => new Promise<void>((res) => { settle = res; }), second });
    runSlot();
    // The test environment's teardown: no window any more.
    vi.stubGlobal('window', undefined);
    const errors: unknown[] = [];
    const onErr = (e: unknown): void => { errors.push(e); };
    process.on('unhandledRejection', onErr);
    settle();
    await flush();
    process.off('unhandledRejection', onErr);
    expect(errors).toEqual([]);
    expect(second).not.toHaveBeenCalled();
  });

  it('an idle slot that arrives after the window is gone loads nothing', () => {
    const first = vi.fn(() => Promise.resolve());
    warmPhPages({ first });
    vi.stubGlobal('window', undefined);
    runSlot();
    expect(first).not.toHaveBeenCalled();
  });
});
