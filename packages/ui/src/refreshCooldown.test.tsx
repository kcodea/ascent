// @vitest-environment jsdom
/**
 * R-REFRESH-COOLDOWN-01 (owner 2026-12-09: "i want to make shop refreshing only possible every 600ms. right now it can
 * be abused to use gold VERY fast"; then, after playing it: "lets reduce to 400ms").
 *
 * The Refresh button rolls at most once every 400 ms. A press inside the cooldown is dropped whole: no roll, and no
 * press effect either (the shine never mounts). It is not queued, and it does not restart the cooldown.
 *
 * R-REFRESH-COOLDOWN-02 (owner 2026-12-09: "currently there is a glow around it, i want this to be removed whenever the
 * shop refresh cooldown is active, signalling that it cant be clicked for the moment. this includes the hover glow").
 * The button carries `.cooling` for exactly the cooldown, and that class turns the glow layer off over every rule that
 * turns it on (hover, the touch mirror, the tuner preview).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mount, type Mounted } from './renderedText.mount';
import { RefreshButton } from './RefreshButton';
import { REFRESH_COOLDOWN_MS, refreshReady } from './refreshCooldown';

let ui: Mounted | null = null;
let clock = 0;
const at = (ms: number): void => { clock = ms; };
const press = (): void => { act(() => { ui!.container.querySelector<HTMLButtonElement>('button.rfbwrap')!.click(); }); };

afterEach(() => { ui?.unmount(); ui = null; vi.restoreAllMocks(); });

const mountButton = (onRefresh: () => void): void => {
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  ui = mount(<div className="app"><RefreshButton cost={1} disabled={false} onRefresh={onRefresh} /></div>);
};

describe('R-REFRESH-COOLDOWN-01: the shop refreshes at most once every 400 ms', () => {
  it('the cooldown is 400 ms', () => {
    expect(REFRESH_COOLDOWN_MS).toBe(400);
    expect(refreshReady(-Infinity, 0)).toBe(true); // the first press of a game always rolls
    expect(refreshReady(1000, 1399)).toBe(false);
    expect(refreshReady(1000, 1400)).toBe(true);
  });

  it('a second press inside the cooldown does not roll; one at 400 ms does', () => {
    const onRefresh = vi.fn();
    at(5000);
    mountButton(onRefresh);
    press();
    expect(onRefresh).toHaveBeenCalledTimes(1);
    at(5001); press();
    at(5399); press();
    expect(onRefresh).toHaveBeenCalledTimes(1);
    at(5400); press();
    expect(onRefresh).toHaveBeenCalledTimes(2);
  });

  it('mashing does not push the cooldown out: it runs from the last press that rolled', () => {
    const onRefresh = vi.fn();
    at(0);
    mountButton(onRefresh);
    press();
    for (let t = 50; t < 400; t += 50) { at(t); press(); }
    expect(onRefresh).toHaveBeenCalledTimes(1);
    at(400); press();
    expect(onRefresh).toHaveBeenCalledTimes(2);
  });

  it('a dropped press plays no press effect', () => {
    vi.useFakeTimers();
    try {
      at(0);
      mountButton(vi.fn());
      press();
      expect(ui!.container.querySelector('.rfb-shine')).not.toBeNull();
      act(() => { vi.advanceTimersByTime(5000); }); // the first shine has unmounted
      expect(ui!.container.querySelector('.rfb-shine')).toBeNull();
      at(300); press(); // the clock the cooldown reads has only moved 300 ms
      expect(ui!.container.querySelector('.rfb-shine')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('R-REFRESH-COOLDOWN-02: no glow on the Refresh button while it is on cooldown', () => {
  const cooling = (): boolean => ui!.container.querySelector('button.rfbwrap')!.classList.contains('cooling');

  it('the button is marked cooling for exactly the cooldown after a press that rolled', () => {
    vi.useFakeTimers();
    try {
      at(0);
      mountButton(vi.fn());
      expect(cooling()).toBe(false);
      press();
      expect(cooling()).toBe(true);
      act(() => { vi.advanceTimersByTime(REFRESH_COOLDOWN_MS - 1); });
      expect(cooling()).toBe(true);
      act(() => { vi.advanceTimersByTime(1); });
      expect(cooling()).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('a dropped press does not extend the mark', () => {
    vi.useFakeTimers();
    try {
      at(0);
      mountButton(vi.fn());
      press();
      act(() => { vi.advanceTimersByTime(250); });
      at(250); press(); // dropped
      act(() => { vi.advanceTimersByTime(150); });
      expect(cooling()).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('the cooling rule turns the glow off over the hover, touch and preview rules', () => {
    const css = readFileSync(join(__dirname, 'styles.css'), 'utf8');
    expect(css).toContain('.rfbwrap.cooling .rfb-glow { animation: none !important; opacity: 0 !important; }');
  });
});
