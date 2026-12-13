/**
 * R-CRASH-REPORT-DESKTOP-01: the desktop shell records a renderer / GPU process gone, a hang and its own uncaught
 * errors to a small file, hands the file over ONCE to the next session's page, and offers Reload after a renderer crash.
 */
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Report = Record<string, unknown> & { id: string; kind: string; at: number };
const cr = createRequire(import.meta.url)('./crashReports.cjs') as {
  MAX_REPORTS: number;
  FILE_NAME: string;
  scrubPaths: (s: string) => string;
  makeReport: (kind: string, fields: Record<string, unknown>, meta: Record<string, unknown> | null, now: number) => Report;
  parseReports: (raw: string | null) => Report[];
  appendReport: (file: string, r: Report, fsx: typeof fs) => boolean;
  takeReports: (file: string, fsx: typeof fs) => Report[];
  worthRecording: (d: { reason: string } | null, quitting: boolean) => boolean;
  reloadDialogOptions: (reason: string) => { message: string; detail: string; buttons: string[] };
  promptReload: (win: unknown, reason: string, deps: Record<string, unknown>) => Promise<'reload' | 'quit'>;
  EXIT_FILE_NAME: string;
  STALL_TICK_MS: number;
  STALL_TIERS_MS: number[];
  STALL_SLEEP_MS: number;
  createStallMeter: (onTier: (tierMs: number, lateMs: number, n: { over250: number; over1000: number }) => void) => { note: (lateMs: number) => void; stats: () => { over250: number; over1000: number; worstMs: number } };
  parseExit: (raw: string | null) => { startedAt: number; clean: boolean; endedAt?: number } | null;
  trackExit: (file: string, fsx: typeof fs, now: () => number) => { previous: unknown; markClean: () => boolean; take: () => unknown };
  installCrashRecording: (deps: Record<string, unknown>) => { record: (k: string, f: Record<string, unknown>) => boolean; watchWindow: (w: unknown, o: { onGone: (d: unknown) => void }) => void; file: () => string };
};

let dir = '';
beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ascent-crash-')); });
afterEach(() => { fs.rmSync(dir, { recursive: true, force: true }); });

describe('the crash file', () => {
  it('appends (newest MAX_REPORTS kept), hands over once, then is gone', () => {
    const file = path.join(dir, cr.FILE_NAME);
    expect(cr.takeReports(file, fs)).toEqual([]); // nothing yet: no throw
    for (let i = 0; i < cr.MAX_REPORTS + 3; i++) cr.appendReport(file, cr.makeReport('child-gone', { reason: 'crashed', exitCode: i, processType: 'GPU' }, null, 1000 + i), fs);
    const got = cr.takeReports(file, fs);
    expect(got).toHaveLength(cr.MAX_REPORTS);
    expect(got[got.length - 1]!.exitCode).toBe(cr.MAX_REPORTS + 2);
    expect(new Set(got.map((r) => r.id)).size).toBe(got.length);
    expect(fs.existsSync(file)).toBe(false);
    expect(cr.takeReports(file, fs)).toEqual([]);
  });

  it('survives a broken file and drops junk entries', () => {
    const file = path.join(dir, cr.FILE_NAME);
    fs.writeFileSync(file, '{not json');
    expect(cr.appendReport(file, cr.makeReport('main-exception', { message: 'x' }, null, 1), fs)).toBe(true);
    expect(cr.takeReports(file, fs).map((r) => r.kind)).toEqual(['main-exception']);
    expect(cr.parseReports(JSON.stringify([{ kind: 'nope', id: 'a' }, null, { kind: 'renderer-gone', id: 'b' }]))).toHaveLength(1);
  });

  it('is small and keeps the player name out of paths', () => {
    const r = cr.makeReport('main-exception', {
      message: 'm'.repeat(5000), stack: `Error\n    at C:\\Users\\kevin\\AppData\\Local\\Programs\\ascent\\resources\\app.asar\\main.cjs:1:1\n${'x'.repeat(9000)}`,
      name: undefined,
    }, null, 1);
    expect((r.message as string).length).toBe(300);
    expect((r.stack as string).length).toBe(2000);
    expect(r.stack).toContain('C:\\Users\\~\\AppData');
    expect(r.stack).not.toContain('kevin');
    expect('name' in r).toBe(false);
    expect(cr.scrubPaths('/home/kevin/x and /Users/kev/y')).toBe('/home/~/x and /Users/~/y');
    expect(() => cr.makeReport('bogus', {}, null, 1)).toThrow();
  });

  it('records a crash, not a clean exit, and nothing while the app quits', () => {
    expect(cr.worthRecording({ reason: 'crashed' }, false)).toBe(true);
    expect(cr.worthRecording({ reason: 'oom' }, false)).toBe(true);
    expect(cr.worthRecording({ reason: 'clean-exit' }, false)).toBe(false);
    expect(cr.worthRecording({ reason: 'killed' }, true)).toBe(false);
  });
});

describe('the reload prompt', () => {
  const win = (destroyed = false) => ({ isDestroyed: () => destroyed, webContents: { reload: vi.fn() } });
  it('reloads, quits, or opens a new window, and has no em dash', async () => {
    const opts = cr.reloadDialogOptions('oom');
    expect(opts.buttons).toEqual(['Reload', 'Quit']);
    expect(`${opts.message} ${opts.detail}`).not.toMatch(/\u2014|--/);
    expect(cr.reloadDialogOptions('crashed').message).toBe('The game stopped unexpectedly.');

    const w = win();
    const app = { quit: vi.fn() };
    const createWindow = vi.fn();
    expect(await cr.promptReload(w, 'crashed', { dialog: { showMessageBox: () => Promise.resolve({ response: 0 }) }, app, createWindow })).toBe('reload');
    expect(w.webContents.reload).toHaveBeenCalledTimes(1);
    expect(await cr.promptReload(w, 'crashed', { dialog: { showMessageBox: () => Promise.resolve({ response: 1 }) }, app, createWindow })).toBe('quit');
    expect(app.quit).toHaveBeenCalledTimes(1);
    expect(await cr.promptReload(win(true), 'crashed', { dialog: { showMessageBox: () => Promise.resolve({ response: 0 }) }, app, createWindow })).toBe('reload');
    expect(createWindow).toHaveBeenCalledTimes(1);
    // The dialog itself failing still reloads: never a white window with no way out.
    const w2 = win();
    expect(await cr.promptReload(w2, 'crashed', { dialog: { showMessageBox: () => Promise.reject(new Error('x')) }, app, createWindow })).toBe('reload');
    expect(w2.webContents.reload).toHaveBeenCalledTimes(1);
  });
});

describe('installCrashRecording', () => {
  function shell() {
    const app = Object.assign(new EventEmitter(), { getPath: () => dir, getVersion: () => '0.9.1' });
    const handlers = new Map<string, () => unknown>();
    const ipcMain = { handle: (ch: string, fn: () => unknown) => { handlers.set(ch, fn); } };
    const proc = Object.assign(new EventEmitter(), {
      versions: { electron: '44.2.0', chrome: '140' }, platform: 'win32', arch: 'x64', uptime: () => 12.4,
      getSystemMemoryInfo: () => ({ total: 16 * 1024 * 1024, free: 2 * 1024 * 1024 }),
    });
    const fakeOs = { release: () => '10.0.26200' };
    const rec = cr.installCrashRecording({ app, ipcMain, fs, path, os: fakeOs, process: proc, now: () => 5000 });
    return {
      app, proc, rec, take: () => handlers.get('ascent:take-crash-reports')!() as Report[],
      takeExit: () => handlers.get('ascent:take-last-exit')!(),
    };
  }

  it('records each kind with the shell facts and hands them over through the IPC once', () => {
    const s = shell();
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    s.app.emit('render-process-gone', {}, {}, { reason: 'oom', exitCode: -536870904 });
    s.app.emit('render-process-gone', {}, {}, { reason: 'clean-exit', exitCode: 0 });
    s.app.emit('child-process-gone', {}, { type: 'GPU', reason: 'crashed', exitCode: 3 });
    s.proc.emit('uncaughtException', new TypeError('main broke'));
    s.proc.emit('unhandledRejection', 'just a string');
    err.mockRestore();
    const got = s.take();
    expect(got.map((r) => r.kind)).toEqual(['renderer-gone', 'child-gone', 'main-exception', 'main-rejection']);
    expect(got[0]).toMatchObject({ reason: 'oom', exitCode: -536870904, app: { version: '0.9.1', electron: '44.2.0' }, os: { platform: 'win32', release: '10.0.26200' }, mem: { totalMB: 16384, freeMB: 2048 }, uptimeS: 12 });
    expect(got[1]).toMatchObject({ processType: 'GPU', reason: 'crashed' });
    expect(got[2]).toMatchObject({ name: 'TypeError', message: 'main broke' });
    expect(got[3]).toMatchObject({ message: 'just a string' });
    expect(s.take()).toEqual([]);
  });

  it('nothing is recorded once the app is quitting', () => {
    const s = shell();
    s.app.emit('before-quit');
    s.app.emit('child-process-gone', {}, { type: 'Utility', reason: 'killed', exitCode: 1 });
    expect(s.take()).toEqual([]);
  });

  it('the game window: one hang report a launch, and the reload prompt on a crash', () => {
    const s = shell();
    const win = Object.assign(new EventEmitter(), { webContents: new EventEmitter() });
    const onGone = vi.fn();
    s.rec.watchWindow(win, { onGone });
    win.emit('unresponsive'); win.emit('unresponsive');
    win.webContents.emit('render-process-gone', {}, { reason: 'clean-exit' });
    expect(onGone).not.toHaveBeenCalled();
    win.webContents.emit('render-process-gone', {}, { reason: 'crashed', exitCode: 1 });
    expect(onGone).toHaveBeenCalledWith({ reason: 'crashed', exitCode: 1 });
    expect(s.take().map((r) => r.kind)).toEqual(['renderer-hang']);
  });
});

describe('how the last launch ended (R-CRASH-QUIT-01)', () => {
  const file = () => path.join(dir, cr.EXIT_FILE_NAME);

  it('a launch that quit is handed to the next launch as clean, once', () => {
    let t = 1000;
    const first = cr.trackExit(file(), fs, () => t);
    expect(first.previous).toBeNull(); // nothing before the first launch
    expect(cr.parseExit(fs.readFileSync(file(), 'utf8'))).toEqual({ startedAt: 1000, clean: false });
    t = 9000;
    expect(first.markClean()).toBe(true);
    t = 20_000;
    const second = cr.trackExit(file(), fs, () => t);
    expect(second.take()).toEqual({ startedAt: 1000, clean: true, endedAt: 9000 });
    expect(second.take()).toBeNull(); // a page reloaded inside this launch has no earlier launch to ask about
  });

  it('a launch that died without quitting is handed over as not clean', () => {
    cr.trackExit(file(), fs, () => 1000); // never marked clean: the whole app died
    expect(cr.trackExit(file(), fs, () => 5000).take()).toEqual({ startedAt: 1000, clean: false });
  });

  it('a broken or foreign file is "unknown", and a failed write never throws', () => {
    expect(cr.parseExit('{nope')).toBeNull();
    expect(cr.parseExit(JSON.stringify({ clean: true }))).toBeNull();
    expect(cr.parseExit(JSON.stringify({ startedAt: 5, clean: 'yes', endedAt: 9 }))).toEqual({ startedAt: 5, clean: false });
    const broken = { readFileSync: () => { throw new Error('no'); }, writeFileSync: () => { throw new Error('full'); } } as unknown as typeof fs;
    const t = cr.trackExit(file(), broken, () => 1);
    expect(t.previous).toBeNull();
    expect(t.markClean()).toBe(false);
  });

  function shell(now: () => number) {
    const app = Object.assign(new EventEmitter(), { getPath: () => dir, getVersion: () => '0.9.1' });
    const handlers = new Map<string, () => unknown>();
    const ipcMain = { handle: (ch: string, fn: () => unknown) => { handlers.set(ch, fn); } };
    const proc = Object.assign(new EventEmitter(), { versions: {}, platform: 'win32', arch: 'x64', uptime: () => 1 });
    const rec = cr.installCrashRecording({ app, ipcMain, fs, path, os: { release: () => '10' }, process: proc, now });
    return { app, rec, takeExit: () => handlers.get('ascent:take-last-exit')!() };
  }

  it('wired: quitting marks the launch clean; a cancelled quit (before-quit alone) does not', () => {
    let t = 1000;
    const a = shell(() => t);
    a.app.emit('before-quit'); // the quit can still be cancelled here
    expect(cr.parseExit(fs.readFileSync(file(), 'utf8'))!.clean).toBe(false);
    t = 4000;
    a.app.emit('will-quit');
    const b = shell(() => 9000);
    expect(b.takeExit()).toEqual({ startedAt: 1000, clean: true, endedAt: 4000 });
    expect(b.takeExit()).toBeNull();
    // b never quits (the app died): the launch after it is told so.
    expect(shell(() => 12_000).takeExit()).toEqual({ startedAt: 9000, clean: false });
  });

  it('wired: the system ending the session (shutdown, log off) counts as a normal end', () => {
    const a = shell(() => 1000);
    const win = Object.assign(new EventEmitter(), { webContents: new EventEmitter() });
    a.rec.watchWindow(win, { onGone: () => {} });
    win.emit('session-end');
    expect((shell(() => 2000).takeExit() as { clean: boolean }).clean).toBe(true);
  });
});

describe('the freeze meter (R-DESKTOP-ASYNC-READ-01)', () => {
  it('counts stalls and reports each length once a launch, the worst among them', () => {
    const tiers: [number, number][] = [];
    const m = cr.createStallMeter((tierMs, lateMs) => { tiers.push([tierMs, lateMs]); });
    for (const late of [3, 120, 249]) m.note(late); // an ordinary busy moment: not a stall
    m.note(300); m.note(1200);
    expect(tiers).toEqual([]);
    m.note(2500); m.note(2600); // the second 2 s stall of a launch is counted, not reported again
    m.note(16_000); // straight past 5 s to 15 s: one report, at the length it reached
    m.note(6000); // shorter than one already reported
    expect(tiers).toEqual([[2000, 2500], [15_000, 16_000]]);
    m.note(cr.STALL_SLEEP_MS + 1); // the PC slept: not a stall
    expect(m.stats()).toEqual({ over250: 6, over1000: 5, worstMs: 16_000 });
  });

  function shell() {
    const app = Object.assign(new EventEmitter(), { getPath: () => dir, getVersion: () => '0.9.1', whenReady: () => Promise.resolve() });
    const handlers = new Map<string, () => unknown>();
    const ipcMain = { handle: (ch: string, fn: () => unknown) => { handlers.set(ch, fn); } };
    const proc = Object.assign(new EventEmitter(), { versions: {}, platform: 'win32', arch: 'x64', uptime: () => 42 });
    const power = new EventEmitter();
    let t = 0;
    let tick: (() => void) | null = null;
    let everyMs = 0;
    const unref = vi.fn();
    cr.installCrashRecording({
      app, ipcMain, fs, path, os: { release: () => '10' }, process: proc, now: () => 7000,
      monotonic: () => t, getPowerMonitor: () => power,
      setInterval: (fn: () => void, ms: number) => { tick = fn; everyMs = ms; return { unref }; },
    });
    /** Let `ms` pass, then run the timer once (a late tick is a stall). */
    const after = (ms: number) => { t += ms; tick!(); };
    return { app, power, after, unref, everyMs: () => everyMs, started: () => tick !== null, take: () => handlers.get('ascent:take-crash-reports')!() as Report[] };
  }

  it('wired: one unref\'d timer after the app is ready; a late tick becomes a main-stall report', async () => {
    const s = shell();
    expect(s.started()).toBe(false); // not before the app is ready
    await Promise.resolve(); await Promise.resolve();
    expect(s.started()).toBe(true);
    expect(s.everyMs()).toBe(cr.STALL_TICK_MS);
    expect(s.unref).toHaveBeenCalledTimes(1); // never keeps the app alive
    for (let i = 0; i < 20; i++) s.after(cr.STALL_TICK_MS); // on time: nothing
    s.after(cr.STALL_TICK_MS + 3200); // the process did not run for 3.2 s
    const got = s.take();
    expect(got).toHaveLength(1);
    expect(got[0]).toMatchObject({ kind: 'main-stall', name: 'stall-2s', ms: 3200, processType: 'main', uptimeS: 42, at: 7000 });
    expect(String(got[0]!.message)).toContain('did not run for 3200 ms');
  });

  it('wired: the PC sleeping, waking, or the app quitting is not a stall', async () => {
    const s = shell();
    await Promise.resolve(); await Promise.resolve();
    s.power.emit('suspend');
    s.after(3_600_000); // an hour asleep
    s.power.emit('resume');
    s.after(cr.STALL_TICK_MS + 4000); // the first tick after waking is skipped too
    s.after(cr.STALL_TICK_MS);
    s.app.emit('before-quit');
    s.after(cr.STALL_TICK_MS + 9000); // Chromium tearing down
    expect(s.take()).toEqual([]);
  });
});
