// @vitest-environment jsdom
import { act } from 'react-dom/test-utils';
import { createRoot } from 'react-dom/client';
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HelpfulRefreshState, ShopCard } from '@game/sim';
import { RW_END_MS, RW_FADE_MS, RW_SWAP_MS, useRefreshWarble } from './refreshWarble';
import { setRefreshWarble } from './refreshWarbleSwitch';
import { TRIBE_CARD_W, tribeHitAt } from './tribeBuff/tribeTiming';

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
  localStorage.clear(); // on by default
  box = document.createElement('div'); document.body.appendChild(box);
  const root = createRoot(box);
  show = (s) => act(() => { root.render(<Row s={s} />); });
  end = () => { act(() => { root.unmount(); }); box.remove(); };
});
afterEach(() => { end(); localStorage.clear(); vi.useRealTimers(); });
const wait = (ms: number): void => { act(() => { vi.advanceTimersByTime(ms); }); };

describe('R-S6-SMART-REFRESH-FX-01: the warble of a helpful Refresh', () => {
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
  it('every ordinary card has faded off before the copies are taken away, even in the widest row', () => {
    expect(RW_SWAP_MS + tribeHitAt('emerge', 3.5 * TRIBE_CARD_W * 1.2) + RW_FADE_MS).toBeLessThanOrEqual(RW_END_MS);
    expect(RW_END_MS).toBeLessThanOrEqual(900);
  });
});
