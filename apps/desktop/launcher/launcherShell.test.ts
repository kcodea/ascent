import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { URL as NodeURL } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const req = createRequire(import.meta.url);
const T = req('./launchTiming.cjs') as Record<string, number | string> & {
  FADE_MS: number; FADE_STEP_MS: number; BLACK_HOLD_MS: number; REDUCED_FADE_MS: number; LAUNCHER_LINGER_MS: number; LIGHT_ON_GRACE_MS: number;
  CHECK_HOLD_MS: number; STALL_MS: number; LOAD_STALL_MS: number; TOP_HOLD_MS: number;
};
interface Shell { open(): void; focus(): void; onUpdateStatus(): void; entered(): boolean; isHeld(wc: unknown): boolean }
const { createLauncherShell } = req('./launcherShell.cjs') as { createLauncherShell: (deps: Record<string, unknown>) => Shell };
const { MAJOR_UPDATE } = req('./majorUpdate.cjs') as { MAJOR_UPDATE: { name: string; url: string } | null };
const { SHOW_FALLBACK_MS } = req('./launcherWindow.cjs') as { SHOW_FALLBACK_MS: number };
const { gameWindowOptions } = req('../gameWindowOptions.cjs') as {
  gameWindowOptions: (o: { dirname: string; fullscreen: boolean; behindLauncher?: boolean }) => Record<string, any>;
};

interface View {
  load: { label: string; percent: number; tryAgain: boolean };
  update: null | { label: string; percent: number | null };
  install: 'hidden' | 'dim' | 'lit';
  enter: 'dim' | 'lit';
}
interface State { version: string; view: View; news: unknown[]; notes: unknown[]; friends: unknown; major: unknown; timing: Record<string, unknown>; replay: boolean }

// -- fakes ---------------------------------------------------------------------------------------------------
class FakeWebContents extends EventEmitter {
  sent: [string, unknown][] = [];
  zoom: number | null = null;
  openHandler: ((d: { url: string }) => unknown) | null = null;
  constructor(private name: string, private log: string[]) { super(); }
  send(channel: string, payload?: unknown) { this.sent.push([channel, payload]); this.log.push(`${this.name}.send ${channel}`); }
  setZoomFactor(z: number) { this.zoom = z; }
  reload() { this.log.push(`${this.name}.reload`); }
  setWindowOpenHandler(h: (d: { url: string }) => unknown) { this.openHandler = h; }
  channels() { return this.sent.map(([c]) => c); }
}

class FakeWindow extends EventEmitter {
  webContents: FakeWebContents;
  visible = false;
  opacity = 1;
  opacityHistory: number[] = [];
  ignoreMouse = false;
  skipTaskbar = false;
  focusable = true;
  fullscreen = false;
  minimized = false;
  destroyed = false;
  focusCount = 0;
  loadedFile: string | null = null;
  constructor(public opts: Record<string, any>, public name: string, private log: string[]) {
    super();
    this.webContents = new FakeWebContents(name, log);
  }
  private rec(what: string) { this.log.push(`${this.name}.${what}`); }
  show() { this.visible = true; this.rec('show'); }
  showInactive() { this.visible = true; this.rec('showInactive'); }
  focus() { this.focusCount++; this.rec('focus'); }
  moveTop() { this.rec('moveTop'); }
  minimize() { this.minimized = true; this.rec('minimize'); }
  restore() { this.minimized = false; this.rec('restore'); }
  isMinimized() { return this.minimized; }
  isVisible() { return this.visible; }
  hide() { this.visible = false; this.rec('hide'); }
  isDestroyed() { return this.destroyed; }
  isFullScreen() { return this.fullscreen; }
  setFullScreen(v: boolean) { this.fullscreen = v; this.rec(`setFullScreen ${v}`); }
  /** Make the reveal throw (a window going away under the swap). */
  throwOnReveal = false;
  loads = 0;
  setOpacity(o: number) {
    if (o === 1 && this.throwOnReveal) throw new Error('Object has been destroyed');
    this.opacity = o; this.opacityHistory.push(o); this.rec(`setOpacity ${o}`);
  }
  setIgnoreMouseEvents(v: boolean) { this.ignoreMouse = v; this.rec(`setIgnoreMouseEvents ${v}`); }
  setSkipTaskbar(v: boolean) { this.skipTaskbar = v; this.rec(`setSkipTaskbar ${v}`); }
  setFocusable(v: boolean) { this.focusable = v; this.rec(`setFocusable ${v}`); }
  alwaysOnTop = false;
  setAlwaysOnTop(v: boolean, level?: string) { this.alwaysOnTop = v; this.rec(`setAlwaysOnTop ${v}${level ? ` ${level}` : ''}`); }
  loadFile(p: string) { this.loadedFile = p; this.loads++; this.rec('loadFile'); return Promise.resolve(); }
  close() { this.end('close'); }
  destroy() { this.end('destroy'); }
  private end(what: string) {
    if (this.destroyed) return;
    this.destroyed = true;
    this.visible = false;
    this.rec(what);
    this.emit('closed');
  }
}

const LAUNCHER_DIR = path.join('/fake', 'launcher');

function harness(opts: { workArea?: { width: number; height: number }; autoInstall?: boolean; installReturns?: boolean; autoEnter?: boolean; reducedMotion?: boolean } = {}) {
  const log: string[] = [];
  const launchers: FakeWindow[] = [];
  const games: FakeWindow[] = [];
  const gameCalls: unknown[] = [];
  const listeners = new Map<string, (...a: unknown[]) => void>();
  const handlers = new Map<string, (...a: unknown[]) => unknown>();
  const ipcMain = {
    on: (ch: string, fn: (...a: unknown[]) => void) => { listeners.set(ch, fn); },
    handle: (ch: string, fn: (...a: unknown[]) => unknown) => { handlers.set(ch, fn); },
  };
  const BrowserWindow = function (this: unknown, o: Record<string, any>) {
    const w = new FakeWindow(o, 'launcher', log);
    launchers.push(w);
    return w;
  } as unknown as { new (o: Record<string, any>): FakeWindow; getAllWindows(): FakeWindow[] };
  BrowserWindow.getAllWindows = () => [...launchers, ...games].filter((w) => !w.destroyed);
  const status = { state: 'off', version: null as string | null, percent: 0, justInstalled: null as string | null };
  let onFailed: (() => void) | null = null;
  const installCalls: number[] = [];
  const updater = {
    getUpdateStatus: () => ({ ...status }),
    installNow: (cb: () => void) => { installCalls.push(Date.now()); log.push('updater.installNow'); onFailed = cb; return opts.installReturns ?? true; },
  };
  const app = { quit: vi.fn(() => log.push('app.quit')) };
  const onEntered = vi.fn();
  const onGameLoaded = vi.fn();
  const onPlayerQuit = vi.fn();
  const openExternal = vi.fn();
  const shell = createLauncherShell({
    BrowserWindow, ipcMain, app,
    screen: { getPrimaryDisplay: () => ({ workArea: { x: 0, y: 0, ...(opts.workArea ?? { width: 1920, height: 1040 }) } }) },
    createGameWindow: (o: unknown) => {
      gameCalls.push(o);
      const w = new FakeWindow({}, `game${games.length + 1}`, log);
      games.push(w);
      return w;
    },
    updater, fs: { existsSync: () => false }, distDir: path.join('/fake', 'dist'), launcherDir: LAUNCHER_DIR, version: '0.2.28',
    autoInstall: opts.autoInstall ?? false, autoEnter: opts.autoEnter ?? false, replay: false,
    now: () => Date.now(), setTimeout, clearTimeout, setInterval, clearInterval, onEntered, onGameLoaded, onPlayerQuit, openExternal,
    reducedMotion: () => opts.reducedMotion === true,
  });

  const h = {
    shell, log, launchers, games, gameCalls, status, installCalls, app, onEntered, onGameLoaded, onPlayerQuit, openExternal, handlers,
    get launcher() { return launchers[0]; },
    get game() { return games[games.length - 1]; },
    /** A message from a page; `from` is the sender's webContents. */
    send(channel: string, from: unknown, ...args: unknown[]) {
      log.push(`ipc ${channel}`);
      listeners.get(channel)?.({ sender: from }, ...args);
    },
    fromGame(channel: string, ...args: unknown[]) { h.send(channel, h.game.webContents, ...args); },
    click(channel: string) { h.send(`launcher:${channel}`, h.launcher.webContents); },
    getState(from: unknown) { return handlers.get('launcher:get-state')?.({ sender: from }); },
    /** The last LauncherState pushed to the launcher page. */
    state(): State {
      const pushes = h.launcher.webContents.sent.filter(([c]) => c === 'launcher:state');
      return pushes[pushes.length - 1][1] as State;
    },
    pushes() { return h.launcher.webContents.sent.filter(([c]) => c === 'launcher:state').length; },
    setUpdate(next: Partial<typeof status>) { Object.assign(status, next); shell.onUpdateStatus(); },
    callOnFailed() { onFailed?.(); },
    /** Updater current + game loaded: Enter Ascent lit. */
    ready() { h.setUpdate({ state: 'current' }); h.fromGame('ascent:loaded', { resumable: false }); },
  };
  return h;
}

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(1_000_000); });

/** Run the whole-screen fade to its end (the shell steps the game window's opacity on an interval) and through the
 *  rest on black, so the game has been told to fade in. */
describe('the screen fade steps on every timer beat (R-LAUNCHER-06)', () => {
  it('asks for a step far shorter than one screen frame, so no step arrives a whole frame late', () => {
    expect(T.FADE_STEP_MS).toBeLessThanOrEqual(4);
    expect(T.FADE_STEP_MS).toBeGreaterThan(0);
  });
});

const fadeOut = () => { vi.advanceTimersByTime(T.FADE_MS + T.FADE_STEP_MS + T.BLACK_HOLD_MS); };
/** How far fadeOut() can run past the hand-off itself. */
const SLACK = () => 2 * T.FADE_STEP_MS + T.BLACK_HOLD_MS;
/** After the hand-off the launcher window is hidden, and closed once its Enter sound has had time to ring out. */
const lingerOut = () => { vi.advanceTimersByTime(T.LAUNCHER_LINGER_MS); };
afterEach(() => { vi.useRealTimers(); });

function order(log: string[], entries: string[]) {
  const at = entries.map((e) => log.indexOf(e));
  for (const [i, e] of entries.entries()) expect(at[i], `missing in log: ${e}`).toBeGreaterThanOrEqual(0);
  for (let i = 1; i < at.length; i++) expect(at[i], `${entries[i]} after ${entries[i - 1]}`).toBeGreaterThan(at[i - 1]);
}

describe('createLauncherShell', () => {
  it('opens a frameless 1280x720 launcher and a game window that is held invisible', () => {
    const h = harness();
    h.shell.open();
    expect(h.launchers).toHaveLength(1);
    expect(h.launcher.opts).toMatchObject({
      width: 1280, height: 720, frame: false, resizable: false, maximizable: false, fullscreenable: false, show: false,
      backgroundColor: '#03060e', useContentSize: true,
      webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false },
    });
    expect(h.launcher.opts.webPreferences.preload).toBe(path.join(LAUNCHER_DIR, 'launcherPreload.cjs'));
    expect(h.launcher.loadedFile).toBe(path.join(LAUNCHER_DIR, 'launcher.html'));
    expect(h.launcher.visible).toBe(false);
    h.launcher.emit('ready-to-show');
    expect(h.launcher.visible).toBe(true);

    expect(h.gameCalls).toEqual([{ behindLauncher: true }]);
    const g = h.game;
    expect(g).toMatchObject({ opacity: 0, ignoreMouse: true, skipTaskbar: true, focusable: false, visible: true, focusCount: 0 });
    // Held BEFORE it is shown, and only ever shown without activation.
    order(h.log, ['game1.setOpacity 0', 'game1.setFocusable false', 'game1.showInactive']);
    expect(h.log).not.toContain('game1.show');
    // Loading, ready, a whole minute: never opaque before the swap.
    h.fromGame('ascent:load-progress', 5, 10);
    h.fromGame('ascent:loaded', { resumable: false });
    vi.advanceTimersByTime(60_000);
    expect(g.opacityHistory).toEqual([0]);
    expect(g.focusCount).toBe(0);
  });

  it('zooms to fit a small work area and never exceeds 1', () => {
    const small = harness({ workArea: { width: 1024, height: 640 } });
    small.shell.open();
    expect(small.launcher.opts).toMatchObject({ width: 1024, height: 576, useContentSize: true });
    // The default zoom is set at construction: a setZoomFactor before the first paint suppresses ready-to-show
    // (measured on Electron 44). It is set again once shown, over any zoom Chromium remembered for the origin.
    expect(small.launcher.opts.webPreferences.zoomFactor).toBeCloseTo(0.8, 10);
    small.launcher.webContents.emit('did-finish-load');
    expect(small.launcher.webContents.zoom).toBeNull();
    small.launcher.emit('ready-to-show');
    expect(small.launcher.webContents.zoom).toBeCloseTo(0.8, 10);

    const big = harness({ workArea: { width: 2560, height: 1400 } });
    big.shell.open();
    expect(big.launcher.opts).toMatchObject({ width: 1280, height: 720, webPreferences: { zoomFactor: 1 } });
    big.launcher.emit('ready-to-show');
    expect(big.launcher.webContents.zoom).toBe(1);
  });

  it('the show fallback is armed when the launcher is created: it appears even if its page never loads', () => {
    const h = harness();
    h.shell.open();
    // No did-finish-load, no ready-to-show.
    vi.advanceTimersByTime(SHOW_FALLBACK_MS - 1);
    expect(h.launcher.visible).toBe(false);
    vi.advanceTimersByTime(1);
    expect(h.launcher.visible).toBe(true);
    expect(h.launcher.webContents.zoom).toBe(1);
    h.launcher.emit('ready-to-show'); // late: shown once
    expect(h.log.filter((l) => l === 'launcher.show')).toHaveLength(1);
  });

  it('pushes a new state when progress arrives, and ignores garbage', () => {
    const h = harness();
    h.shell.open();
    expect(h.state().view.load).toEqual({ label: 'Loading', percent: 0, tryAgain: false });
    expect(h.state()).toMatchObject({ version: '0.2.28', replay: false, timing: { fadeMs: 1200, reducedFadeMs: 300, light: '#000000' } });
    h.fromGame('ascent:load-progress', 10, 40);
    expect(h.state().view.load.percent).toBe(25);
    const before = h.pushes();
    for (const [d, t] of [[NaN, 40], [-1, 5], ['x', 3], [5, 1e9], [Infinity, 4], [3, undefined]]) h.fromGame('ascent:load-progress', d, t);
    expect(h.pushes()).toBe(before);
    expect(h.state().view.load.percent).toBe(25);
    // The same progress again changes nothing, so nothing is pushed.
    h.fromGame('ascent:load-progress', 10, 40);
    expect(h.pushes()).toBe(before);
    // Garbage news is dropped, not shown raw.
    h.fromGame('ascent:news', [{ kind: 'gameplay', date: 'nope', tag: 'x', text: '<b>hi</b>', category: 'Balance', picture: '../../secret.png' }]);
    expect(h.state().news).toEqual([]);
    h.fromGame('ascent:news', [{ kind: 'gameplay', date: '2026-12-07', tag: 'Patch', text: 'Hello', category: 'Systems', picture: 'https://x/y.png' }]);
    expect(h.state().news).toEqual([{ kind: 'gameplay', date: '2026-12-07', tag: 'Patch', text: 'Hello', category: 'Systems', pictureUrl: null }]);
    // The full notes a tile opens: from the game window only, cleaned.
    expect(h.state().notes).toEqual([]);
    const days = [{ date: '2026-12-07', changes: [{ category: 'Balance', text: 'Hello', details: ['One.'] }] }];
    h.send('ascent:notes', new FakeWebContents('stranger', h.log), days);
    expect(h.state().notes).toEqual([]);
    h.fromGame('ascent:notes', [...days, { date: 'nope', changes: [] }]);
    expect(h.state().notes).toEqual(days);
  });

  it('relays the friends numbers from the game window only, cleaned; garbage clears the tile', () => {
    const h = harness();
    h.shell.open();
    expect(h.state().friends).toBeNull();
    h.send('ascent:friends', h.launcher.webContents, { state: 'ok', friends: 4, online: 2, playing: 1 });
    h.send('ascent:friends', new FakeWebContents('stranger', h.log), { state: 'ok', friends: 4, online: 2, playing: 1 });
    expect(h.state().friends).toBeNull();
    h.fromGame('ascent:friends', { state: 'ok', friends: 4, online: 9, playing: 1 });
    expect(h.state().friends).toEqual({ state: 'ok', friends: 4, online: 4, playing: 1, top: [] });
    h.fromGame('ascent:friends', { state: 'signedOut' });
    expect(h.state().friends).toEqual({ state: 'signedOut' });
    h.fromGame('ascent:friends', 'nope');
    expect(h.state().friends).toBeNull();
  });

  it('only the game window may report progress, loaded and news; only the launcher may click', () => {
    const h = harness();
    h.shell.open();
    h.setUpdate({ state: 'current' });
    const stranger = new FakeWebContents('stranger', h.log);
    h.send('ascent:load-progress', h.launcher.webContents, 20, 40);
    h.send('ascent:load-progress', stranger, 20, 40);
    expect(h.state().view.load.percent).toBe(0);
    h.send('ascent:loaded', h.launcher.webContents, { resumable: false });
    h.send('ascent:loaded', stranger, { resumable: false });
    h.send('ascent:news', stranger, [{ date: '2026-12-07', tag: 'Patch', text: 'Hello', category: 'Systems', picture: null }]);
    expect(h.state().view.load.label).toBe('Loading');
    expect(h.state().news).toEqual([]);
    expect(h.getState(h.game.webContents)).toBeNull();
    expect(h.getState(stranger)).toBeNull();
    expect(h.getState(h.launcher.webContents)).toEqual(h.state());

    h.fromGame('ascent:loaded', { resumable: false });
    expect(h.state().view.enter).toBe('lit');
    // The game cannot click the launcher's buttons.
    h.fromGame('launcher:enter');
    h.send('launcher:enter', stranger);
    vi.advanceTimersByTime(5_000);
    expect(h.game.webContents.channels()).not.toContain('ascent:enter');
    h.fromGame('launcher:close');
    h.fromGame('launcher:minimise');
    expect(h.app.quit).not.toHaveBeenCalled();
    expect(h.launcher.minimized).toBe(false);
    // The launcher cannot speak for the game.
    h.click('enter');
    h.send('ascent:light-on', h.launcher.webContents);
    vi.advanceTimersByTime(T.LIGHT_ON_GRACE_MS - 1);
    expect(h.game.opacity).toBe(0);
    expect(h.game.alwaysOnTop).toBe(false); // the fade has not started on the launcher's say-so
  });

  it('the parchment opens the major update page, at the shell\'s own address and only for the launcher (R-LAUNCHER-12)', () => {
    const h = harness();
    h.shell.open();
    h.setUpdate({ state: 'current' });
    expect(h.state().major).toEqual({ name: MAJOR_UPDATE!.name });
    h.fromGame('launcher:open-major');
    expect(h.openExternal).not.toHaveBeenCalled();
    h.send('launcher:open-major', h.launcher.webContents, 'https://example.com/');
    expect(h.openExternal.mock.calls).toEqual([[MAJOR_UPDATE!.url]]);
  });

  it('the major update is a page of the site that players can open, under the same name (R-LAUNCHER-12)', () => {
    const slug = /^https:\/\/projectascent\.app\/patch-notes\/([a-z0-9-]+)$/.exec(MAJOR_UPDATE!.url)![1];
    const page = JSON.parse(readFileSync(new NodeURL(`../../site/updates/${slug}/update.json`, import.meta.url), 'utf8')) as { live: boolean; name: string };
    expect(page.live).toBe(true);
    expect(page.name).toBe(MAJOR_UPDATE!.name);
  });

  it('re-evaluates on a 1 s tick so the 8 s check hold and the 45 s stall release without any message', () => {
    const h = harness();
    h.shell.open();
    h.setUpdate({ state: 'checking' });
    h.fromGame('ascent:loaded', { resumable: false });
    vi.advanceTimersByTime(T.CHECK_HOLD_MS - 1000);
    expect(h.state().view.enter).toBe('dim');
    vi.advanceTimersByTime(1000);
    expect(h.state().view.enter).toBe('lit');

    const s = harness();
    s.shell.open();
    s.setUpdate({ state: 'downloading', version: '1.5', percent: 10 });
    s.fromGame('ascent:loaded', { resumable: false });
    vi.advanceTimersByTime(T.STALL_MS - 1000);
    expect(s.state().view.enter).toBe('dim');
    vi.advanceTimersByTime(1000);
    expect(s.state().view.enter).toBe('lit');
  });

  it('a moving download percent resets the stall clock', () => {
    const h = harness();
    h.shell.open();
    h.setUpdate({ state: 'downloading', version: '1.5', percent: 10 });
    h.fromGame('ascent:loaded', { resumable: false });
    vi.advanceTimersByTime(T.STALL_MS - 5000);
    h.setUpdate({ percent: 20 });
    vi.advanceTimersByTime(10_000);
    expect(h.state().view.enter).toBe('dim');
    h.setUpdate({ percent: 20 }); // unchanged: the clock does not move
    vi.advanceTimersByTime(T.STALL_MS - 10_000);
    expect(h.state().view.enter).toBe('lit');
  });

  it('Enter is ignored while dim', () => {
    const h = harness();
    h.shell.open();
    h.setUpdate({ state: 'checking' });
    h.fromGame('ascent:load-progress', 3, 10);
    expect(h.state().view.enter).toBe('dim');
    h.click('enter');
    h.fromGame('ascent:light-on');
    fadeOut();
    vi.advanceTimersByTime(5_000);
    expect(h.game.webContents.channels()).not.toContain('ascent:enter');
    expect(h.game.opacity).toBe(0);
    expect(h.launcher.destroyed).toBe(false);
  });

  it('Enter latches: once lit it stays lit when a late download finishes', () => {
    const h = harness();
    h.shell.open();
    h.ready();
    expect(h.state().view.enter).toBe('lit');
    h.setUpdate({ state: 'downloading', version: '1.5', percent: 0 });
    expect(h.state().view.enter).toBe('lit');
    h.setUpdate({ state: 'ready', version: '1.5', percent: 100 });
    expect(h.state().view).toMatchObject({ install: 'lit', enter: 'lit' });
  });

  it('the launch: enter -> game told to cover -> covered -> whole-screen fade -> game is the app -> launcher hidden -> recede', () => {
    const h = harness();
    h.shell.open();
    h.launcher.emit('ready-to-show');
    h.ready();
    h.click('enter');
    expect(h.game.webContents.sent.find(([c]) => c === 'ascent:enter')?.[1]).toEqual({ light: '#000000', recedeMs: 1200, reducedFadeMs: 300 });
    expect(h.shell.entered()).toBe(false);
    expect(h.game.alwaysOnTop).toBe(false); // waits for the game to say it is covered
    h.fromGame('ascent:light-on');
    // raised over everything while still see-through and click-through
    expect(h.game).toMatchObject({ alwaysOnTop: true, fullscreen: true, opacity: 0, ignoreMouse: true, focusable: false });
    fadeOut();
    order(h.log, [
      'ipc launcher:enter', 'game1.send ascent:enter', 'ipc ascent:light-on', 'game1.setAlwaysOnTop true screen-saver',
      'game1.setFullScreen true', 'game1.setOpacity 1', 'game1.show', 'game1.focus', 'launcher.hide', 'game1.send ascent:recede',
    ]);
    expect(h.game).toMatchObject({ opacity: 1, ignoreMouse: false, skipTaskbar: false, focusable: true, fullscreen: true, visible: true });
    expect(h.app.quit).not.toHaveBeenCalled();
    expect(h.shell.entered()).toBe(true);
    expect(h.onEntered).not.toHaveBeenCalled();
    h.fromGame('ascent:entered');
    h.fromGame('ascent:entered');
    expect(h.onEntered).toHaveBeenCalledTimes(1);
  });

  it('the whole screen fades: the game window opacity climbs from 0 to 1 over FADE_MS, eased, never falling', () => {
    const h = harness();
    h.shell.open();
    h.ready();
    h.click('enter');
    h.fromGame('ascent:light-on');
    const before = h.game.opacityHistory.length;
    vi.advanceTimersByTime(T.FADE_MS / 2);
    expect(h.game.opacity).toBeGreaterThan(0.4);
    expect(h.game.opacity).toBeLessThan(0.6);
    expect(h.shell.entered()).toBe(false);
    expect(h.launcher.visible || !h.launcher.destroyed).toBe(true);
    vi.advanceTimersByTime(T.FADE_MS / 2 - T.FADE_STEP_MS);
    expect(h.game.opacity).toBeLessThan(1);
    expect(h.shell.entered()).toBe(false);
    vi.advanceTimersByTime(T.FADE_STEP_MS * 2);
    expect(h.game.opacity).toBe(1);
    expect(h.shell.entered()).toBe(true);
    const steps = h.game.opacityHistory.slice(before);
    expect(steps.length).toBeGreaterThan(30);
    for (let i = 1; i < steps.length; i++) expect(steps[i]).toBeGreaterThanOrEqual(steps[i - 1]!);
    // nothing steps it after the hand-off
    const done = h.game.opacityHistory.length;
    vi.advanceTimersByTime(5_000);
    expect(h.game.opacityHistory.length).toBe(done);
  });

  it('reduced motion: the screen fade takes REDUCED_FADE_MS', () => {
    const h = harness({ reducedMotion: true });
    h.shell.open();
    h.ready();
    h.click('enter');
    h.fromGame('ascent:light-on');
    vi.advanceTimersByTime(T.REDUCED_FADE_MS + T.FADE_STEP_MS);
    expect(h.game.opacity).toBe(1);
    expect(h.shell.entered()).toBe(true);
  });

  it('the launcher window is hidden at the hand-off and closed only after its Enter sound has rung out', () => {
    const h = harness();
    h.shell.open();
    h.launcher.emit('ready-to-show');
    h.ready();
    h.click('enter');
    h.fromGame('ascent:light-on');
    fadeOut();
    expect(h.launcher.visible).toBe(false);
    expect(h.launcher.destroyed).toBe(false);
    // (the fade helper runs a step or two past the hand-off, so leave that much slack)
    vi.advanceTimersByTime(T.LAUNCHER_LINGER_MS - SLACK());
    expect(h.launcher.destroyed).toBe(false);
    vi.advanceTimersByTime(SLACK());
    expect(h.launcher.destroyed).toBe(true);
    expect(h.app.quit).not.toHaveBeenCalled(); // closing it after the hand-off is not quitting
    // the hidden launcher can no longer speak
    expect(h.shell.entered()).toBe(true);
  });

  it('the screen rests on black for BLACK_HOLD_MS before the game is told to fade in', () => {
    const h = harness();
    h.shell.open();
    h.ready();
    h.click('enter');
    h.fromGame('ascent:light-on');
    vi.advanceTimersByTime(T.FADE_MS + T.FADE_STEP_MS);
    expect(h.game.opacity).toBe(1);
    expect(h.shell.entered()).toBe(true);
    expect(h.game.webContents.channels()).not.toContain('ascent:recede');
    vi.advanceTimersByTime(T.BLACK_HOLD_MS - 2 * T.FADE_STEP_MS);
    expect(h.game.webContents.channels()).not.toContain('ascent:recede');
    vi.advanceTimersByTime(2 * T.FADE_STEP_MS);
    expect(h.game.webContents.channels().filter((c) => c === 'ascent:recede')).toHaveLength(1);
  });

  it('the fade starts anyway when the game never reports light-on (300)', () => {
    const b = harness();
    b.shell.open();
    b.ready();
    b.click('enter');
    vi.advanceTimersByTime(T.LIGHT_ON_GRACE_MS - 1);
    expect(b.game.alwaysOnTop).toBe(false);
    vi.advanceTimersByTime(1);
    expect(b.game.alwaysOnTop).toBe(true);
    fadeOut();
    expect(b.game.opacity).toBe(1);
    expect(b.game.webContents.channels()).toContain('ascent:recede');
    expect(b.shell.entered()).toBe(true);
  });

  it('a second Enter click during the launch does nothing', () => {
    const h = harness();
    h.shell.open();
    h.ready();
    h.click('enter');
    h.click('enter');
    h.fromGame('ascent:light-on');
    h.click('enter');
    h.fromGame('ascent:light-on');
    vi.advanceTimersByTime(5_000);
    expect(h.game.webContents.channels().filter((c) => c === 'ascent:enter')).toHaveLength(1);
    expect(h.game.opacityHistory.filter((o) => o === 1)).toHaveLength(1);
    expect(h.game.webContents.channels().filter((c) => c === 'ascent:recede')).toHaveLength(1);
  });

  it('the game window dying mid-fade aborts the launch and puts the window back as held', () => {
    const h = harness();
    h.shell.open();
    h.ready();
    h.click('enter');
    h.fromGame('ascent:light-on');
    vi.advanceTimersByTime(T.FADE_MS / 2);
    expect(h.game.opacity).toBeGreaterThan(0);
    h.game.webContents.emit('render-process-gone', {}, { reason: 'crashed' });
    expect(h.launcher.webContents.channels()).toContain('launcher:abort-launch');
    expect(h.game).toMatchObject({ opacity: 0, alwaysOnTop: false });
    vi.advanceTimersByTime(5_000);
    expect(h.game.opacity).toBe(0);
    expect(h.shell.entered()).toBe(false);
    expect(h.state().view.load.tryAgain).toBe(true);
  });

  it('the game window dying before the swap aborts the launch: launcher:abort-launch is sent and the loading row offers Try again', () => {
    const h = harness();
    h.shell.open();
    h.ready();
    h.click('enter');
    h.game.webContents.emit('render-process-gone', {}, { reason: 'crashed' });
    expect(h.launcher.webContents.channels()).toContain('launcher:abort-launch');
    expect(h.state().view.load.tryAgain).toBe(true);
    expect(h.state().view.enter).toBe('dim');
    h.fromGame('ascent:light-on');
    fadeOut();
    vi.advanceTimersByTime(5_000);
    expect(h.game.opacity).toBe(0);
    expect(h.launcher.destroyed).toBe(false);
    expect(h.shell.entered()).toBe(false);
  });

  it('Try again recreates the game window (a new held window) and restarts the bar at 0', () => {
    const h = harness();
    h.shell.open();
    h.launcher.emit('ready-to-show');
    h.setUpdate({ state: 'current' });
    // Not offered yet: ignored.
    h.click('try-again');
    expect(h.games).toHaveLength(1);
    h.fromGame('ascent:load-progress', 30, 40);
    const old = h.game;
    old.webContents.emit('did-fail-load', {}, -105, 'NAME_NOT_RESOLVED', 'app://ascent/index.html', true);
    expect(h.state().view.load).toMatchObject({ tryAgain: true });
    h.click('try-again');
    expect(h.games).toHaveLength(2);
    expect(old.destroyed).toBe(true);
    expect(h.game).toMatchObject({ opacity: 0, ignoreMouse: true, skipTaskbar: true, focusable: false, visible: true });
    // The launcher stays in front of the new held window.
    order(h.log, ['game2.showInactive', 'launcher.moveTop']);
    expect(h.state().view.load).toEqual({ label: 'Loading', percent: 0, tryAgain: false });
    // The dead window's webContents is no longer the game.
    h.send('ascent:load-progress', old.webContents, 40, 40);
    h.send('ascent:loaded', old.webContents, { resumable: false });
    expect(h.state().view.load.percent).toBe(0);
    h.fromGame('ascent:load-progress', 10, 40);
    expect(h.state().view.load.percent).toBe(25);
    h.fromGame('ascent:loaded', { resumable: false });
    expect(h.state().view.enter).toBe('lit');
  });

  it('no progress for 60 s before loaded -> Try again', () => {
    const h = harness();
    h.shell.open();
    h.setUpdate({ state: 'current' });
    h.fromGame('ascent:load-progress', 10, 40);
    vi.advanceTimersByTime(T.LOAD_STALL_MS - 1000);
    expect(h.state().view.load.tryAgain).toBe(false);
    vi.advanceTimersByTime(1000);
    expect(h.state().view.load.tryAgain).toBe(true);
    h.click('try-again');
    expect(h.games).toHaveLength(2);
    expect(h.state().view.load.tryAgain).toBe(false);
  });

  it('Install Update: closes the game window, then installNow; the view shows Installing with the loading row at 0', () => {
    const h = harness();
    h.shell.open();
    h.setUpdate({ state: 'downloading', version: '1.5', percent: 50 });
    h.fromGame('ascent:loaded', { resumable: false });
    expect(h.state().view.install).toBe('dim');
    h.click('install'); // dim: ignored
    expect(h.installCalls).toHaveLength(0);
    h.setUpdate({ state: 'ready', version: '1.5', percent: 100 });
    expect(h.state().view.install).toBe('lit');
    const game = h.game;
    h.fromGame('launcher:install'); // not the launcher: ignored
    expect(h.installCalls).toHaveLength(0);
    h.click('install');
    order(h.log, ['ipc launcher:install', 'game1.destroy', 'updater.installNow']);
    expect(game.destroyed).toBe(true);
    expect(h.state().view).toMatchObject({
      load: { label: 'Loading', percent: 0, tryAgain: false }, update: { label: 'Installing V1.5', percent: null }, install: 'hidden', enter: 'dim',
    });
    h.click('install');
    expect(h.installCalls).toHaveLength(1);
    expect(h.app.quit).not.toHaveBeenCalled();
    // The destroyed window's death is ours, not a load failure; nothing it sends counts.
    h.send('ascent:loaded', game.webContents, { resumable: false });
    expect(h.state().view.enter).toBe('dim');
  });

  it('a failed install recreates the held (invisible) game window and lets the player in', () => {
    const h = harness();
    h.shell.open();
    h.setUpdate({ state: 'ready', version: '1.5', percent: 100 });
    h.fromGame('ascent:loaded', { resumable: false });
    h.click('install');
    expect(h.games).toHaveLength(1);
    h.callOnFailed();
    h.callOnFailed(); // once only
    expect(h.games).toHaveLength(2);
    expect(h.game).toMatchObject({ opacity: 0, focusable: false, visible: true, destroyed: false });
    expect(h.state().view).toMatchObject({ update: { label: 'The update could not start. You can play now.' }, install: 'hidden', enter: 'dim' });
    h.fromGame('ascent:loaded', { resumable: false });
    expect(h.state().view.enter).toBe('lit');

    // installNow refusing to start is the same failure.
    const r = harness({ installReturns: false });
    r.shell.open();
    r.setUpdate({ state: 'ready', version: '1.5', percent: 100 });
    r.fromGame('ascent:loaded', { resumable: false });
    r.click('install');
    expect(r.games).toHaveLength(2);
    expect(r.state().view.update?.label).toBe('The update could not start. You can play now.');
    r.fromGame('ascent:loaded', { resumable: false });
    expect(r.state().view.enter).toBe('lit');
  });

  it('autoInstall starts the install the first time the updater reports ready, once', () => {
    const h = harness({ autoInstall: true });
    h.shell.open();
    h.setUpdate({ state: 'checking' });
    h.setUpdate({ state: 'downloading', version: '1.5', percent: 40 });
    expect(h.installCalls).toHaveLength(0);
    h.setUpdate({ state: 'ready', version: '1.5', percent: 100 });
    expect(h.installCalls).toHaveLength(1);
    expect(h.state().view.update?.label).toBe('Installing V1.5');
    h.callOnFailed();
    h.setUpdate({ state: 'ready', version: '1.5', percent: 100 });
    h.shell.onUpdateStatus();
    vi.advanceTimersByTime(10_000);
    expect(h.installCalls).toHaveLength(1);
  });

  it('autoInstall with nothing to install behaves as a normal launch', () => {
    const h = harness({ autoInstall: true });
    h.shell.open();
    h.setUpdate({ state: 'current' });
    h.fromGame('ascent:loaded', { resumable: false });
    vi.advanceTimersByTime(10_000);
    expect(h.installCalls).toHaveLength(0);
    expect(h.games).toHaveLength(1);
    expect(h.game.destroyed).toBe(false);
    expect(h.state().view.enter).toBe('lit');
  });

  it('closing the launcher before entering closes the game window and quits the app', () => {
    const h = harness();
    h.shell.open();
    h.launcher.emit('ready-to-show');
    h.fromGame('ascent:load-progress', 3, 10);
    h.click('close');
    expect(h.launcher.destroyed).toBe(true);
    expect(h.game.destroyed).toBe(true);
    expect(h.app.quit).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(5_000);
    expect(h.games).toHaveLength(1); // nothing recreated it

    // The window closed any other way (Alt+F4) is the same.
    const k = harness();
    k.shell.open();
    k.launcher.close();
    expect(k.game.destroyed).toBe(true);
    expect(k.app.quit).toHaveBeenCalledTimes(1);
  });

  it('closing during the charge quits too, and never shows the game window', () => {
    const h = harness();
    h.shell.open();
    h.ready();
    h.click('enter');
    h.fromGame('ascent:light-on');
    h.click('close');
    expect(h.app.quit).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(10_000);
    expect(h.game.opacityHistory).toEqual([0]);
    expect(h.game.focusCount).toBe(0);
    expect(h.game.webContents.channels()).not.toContain('ascent:recede');
    expect(h.shell.entered()).toBe(false);
  });

  it('focus() targets the launcher before entering and the game window after', () => {
    const h = harness();
    h.shell.open();
    h.launcher.emit('ready-to-show');
    h.click('minimise');
    expect(h.launcher.minimized).toBe(true);
    const before = h.launcher.focusCount;
    h.shell.focus();
    expect(h.launcher.minimized).toBe(false);
    expect(h.launcher.focusCount).toBe(before + 1);
    expect(h.game.focusCount).toBe(0);

    h.ready();
    h.click('enter');
    h.fromGame('ascent:light-on');
    fadeOut();
    const g = h.game.focusCount;
    h.game.minimized = true;
    h.shell.focus();
    expect(h.game.minimized).toBe(false);
    expect(h.game.focusCount).toBe(g + 1);
  });

  it('after entering, launcher messages are ignored and the tick is stopped', () => {
    const h = harness();
    h.shell.open();
    h.setUpdate({ state: 'ready', version: '1.5', percent: 100 });
    h.fromGame('ascent:loaded', { resumable: true }); // a match to resume: Enter lights with the update waiting
    expect(h.state().view).toMatchObject({ install: 'lit', enter: 'lit' });
    h.click('enter');
    h.fromGame('ascent:light-on');
    fadeOut();
    expect(h.shell.entered()).toBe(true);
    // Left: the taskbar hold (TOP_HOLD_MS) and the hidden launcher window (its linger, its own show timer). No tick, no fade step.
    lingerOut();
    expect(vi.getTimerCount()).toBe(0);
    const pushes = h.pushes();
    h.click('install');
    h.click('try-again');
    h.click('close');
    h.click('minimise');
    h.click('enter');
    h.fromGame('ascent:load-progress', 1, 2);
    h.shell.onUpdateStatus();
    vi.advanceTimersByTime(10_000);
    expect(h.installCalls).toHaveLength(0);
    expect(h.app.quit).not.toHaveBeenCalled();
    expect(h.games).toHaveLength(1);
    expect(h.game.webContents.channels().filter((c) => c === 'ascent:enter')).toHaveLength(1);
    expect(h.pushes()).toBe(pushes);
    // The game window dying now is the game's own crash handling, not the launcher's.
    h.game.webContents.emit('render-process-gone', {}, { reason: 'crashed' });
    expect(h.launcher.webContents.channels()).not.toContain('launcher:abort-launch');
  });

  it('the launcher window cannot navigate or open windows', () => {
    const h = harness();
    h.shell.open();
    const ev = { preventDefault: vi.fn() };
    h.launcher.webContents.emit('will-navigate', ev, 'https://example.com/');
    expect(ev.preventDefault).toHaveBeenCalled();
    expect(h.launcher.webContents.openHandler?.({ url: 'https://example.com/' })).toEqual({ action: 'deny' });
  });

  it('smoke autoEnter clicks Enter as soon as it lights', () => {
    const h = harness({ autoEnter: true });
    h.shell.open();
    h.ready();
    expect(h.game.webContents.channels()).toContain('ascent:enter');
    vi.advanceTimersByTime(T.LIGHT_ON_GRACE_MS + T.FADE_MS + T.FADE_STEP_MS);
    expect(h.shell.entered()).toBe(true);
  });
});

/** The player is let straight into the game: the launcher could not be kept on screen. */
function expectEnteredDirectly(h: ReturnType<typeof harness>) {
  expect(h.game).toMatchObject({ opacity: 1, ignoreMouse: false, skipTaskbar: false, focusable: true, fullscreen: true, visible: true });
  expect(h.game.webContents.channels()).toContain('ascent:recede');
  expect(h.game.webContents.channels()).not.toContain('ascent:enter');
  expect(h.launcher.destroyed).toBe(true);
  expect(h.app.quit).not.toHaveBeenCalled();
  expect(h.shell.entered()).toBe(true);
  expect(h.shell.isHeld(h.game.webContents)).toBe(false);
}

describe('launcher window lifecycle', () => {
  it('a launcher page that fails to load is loaded again, once', () => {
    const h = harness();
    h.shell.open();
    expect(h.launcher.loads).toBe(1);
    h.launcher.webContents.emit('did-fail-load', {}, -6, 'FILE_NOT_FOUND', 'file:///launcher.html', true);
    expect(h.launcher.loads).toBe(2);
    expect(h.launcher.destroyed).toBe(false);
    expect(h.game.opacity).toBe(0);
    expect(h.shell.entered()).toBe(false);
    // An aborted navigation or a sub-frame failing is not the page failing.
    h.launcher.webContents.emit('did-fail-load', {}, -3, 'ABORTED', 'file:///launcher.html', true);
    h.launcher.webContents.emit('did-fail-load', {}, -6, 'FILE_NOT_FOUND', 'file:///frame.html', false);
    expect(h.launcher.loads).toBe(2);
    expect(h.shell.entered()).toBe(false);
  });

  it('a launcher page failing twice lets the player straight into the game, without quitting', () => {
    const h = harness();
    h.shell.open();
    h.fromGame('ascent:load-progress', 3, 10);
    h.launcher.webContents.emit('did-fail-load', {}, -6, 'FILE_NOT_FOUND', 'file:///launcher.html', true);
    h.launcher.webContents.emit('did-fail-load', {}, -6, 'FILE_NOT_FOUND', 'file:///launcher.html', true);
    expectEnteredDirectly(h);
    expect(vi.getTimerCount()).toBe(1); // only the taskbar hold (TOP_HOLD_MS) is left
    vi.advanceTimersByTime(T.TOP_HOLD_MS);
    expect(vi.getTimerCount()).toBe(0);
    h.fromGame('ascent:entered');
    expect(h.onEntered).toHaveBeenCalledTimes(1);
  });

  it('the launcher renderer dying before it was shown is reloaded; dying again after it was shown lets the player in', () => {
    const h = harness();
    h.shell.open();
    h.launcher.webContents.emit('render-process-gone', {}, { reason: 'crashed' });
    expect(h.launcher.loads).toBe(2);
    expect(h.shell.entered()).toBe(false);
    h.launcher.emit('ready-to-show');
    expect(h.launcher.visible).toBe(true);
    h.launcher.webContents.emit('render-process-gone', {}, { reason: 'crashed' });
    expectEnteredDirectly(h);
  });

  it('the launcher dying mid-launch lets the player in once, never twice', () => {
    const h = harness();
    h.shell.open();
    h.ready();
    h.click('enter');
    h.launcher.webContents.emit('render-process-gone', {}, { reason: 'crashed' });
    h.launcher.webContents.emit('render-process-gone', {}, { reason: 'crashed' });
    expect(h.shell.entered()).toBe(true);
    vi.advanceTimersByTime(5_000);
    expect(h.game.opacityHistory.filter((o) => o === 1)).toHaveLength(1);
    expect(h.game.webContents.channels().filter((c) => c === 'ascent:recede')).toHaveLength(1);
  });

  it('losing the launcher with no game window left quits', () => {
    const h = harness({ installReturns: true });
    h.shell.open();
    h.setUpdate({ state: 'ready', version: '1.5', percent: 100 });
    h.fromGame('ascent:loaded', { resumable: false });
    h.click('install'); // the game window is closed for the install
    h.launcher.webContents.emit('did-fail-load', {}, -6, 'x', 'file:///launcher.html', true);
    h.launcher.webContents.emit('did-fail-load', {}, -6, 'x', 'file:///launcher.html', true);
    expect(h.app.quit).toHaveBeenCalledTimes(1);
    expect(h.launcher.destroyed).toBe(true);
  });

  it('a recede sent before the game listened is sent again when the game reports loaded, until it reports entered', () => {
    const h = harness();
    h.shell.open();
    h.fromGame('ascent:load-progress', 3, 10);
    h.launcher.webContents.emit('did-fail-load', {}, -6, 'FILE_NOT_FOUND', 'file:///launcher.html', true);
    h.launcher.webContents.emit('did-fail-load', {}, -6, 'FILE_NOT_FOUND', 'file:///launcher.html', true);
    expect(h.shell.entered()).toBe(true);
    const recedes = () => h.game.webContents.channels().filter((c) => c === 'ascent:recede').length;
    expect(recedes()).toBe(1); // sent while the page was still parsing: nobody may have heard it
    h.fromGame('ascent:loaded', { resumable: false });
    expect(recedes()).toBe(2); // the page is listening now: tell it again
    h.send('ascent:loaded', {}, { resumable: false }); // not the game window: ignored
    expect(recedes()).toBe(2);
    h.fromGame('ascent:entered');
    h.fromGame('ascent:loaded', { resumable: false });
    expect(recedes()).toBe(2); // the player is in: nothing more to send
  });

  it('losing the launcher when the held game window already failed to load closes it and quits (never reveals it)', () => {
    const h = harness();
    h.shell.open();
    const g = h.game;
    g.webContents.emit('did-fail-load', {}, -105, 'NAME_NOT_RESOLVED', 'app://ascent/index.html', true);
    h.launcher.webContents.emit('did-fail-load', {}, -6, 'x', 'file:///launcher.html', true);
    h.launcher.webContents.emit('did-fail-load', {}, -6, 'x', 'file:///launcher.html', true);
    expect(g.opacityHistory).not.toContain(1);
    expect(g.destroyed).toBe(true);
    expect(g.webContents.channels()).not.toContain('ascent:recede');
    expect(h.shell.entered()).toBe(false);
    expect(h.app.quit).toHaveBeenCalledTimes(1);
  });
});

describe('the held flag and reloads of the held window', () => {
  it('isHeld is true only for the current held game window, before the hand-off', () => {
    const h = harness();
    h.shell.open();
    const stranger = new FakeWebContents('stranger', h.log);
    expect(h.shell.isHeld(h.game.webContents)).toBe(true);
    expect(h.shell.isHeld(h.launcher.webContents)).toBe(false);
    expect(h.shell.isHeld(stranger)).toBe(false);
    expect(h.shell.isHeld(undefined)).toBe(false);
    h.setUpdate({ state: 'current' });
    const old = h.game;
    old.webContents.emit('render-process-gone', {}, { reason: 'crashed' });
    h.click('try-again');
    expect(h.shell.isHeld(old.webContents)).toBe(false);
    expect(h.shell.isHeld(h.game.webContents)).toBe(true);
    h.fromGame('ascent:loaded', { resumable: false });
    h.click('enter');
    h.fromGame('ascent:light-on');
    fadeOut();
    expect(h.shell.entered()).toBe(true);
    expect(h.shell.isHeld(h.game.webContents)).toBe(false);
  });

  it('isHeld is false once the player closed the launcher', () => {
    const h = harness();
    h.shell.open();
    const game = h.game;
    h.click('close');
    expect(h.shell.isHeld(game.webContents)).toBe(false);
  });

  it('a reload of the held window after loaded goes back to Loading 0 with Enter dim (the latch is cleared)', () => {
    const h = harness();
    h.shell.open();
    h.game.webContents.emit('did-navigate', {}, 'app://ascent/index.html'); // its first load
    h.ready();
    expect(h.state().view.enter).toBe('lit');
    h.game.webContents.emit('did-navigate', {}, 'app://ascent/index.html'); // a reload
    expect(h.state().view).toMatchObject({ load: { label: 'Loading', percent: 0, tryAgain: false }, enter: 'dim' });
    // The stall clock restarted at the reload.
    vi.advanceTimersByTime(T.LOAD_STALL_MS - 1000);
    expect(h.state().view.load.tryAgain).toBe(false);
    h.fromGame('ascent:load-progress', 5, 10);
    expect(h.state().view.load.percent).toBe(50);
    h.fromGame('ascent:loaded', { resumable: false });
    expect(h.state().view.enter).toBe('lit');
  });

  it('a reload of the held window during the launch aborts it', () => {
    const h = harness();
    h.shell.open();
    h.game.webContents.emit('did-navigate', {}, 'app://ascent/index.html');
    h.ready();
    h.click('enter');
    h.game.webContents.emit('did-navigate', {}, 'app://ascent/index.html');
    expect(h.launcher.webContents.channels()).toContain('launcher:abort-launch');
    h.fromGame('ascent:light-on');
    vi.advanceTimersByTime(5_000);
    expect(h.game.opacity).toBe(0);
    expect(h.shell.entered()).toBe(false);
  });

  it('a game window failing with -3 (aborted) or in a sub-frame is not a load failure', () => {
    const h = harness();
    h.shell.open();
    h.game.webContents.emit('did-fail-load', {}, -3, 'ABORTED', 'app://ascent/index.html', true);
    h.game.webContents.emit('did-fail-load', {}, -105, 'NAME_NOT_RESOLVED', 'https://x/frame', false);
    expect(h.state().view.load.tryAgain).toBe(false);
  });

  it('only resumable === true counts as a match to resume', () => {
    const h = harness();
    h.shell.open();
    h.setUpdate({ state: 'ready', version: '1.5', percent: 100 });
    h.fromGame('ascent:loaded', { resumable: 'yes' });
    expect(h.state().view.enter).toBe('dim');
    expect(h.state().view.update?.label).toBe('V1.5 downloaded');
  });
});

describe('closing and the swap failing', () => {
  it('once the player closed the launcher, an update becoming ready installs nothing (autoInstall)', () => {
    const h = harness({ autoInstall: true });
    h.shell.open();
    h.click('close');
    const pushes = h.pushes();
    h.setUpdate({ state: 'ready', version: '1.5', percent: 100 });
    vi.advanceTimersByTime(5_000);
    expect(h.installCalls).toHaveLength(0);
    expect(h.pushes()).toBe(pushes);
    expect(h.app.quit).toHaveBeenCalledTimes(1);
  });

  it('closing the launcher while Installing quits once, and a late onFailed changes nothing', () => {
    const h = harness();
    h.shell.open();
    h.setUpdate({ state: 'ready', version: '1.5', percent: 100 });
    h.fromGame('ascent:loaded', { resumable: false });
    h.click('install');
    expect(h.state().view.update?.label).toBe('Installing V1.5');
    h.click('close');
    expect(h.app.quit).toHaveBeenCalledTimes(1);
    h.callOnFailed(); // the watchdog fires after the player closed the launcher
    vi.advanceTimersByTime(5_000);
    expect(h.games).toHaveLength(1);
    expect(h.app.quit).toHaveBeenCalledTimes(1);
  });

  // Real run 2026-12-08 (Task 11 frame capture, 1920x1080, Windows 11): revealed as a plain fullscreen window, the game's
  // light showed with the Windows taskbar still drawn over it for one captured frame (about 100 ms, 3 of 3 runs), until
  // Explorer noticed the new fullscreen foreground window. Raised above the taskbar for the swap, it covered it at once.
  it('the reveal raises the game window above the taskbar for the swap, then makes it a normal window again', () => {
    const h = harness();
    h.shell.open();
    h.launcher.emit('ready-to-show');
    h.ready();
    h.click('enter');
    expect(h.game.alwaysOnTop).toBe(false);
    h.fromGame('ascent:light-on');
    fadeOut();
    order(h.log, ['game1.setAlwaysOnTop true screen-saver', 'game1.setOpacity 1', 'game1.focus', 'launcher.hide']);
    expect(h.game.alwaysOnTop).toBe(true);
    vi.advanceTimersByTime(T.TOP_HOLD_MS - SLACK());
    expect(h.game.alwaysOnTop).toBe(true);
    vi.advanceTimersByTime(SLACK());
    expect(h.game.alwaysOnTop).toBe(false);
    // raised once for the fade and again by the reveal, then dropped
    expect(h.log.filter((l) => l.startsWith('game1.setAlwaysOnTop'))).toEqual(['game1.setAlwaysOnTop true screen-saver', 'game1.setAlwaysOnTop true screen-saver', 'game1.setAlwaysOnTop false']);
  });

  it('a game window closed while raised is not touched again', () => {
    const h = harness();
    h.shell.open();
    h.launcher.emit('ready-to-show');
    h.ready();
    h.click('enter');
    h.fromGame('ascent:light-on');
    fadeOut();
    h.game.destroy();
    expect(() => vi.advanceTimersByTime(T.TOP_HOLD_MS)).not.toThrow();
    expect(h.log.filter((l) => l.startsWith('game1.setAlwaysOnTop'))).not.toContain('game1.setAlwaysOnTop false');
  });

  it('a reveal that throws leaves the launcher up, closable, and offering Try again', () => {
    const h = harness();
    h.shell.open();
    h.launcher.emit('ready-to-show');
    h.ready();
    const game = h.game;
    game.throwOnReveal = true;
    h.click('enter');
    h.fromGame('ascent:light-on');
    fadeOut();
    expect(h.shell.entered()).toBe(false);
    expect(game.destroyed).toBe(true);
    expect(h.launcher.destroyed).toBe(false);
    expect(h.launcher.webContents.channels()).toContain('launcher:abort-launch');
    expect(h.state().view.load.tryAgain).toBe(true);
    h.click('try-again');
    expect(h.games).toHaveLength(2);
    h.click('close');
    expect(h.app.quit).toHaveBeenCalledTimes(1);
  });
});

describe('gameWindowOptions', () => {
  it('the held game window has exactly the normal options plus the launcher argument (no transparent window)', () => {
    for (const fullscreen of [true, false]) {
      const normal = gameWindowOptions({ dirname: '/app', fullscreen });
      const held = gameWindowOptions({ dirname: '/app', fullscreen, behindLauncher: true });
      expect(held.transparent).toBeUndefined();
      expect(normal.transparent).toBeUndefined();
      expect(held.webPreferences.additionalArguments).toEqual(['--ascent-launcher']);
      const heldPrefs = { ...held.webPreferences };
      delete heldPrefs.additionalArguments;
      expect({ ...held, webPreferences: heldPrefs }).toEqual(normal);
      expect(normal).toMatchObject({ fullscreen, show: false, backgroundColor: '#211d27' });
    }
  });
});

describe('a refused Enter aborts the page launch', () => {
  const aborts = (h: ReturnType<typeof harness>) => h.launcher.webContents.channels().filter((c) => c === 'launcher:abort-launch').length;

  it('Enter while dim (a push racing the click) sends launcher:abort-launch', () => {
    const h = harness();
    h.shell.open();
    h.setUpdate({ state: 'checking' });
    h.fromGame('ascent:load-progress', 3, 10);
    expect(h.state().view.enter).toBe('dim');
    h.click('enter');
    expect(aborts(h)).toBe(1);
    expect(h.game.webContents.channels()).not.toContain('ascent:enter');
  });

  it('Enter while installing sends launcher:abort-launch', () => {
    const h = harness();
    h.shell.open();
    h.setUpdate({ state: 'ready', version: '1.5', percent: 100 });
    h.fromGame('ascent:loaded', { resumable: false });
    h.click('install');
    expect(h.installCalls).toHaveLength(1);
    h.click('enter');
    expect(aborts(h)).toBe(1);
  });

  it('Enter with the game window gone sends launcher:abort-launch', () => {
    const h = harness();
    h.shell.open();
    h.ready();
    expect(h.state().view.enter).toBe('lit');
    h.game.destroyed = true; // gone, before its 'closed' arrives
    h.click('enter');
    expect(aborts(h)).toBe(1);
    expect(h.game.webContents.channels()).not.toContain('ascent:enter');
  });

  it('Enter after the player closed the launcher sends nothing (the window is gone)', () => {
    const h = harness();
    h.shell.open();
    h.ready();
    h.click('close');
    h.click('enter');
    expect(aborts(h)).toBe(0);
  });

  it('a second Enter during a launch does not abort it', () => {
    const h = harness();
    h.shell.open();
    h.ready();
    h.click('enter');
    h.click('enter');
    expect(aborts(h)).toBe(0);
    h.fromGame('ascent:light-on');
    h.click('enter');
    expect(aborts(h)).toBe(0);
    fadeOut();
    expect(h.game.opacity).toBe(1);
  });
});

describe('started, failed and clean-quit signals (the pack boot count)', () => {
  const failLoad = (h: ReturnType<typeof harness>) => h.game.webContents.emit('did-fail-load', {}, -105, 'NAME_NOT_RESOLVED', 'app://ascent/index.html', true);

  it('onGameLoaded fires exactly once when the game loads, and not before', () => {
    const h = harness();
    h.shell.open();
    h.fromGame('ascent:load-progress', 10, 40);
    expect(h.onGameLoaded).not.toHaveBeenCalled();
    h.fromGame('ascent:loaded', { resumable: false });
    expect(h.onGameLoaded).toHaveBeenCalledTimes(1);
    h.fromGame('ascent:loaded', { resumable: false });
    h.send('ascent:loaded', {}, { resumable: false }); // not the game window
    expect(h.onGameLoaded).toHaveBeenCalledTimes(1);
    expect(h.onPlayerQuit).not.toHaveBeenCalled();
  });

  it('a failed load calls neither hook, even when the player then closes the launcher', () => {
    const h = harness();
    h.shell.open();
    failLoad(h);
    h.fromGame('ascent:loaded', { resumable: false });
    expect(h.onGameLoaded).not.toHaveBeenCalled();
    h.click('close');
    expect(h.app.quit).toHaveBeenCalledTimes(1);
    expect(h.onGameLoaded).not.toHaveBeenCalled();
    expect(h.onPlayerQuit).not.toHaveBeenCalled();
  });

  it('onPlayerQuit fires when the player closes the launcher before Enter, once', () => {
    const h = harness();
    h.shell.open();
    h.click('close');
    expect(h.onPlayerQuit).toHaveBeenCalledTimes(1);
    expect(h.app.quit).toHaveBeenCalledTimes(1);
  });

  it('onPlayerQuit also fires for a close after the game loaded but before Enter', () => {
    const h = harness();
    h.shell.open();
    h.ready();
    h.launcher.close(); // the window close / Alt+F4
    expect(h.onGameLoaded).toHaveBeenCalledTimes(1);
    expect(h.onPlayerQuit).toHaveBeenCalledTimes(1);
  });

  it('after the hand-off, nothing calls onPlayerQuit', () => {
    const h = harness();
    h.shell.open();
    h.ready();
    h.click('enter');
    h.fromGame('ascent:light-on');
    fadeOut();
    lingerOut();
    expect(h.shell.entered()).toBe(true);
    expect(h.onPlayerQuit).not.toHaveBeenCalled();
  });

  it('Try again fires neither hook', () => {
    const h = harness();
    h.shell.open();
    h.setUpdate({ state: 'current' });
    failLoad(h);
    h.click('try-again');
    expect(h.games).toHaveLength(2);
    expect(h.onGameLoaded).not.toHaveBeenCalled();
    expect(h.onPlayerQuit).not.toHaveBeenCalled();
  });

  it('a stalled load (no error) then a close does not clear the count', () => {
    const h = harness();
    h.shell.open();
    h.setUpdate({ state: 'current' });
    vi.advanceTimersByTime(T.LOAD_STALL_MS + 2_000);
    expect(h.state().view.load.tryAgain).toBe(true);
    h.click('close');
    expect(h.onPlayerQuit).not.toHaveBeenCalled();
    expect(h.onGameLoaded).not.toHaveBeenCalled();
  });

  it('fail, Try again, close before the retry loads: not a clean quit; a retry that loads still fires onGameLoaded once', () => {
    const a = harness();
    a.shell.open();
    failLoad(a);
    a.click('try-again');
    a.click('close');
    expect(a.onPlayerQuit).not.toHaveBeenCalled();

    const b = harness();
    b.shell.open();
    failLoad(b);
    b.click('try-again');
    b.setUpdate({ state: 'current' });
    b.fromGame('ascent:loaded', { resumable: false });
    expect(b.onGameLoaded).toHaveBeenCalledTimes(1);
    b.click('close');
    expect(b.onPlayerQuit).not.toHaveBeenCalled();
  });

  it('a launcher-lost hand-off before the load finishes still fires onGameLoaded when the page loads', () => {
    const h = harness();
    h.shell.open();
    const fail = () => h.launcher.webContents.emit('did-fail-load', {}, -6, 'x', 'file:///launcher.html', true);
    fail(); fail();
    expect(h.shell.entered()).toBe(true);
    expect(h.onGameLoaded).not.toHaveBeenCalled();
    h.fromGame('ascent:loaded', { resumable: false });
    h.fromGame('ascent:loaded', { resumable: false });
    expect(h.onGameLoaded).toHaveBeenCalledTimes(1);
    expect(h.onPlayerQuit).not.toHaveBeenCalled();
  });

  it('a hook that throws never breaks the launcher', () => {
    const h = harness();
    h.onGameLoaded.mockImplementation(() => { throw new Error('boom'); });
    h.onPlayerQuit.mockImplementation(() => { throw new Error('boom'); });
    h.shell.open();
    h.ready();
    expect(h.state().view.enter).toBe('lit');
    h.click('close');
    expect(h.app.quit).toHaveBeenCalledTimes(1);
  });
});
