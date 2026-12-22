// @vitest-environment jsdom
import { act } from 'react-dom/test-utils';
import { createRoot } from 'react-dom/client';
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HelpfulRefreshState } from '@game/sim';
import { playDef } from './fx/playDef';
import { HR_FLIGHT_MS, HR_LAUNCH_MS, HR_SWEEP_MS, isHelpfulDeal, planSweep, useHelpfulRefreshFx } from './helpfulRefreshFx';

const stop = vi.fn();
vi.mock('./fx/playDef', () => ({ playDef: vi.fn(() => stop), canPlayDefs: vi.fn(() => true) }));
const played = (id: string) => vi.mocked(playDef).mock.calls.filter((c) => c[0] === id);
const st = (n: number, misses = 0): HelpfulRefreshState => ({ misses, last: 'kin', shown: { n, kind: 'kin' } });

function Row({ state, uids = ['a', 'b', 'c'] }: { state?: HelpfulRefreshState; uids?: string[] }): JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  useHelpfulRefreshFx(state, ref);
  return <><div className="questbadges"><div className="runebadge" data-source-id="s6_rune_smart_refreshes" /></div><div ref={ref}>{uids.map((u) => <div key={u} className="card" data-uid={u} />)}</div></>;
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
  vi.useFakeTimers(); vi.mocked(playDef).mockClear(); stop.mockClear();
  if (!globalThis.CSS?.escape) vi.stubGlobal('CSS', { escape: (s: string) => s });
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const x = this.dataset.uid ? 300 + 200 * 'abc'.indexOf(this.dataset.uid) : 20;
    return { left: x, top: 100, width: 100, height: 140, right: x + 100, bottom: 240, x, y: 100, toJSON: () => ({}) } as DOMRect;
  });
});
afterEach(() => { for (const k of LAYOUT) delete (HTMLElement.prototype as unknown as Record<string, unknown>)[k]; vi.useRealTimers(); vi.restoreAllMocks(); });
const run = (): void => { act(() => { vi.advanceTimersByTime(3000); }); };

describe('R-S6-SMART-REFRESH-FX-01: a helpful Refresh shows magic, never words', () => {
  it('the rune wakes, the comet flies then sweeps, and every card is touched once; no text appears', () => {
    const r = render(<Row state={st(1)} />); run();
    expect(playDef).not.toHaveBeenCalled(); // the count it mounted with (a restored run) never plays
    r.rerender(<Row state={st(2)} />); run();
    expect(played('smart-refresh-wake')).toHaveLength(1);
    expect(played('smart-refresh-comet')).toHaveLength(1);
    expect(played('smart-refresh-sweep')).toHaveLength(1);
    expect(played('smart-refresh-glow')).toHaveLength(3);
    expect(played('smart-refresh-touch').map((c) => (c[2] as { uids: { target: string } }).uids.target)).toEqual(['a', 'b', 'c']);
    expect(r.container.textContent).toBe('');
    r.rerender(<Row state={st(2, 1)} />); run(); // an ordinary Refresh after it
    expect(played('smart-refresh-wake')).toHaveLength(1);
  });
  it('a card bought before the comet arrives is skipped, and leaving the screen stops everything', () => {
    const r = render(<Row state={st(1)} />);
    r.rerender(<Row state={st(2)} />); act(() => { vi.advanceTimersByTime(400); });
    r.rerender(<Row state={st(2)} uids={['a', 'c']} />); run();
    expect(played('smart-refresh-touch')).toHaveLength(2);
    r.unmount();
    expect(stop).toHaveBeenCalledTimes(7);
  });
  it('the badge never moves: the flash and sparks mark it', () => {
    const animate = vi.fn();
    (HTMLElement.prototype as unknown as { animate?: unknown }).animate = animate;
    const ui = render(<Row state={st(1)} />);
    ui.rerender(<Row state={st(2)} />); run();
    expect(animate).not.toHaveBeenCalled();
    delete (HTMLElement.prototype as unknown as { animate?: unknown }).animate;
    ui.unmount();
  });
  it('it is over fast, and only a helpful row lands without dust', () => {
    expect(HR_LAUNCH_MS + HR_FLIGHT_MS + HR_SWEEP_MS).toBeLessThanOrEqual(600); // owner: "it needs to be SO much faster"
    expect([isHelpfulDeal(undefined), isHelpfulDeal({ misses: 2 }), isHelpfulDeal(st(1, 1)), isHelpfulDeal(st(1))]).toEqual([false, false, false, true]);
  });
  it('the sweep starts at the end nearer the rune and crosses the cards in order', () => {
    const cards = [100, 300, 500].map((x, i) => ({ uid: `${i}`, x, y: 50, w: 100 }));
    expect(planSweep(cards, { x: 0, y: 900 })!.cards.map((c) => c.uid)).toEqual(['0', '1', '2']);
    const back = planSweep(cards, { x: 900, y: 900 })!;
    expect(back.cards.map((c) => c.uid)).toEqual(['2', '1', '0']);
    expect(back.cards.every((c, i, l) => c.delayMs <= HR_SWEEP_MS && (i === 0 || c.delayMs > l[i - 1]!.delayMs))).toBe(true);
    expect(planSweep([], { x: 0, y: 0 })).toBeNull();
  });
});
