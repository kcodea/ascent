// @vitest-environment jsdom
/**
 * R-LAG-LOG-01: a bug report carries the session's slow frames (count, worst, where, the longest script), and the log
 * costs nothing per frame (no rAF loop, no timer: only the browser's long-frame entries reach it).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createLagLog, LAG_RING, LAG_STEPS_MAX } from './lagLog';

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

describe('the lag log', () => {
  it('counts slow frames, files them under the step, and names the longest script', () => {
    let step = 'shop open';
    const log = createLagLog(() => step);
    log.note({ startTime: 1000.4, duration: 49, styleAndLayoutStart: 0 }); // under 50 ms: not a slow frame
    log.note({ startTime: 2000.2, duration: 120.6, styleAndLayoutStart: 0, scripts: [
      { startTime: 2000, duration: 20, invokerType: 'event-listener', sourceFunctionName: 'onMove' },
      { startTime: 2020, duration: 90, invokerType: 'user-callback', invoker: 'https://x.test/assets/index-abc.js?token=secret', sourceFunctionName: '' },
    ] });
    step = 'combat start';
    log.note({ startTime: 9000, duration: 1500, styleAndLayoutStart: 0 });
    log.note({ startTime: 9900, duration: 260, styleAndLayoutStart: 0 });
    const s = log.snapshot(12_345.6);
    expect(s).toMatchObject({ openMs: 12_346, frames: 3, totalMs: 121 + 1500 + 260, worstMs: 1500, over100: 3, over250: 2, over1000: 1 });
    expect(s.bySteps).toEqual({ 'shop open': { n: 1, ms: 121 }, 'combat start': { n: 2, ms: 1760 } });
    expect(s.recent.map((f) => [f.t, f.ms, f.step])).toEqual([[2000, 121, 'shop open'], [9000, 1500, 'combat start'], [9900, 260, 'combat start']]);
    expect(s.recent[0]!.top).toBe('loaf:user-callback:index-abc.js?token=[redacted] 90ms');
    expect(JSON.stringify(s)).not.toContain('secret'); // a script URL's query never rides along
    expect(s.recent[1]!.top).toBeUndefined();
  });

  it('stays small however long the session lags', () => {
    let i = 0;
    const log = createLagLog(() => `step ${i}`);
    for (i = 0; i < 500; i++) log.note({ startTime: i * 100, duration: 60, styleAndLayoutStart: 0 });
    const s = log.snapshot(0);
    expect(s.frames).toBe(500);
    expect(s.recent).toHaveLength(LAG_RING);
    expect(s.recent.at(-1)!.t).toBe(49_900);
    expect(Object.keys(s.bySteps)).toHaveLength(LAG_STEPS_MAX + 1); // the named steps, then `other`
    expect(s.bySteps.other!.n).toBe(500 - LAG_STEPS_MAX);
    expect(JSON.stringify(s).length).toBeLessThan(4000);
  });

  it('installs ONE long-frame observer and no frame loop or timer; a browser without long frames says so', async () => {
    const raf = vi.spyOn(window, 'requestAnimationFrame');
    const interval = vi.spyOn(window, 'setInterval');
    const timeout = vi.spyOn(window, 'setTimeout');
    let cb: ((l: { getEntries: () => unknown[] }) => void) | null = null;
    const observe = vi.fn();
    class PO {
      static supportedEntryTypes = ['longtask', 'long-animation-frame'];
      constructor(fn: (l: { getEntries: () => unknown[] }) => void) { cb = fn; }
      observe = observe;
    }
    vi.stubGlobal('PerformanceObserver', PO);
    let mod = await import('./lagLog');
    mod.installLagLog();
    mod.installLagLog(); // idempotent
    expect(observe).toHaveBeenCalledTimes(1);
    expect(observe).toHaveBeenCalledWith({ type: 'long-animation-frame', buffered: true });
    cb!({ getEntries: () => [{ startTime: 10, duration: 300, styleAndLayoutStart: 0 }] });
    expect(mod.lagSnapshot()).toMatchObject({ supported: true, frames: 1, worstMs: 300 });
    expect(raf).not.toHaveBeenCalled();
    expect(interval).not.toHaveBeenCalled();
    expect(timeout).not.toHaveBeenCalled();

    vi.resetModules();
    class Old { static supportedEntryTypes = ['longtask']; observe = observe; }
    vi.stubGlobal('PerformanceObserver', Old);
    mod = await import('./lagLog');
    mod.installLagLog();
    expect(observe).toHaveBeenCalledTimes(1);
    expect(mod.lagSnapshot()).toMatchObject({ supported: false, frames: 0 });
  });

  it('the bug report client block carries it', async () => {
    const { buildClientContext } = await import('./bug-report/bugReportCapture');
    const client = buildClientContext({ account: { userId: null }, playerName: '', setId: 'set2' });
    expect(client.perf).toMatchObject({ supported: false, frames: 0, recent: [] });
  });
});
