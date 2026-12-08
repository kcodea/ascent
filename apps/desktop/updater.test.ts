import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Marker = { version: string; attempts?: number } | null;
type Status = { state: string; version: string | null; percent: number; justInstalled: string | null };
const updater = createRequire(import.meta.url)('./updater.cjs') as {
  MAX_INSTALL_ATTEMPTS: number;
  QUIT_WATCHDOG_MS: number;
  isNewer: (a: string, b: string) => boolean;
  classifyMarker: (marker: Marker, current: string, skip?: { version: string } | null) => string;
  updatesAllowed: (o: { isPackaged: boolean; env: Record<string, string | undefined>; hasUpdateConfig: boolean }) => boolean;
  startUpdater: (deps: Record<string, unknown>) => Promise<void>;
  getReadyUpdate: () => string | null;
  getUpdateStatus: () => Status;
  installNow: (onFailed: () => void) => boolean;
  restartToInstall: (app: { relaunch(o?: { args: string[] }): void; quit(): void }, argv?: string[]) => boolean;
};
const { startUpdater, getUpdateStatus, installNow } = updater;

describe('isNewer (semver a > b)', () => {
  it('orders patch, equal, pre-release and multi-digit parts', () => {
    expect(updater.isNewer('0.2.1', '0.2.0')).toBe(true);
    expect(updater.isNewer('0.2.0', '0.2.0')).toBe(false);
    expect(updater.isNewer('0.2.0', '0.2.0-test.1')).toBe(true);
    expect(updater.isNewer('0.2.0-test.1', '0.2.0')).toBe(false);
    expect(updater.isNewer('0.10.0', '0.9.9')).toBe(true);
    expect(updater.isNewer('0.2.0-test.10', '0.2.0-test.9')).toBe(true);
    expect(updater.isNewer('v0.3.0', '0.2.9')).toBe(true);
    expect(updater.isNewer('garbage', '0.2.0')).toBe(false);
  });
});

describe('classifyMarker (what a launch does with pending-update.json)', () => {
  it('no marker, or a garbage one, is none', () => {
    expect(updater.classifyMarker(null, '0.2.0')).toBe('none');
    expect(updater.classifyMarker({ version: 7 } as unknown as Marker, '0.2.0')).toBe('none');
  });
  it('the running version is a finished install; an older one is stale', () => {
    expect(updater.classifyMarker({ version: '0.2.0', attempts: 1 }, '0.2.0')).toBe('justInstalled');
    expect(updater.classifyMarker({ version: '0.1.9' }, '0.2.0')).toBe('stale');
  });
  it('a newer version is pending until its install attempts run out', () => {
    expect(updater.classifyMarker({ version: '0.2.1' }, '0.2.0')).toBe('pending');
    expect(updater.classifyMarker({ version: '0.2.1', attempts: 1 }, '0.2.0')).toBe('pending');
    expect(updater.classifyMarker({ version: '0.2.1', attempts: 2 }, '0.2.0')).toBe('exhausted');
  });
  it('a skipped version is skipped; a strictly newer one is pending; a garbage skip skips nothing', () => {
    expect(updater.classifyMarker({ version: '0.2.1' }, '0.2.0', { version: '0.2.1' })).toBe('skipped');
    expect(updater.classifyMarker({ version: '0.2.2' }, '0.2.0', { version: '0.2.1' })).toBe('pending');
    expect(updater.classifyMarker({ version: '0.2.1' }, '0.2.0', { version: 'garbage' })).toBe('pending');
  });
});

describe('updatesAllowed (the R8 gate)', () => {
  const base = { isPackaged: true, env: {}, hasUpdateConfig: true };
  it('runs only for a packaged NSIS install outside smoke with no opt-out', () => {
    expect(updater.updatesAllowed(base)).toBe(true);
    expect(updater.updatesAllowed({ ...base, isPackaged: false })).toBe(false);
    expect(updater.updatesAllowed({ ...base, env: { ASCENT_SMOKE: '1' } })).toBe(false);
    expect(updater.updatesAllowed({ ...base, env: { ASCENT_NO_UPDATE: '1' } })).toBe(false);
    // The hand-packaged zip exe has no resources/app-update.yml and must never self-update.
    expect(updater.updatesAllowed({ ...base, hasUpdateConfig: false })).toBe(false);
  });
});

// -- startUpdater with every side effect faked -----------------------------------------------------------
const USER_DATA = path.join('/fake', 'userData');
const RESOURCES = path.join('/fake', 'resources');
const MARKER = path.join(USER_DATA, 'pending-update.json');
const SKIP = path.join(USER_DATA, 'skipped-update.json');

function harness(opts: { marker?: Marker; version?: string; env?: Record<string, string>; files?: Map<string, string> } = {}) {
  const files = opts.files ?? new Map<string, string>();
  files.set(path.join(RESOURCES, 'app-update.yml'), 'provider: generic\n');
  if (opts.marker) files.set(MARKER, JSON.stringify(opts.marker));
  const fs = {
    existsSync: (p: string) => files.has(p),
    readFileSync: (p: string) => { const v = files.get(p); if (v == null) throw new Error('ENOENT'); return v; },
    writeFileSync: (p: string, v: string) => void files.set(p, v),
    rmSync: (p: string) => void files.delete(p),
    appendFileSync: () => {},
  };
  const au = Object.assign(new EventEmitter(), {
    autoDownload: false,
    autoInstallOnAppQuit: true,
    logger: null as unknown,
    checkForUpdates: vi.fn(() => new Promise(() => {})), // never settles: offline-ish
    quitAndInstall: vi.fn(),
    setFeedURL: vi.fn(),
  });
  const app = { isPackaged: true, getVersion: () => opts.version ?? '0.2.0', getPath: () => USER_DATA };
  const onStatus = vi.fn();
  const deps = { app, autoUpdater: au, fs, env: opts.env ?? {}, resourcesPath: RESOURCES, onStatus };
  return { deps, files, au, onStatus };
}

/** Start an updater and walk it to 'ready' for `version`. */
async function readyHarness(opts: Parameters<typeof harness>[0] = {}, version = '0.2.1') {
  const h = harness(opts);
  await startUpdater(h.deps);
  h.au.emit('update-available', { version });
  h.au.emit('update-downloaded', { version });
  expect(getUpdateStatus().state).toBe('ready');
  return h;
}

describe('startUpdater', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('a pending marker for a newer version does not install at launch: it checks, then reports ready', async () => {
    const h = harness({ marker: { version: '0.2.1', attempts: 0 } });
    await startUpdater(h.deps);
    expect(h.au.quitAndInstall).not.toHaveBeenCalled();
    expect(h.au.checkForUpdates).toHaveBeenCalledTimes(1);
    expect(h.au.autoDownload).toBe(true);
    expect(h.au.autoInstallOnAppQuit).toBe(false);
    // The pending marker stays on disk (it carries the attempt count) until the re-validated download lands.
    expect(JSON.parse(h.files.get(MARKER)!)).toEqual({ version: '0.2.1', attempts: 0 });
    vi.advanceTimersByTime(120_000); // nothing installs by itself, however long the launcher stays up
    expect(h.au.quitAndInstall).not.toHaveBeenCalled();
    h.au.emit('update-downloaded', { version: '0.2.1' });
    expect(getUpdateStatus()).toMatchObject({ state: 'ready', version: '0.2.1', percent: 100, justInstalled: null });
    expect(updater.getReadyUpdate()).toBe('0.2.1');
    expect(h.au.quitAndInstall).not.toHaveBeenCalled();
  });

  it('a re-validated download of the pending version keeps its attempt count; a newer one starts fresh', async () => {
    const h = harness({ marker: { version: '0.2.1', attempts: 1 } });
    await startUpdater(h.deps);
    h.au.emit('update-downloaded', { version: '0.2.1' });
    expect(JSON.parse(h.files.get(MARKER)!)).toEqual({ version: '0.2.1', attempts: 1 });
    h.au.emit('update-downloaded', { version: '0.2.2' });
    expect(JSON.parse(h.files.get(MARKER)!)).toEqual({ version: '0.2.2' });
  });

  it('first launch on the version the marker names reports justInstalled once and drops the marker', async () => {
    const files = new Map<string, string>();
    const h = harness({ marker: { version: '0.2.1', attempts: 1 }, version: '0.2.1', files });
    await startUpdater(h.deps);
    expect(getUpdateStatus().justInstalled).toBe('0.2.1');
    expect(h.files.has(MARKER)).toBe(false);
    // It holds for the whole launch, through the check's own status changes...
    h.au.emit('update-not-available', {});
    expect(getUpdateStatus()).toMatchObject({ state: 'current', justInstalled: '0.2.1' });
    expect(h.onStatus).toHaveBeenLastCalledWith(expect.objectContaining({ justInstalled: '0.2.1' }));
    // ...and the next launch does not report it again.
    const next = harness({ version: '0.2.1', files });
    await startUpdater(next.deps);
    expect(getUpdateStatus().justInstalled).toBeNull();
  });

  it('a marker older than the running version is stale: dropped, no justInstalled', async () => {
    const h = harness({ marker: { version: '0.1.9', attempts: 1 } });
    await startUpdater(h.deps);
    expect(h.files.has(MARKER)).toBe(false);
    expect(getUpdateStatus().justInstalled).toBeNull();
    expect(h.files.has(SKIP)).toBe(false);
  });

  it('installNow refuses unless ready', async () => {
    const h = harness({});
    await startUpdater(h.deps);
    expect(getUpdateStatus().state).toBe('checking');
    const onFailed = vi.fn();
    expect(installNow(onFailed)).toBe(false);
    h.au.emit('update-available', { version: '0.2.1' });
    expect(getUpdateStatus().state).toBe('downloading');
    expect(installNow(onFailed)).toBe(false);
    expect(h.au.quitAndInstall).not.toHaveBeenCalled();
    expect(h.files.has(MARKER)).toBe(false);
    vi.advanceTimersByTime(60_000);
    expect(onFailed).not.toHaveBeenCalled();
    // An updater that is off has nothing to install either.
    const off = harness({ env: { ASCENT_NO_UPDATE: '1' } });
    await startUpdater(off.deps);
    expect(installNow(onFailed)).toBe(false);
    expect(off.au.quitAndInstall).not.toHaveBeenCalled();
  });

  it('installNow counts the attempt before quitting', async () => {
    const h = await readyHarness();
    expect(JSON.parse(h.files.get(MARKER)!)).toEqual({ version: '0.2.1' });
    let markerAtQuit: unknown = null;
    h.au.quitAndInstall.mockImplementation(() => { markerAtQuit = JSON.parse(h.files.get(MARKER)!); });
    expect(installNow(vi.fn())).toBe(true);
    expect(h.au.quitAndInstall).toHaveBeenCalledTimes(1);
    expect(h.au.quitAndInstall).toHaveBeenCalledWith(true, true);
    expect(markerAtQuit).toEqual({ version: '0.2.1', attempts: 1 });
    // A second click while that install is under way does nothing.
    expect(installNow(vi.fn())).toBe(false);
    expect(h.au.quitAndInstall).toHaveBeenCalledTimes(1);
  });

  it('installNow: still running after 15 s calls onFailed once', async () => {
    const h = await readyHarness();
    h.au.quitAndInstall.mockImplementation(() => true); // "spawned", but the app never quits
    const onFailed = vi.fn();
    expect(installNow(onFailed)).toBe(true);
    vi.advanceTimersByTime(14_999);
    expect(onFailed).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onFailed).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(120_000);
    h.au.emit('error', new Error('late'));
    expect(onFailed).toHaveBeenCalledTimes(1);
    // The attempt stays counted, and one try is left: the update is still offered.
    expect(JSON.parse(h.files.get(MARKER)!)).toEqual({ version: '0.2.1', attempts: 1 });
    expect(getUpdateStatus()).toMatchObject({ state: 'ready', version: '0.2.1' });
    expect(h.files.has(SKIP)).toBe(false);
  });

  // electron-updater 6.x's real failure mode: quitAndInstall never throws; it emits 'error' and returns.
  it('installNow: an updater error calls onFailed once, not twice with the watchdog', async () => {
    const h = await readyHarness();
    h.au.quitAndInstall.mockImplementation(() => { h.au.emit('error', new Error("No update filepath provided, can't quit and install")); return false; });
    const onFailed = vi.fn();
    expect(installNow(onFailed)).toBe(true);
    expect(onFailed).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(120_000);
    expect(onFailed).toHaveBeenCalledTimes(1);
    // An install error never hides the downloaded update (one try is left).
    expect(getUpdateStatus().state).toBe('ready');
    expect(JSON.parse(h.files.get(MARKER)!)).toEqual({ version: '0.2.1', attempts: 1 });
  });

  it('installNow: an attempt that cannot be counted never installs; onFailed once, still ready, no skip', async () => {
    const h = await readyHarness();
    const before = h.files.get(MARKER);
    const write = h.deps.fs.writeFileSync;
    h.deps.fs.writeFileSync = (p: string, v: string) => { if (p === MARKER) throw new Error('EACCES'); write(p, v); };
    const onFailed = vi.fn();
    expect(installNow(onFailed)).toBe(true);
    expect(onFailed).toHaveBeenCalledTimes(1); // synchronously
    expect(h.au.quitAndInstall).not.toHaveBeenCalled();
    vi.advanceTimersByTime(120_000); // no watchdog left running
    expect(onFailed).toHaveBeenCalledTimes(1);
    expect(h.files.get(MARKER)).toBe(before);
    expect(h.files.has(SKIP)).toBe(false);
    expect(getUpdateStatus()).toMatchObject({ state: 'ready', version: '0.2.1' });
    // It did not use up a try: once the disk takes the write, a later click installs (attempt 1).
    h.deps.fs.writeFileSync = write;
    expect(installNow(vi.fn())).toBe(true);
    expect(h.au.quitAndInstall).toHaveBeenCalledTimes(1);
    expect(JSON.parse(h.files.get(MARKER)!)).toEqual({ version: '0.2.1', attempts: 1 });
  });

  it('installNow: a watchdog failure then a second click counts attempt 2, and its failure retires the version', async () => {
    const h = await readyHarness();
    h.au.quitAndInstall.mockImplementation(() => true); // never quits
    const onFailed = vi.fn();
    expect(installNow(onFailed)).toBe(true);
    vi.advanceTimersByTime(15_000);
    expect(onFailed).toHaveBeenCalledTimes(1);
    expect(getUpdateStatus().state).toBe('ready');
    expect(JSON.parse(h.files.get(MARKER)!)).toEqual({ version: '0.2.1', attempts: 1 });
    expect(installNow(onFailed)).toBe(true);
    expect(h.au.quitAndInstall).toHaveBeenCalledTimes(2);
    expect(JSON.parse(h.files.get(MARKER)!)).toEqual({ version: '0.2.1', attempts: 2 });
    vi.advanceTimersByTime(14_999);
    expect(onFailed).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(onFailed).toHaveBeenCalledTimes(2);
    expect(JSON.parse(h.files.get(SKIP)!)).toEqual({ version: '0.2.1' });
    expect(h.files.has(MARKER)).toBe(false);
    expect(getUpdateStatus()).toMatchObject({ state: 'current', version: null });
    expect(installNow(onFailed)).toBe(false);
  });

  it('a download whose marker cannot be written reports error for this launch (the player is not held)', async () => {
    const h = harness({});
    await startUpdater(h.deps);
    h.deps.fs.writeFileSync = (p: string) => { if (p === MARKER) throw new Error('EACCES'); };
    h.au.emit('update-available', { version: '0.2.1' });
    h.au.emit('update-downloaded', { version: '0.2.1' });
    expect(getUpdateStatus()).toMatchObject({ state: 'error', version: null });
    expect(h.onStatus).toHaveBeenLastCalledWith(expect.objectContaining({ state: 'error' }));
    expect(updater.getReadyUpdate()).toBeNull();
    expect(installNow(vi.fn())).toBe(false);
  });

  it('an updater that fails to init keeps a pending marker and its attempt count', async () => {
    const h = harness({ marker: { version: '0.2.1', attempts: 1 }, env: { ASCENT_UPDATE_URL: 'https://example.com/dl' } });
    h.au.setFeedURL.mockImplementation(() => { throw new Error('bad feed'); });
    await startUpdater(h.deps);
    expect(JSON.parse(h.files.get(MARKER)!)).toEqual({ version: '0.2.1', attempts: 1 });
    expect(getUpdateStatus().state).toBe('off');
    expect(installNow(vi.fn())).toBe(false);
    // A marker that is not pending is still handled as usual (here: a finished install, dropped and reported).
    const j = harness({ marker: { version: '0.2.0', attempts: 1 }, env: { ASCENT_UPDATE_URL: 'https://example.com/dl' } });
    j.au.setFeedURL.mockImplementation(() => { throw new Error('bad feed'); });
    await startUpdater(j.deps);
    expect(j.files.has(MARKER)).toBe(false);
    expect(getUpdateStatus().justInstalled).toBe('0.2.0');
  });

  it('installNow: quitAndInstall that throws calls onFailed once', async () => {
    const h = await readyHarness();
    h.au.quitAndInstall.mockImplementation(() => { throw new Error('boom'); });
    const onFailed = vi.fn();
    expect(installNow(onFailed)).toBe(true);
    vi.advanceTimersByTime(120_000);
    expect(onFailed).toHaveBeenCalledTimes(1);
  });

  it('two failed installs of one version write the skip file; that version is never reported ready again', async () => {
    const files = new Map<string, string>();
    const h = await readyHarness({ files });
    h.au.quitAndInstall.mockImplementation(() => { h.au.emit('error', new Error('install failed')); return false; });
    const onFailed = vi.fn();
    expect(installNow(onFailed)).toBe(true);
    expect(getUpdateStatus().state).toBe('ready');
    expect(installNow(onFailed)).toBe(true);
    expect(onFailed).toHaveBeenCalledTimes(2);
    expect(JSON.parse(files.get(SKIP)!)).toEqual({ version: '0.2.1' });
    expect(files.has(MARKER)).toBe(false);
    expect(getUpdateStatus()).toMatchObject({ state: 'current', version: null });
    expect(updater.getReadyUpdate()).toBeNull();
    expect(installNow(onFailed)).toBe(false);
    expect(h.au.quitAndInstall).toHaveBeenCalledTimes(2);
    // The feed still serves 0.2.1: this launch and later ones never offer it.
    h.au.emit('update-downloaded', { version: '0.2.1' });
    expect(getUpdateStatus().state).toBe('current');
    for (let i = 0; i < 2; i++) {
      const l = harness({ files });
      await startUpdater(l.deps);
      l.au.emit('update-available', { version: '0.2.1' });
      expect(getUpdateStatus().state).toBe('current');
      l.au.emit('update-downloaded', { version: '0.2.1' });
      expect(getUpdateStatus().state).toBe('current');
      expect(files.has(MARKER)).toBe(false);
      expect(installNow(vi.fn())).toBe(false);
    }
  });

  it('R11: a launch after an installer that failed twice post-quit writes the skip and never offers that version', async () => {
    const files = new Map<string, string>();
    const h = harness({ marker: { version: '0.2.1', attempts: 2 }, files });
    await startUpdater(h.deps);
    expect(files.has(MARKER)).toBe(false);
    expect(JSON.parse(files.get(SKIP)!)).toEqual({ version: '0.2.1' });
    expect(getUpdateStatus().justInstalled).toBeNull();
    h.au.emit('update-downloaded', { version: '0.2.1' });
    expect(getUpdateStatus().state).not.toBe('ready');
    expect(files.has(MARKER)).toBe(false);
    expect(h.au.quitAndInstall).not.toHaveBeenCalled();
  });

  it('a newer version than the skipped one is offered normally', async () => {
    const files = new Map<string, string>([[SKIP, JSON.stringify({ version: '0.2.1' })]]);
    const h = harness({ files });
    await startUpdater(h.deps);
    h.au.emit('update-available', { version: '0.2.2' });
    expect(getUpdateStatus()).toMatchObject({ state: 'downloading', version: '0.2.2' });
    h.au.emit('update-downloaded', { version: '0.2.2' });
    expect(getUpdateStatus()).toMatchObject({ state: 'ready', version: '0.2.2' });
    expect(JSON.parse(files.get(MARKER)!)).toEqual({ version: '0.2.2' });
    expect(files.has(SKIP)).toBe(false);
    expect(installNow(vi.fn())).toBe(true);
    expect(JSON.parse(files.get(MARKER)!)).toEqual({ version: '0.2.2', attempts: 1 });
  });

  it('R11: a garbage skip file skips nothing', async () => {
    const files = new Map<string, string>([[SKIP, '{not json']]);
    const h = harness({ files });
    await startUpdater(h.deps);
    h.au.emit('update-downloaded', { version: '0.2.1' });
    expect(JSON.parse(files.get(MARKER)!)).toEqual({ version: '0.2.1' });
    expect(getUpdateStatus().state).toBe('ready');
  });

  it('restartToInstall relaunches with --ascent-install exactly once', async () => {
    const h = harness({});
    await startUpdater(h.deps);
    const app = { relaunch: vi.fn(), quit: vi.fn() };
    // Nothing downloaded: nothing to restart for.
    expect(updater.restartToInstall(app, ['ascent.exe'])).toBe(false);
    expect(app.relaunch).not.toHaveBeenCalled();
    h.au.emit('update-downloaded', { version: '0.2.1' });
    expect(updater.restartToInstall(app, ['ascent.exe', '--foo'])).toBe(true);
    expect(app.relaunch).toHaveBeenLastCalledWith({ args: ['--foo', '--ascent-install'] });
    expect(app.quit).toHaveBeenCalledTimes(1);
    // An argv that already carries the flag (a launch that was itself an auto-install) never doubles it.
    expect(updater.restartToInstall(app, ['ascent.exe', '--ascent-install', '--foo'])).toBe(true);
    const args = (app.relaunch.mock.calls.at(-1)![0] as { args: string[] }).args;
    expect(args.filter((a) => a === '--ascent-install')).toHaveLength(1);
    expect(args).toContain('--foo');
    // The relaunch itself installs nothing; the next launch's launcher does, from the marker.
    expect(h.au.quitAndInstall).not.toHaveBeenCalled();
    expect(JSON.parse(h.files.get(MARKER)!)).toEqual({ version: '0.2.1' });
  });

  it('onStatus fires on every state change', async () => {
    const h = harness({});
    await startUpdater(h.deps);
    const states = () => h.onStatus.mock.calls.map((c) => (c[0] as Status).state);
    expect(states()).toEqual(['checking']);
    h.au.emit('update-available', { version: '0.2.1' });
    h.au.emit('download-progress', { percent: 43.2 });
    h.au.emit('update-downloaded', { version: '0.2.1' });
    expect(states()).toEqual(['checking', 'downloading', 'downloading', 'ready']);
    expect(h.onStatus).toHaveBeenLastCalledWith({ state: 'ready', version: '0.2.1', percent: 100, justInstalled: null });
    // Each call is a snapshot, not the live object.
    expect((h.onStatus.mock.calls[2][0] as Status).percent).toBeCloseTo(43.2);
    // A late error changes nothing, so it reports nothing.
    h.au.emit('error', new Error('late'));
    expect(states()).toHaveLength(4);
    // A throwing listener never breaks the updater.
    const t = harness({});
    t.onStatus.mockImplementation(() => { throw new Error('listener'); });
    await startUpdater(t.deps);
    t.au.emit('update-downloaded', { version: '0.2.1' });
    expect(getUpdateStatus().state).toBe('ready');
  });

  it('never creates a window and never installs by itself', async () => {
    const h = harness({ marker: { version: '0.2.1' } });
    await startUpdater(h.deps);
    expect(Object.keys(h.deps)).not.toContain('createGameWindow');
    h.au.emit('update-downloaded', { version: '0.2.1' });
    vi.advanceTimersByTime(600_000);
    expect(h.au.quitAndInstall).not.toHaveBeenCalled();
  });

  it('boot: clears a stale marker, checks at once, then marks the download', async () => {
    const h = harness({ marker: { version: '0.2.0' } });
    await startUpdater(h.deps);
    expect(h.files.has(MARKER)).toBe(false);
    // R-UPDATE-CHECK-LOADING-01: the check starts at once, so the loading screen can report it.
    expect(h.au.checkForUpdates).toHaveBeenCalledTimes(1);
    h.au.emit('update-downloaded', { version: '0.2.1' });
    expect(JSON.parse(h.files.get(MARKER)!)).toEqual({ version: '0.2.1' });
    expect(h.onStatus).toHaveBeenLastCalledWith(expect.objectContaining({ state: 'ready', version: '0.2.1' }));
    expect(h.au.quitAndInstall).not.toHaveBeenCalled();
  });

  it('R-UPDATE-NOTICE-SEEN-01: no download yet means nothing to announce; a new launch starts clean', async () => {
    await readyHarness();
    expect(updater.getReadyUpdate()).toBe('0.2.1');
    const h = harness({});
    await startUpdater(h.deps);
    expect(updater.getReadyUpdate()).toBeNull();
  });

  it('R-UPDATE-CHECK-LOADING-01: the status walks checking, downloading (with percent), ready', async () => {
    const h = harness({});
    await startUpdater(h.deps);
    expect(getUpdateStatus()).toEqual({ state: 'checking', version: null, percent: 0, justInstalled: null });
    h.au.emit('update-available', { version: '0.2.1' });
    expect(getUpdateStatus()).toEqual({ state: 'downloading', version: '0.2.1', percent: 0, justInstalled: null });
    h.au.emit('download-progress', { percent: 43.2 });
    expect(getUpdateStatus().percent).toBeCloseTo(43.2);
    h.au.emit('update-downloaded', { version: '0.2.1' });
    expect(getUpdateStatus()).toEqual({ state: 'ready', version: '0.2.1', percent: 100, justInstalled: null });
    // A late error never hides a downloaded update.
    h.au.emit('error', new Error('late'));
    expect(getUpdateStatus().state).toBe('ready');
  });

  it('R-UPDATE-CHECK-LOADING-01: up to date, a failed check, and an updater that is off', async () => {
    let h = harness({});
    await startUpdater(h.deps);
    h.au.emit('update-not-available', {});
    expect(getUpdateStatus().state).toBe('current');
    h = harness({});
    await startUpdater(h.deps);
    h.au.emit('error', new Error('offline'));
    expect(getUpdateStatus().state).toBe('error');
    h = harness({ env: { ASCENT_NO_UPDATE: '1' } });
    await startUpdater(h.deps);
    expect(getUpdateStatus()).toEqual({ state: 'off', version: null, percent: 0, justInstalled: null });
    expect(h.onStatus).toHaveBeenCalledWith({ state: 'off', version: null, percent: 0, justInstalled: null });
  });

  it('ASCENT_UPDATE_URL overrides the feed with a generic provider', async () => {
    const h = harness({ env: { ASCENT_UPDATE_URL: 'https://example.com/dl' } });
    await startUpdater(h.deps);
    expect(h.au.setFeedURL).toHaveBeenCalledWith({ provider: 'generic', url: 'https://example.com/dl' });
  });

  it('off (no app-update.yml): never touches the updater or the marker', async () => {
    const h = harness({ marker: { version: '9.9.9' } });
    h.files.delete(path.join(RESOURCES, 'app-update.yml'));
    await startUpdater(h.deps);
    vi.advanceTimersByTime(120_000);
    expect(h.au.checkForUpdates).not.toHaveBeenCalled();
    expect(getUpdateStatus().state).toBe('off');
    expect(h.files.has(MARKER)).toBe(true);
  });
});

// -- the pack path ---------------------------------------------------------------------------------------
const { RUNTIME } = createRequire(import.meta.url)('./runtime.cjs') as { RUNTIME: number };
const markStarted = (updater as unknown as { markStarted: (o: Record<string, unknown>) => Promise<string[]> }).markStarted;
const PACKS = path.join('/fake', 'packs');
const CURRENT = path.join(PACKS, 'current.json');
const FAILURES = path.join(USER_DATA, 'pack-failures.json');
const FEED = 'https://github.com/kcodea/ascent/releases/latest/download';
type PackResult = { ok: boolean; why?: string; detail?: string };
type PackRun = { dir: string; pack: { version: string }; zipUrl: string; onProgress: (p: number) => void };

function packJson(version = '0.2.1', runtime = RUNTIME) {
  return { version, runtime, file: 'ASCENT-pack.zip', size: 10, sha512: 'abc=', files: [{ path: 'dist/index.html', size: 1, sha256: 'ab' }] };
}

/** harness() plus a pack feed (`feed`: what pack.json returns; an Error = unreachable) and a controllable pack install. */
function packHarness(opts: Parameters<typeof harness>[0] = {}, feed: unknown = packJson()) {
  const h = harness(opts);
  const fetchJson = vi.fn(async () => { if (feed instanceof Error) throw feed; return feed; });
  let finish: (r: PackResult) => void = () => {};
  const runPackInstall = vi.fn((_o: PackRun) => new Promise<PackResult>((resolve) => { finish = resolve; }));
  const releaseLock = vi.fn();
  const relaunch = vi.fn();
  const quit = vi.fn();
  Object.assign(h.deps.app, { relaunch, quit });
  Object.assign(h.deps, {
    fetchJson, runPackInstall, releaseLock,
    boot: { packsDir: PACKS, builtIn: true, version: '0.2.0' },
    argv: ['ascent.exe', '--foo', '--ascent-install'],
  });
  const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };
  return { ...h, fetchJson, runPackInstall, releaseLock, relaunch, quit, flush, finish: async (r: PackResult) => { finish(r); await flush(); } };
}

/** A pack harness walked to 'ready' through a successful pack install. */
async function packReady(opts: Parameters<typeof harness>[0] = {}) {
  const h = packHarness(opts);
  await startUpdater(h.deps);
  await h.finish({ ok: true });
  expect(getUpdateStatus()).toMatchObject({ state: 'ready', version: '0.2.1' });
  return h;
}

describe('startUpdater: the pack path', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('a newer pack with the same runtime downloads through runPackInstall and never calls checkForUpdates', async () => {
    const h = packHarness({});
    await startUpdater(h.deps);
    expect(h.fetchJson).toHaveBeenCalledWith(`${FEED}/pack.json`);
    expect(h.runPackInstall).toHaveBeenCalledTimes(1);
    const run = h.runPackInstall.mock.calls[0]![0];
    expect(run.dir).toBe(PACKS);
    expect(run.pack).toEqual(packJson());
    expect(run.zipUrl).toBe('https://github.com/kcodea/ascent/releases/download/v0.2.1/ASCENT-pack.zip');
    await h.finish({ ok: true });
    expect(getUpdateStatus()).toMatchObject({ state: 'ready', version: '0.2.1', percent: 100 });
    expect(updater.getReadyUpdate()).toBe('0.2.1');
    expect(JSON.parse(h.files.get(MARKER)!)).toEqual({ version: '0.2.1' });
    vi.advanceTimersByTime(600_000);
    expect(h.au.checkForUpdates).not.toHaveBeenCalled();
    expect(h.au.quitAndInstall).not.toHaveBeenCalled();
  });

  it('ASCENT_UPDATE_URL serves both pack.json and the zip (a trailing slash is dropped)', async () => {
    const h = packHarness({ env: { ASCENT_UPDATE_URL: 'https://example.com/dl/' } });
    await startUpdater(h.deps);
    expect(h.fetchJson).toHaveBeenCalledWith('https://example.com/dl/pack.json');
    expect(h.runPackInstall.mock.calls[0]![0].zipUrl).toBe('https://example.com/dl/ASCENT-pack.zip');
  });

  it('pack progress is reported as downloading percent, then ready', async () => {
    const h = packHarness({});
    await startUpdater(h.deps);
    expect(getUpdateStatus()).toMatchObject({ state: 'downloading', version: '0.2.1', percent: 0 });
    const { onProgress } = h.runPackInstall.mock.calls[0]![0];
    onProgress(40);
    expect(getUpdateStatus().percent).toBe(40);
    onProgress(40); // unchanged: not reported again
    onProgress(250); // clamped
    expect(getUpdateStatus().percent).toBe(100);
    onProgress(-5);
    expect(getUpdateStatus().percent).toBe(0);
    await h.finish({ ok: true });
    const states = h.onStatus.mock.calls.map((c) => [(c[0] as Status).state, (c[0] as Status).percent]);
    expect(states).toEqual([['checking', 0], ['downloading', 0], ['downloading', 40], ['downloading', 100], ['downloading', 0], ['ready', 100]]);
    onProgress(50); // a late progress message never moves 'ready'
    expect(getUpdateStatus()).toMatchObject({ state: 'ready', percent: 100 });
  });

  it('a pack already unpacked on disk is ready at once without runPackInstall', async () => {
    const files = new Map<string, string>([
      [path.join(PACKS, '0.2.1', 'pack-ok.json'), '{}'],
      [path.join(PACKS, '0.2.1', 'pack.json'), JSON.stringify(packJson('0.2.1'))],
    ]);
    const h = packHarness({ files, marker: { version: '0.2.1', attempts: 1 } });
    await startUpdater(h.deps);
    expect(h.runPackInstall).not.toHaveBeenCalled();
    expect(getUpdateStatus()).toMatchObject({ state: 'ready', version: '0.2.1' });
    // The pending marker keeps its attempt count.
    expect(JSON.parse(files.get(MARKER)!)).toEqual({ version: '0.2.1', attempts: 1 });
    expect(h.au.checkForUpdates).not.toHaveBeenCalled();
  });

  it('an unpacked folder is trusted only as boot would trust it: pack-ok.json alone, or a pack.json for another version or runtime, is downloaded again', async () => {
    const ok = path.join(PACKS, '0.2.1', 'pack-ok.json');
    const meta = path.join(PACKS, '0.2.1', 'pack.json');
    for (const pj of [null, 'garbage', JSON.stringify(packJson('0.2.2')), JSON.stringify(packJson('0.2.1', RUNTIME + 1))]) {
      const files = new Map<string, string>([[ok, '{}']]);
      if (pj !== null) files.set(meta, pj);
      const h = packHarness({ files });
      await startUpdater(h.deps);
      expect(h.runPackInstall, String(pj)).toHaveBeenCalledTimes(1);
      expect(getUpdateStatus().state).toBe('downloading');
    }
  });

  it('a different runtime uses the installer path', async () => {
    const h = packHarness({}, packJson('0.2.1', RUNTIME + 1));
    await startUpdater(h.deps);
    expect(h.au.checkForUpdates).toHaveBeenCalledTimes(1);
    expect(h.runPackInstall).not.toHaveBeenCalled();
    h.au.emit('update-downloaded', { version: '0.2.1' });
    expect(installNow(vi.fn())).toBe(true);
    expect(h.au.quitAndInstall).toHaveBeenCalledWith(true, true);
    expect(h.files.has(CURRENT)).toBe(false);
  });

  it('pack.json unreachable or malformed uses the installer path', async () => {
    for (const feed of [new Error('offline'), { version: '0.2.1' }, 'not json', null, { ...packJson(), version: 'v0.2.1' }]) {
      const h = packHarness({}, feed);
      await startUpdater(h.deps);
      expect(h.au.checkForUpdates).toHaveBeenCalledTimes(1);
      expect(h.runPackInstall).not.toHaveBeenCalled();
    }
  });

  it('packs unusable in this launch (no packs folder) use the installer path without fetching pack.json', async () => {
    for (const boot of [{ packsDir: null, builtIn: true, version: '0.2.0' }, undefined]) {
      const h = packHarness({});
      h.deps.boot = boot as never;
      await startUpdater(h.deps);
      expect(h.fetchJson).not.toHaveBeenCalled();
      expect(h.au.checkForUpdates).toHaveBeenCalledTimes(1);
    }
  });

  it('a pack that is not newer than the running version is current, and the installer is not started', async () => {
    for (const v of ['0.2.0', '0.1.9']) {
      const h = packHarness({}, packJson(v));
      await startUpdater(h.deps);
      expect(getUpdateStatus()).toMatchObject({ state: 'current', version: null });
      expect(h.au.checkForUpdates).not.toHaveBeenCalled();
      expect(h.runPackInstall).not.toHaveBeenCalled();
    }
  });

  it('a pack that fails to download (network) reports error, writes no marker and does not start the installer', async () => {
    const h = packHarness({});
    await startUpdater(h.deps);
    await h.finish({ ok: false, why: 'download' });
    expect(getUpdateStatus()).toMatchObject({ state: 'error', version: null });
    expect(h.files.has(MARKER)).toBe(false);
    expect(updater.getReadyUpdate()).toBeNull();
    expect(installNow(vi.fn())).toBe(false);
    expect(h.au.checkForUpdates).not.toHaveBeenCalled();
  });

  it('an aborted pack install reports error and does not start the installer or count a failure', async () => {
    const h = packHarness({});
    await startUpdater(h.deps);
    await h.finish({ ok: false, why: 'aborted' });
    expect(getUpdateStatus()).toMatchObject({ state: 'error', version: null });
    expect(h.au.checkForUpdates).not.toHaveBeenCalled();
    expect(h.files.has(FAILURES)).toBe(false);
  });

  it('a pack that cannot be installed on this machine (not a network failure) falls back to the installer in the same launch', async () => {
    for (const why of ['disk', 'hash', 'entry', 'verify', 'rename', 'io', 'manifest', 'worker-exit', 'worker-fork', 'something-new', undefined]) {
      const h = packHarness({});
      await startUpdater(h.deps);
      expect(h.au.checkForUpdates).not.toHaveBeenCalled(); // never two downloads at once
      await h.finish({ ok: false, why } as PackResult);
      expect(h.au.checkForUpdates, String(why)).toHaveBeenCalledTimes(1);
      expect(getUpdateStatus().state, String(why)).toBe('checking');
      // The installer path from here on: its download installs through quitAndInstall, never a pack switch.
      h.au.emit('update-available', { version: '0.2.1' });
      h.au.emit('update-downloaded', { version: '0.2.1' });
      expect(getUpdateStatus()).toMatchObject({ state: 'ready', version: '0.2.1' });
      expect(installNow(vi.fn())).toBe(true);
      expect(h.au.quitAndInstall).toHaveBeenCalledWith(true, true);
      expect(h.relaunch).not.toHaveBeenCalled();
      expect(h.files.has(CURRENT)).toBe(false);
      expect(h.files.has(FAILURES)).toBe(false); // only network failures are counted
    }
  });

  it('a runPackInstall that rejects falls back to the installer too', async () => {
    const h = packHarness({});
    h.runPackInstall.mockImplementation(() => Promise.reject(new Error('boom')));
    await startUpdater(h.deps);
    await h.flush();
    expect(h.au.checkForUpdates).toHaveBeenCalledTimes(1);
  });

  it('pack download failures are counted across launches; the third in a row takes the installer path', async () => {
    const files = new Map<string, string>();
    for (const n of [1, 2]) {
      const h = packHarness({ files });
      await startUpdater(h.deps);
      await h.finish({ ok: false, why: 'download' });
      expect(getUpdateStatus().state).toBe('error');
      expect(h.au.checkForUpdates).not.toHaveBeenCalled();
      expect(JSON.parse(files.get(FAILURES)!)).toEqual({ version: '0.2.1', count: n });
    }
    const third = packHarness({ files });
    await startUpdater(third.deps);
    await third.finish({ ok: false, why: 'download' });
    expect(JSON.parse(files.get(FAILURES)!)).toEqual({ version: '0.2.1', count: 3 });
    expect(third.au.checkForUpdates).toHaveBeenCalledTimes(1);
    expect(getUpdateStatus().state).toBe('checking');
    // A later launch goes straight to the installer: the pack is not even tried.
    const fourth = packHarness({ files });
    await startUpdater(fourth.deps);
    expect(fourth.runPackInstall).not.toHaveBeenCalled();
    expect(fourth.au.checkForUpdates).toHaveBeenCalledTimes(1);
  });

  it('the failure count resets for a different version and is removed when a pack installs', async () => {
    const files = new Map<string, string>([[FAILURES, JSON.stringify({ version: '0.2.0', count: 5 })]]);
    const h = packHarness({ files });
    await startUpdater(h.deps);
    expect(h.runPackInstall).toHaveBeenCalledTimes(1); // another version's count does not send this one to the installer
    await h.finish({ ok: false, why: 'download' });
    expect(JSON.parse(files.get(FAILURES)!)).toEqual({ version: '0.2.1', count: 1 });
    const ok = packHarness({ files });
    await startUpdater(ok.deps);
    await ok.finish({ ok: true });
    expect(getUpdateStatus().state).toBe('ready');
    expect(files.has(FAILURES)).toBe(false);
  });

  it('a failure file that cannot be read or written never breaks the flow (count 0, ignored)', async () => {
    const files = new Map<string, string>([[FAILURES, '{garbage']]);
    const h = packHarness({ files });
    const write = h.deps.fs.writeFileSync;
    h.deps.fs.writeFileSync = (p: string, v: string) => { if (p === FAILURES) throw new Error('EACCES'); write(p, v); };
    const rm = h.deps.fs.rmSync;
    h.deps.fs.rmSync = (p: string) => { if (p === FAILURES) throw new Error('EPERM'); rm(p); };
    await startUpdater(h.deps);
    expect(h.runPackInstall).toHaveBeenCalledTimes(1);
    await h.finish({ ok: false, why: 'download' });
    expect(getUpdateStatus().state).toBe('error');
    expect(h.au.checkForUpdates).not.toHaveBeenCalled();
    const ok = packHarness({ files });
    ok.deps.fs.rmSync = h.deps.fs.rmSync;
    await startUpdater(ok.deps);
    await ok.finish({ ok: true });
    expect(getUpdateStatus().state).toBe('ready');
  });

  it('installNow on a pack counts the attempt, writes current.json, releases the lock and relaunches without the install flag', async () => {
    const h = await packReady();
    let atRelaunch: unknown = null;
    h.relaunch.mockImplementation(() => {
      atRelaunch = { marker: JSON.parse(h.files.get(MARKER)!), current: JSON.parse(h.files.get(CURRENT)!), lock: h.releaseLock.mock.calls.length };
    });
    const onFailed = vi.fn();
    expect(installNow(onFailed)).toBe(true);
    expect(atRelaunch).toEqual({ marker: { version: '0.2.1', attempts: 1 }, current: { version: '0.2.1' }, lock: 1 });
    expect(h.relaunch).toHaveBeenCalledWith({ args: ['--foo'] });
    expect(h.quit).toHaveBeenCalledTimes(1);
    expect(h.au.quitAndInstall).not.toHaveBeenCalled();
    expect(installNow(onFailed)).toBe(false); // under way
    expect(onFailed).not.toHaveBeenCalled();
  });

  it('installNow on a pack: an attempt that cannot be counted is never made', async () => {
    const h = await packReady();
    const write = h.deps.fs.writeFileSync;
    h.deps.fs.writeFileSync = (p: string, v: string) => { if (p === MARKER) throw new Error('EACCES'); write(p, v); };
    const onFailed = vi.fn();
    expect(installNow(onFailed)).toBe(true);
    expect(onFailed).toHaveBeenCalledTimes(1);
    expect(h.files.has(CURRENT)).toBe(false);
    expect(h.relaunch).not.toHaveBeenCalled();
    expect(getUpdateStatus().state).toBe('ready');
  });

  it('installNow on a pack: current.json that cannot be written is a failed install (onFailed, no relaunch)', async () => {
    const h = await packReady();
    const write = h.deps.fs.writeFileSync;
    h.deps.fs.writeFileSync = (p: string, v: string) => { if (p === CURRENT) throw new Error('EPERM'); write(p, v); };
    const onFailed = vi.fn();
    expect(installNow(onFailed)).toBe(true);
    expect(onFailed).toHaveBeenCalledTimes(1);
    expect(h.relaunch).not.toHaveBeenCalled();
    expect(h.quit).not.toHaveBeenCalled();
    expect(JSON.parse(h.files.get(MARKER)!)).toEqual({ version: '0.2.1', attempts: 1 });
    vi.advanceTimersByTime(120_000);
    expect(onFailed).toHaveBeenCalledTimes(1);
    // The second failure uses the last try and retires the version.
    expect(installNow(onFailed)).toBe(true);
    expect(onFailed).toHaveBeenCalledTimes(2);
    expect(JSON.parse(h.files.get(SKIP)!)).toEqual({ version: '0.2.1' });
    expect(getUpdateStatus()).toMatchObject({ state: 'current', version: null });
  });

  it('installNow on a pack: still running after 15 s calls onFailed and clears current.json', async () => {
    const h = await packReady();
    const onFailed = vi.fn();
    expect(installNow(onFailed)).toBe(true);
    expect(h.files.has(CURRENT)).toBe(true);
    vi.advanceTimersByTime(15_000);
    expect(onFailed).toHaveBeenCalledTimes(1);
    expect(h.files.has(CURRENT)).toBe(false);
    expect(getUpdateStatus()).toMatchObject({ state: 'ready', version: '0.2.1' });
  });

  it('installNow from a running pack: a switch that did not happen points current.json back at the running pack', async () => {
    const h = packHarness({});
    Object.assign(h.deps, { boot: { packsDir: PACKS, builtIn: false, version: '0.2.0' } });
    await startUpdater(h.deps);
    await h.finish({ ok: true });
    expect(installNow(vi.fn())).toBe(true);
    expect(JSON.parse(h.files.get(CURRENT)!)).toEqual({ version: '0.2.1' });
    vi.advanceTimersByTime(15_000);
    expect(JSON.parse(h.files.get(CURRENT)!)).toEqual({ version: '0.2.0' });
  });

  it('restartToInstall with a pack ready switches in one relaunch', async () => {
    const h = await packReady();
    const app = { relaunch: vi.fn(), quit: vi.fn() };
    expect(updater.restartToInstall(app, ['ascent.exe', '--ascent-install', '--foo'])).toBe(true);
    expect(app.relaunch).toHaveBeenCalledTimes(1);
    expect(app.relaunch).toHaveBeenCalledWith({ args: ['--foo'] });
    expect(app.quit).toHaveBeenCalledTimes(1);
    expect(h.releaseLock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(h.files.get(MARKER)!)).toEqual({ version: '0.2.1', attempts: 1 });
    expect(JSON.parse(h.files.get(CURRENT)!)).toEqual({ version: '0.2.1' });
  });

  it('a skipped version is not offered as a pack', async () => {
    const files = new Map<string, string>([[SKIP, JSON.stringify({ version: '0.2.1' })]]);
    const h = packHarness({ files });
    await startUpdater(h.deps);
    expect(getUpdateStatus()).toMatchObject({ state: 'current', version: null });
    expect(h.runPackInstall).not.toHaveBeenCalled();
    expect(h.au.checkForUpdates).not.toHaveBeenCalled();
  });
});

describe('markStarted', () => {
  let dir: string;
  const realFs = createRequire(import.meta.url)('node:fs') as typeof import('node:fs');
  const os = createRequire(import.meta.url)('node:os') as typeof import('node:os');
  const ls = () => realFs.readdirSync(dir).sort();
  beforeEach(async () => {
    dir = realFs.mkdtempSync(path.join(os.tmpdir(), 'markstarted-'));
    for (const n of ['0.1.9', '0.2.0', '0.2.1', '0.2.2.partial']) realFs.mkdirSync(path.join(dir, n));
    realFs.writeFileSync(path.join(dir, 'download.tmp'), 'x');
    realFs.writeFileSync(path.join(dir, 'boot.json'), JSON.stringify({ version: '0.2.1', starts: 1 }));
    await startUpdater(harness({}).deps); // a clean launch: nothing ready
  });
  afterEach(() => realFs.rmSync(dir, { recursive: true, force: true }));

  it('markStarted clears the boot count and removes other packs', async () => {
    realFs.writeFileSync(path.join(dir, 'current.json'), JSON.stringify({ version: '0.2.1' }));
    await markStarted({ fs: realFs, env: {}, boot: { packsDir: dir, builtIn: false, version: '0.2.1' } });
    expect(ls()).toEqual(['0.2.1', 'current.json']);
  });

  it('built-in files keep no pack, and a no-packs launch touches nothing', async () => {
    await markStarted({ fs: realFs, env: {}, boot: { packsDir: dir, builtIn: true, version: '0.2.0' } });
    expect(ls()).toEqual([]);
    realFs.mkdirSync(path.join(dir, '0.2.1'));
    await markStarted({ fs: realFs, env: {}, boot: { packsDir: null, builtIn: true, version: '0.2.0' } });
    await markStarted({ fs: realFs, env: {}, boot: undefined });
    expect(ls()).toEqual(['0.2.1']);
    let p: Promise<string[]> | undefined;
    expect(() => { p = markStarted({ fs: { readdirSync: () => { throw new Error('x'); } }, boot: { packsDir: dir, builtIn: true, version: '0.2.0' } }); }).not.toThrow();
    await expect(p).resolves.toEqual([]);
  });

  it('markStarted keeps the pack that is downloaded and waiting to be installed', async () => {
    const files = new Map<string, string>([
      [path.join(PACKS, '0.2.2', 'pack-ok.json'), '{}'],
      [path.join(PACKS, '0.2.2', 'pack.json'), JSON.stringify(packJson('0.2.2'))],
    ]);
    const h = packHarness({ files, version: '0.2.1' }, packJson('0.2.2'));
    await startUpdater(h.deps);
    expect(getUpdateStatus()).toMatchObject({ state: 'ready', version: '0.2.2' });
    realFs.mkdirSync(path.join(dir, '0.2.2'));
    await markStarted({ fs: realFs, env: {}, boot: { packsDir: dir, builtIn: false, version: '0.2.1' } });
    expect(ls()).toEqual(['0.2.1', '0.2.2']);
  });

  it('markStarted never touches the work files of a pack install under way in this process', async () => {
    const h = packHarness({ version: '0.2.1' }, packJson('0.2.2'));
    await startUpdater(h.deps);
    expect(getUpdateStatus().state).toBe('downloading');
    await markStarted({ fs: realFs, env: {}, boot: { packsDir: dir, builtIn: false, version: '0.2.1' } });
    expect(ls()).toEqual(['0.2.1', '0.2.2.partial', 'download.tmp']);
  });

  it('a current.json left from before an installer update (not newer than the built-in build) is cleared', async () => {
    realFs.writeFileSync(path.join(dir, 'current.json'), JSON.stringify({ version: '0.2.1' }));
    await markStarted({ fs: realFs, env: {}, boot: { packsDir: dir, builtIn: true, version: '0.2.1' } });
    expect(ls()).toEqual([]);
    // A newer one whose folder is not a usable pack is cleared too: never a pointer to a folder this cleanup deletes.
    realFs.writeFileSync(path.join(dir, 'current.json'), JSON.stringify({ version: '0.3.0' }));
    await markStarted({ fs: realFs, env: {}, boot: { packsDir: dir, builtIn: true, version: '0.2.1' } });
    expect(ls()).toEqual([]);
  });

  /** Make `<dir>/<version>` a complete, usable pack for this runtime. */
  const layUsable = (version: string) => {
    realFs.mkdirSync(path.join(dir, version), { recursive: true });
    realFs.writeFileSync(path.join(dir, version, 'pack.json'), JSON.stringify(packJson(version)));
    realFs.writeFileSync(path.join(dir, version, 'pack-ok.json'), '{}');
  };

  it('F1 scenario A: a built-in launch (one boot.json hiccup) keeps a usable newer pack that current.json names, folder and pointer', async () => {
    layUsable('0.2.1');
    realFs.writeFileSync(path.join(dir, 'current.json'), JSON.stringify({ version: '0.2.1' }));
    await markStarted({ fs: realFs, env: {}, boot: { packsDir: dir, builtIn: true, version: '0.2.0' } });
    expect(ls()).toEqual(['0.2.1', 'current.json']);
    expect(realFs.existsSync(path.join(dir, '0.2.1', 'pack-ok.json'))).toBe(true);
  });

  it('F1: a pointer to a folder that is not a usable pack (incomplete, wrong runtime, skipped) is cleared, and the folder goes', async () => {
    const ud = realFs.mkdtempSync(path.join(os.tmpdir(), 'markstarted-ud-'));
    try {
      const cases: Array<[string, () => void, Record<string, unknown>]> = [
        ['no pack-ok.json', () => { layUsable('0.2.1'); realFs.rmSync(path.join(dir, '0.2.1', 'pack-ok.json')); }, {}],
        ['another runtime', () => { layUsable('0.2.1'); realFs.writeFileSync(path.join(dir, '0.2.1', 'pack.json'), JSON.stringify(packJson('0.2.1', RUNTIME + 1))); }, {}],
        ['skipped', () => { layUsable('0.2.1'); realFs.writeFileSync(path.join(ud, 'skipped-update.json'), JSON.stringify({ version: '0.2.1' })); }, { userData: ud }],
      ];
      for (const [name, arrange, extra] of cases) {
        arrange();
        realFs.writeFileSync(path.join(dir, 'current.json'), JSON.stringify({ version: '0.2.1' }));
        await markStarted({ fs: realFs, env: {}, boot: { packsDir: dir, builtIn: true, version: '0.2.0' }, ...extra });
        expect(ls(), name).toEqual([]);
      }
    } finally { realFs.rmSync(ud, { recursive: true, force: true }); }
  });

  it('F1 scenario B: a launch that cannot use packs (packsDir null: zip exe, ASCENT_NO_UPDATE) never touches the packs folder', async () => {
    layUsable('0.2.1');
    realFs.writeFileSync(path.join(dir, 'current.json'), JSON.stringify({ version: '0.2.1' }));
    const before = ls();
    await markStarted({ fs: realFs, env: {}, boot: { packsDir: null, builtIn: true, version: '0.2.0' } });
    expect(ls()).toEqual(before);
    expect(realFs.existsSync(path.join(dir, 'boot.json'))).toBe(true);
  });

  it('F4: a running pack that loaded the game is marked confirmed (pack-ran.json), once; the built-in files mark nothing', async () => {
    layUsable('0.2.1');
    await markStarted({ fs: realFs, env: {}, boot: { packsDir: dir, builtIn: false, version: '0.2.1' } });
    expect(realFs.readFileSync(path.join(dir, '0.2.1', 'pack-ran.json'), 'utf8')).toBe('{}');
    await markStarted({ fs: realFs, env: {}, boot: { packsDir: dir, builtIn: false, version: '0.2.1' } });
    expect(realFs.existsSync(path.join(dir, '0.2.1', 'pack-ran.json'))).toBe(true);
    realFs.rmSync(path.join(dir, '0.2.1', 'pack-ran.json'));
    realFs.writeFileSync(path.join(dir, 'current.json'), JSON.stringify({ version: '0.2.1' }));
    await markStarted({ fs: realFs, env: {}, boot: { packsDir: dir, builtIn: true, version: '0.2.0' } });
    expect(realFs.existsSync(path.join(dir, '0.2.1', 'pack-ran.json'))).toBe(false);
  });

  it('F8: pending-update.json alone (the feed has not answered: nothing ready yet) protects the downloaded pack it names', async () => {
    const h = harness({ marker: { version: '0.2.2' }, version: '0.2.1' });
    await startUpdater(h.deps); // no boot: the installer path, whose check never settles
    expect(updater.getReadyUpdate()).toBeNull();
    realFs.mkdirSync(path.join(dir, '0.2.2'));
    await markStarted({ fs: realFs, env: {}, boot: { packsDir: dir, builtIn: false, version: '0.2.1' } });
    expect(ls()).toEqual(['0.2.1', '0.2.2']);
  });

  it('returns at once: the boot count and a stale current.json go synchronously, the folders are removed asynchronously', async () => {
    realFs.writeFileSync(path.join(dir, 'current.json'), JSON.stringify({ version: '0.2.0' }));
    const done = markStarted({ fs: realFs, env: {}, boot: { packsDir: dir, builtIn: true, version: '0.2.1' } });
    expect(ls()).toEqual(['0.1.9', '0.2.0', '0.2.1', '0.2.2.partial', 'download.tmp']);
    await expect(done).resolves.toEqual([]);
    expect(ls()).toEqual([]);
  });

  it('what to keep is decided when markStarted is called, even if the install finishes before the removal', async () => {
    const h = packHarness({ version: '0.2.1' }, packJson('0.2.2'));
    await startUpdater(h.deps);
    const done = markStarted({ fs: realFs, env: {}, boot: { packsDir: dir, builtIn: false, version: '0.2.1' } });
    await h.finish({ ok: false, why: 'hash' }); // the install ends while the cleanup is still running
    await done;
    expect(ls()).toEqual(['0.2.1', '0.2.2.partial', 'download.tmp']);
  });

  it('a pack install waits for an old-pack cleanup that is still running', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const slowFs = {
      rmSync: () => {},
      readdirSync: () => ['download.tmp'],
      promises: { rm: async () => { await gate; } },
    };
    const done = markStarted({ fs: slowFs, env: {}, boot: { packsDir: PACKS, builtIn: true, version: '0.2.1' } });
    const h = packHarness({ version: '0.2.1' }, packJson('0.2.2'));
    const started = startUpdater(h.deps);
    await h.flush();
    expect(h.runPackInstall).not.toHaveBeenCalled();
    release();
    await done;
    await started;
    await h.flush();
    expect(h.runPackInstall).toHaveBeenCalledTimes(1);
  });
});
