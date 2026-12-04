// @vitest-environment jsdom
/**
 * THE THEATER'S HUD PLACEMENT (R-SPECTATE-THEATER-01, R-SPECTATE-THEATER-03, R-SPECTATE-LIVERAIL-01): watching a live game,
 * the bar (who I watch, the game's values, Leave) and the rail (the tabs and a tile per game) are drawn ONCE, outside the
 * stage, and Leave lives on the bar; my own
 * plate and the stands stay at the game's top left without a second Leave. Hidden (Tab), the game is full size and the
 * top-left Leave is back. The keys: Tab hides, Q / E step through the tab, 1 to 9 jump.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createLobbyRun } from '@game/sim';
import { mount, type Mounted } from '../renderedText.mount';
import type { LiveGameRow } from './liveRemote';

vi.hoisted(() => { HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext']; });

const { useGame } = await import('../store');
const sp = await import('../versus/spectate');
const { LiveWatchBar } = await import('./LiveWatchBar');
const { LiveTheater } = await import('./LiveTheater');
const { useLiveWatch } = await import('./liveWatch');
const room = await import('./liveRoomStore');
const prefs = await import('./spectatorPrefs');
const sw = await import('./liveSwitch');
const stage = await import('../stage');

const row = (id: string, o: Partial<LiveGameRow> = {}): LiveGameRow => ({
  game_id: id, display_name: id.toUpperCase(), hero_id: 'warden', cosmetics: null, division_index: 3, rank_points: 10, rating: 1500, round: 5,
  phase: 'shop', placement: null, spectators: 1, started_at: '', mode: null, live_host: 'cf:x', ...o,
});

let ui: Mounted | null = null;
const switched: string[] = [];
beforeEach(() => {
  const rows = [row('a', { round: 9 }), row('b', { round: 7 }), row('c', { round: 5 })];
  room.setLiveRoomSource({ list: async () => rows, count: async () => 3 });
  room.applyListing(rows, 3, 0);
  prefs.setSpectatorPrefs({ railOpen: true });
  sw.setLiveSwitchWatchForTests(async (r) => { switched.push(r.game_id); return false; });
  act(() => { useLiveWatch.setState({ game: row('b', { round: 7 }) }); sp.useSpectate.setState({ active: true }); useGame.setState({ run: createLobbyRun(1, 'warden') }); });
});
afterEach(() => {
  ui?.unmount(); ui = null;
  act(() => { sp.useSpectate.setState({ active: false }); useLiveWatch.setState({ game: null }); });
  document.body.querySelectorAll('.lvt').forEach((n) => n.remove());
  room.resetLiveRoomForTests();
  room.setLiveRoomSource(null);
  sw.setLiveSwitchWatchForTests(null);
  sw.resetLiveSwitchForTests();
  stage.clearStageTheater();
  switched.length = 0;
});

const key = (k: string): void => { act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })); }); };

describe('the theater HUD', () => {
  it('one bar and one rail outside the stage, Leave on the bar; the top-left plate stays, without its own Leave', () => {
    ui = mount(<><LiveWatchBar /><LiveTheater /></>);
    const rails = document.body.querySelectorAll('.lvt-rail');
    expect(rails).toHaveLength(1);
    expect(ui.container.contains(rails[0]!)).toBe(false); // a portal on <body>, outside the scaled stage
    expect([...rails[0]!.querySelectorAll('.lvt-tile .lvt-tilename b')].map((b) => b.textContent)).toEqual(['A', 'B', 'C']);
    // THE BAR across the bottom (R-SPECTATE-THEATER-03): who I watch, the game's values, watchers and Leave.
    const bar = document.body.querySelector('.lvt-bar')!;
    expect(ui.container.contains(bar)).toBe(false);
    expect(bar.querySelector('.lvt-barname b')?.textContent).toBe('B');
    expect(bar.querySelector('.lvt-step')?.textContent).toBe('R7 · Shop');
    expect(bar.querySelector('.lvt-leave')).not.toBeNull();
    expect(rails[0]!.querySelector('.lvt-leave')).toBeNull(); // Leave once, on the bar
    expect(ui.container.querySelectorAll('.vsself')).toHaveLength(1);
    expect(ui.container.querySelector('.vsspec-leave')).toBeNull();
    // The game is drawn smaller, 1:1 (never re-laid out), anchored at the top-left (no origin offset).
    expect(stage.stageTheaterScale()).toBeLessThan(1);
    expect(stage.stageFit().oy ?? 0).toBe(0);
  });
  it('Tab hides the rail: full size again and the top-left Leave is back', () => {
    ui = mount(<><LiveWatchBar /><LiveTheater /></>);
    key('Tab');
    expect(prefs.useSpectatorPrefs.getState().railOpen).toBe(false);
    expect(stage.stageTheaterScale()).toBe(1);
    expect(document.body.querySelector('.lvt')?.classList.contains('shut')).toBe(true);
    expect(ui.container.querySelector('.vsspec-leave')).not.toBeNull();
    key('Tab');
    expect(prefs.useSpectatorPrefs.getState().railOpen).toBe(true);
  });
  it('Q / E step through the tab from the watched game; 1 to 9 jump; the watched game is never re-joined', async () => {
    ui = mount(<LiveTheater />);
    const press = async (k: string): Promise<void> => { key(k); await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
    await press('e');
    await press('q');
    await press('1');
    await press('2'); // B: the one on screen
    await press('9'); // nothing there
    expect(switched).toEqual(['c', 'a', 'a']);
  });
});
