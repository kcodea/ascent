// @vitest-environment jsdom
/**
 * THE VERSUS HEALTH PROBE NEVER OUTLIVES ITS PAGE (R-VERSUS-HEALTH-PROBE-01). `useVersusDown` reads `/health` when the
 * party home opens. The test suites never stub that request, so in CI it could resolve AFTER the test environment was
 * torn down, and its `finally` called `window.clearTimeout` on a window that no longer existed: "ReferenceError: window
 * is not defined", an unhandled rejection that failed a shard with every test green (partyCardMenu.test.tsx, 2026-12-05).
 * Now the probe is aborted on unmount and uses the global timers.
 */
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useVersusDown } from './versusCopy';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function Probe(): JSX.Element { return <span>{String(useVersusDown())}</span>; }

afterEach(() => { vi.unstubAllGlobals(); });

describe('useVersusDown', () => {
  it('aborts the probe in flight when the page closes', async () => {
    let signal: AbortSignal | undefined;
    vi.stubGlobal('fetch', vi.fn((_url: string, init?: RequestInit) => {
      signal = init?.signal ?? undefined;
      return new Promise<Response>((_res, rej) => signal?.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError'))));
    }));
    const host = document.createElement('div');
    const root = createRoot(host);
    act(() => { root.render(<Probe />); });
    expect(signal?.aborted).toBe(false);
    act(() => { root.unmount(); });
    expect(signal?.aborted).toBe(true);
  });

  it('a probe that answers after the page is gone touches no window', async () => {
    let answer: (r: Response) => void = () => undefined;
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((res) => { answer = res; })));
    const host = document.createElement('div');
    const root = createRoot(host);
    act(() => { root.render(<Probe />); });
    act(() => { root.unmount(); });
    // The test environment's teardown: no window any more. The late answer must not reach for it.
    vi.stubGlobal('window', undefined);
    const errors: unknown[] = [];
    const onErr = (e: unknown): void => { errors.push(e); };
    process.on('unhandledRejection', onErr);
    answer(new Response(null, { status: 200 }));
    await new Promise((r) => setTimeout(r, 0));
    process.off('unhandledRejection', onErr);
    expect(errors).toEqual([]);
  });
});
