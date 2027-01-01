// @vitest-environment jsdom
import { afterAll, describe, expect, it, vi } from 'vitest';
import { SCAN_DELAY_MS } from './settingsSync/settingsSync';

/** R-CI-FLAKE-01: loading the store in a test must not leave a timer that writes to storage later, in some other test.
 *  The settings sync's first look did (2 s after the load), so a test that checks storage is empty failed about once in
 *  150 runs. The clock here is a fake one, so the wait is exact. */
describe('the store, loaded in a test', () => {
  afterAll(() => { vi.useRealTimers(); localStorage.clear(); });

  it('writes nothing to storage by itself, and a press arms nothing that does', async () => {
    vi.useFakeTimers();
    await import('./store');
    localStorage.clear(); // what loading itself writes is done by now; only what comes LATER can land in another test
    await vi.advanceTimersByTimeAsync(SCAN_DELAY_MS * 5);
    window.dispatchEvent(new Event('pointerup'));
    await vi.advanceTimersByTimeAsync(SCAN_DELAY_MS * 5);
    expect(Object.keys(localStorage)).toEqual([]);
  });
});
