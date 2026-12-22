// @vitest-environment jsdom
import { act } from 'react-dom/test-utils';
import { createRoot } from 'react-dom/client';
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HelpfulRefreshState, ShopCard } from '@game/sim';
import { warbleMapPixels } from './glassLens';
import { RW_END_MS, RW_START_MS, RW_SWAP_MS, useRefreshWarble, warbleAt } from './refreshWarble';
import { setRefreshWarble } from './refreshWarbleSwitch';

vi.mock('./fx/playDef', () => ({ playDef: vi.fn(() => () => undefined), canPlayDefs: vi.fn(() => true) }));
const was = [{ uid: 'a', cardId: 'pup' }] as ShopCard[];
const st = (n: number, more: Partial<HelpfulRefreshState> = {}): HelpfulRefreshState => ({ misses: 0, last: 'kin', shown: { n, kind: 'kin' }, was, ...more });
function Row({ s }: { s?: HelpfulRefreshState }): JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  return <div ref={ref}>{useRefreshWarble(s, ref) ? 'drawn' : 'real'}</div>;
}
let box: HTMLElement, show: (s?: HelpfulRefreshState) => void, end: () => void;
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame'] });
  setRefreshWarble(true);
  box = document.createElement('div'); document.body.appendChild(box);
  const root = createRoot(box);
  show = (s) => act(() => { root.render(<Row s={s} />); });
  end = () => { act(() => { root.unmount(); }); box.remove(); };
});
afterEach(() => { end(); setRefreshWarble(false); vi.useRealTimers(); });
const wait = (ms: number): void => { act(() => { vi.advanceTimersByTime(ms); }); };

describe('the warble trial of a helpful Refresh', () => {
  it('shows the row as drawn until the swap, then the real one; a restored run never replays it', () => {
    show(st(1)); expect(box.textContent).toBe('real');
    show(st(2)); expect(box.textContent).toBe('drawn');
    wait(RW_SWAP_MS - 5); expect(box.textContent).toBe('drawn');
    wait(10); expect(box.textContent).toBe('real');
  });
  it('the first press shows the real row at once', () => {
    show(st(1)); show(st(2));
    act(() => { window.dispatchEvent(new Event('pointerdown')); });
    expect(box.textContent).toBe('real');
  });
  it('switched off, an ordinary Refresh, or a save without the record: always the real row', () => {
    show(st(1)); show(st(2, { was: undefined })); expect(box.textContent).toBe('real');
    show(st(2, { misses: 1 })); expect(box.textContent).toBe('real');
    setRefreshWarble(false); show(st(3)); expect(box.textContent).toBe('real');
    setRefreshWarble(true); show(st(3)); expect(box.textContent).toBe('real'); // seen already
  });
  it('bends hardest over the swap and is still at both ends, in about 0.7 s', () => {
    expect([warbleAt(RW_START_MS), warbleAt(RW_END_MS)]).toEqual([0, 0]);
    expect([warbleAt(RW_SWAP_MS), warbleAt(RW_SWAP_MS + 30)]).toEqual([1, 1]);
    expect(RW_END_MS).toBeLessThanOrEqual(720);
  });
  it('the map leaves the edges of the box alone', () => {
    const px = warbleMapPixels(80, 30, 4, 1.3);
    for (const i of [0, 79, 29 * 80, 30 * 80 - 1]) expect(Math.abs(px[i * 4]! - 128)).toBeLessThanOrEqual(2);
    expect(Math.max(...px.filter((_, i) => i % 4 === 0))).toBeGreaterThan(220);
  });
});
