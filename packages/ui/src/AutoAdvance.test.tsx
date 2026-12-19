// @vitest-environment jsdom
/** R-PHONE-AUTO-ADVANCE-01 (owner 2026-12-18): on a phone, a finished fight can go back to the Shop by itself. */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const device = vi.hoisted(() => ({ phone: true }));
vi.mock('./deviceClass', async (orig) => ({ ...(await orig<object>()), isPhone: () => device.phone }));
vi.mock('./sfx', () => ({ sfx: { pulse: () => {} } }));

import { AUTO_ADVANCE_KEY, AUTO_ADVANCE_MS, AUTO_ADVANCE_NO_STRIKE_MS, AutoAdvance, autoAdvanceDelay, setAutoAdvance } from './AutoAdvance';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let host: HTMLDivElement; let root: Root; let gem: HTMLButtonElement; const pressed = vi.fn();
const show = (p: Parameters<typeof AutoAdvance>[0]): void => act(() => root.render(<AutoAdvance {...p} />));

beforeEach(() => {
  vi.useFakeTimers(); device.phone = true; pressed.mockClear(); setAutoAdvance(false);
  host = document.body.appendChild(document.createElement('div')); root = createRoot(host);
  gem = document.body.appendChild(document.createElement('button')); gem.className = 'etbwrap ready'; gem.onclick = pressed;
});
afterEach(() => { act(() => root.unmount()); document.body.replaceChildren(); vi.useRealTimers(); });

describe('Auto Advance (R-PHONE-AUTO-ADVANCE-01)', () => {
  it('waits for the fight to be over on screen, the hero strike included', () => {
    const f = { on: true, ready: true, replayDone: true, strike: null } as const;
    expect(autoAdvanceDelay({ ...f, on: false })).toBeNull();
    expect(autoAdvanceDelay({ ...f, ready: false })).toBeNull();
    expect(autoAdvanceDelay({ ...f, replayDone: false })).toBeNull();
    expect(autoAdvanceDelay({ ...f, strike: 'tally' })).toBeNull();
    expect(autoAdvanceDelay({ ...f, strike: 'blast' })).toBeNull();
    expect(autoAdvanceDelay({ ...f, strike: 'done' })).toBe(AUTO_ADVANCE_MS);
    expect(autoAdvanceDelay(f)).toBe(AUTO_ADVANCE_NO_STRIKE_MS);
  });

  it('is off until switched on, is remembered, and then presses End Combat once', () => {
    show({ ready: true, replayDone: true, strike: 'done' });
    act(() => { vi.advanceTimersByTime(10_000); });
    expect(pressed).not.toHaveBeenCalled();
    act(() => host.querySelector('button')!.click()); // a fight already over goes too
    expect(localStorage.getItem(AUTO_ADVANCE_KEY)).toBe('1');
    act(() => { vi.advanceTimersByTime(AUTO_ADVANCE_MS - 10); });
    expect(pressed).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(5_000); });
    expect(pressed).toHaveBeenCalledTimes(1);
  });

  it('holds while the player has something open over the fight', () => {
    setAutoAdvance(true);
    const recap = document.body.appendChild(document.createElement('div')); recap.className = 'fr-ov';
    show({ ready: true, replayDone: true, strike: 'done' });
    act(() => { vi.advanceTimersByTime(20_000); });
    expect(pressed).not.toHaveBeenCalled();
    recap.remove();
    act(() => { vi.advanceTimersByTime(1_000); });
    expect(pressed).toHaveBeenCalledTimes(1);
  });

  it('does not exist on a PC', () => {
    device.phone = false; setAutoAdvance(true);
    show({ ready: true, replayDone: true, strike: 'done' });
    act(() => { vi.advanceTimersByTime(10_000); });
    expect(host.querySelector('.autoadv')).toBeNull();
    expect(pressed).not.toHaveBeenCalled();
  });
});
