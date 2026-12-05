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
    // The hero's art as a faded strip (owner 2026-12-04), the full portrait, not a round medallion: the bar and each tile.
    expect(bar.querySelector('img.lvt-barart')?.getAttribute('src')).toBeTruthy();
    expect(bar.querySelector('.lvt-port')).toBeNull();
    expect(rails[0]!.querySelectorAll('.lvt-tile img.lvt-tileart')).toHaveLength(3);
    expect(rails[0]!.querySelector('.lvt-tile .lvt-port')).toBeNull();
    expect(rails[0]!.querySelector('.lvt-leave')).toBeNull(); // Leave once, on the bar
    expect(ui.container.querySelectorAll('.vsself')).toHaveLength(1);
    expect(ui.container.querySelector('.vsspec-leave')).toBeNull();
    // The game is drawn smaller, 1:1 (never re-laid out), anchored at the top-right: the origin moves right by the rail.
    expect(stage.stageTheaterScale()).toBeLessThan(1);
    expect(stage.stageFit().ox ?? 0).toBeGreaterThan(0);
    expect(stage.stageFit().oy ?? 0).toBe(0);
  });
  it('the bar is the game so far: a pip per fought round, the record, the stat tiles; it updates live (R-SPECTATE-GAMESOFAR-01)', () => {
    ui = mount(<LiveTheater />);
    const bar = (): Element => document.body.querySelector('.lvt-bar')!;
    const run = useGame.getState().run;
    const me = run.lobby!.seats[0]!.id;
    const foe = run.lobby!.seats[1]!.id;
    const enc = (round: number, outcome: 'win' | 'lose', d: number) => ({ round, a: me, b: foe, outcome, damageToA: outcome === 'lose' ? d : 0, damageToB: outcome === 'win' ? d : 0, fought: true });
    act(() => { useGame.setState({ run: { ...run, wave: 4, phase: 'recruit', goldSpent: 23, lobby: { ...run.lobby!, encounters: [enc(1, 'win', 3), enc(2, 'win', 4), enc(3, 'lose', 6)] }, tally: { rolls: 5, bought: 7, sold: 2, tierWave: { 2: 2, 3: 3 } } } }); });
    const pips = [...bar().querySelectorAll('.lvt-pip')];
    expect(pips.map((p) => p.className.replace('lvt-pip ', ''))).toEqual(['win', 'win', 'lose', 'now']);
    expect(pips.map((p) => p.querySelector('b')?.textContent)).toEqual(['+3', '+4', '-6', '']);
    expect(bar().querySelector('.lvt-wlt')?.getAttribute('aria-label')).toBe('2 wins, 1 losses, 0 ties');
    const stat = (label: string): string | undefined => [...bar().querySelectorAll('.lvt-stat')].find((e) => e.querySelector('small')?.textContent === label)?.querySelector('b')?.textContent ?? undefined;
    expect(stat('Gold spent')).toBe('23');
    expect(stat('Refreshes')).toBe('5');
    expect(stat('Bought/sold')).toBe('7/2');
    expect(stat('Damage dealt')).toBe('7');
    expect(stat('Damage taken')).toBe('6');
    expect(stat('on round 3')).toBe('T3');
    // Live: the next Refresh moves the tile at once.
    act(() => { const r = useGame.getState().run; useGame.setState({ run: { ...r, tally: { ...r.tally, rolls: 6 } } }); });
    expect(stat('Refreshes')).toBe('6');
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

  // R-SPECTATE-LIVERAIL-01 (no hover peek) and R-SPECTATE-SWITCH-01 (the cut), owner 2026-12-04.
  const tile = (n: string): HTMLElement => [...document.body.querySelectorAll<HTMLElement>('.lvt-tile')].find((t) => t.querySelector('.lvt-tilename b')?.textContent === n)!;
  const wait = async (ms: number): Promise<void> => { await act(async () => { await new Promise((r) => setTimeout(r, ms)); }); };
  it('switching: no hover peek; the cut covers the game area only, WATCHING moves at once, it holds while loading and sweeps off once the new game lands', async () => {
    let land: (() => void) | null = null;
    sw.setLiveSwitchWatchForTests(async (r) => { land = () => useLiveWatch.setState({ game: r }); return true; });
    ui = mount(<LiveTheater />);
    act(() => { tile('C').dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); tile('C').focus(); });
    expect(document.body.querySelector('.lvt-peek')).toBeNull();
    await act(async () => { tile('C').click(); await Promise.resolve(); });
    const cut = document.body.querySelector<HTMLElement>('.lvt-cut')!;
    expect(cut).not.toBeNull();
    expect(parseFloat(cut.style.left)).toBeGreaterThan(0); // from the rail's right edge: the rail stays in view
    expect(document.body.querySelector('.lvt-rail')!.contains(cut)).toBe(false);
    expect(cut.querySelector('.lvt-cutname b')?.textContent).toBe('C');
    expect(cut.querySelector('.lvt-cutsub .lvt-step')?.textContent).toBe('R5 · Shop');
    expect(cut.querySelector('img.lvt-cutart')?.getAttribute('src')).toBeTruthy(); // the large faded art, no round portrait
    expect(cut.querySelector('.lvt-port')).toBeNull();
    expect(tile('C').classList.contains('on')).toBe(true); // WATCHING is on the new game at once
    expect(tile('B').classList.contains('on')).toBe(false);
    await wait(700); // still loading: the cut holds
    expect(cut.classList.contains('out')).toBe(false);
    act(() => land!());
    await wait(10);
    expect(document.body.querySelector('.lvt-cut')!.classList.contains('out')).toBe(true);
    act(() => { document.body.querySelector('.lvt-cutpanel')!.dispatchEvent(new Event('animationend', { bubbles: true })); });
    expect(document.body.querySelector('.lvt-cut')).toBeNull();
    expect(document.body.querySelector('.lvt-bar .lvt-barname b')?.textContent).toBe('C');
  });
  it('a fast load still holds the cut its least time before it sweeps off', async () => {
    sw.setLiveSwitchWatchForTests(async (r) => { useLiveWatch.setState({ game: r }); return true; });
    ui = mount(<LiveTheater />);
    await act(async () => { tile('A').click(); await Promise.resolve(); });
    expect(sw.useLiveSwitch.getState().to).toBeNull(); // joined at once
    await wait(150);
    expect(document.body.querySelector('.lvt-cut')?.classList.contains('out')).toBe(false);
    await wait(600);
    expect(document.body.querySelector('.lvt-cut')?.classList.contains('out')).toBe(true);
  });
});
