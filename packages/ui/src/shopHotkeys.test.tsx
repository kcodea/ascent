// @vitest-environment jsdom
/**
 * R-SHOP-KEYS-01 (owner 2026-12-16: "lets add a hotkey that players can bind whatever key to to refresh the shop at the
 * press of a button. lets have another hotkey for upgrading the tavern"). Pins: R presses Refresh and T presses Upgrade
 * through the real buttons; both are rebindable in Settings; a key does nothing when a click would not land (disabled,
 * covered, cooling down, a viewer's screen), while typing, aiming or rebinding, with Ctrl held, or on a held key's repeats;
 * and a player who already uses R or T for something else keeps it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { mount, type Mounted } from './renderedText.mount';
import { RefreshButton } from './RefreshButton';
import { TavernUpButton } from './TavernUpButton';
import { KeybindsTab } from './partyHome/pages/PhSettingsKeybinds';
import { installShopHotkeys } from './shopHotkeys';
import { useGame } from './store';
import * as kb from './keybinds/keybinds';

const STORE_KEY = 'ascent.keybinds.v1';
let ui: Mounted | null = null;
let off: () => void = () => {};
let cover: Element | null = null; // what lies on top of the Shop, if anything
let small: Element | null = null; // a small panel over the middle of each button
let clock = 0;
const onRefresh = vi.fn();
const onUpgrade = vi.fn();

const press = (key: string, init: KeyboardEventInit = {}, target: EventTarget = window): KeyboardEvent => {
  const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
  act(() => { target.dispatchEvent(e); });
  return e;
};
const board = ({ off: disabled = false, viewing = false } = {}): void => {
  ui = mount(
    <div className={`app${viewing ? ' viewing' : ''}`}>
      <RefreshButton cost={1} disabled={disabled} onRefresh={onRefresh} />
      <TavernUpButton tier={1} maxTier={6} cost={5} disabled={disabled} onUpgrade={onUpgrade} />
    </div>,
  );
  // jsdom has no layout: give each button its own spot, and answer the hit test from it.
  const spots: [Element, number][] = [[ui.container.querySelector('.rfbwrap')!, 100], [ui.container.querySelector('.tvbwrap')!, 300]];
  for (const [el, x] of spots) el.getBoundingClientRect = () => new DOMRect(x, 100, 50, 50);
  document.elementFromPoint = (x) => cover ?? (small && (x === 125 || x === 325) ? small : null) ?? spots.find(([, left]) => x >= left && x <= left + 50)?.[0] ?? null;
};
const calls = (): [number, number] => [onRefresh.mock.calls.length, onUpgrade.mock.calls.length];

beforeEach(() => {
  localStorage.clear(); kb.reloadKeybindsForTest();
  onRefresh.mockClear(); onUpgrade.mockClear();
  cover = null; small = null; clock = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  off = installShopHotkeys();
});
afterEach(() => {
  off(); ui?.unmount(); ui = null;
  kb.setKeyCapture(false);
  localStorage.clear(); kb.reloadKeybindsForTest();
  act(() => { useGame.setState({ heroArmed: false, equipArmed: false }); });
  delete (document as { elementFromPoint?: unknown }).elementFromPoint;
  document.querySelectorAll('input').forEach((el) => el.remove());
  vi.restoreAllMocks();
});

describe('R-SHOP-KEYS-01: the Shop keys', () => {
  it('R refreshes and T upgrades, each once per press', () => {
    board();
    expect(press('r').defaultPrevented).toBe(true);
    expect(calls()).toEqual([1, 0]);
    press('t');
    expect(calls()).toEqual([1, 1]);
    clock = 5000;
    press('r', { repeat: true }); press('t', { repeat: true }); // held down
    expect(calls()).toEqual([1, 1]);
  });

  it('keeps the Refresh cooldown', () => {
    board();
    press('r'); clock = 399; press('r');
    expect(calls()).toEqual([1, 0]);
    clock = 400; press('r');
    expect(calls()).toEqual([2, 0]);
  });

  it('a rebound key works and the old one stops', () => {
    board();
    kb.rebind('shopRefresh', 0, 'd');
    kb.rebind('shopUpgrade', 0, 'Space');
    press('r'); press('t');
    expect(calls()).toEqual([0, 0]);
    press('d'); press(' ');
    expect(calls()).toEqual([1, 1]);
  });

  it('does nothing when a click would not land: disabled, covered, or a viewer\'s screen', () => {
    board({ off: true });
    press('r'); press('t');
    ui!.unmount(); board({ viewing: true });
    press('r'); press('t');
    ui!.unmount(); board();
    cover = document.createElement('div'); // Settings, a Discover, the drag veil...
    press('r'); press('t');
    expect(calls()).toEqual([0, 0]);
    cover = null; press('r');
    expect(calls()).toEqual([1, 0]);
  });

  it('a small panel over the middle of a button does not stop its key', () => {
    board();
    small = document.createElement('div');
    press('r'); press('t');
    expect(calls()).toEqual([1, 1]);
  });

  it('does nothing while typing, aiming or rebinding, or with Ctrl held', () => {
    board();
    const input = document.createElement('input');
    document.body.appendChild(input); input.focus();
    press('r', {}, input); input.blur();
    press('r', { ctrlKey: true }); press('t', { metaKey: true });
    act(() => { useGame.setState({ heroArmed: true }); }); press('r'); press('t');
    act(() => { useGame.setState({ heroArmed: false, equipArmed: true }); }); press('r'); press('t');
    act(() => { useGame.setState({ equipArmed: false }); });
    const run = useGame.getState().run;
    act(() => { useGame.setState({ run: { ...run, pendingTarget: { uid: 'x', cardId: 'x' } as never } }); }); press('r'); press('t');
    act(() => { useGame.setState({ run }); });
    kb.setKeyCapture(true); press('r'); kb.setKeyCapture(false);
    expect(calls()).toEqual([0, 0]);
  });

  it('both are in Settings, under In a game', () => {
    ui = mount(<KeybindsTab />);
    const label = (name: string) => ui!.container.querySelector(`button.phs-key[aria-label^="${name}:"]`)?.textContent;
    expect(label('Refresh the Shop')).toBe('R');
    expect(label('Upgrade the Shop')).toBe('T');
  });

  it('a player who already put another action on R keeps it: Refresh arrives unbound', () => {
    localStorage.setItem(STORE_KEY, JSON.stringify({ spectateNext: ['r'] })); // an action listed AFTER the shop keys
    kb.reloadKeybindsForTest();
    expect(kb.keysOf('spectateNext')).toEqual(['r']);
    expect(kb.keysOf('shopRefresh')).toEqual([]);
    expect(kb.keysOf('shopUpgrade')).toEqual(['t']);
  });
});
