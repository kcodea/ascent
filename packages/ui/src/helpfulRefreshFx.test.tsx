// @vitest-environment jsdom
import { act } from 'react-dom/test-utils';
import { createRoot } from 'react-dom/client';
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HelpfulRefreshState } from '@game/sim';
import { HR_HIT_MS, HR_LAUNCH_MS, isHelpfulDeal, sendThreads, useHelpfulRefreshFx } from './helpfulRefreshFx';
import { SMART_GAP, SMART_HIT } from './moveFx/looks';
import { playLook } from './moveFx/moveFx';

import { sfx } from './sfx';

const stop = vi.fn();
vi.mock('./moveFx/moveFx', () => ({ playLook: vi.fn(() => stop) }));
const sentTo = (n = 0) => vi.mocked(playLook).mock.calls[n]![1].to.map((e) => (e.card as HTMLElement).dataset.uid);
const st = (n: number, misses = 0): HelpfulRefreshState => ({ misses, last: 'kin', shown: { n, kind: 'kin' } });

function Row({ state, uids = ['a', 'b', 'c'] }: { state?: HelpfulRefreshState; uids?: string[] }): JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  useHelpfulRefreshFx(state, ref);
  return <><button className="rfbwrap" /><div ref={ref}>{uids.map((u) => <div key={u} className="card" data-uid={u} />)}</div></>;
}

/** Just enough of a render helper: this repo has no testing library. */
function render(ui: JSX.Element) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  const rerender = (next: JSX.Element): void => { act(() => { root.render(next); }); };
  rerender(ui);
  return { container, rerender, unmount: (): void => { act(() => { root.unmount(); }); container.remove(); } };
}

const LAYOUT = ['offsetLeft', 'offsetTop', 'offsetWidth', 'offsetHeight'];
beforeEach(() => {
  for (const k of LAYOUT) Object.defineProperty(HTMLElement.prototype, k, { configurable: true, get(this: HTMLElement) { return k === 'offsetLeft' ? 200 * 'abc'.indexOf(this.dataset.uid ?? 'a') : k === 'offsetTop' ? 0 : 100; } });
  document.body.innerHTML = '';
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.spyOn(sfx, 'helpfulRefresh'); vi.spyOn(sfx, 'helpfulRefreshLand'); vi.useFakeTimers(); vi.mocked(playLook).mockClear(); stop.mockClear();
  if (!globalThis.CSS?.escape) vi.stubGlobal('CSS', { escape: (s: string) => s });
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const x = this.dataset.uid ? 300 + 200 * 'abc'.indexOf(this.dataset.uid) : 20;
    return { left: x, top: 100, width: 100, height: 140, right: x + 100, bottom: 240, x, y: 100, toJSON: () => ({}) } as DOMRect;
  });
});
afterEach(() => { for (const k of LAYOUT) delete (HTMLElement.prototype as unknown as Record<string, unknown>)[k]; vi.useRealTimers(); vi.restoreAllMocks(); });
const run = (): void => { act(() => { vi.advanceTimersByTime(3000); }); };

describe('R-S6-SMART-REFRESH-FX-01: a helpful Refresh shows magic, never words', () => {
  it('one play runs from the Refresh button into every card, nearest first; no text appears', () => {
    const r = render(<Row state={st(1)} />); run();
    expect(playLook).not.toHaveBeenCalled(); // the count it mounted with (a restored run) never plays
    r.rerender(<Row state={st(2)} />); run();
    expect(playLook).toHaveBeenCalledTimes(1);
    expect(vi.mocked(playLook).mock.calls[0]![0]).toBe('smart-refresh');
    expect(vi.mocked(playLook).mock.calls[0]![1].from).toEqual({ x: 70, y: 170 }); // the middle of the button
    expect(sentTo()).toEqual(['a', 'b', 'c']);
    expect(r.container.textContent).toBe('');
    r.rerender(<Row state={st(2, 1)} />); run(); // an ordinary Refresh after it
    expect(playLook).toHaveBeenCalledTimes(1);
    r.unmount();
  });
  it('a card bought before the threads leave is skipped, and leaving the screen stops the play', () => {
    const r = render(<Row state={st(1)} />);
    r.rerender(<Row state={st(2)} />); act(() => { vi.advanceTimersByTime(HR_LAUNCH_MS - 10); });
    r.rerender(<Row state={st(2)} uids={['a', 'c']} />); run();
    expect(sentTo()).toEqual(['a', 'c']);
    r.unmount();
    expect(stop).toHaveBeenCalledTimes(1);
  });
  it('it is heard twice: once as the threads leave and once as they land, however many cards change', () => {
    const r = render(<Row state={st(1)} />);
    r.rerender(<Row state={st(2)} />);
    act(() => { vi.advanceTimersByTime(HR_LAUNCH_MS + 5); });
    expect([sfx.helpfulRefresh, sfx.helpfulRefreshLand].map((f) => vi.mocked(f).mock.calls.length)).toEqual([1, 0]);
    run();
    expect([sfx.helpfulRefresh, sfx.helpfulRefreshLand].map((f) => vi.mocked(f).mock.calls.length)).toEqual([1, 1]);
    r.rerender(<Row state={st(3)} uids={[]} />); run(); // every card gone: nothing to hear
    expect([sfx.helpfulRefresh, sfx.helpfulRefreshLand].map((f) => vi.mocked(f).mock.calls.length)).toEqual([1, 1]);
    r.unmount();
  });
  it('leaving before the threads start plays nothing', () => {
    const r = render(<Row state={st(1)} />);
    r.rerender(<Row state={st(2)} />); r.unmount(); run();
    expect(playLook).not.toHaveBeenCalled();
    expect(sfx.helpfulRefreshLand).not.toHaveBeenCalled();
  });
  it('only the changed cards are reached, and the row is told when the first one is', () => {
    const r = render(<Row />), row = r.container.querySelector('.card')!.parentElement!, land = vi.fn();
    sendThreads(row, ['c', 'b'], land);
    act(() => { vi.advanceTimersByTime(HR_HIT_MS - 5); });
    expect(sentTo()).toEqual(['b', 'c']);
    expect(land).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(10); });
    expect(land).toHaveBeenCalledWith(['b', 'c']);
    r.unmount();
  });
  it('it is over fast, and only a helpful row lands without dust', () => {
    expect(HR_LAUNCH_MS + SMART_HIT + 6 * SMART_GAP).toBeLessThanOrEqual(800); // the seventh card is reached; owner: "it needs to be SO much faster"
    expect([isHelpfulDeal(undefined), isHelpfulDeal({ misses: 2 }), isHelpfulDeal(st(1, 1)), isHelpfulDeal(st(1))]).toEqual([false, false, false, true]);
  });
});
