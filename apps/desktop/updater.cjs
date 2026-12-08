/**
 * The shell's self-update. Two paths, chosen once per launch; only one of them ever downloads:
 *
 *   - PACK PATH (the usual one). The feed's `pack.json` names a newer version built for this RUNTIME: a utility process
 *     (packWorker.cjs) downloads, verifies and unpacks that game "pack" into the packs folder (packs.cjs, packShell.cjs,
 *     packInstall.cjs) while the main process only relays its progress. Install Update then writes `current.json` and
 *     relaunches; the boot file (boot.cjs) starts the app from the new pack. electron-updater's check is NOT started
 *     while the pack path runs.
 *   - INSTALLER PATH (the fallback). Packs are not usable in this launch (no packs folder), `pack.json` is unreachable or
 *     malformed, or it names a different runtime (a new Electron or other installer-only change): electron-updater
 *     (generic provider on GitHub Releases) downloads `ASCENT-Setup.exe` and Install Update runs it SILENTLY
 *     (`quitAndInstall(true, true)`: no installer window) with a relaunch.
 *   - A PACK THAT CANNOT BE INSTALLED falls back to the installer path. A failure that is this machine failing to
 *     install it (disk space, a hash or unpack fault, a rename antivirus holds past ~30 s, the worker dying) ends the
 *     pack path and starts the installer path IN THE SAME LAUNCH (the pack has stopped downloading, so the two never
 *     download at once). A network failure ('download') only reports 'error', but is counted across launches in
 *     `pack-failures.json` ({ version, count }; another version resets it, success removes it); the third in a row
 *     takes the installer path, and so does every later launch for that version.
 *   A `pack.json` for this runtime that is NOT newer than the running build means this build is the newest: 'current',
 *   and the installer is not started either (with the same runtime it could add nothing).
 *
 * Updates install ONLY WHEN THE PLAYER ASKS, from the launcher, never by themselves and never mid-session:
 *   - Every launch checks AT ONCE and downloads quietly (never heavy work on the main process, so it can never hitch a
 *     frame). Each status change goes to `deps.onStatus` and is readable with `getUpdateStatus` ('checking', 'current',
 *     'downloading', 'ready', ...). When a download finishes, `pending-update.json` ({ version, attempts? }) is written
 *     in userData and the state becomes 'ready'. A pack already unpacked by an earlier launch (complete by the same test
 *     boot uses: packs.cjs completePack) is 'ready' at once.
 *   - The launcher's Install Update button calls `installNow`: it counts the attempt in the marker BEFORE acting, then
 *     installs (pack: current.json + relaunch; installer: quitAndInstall). If the app is still running 15 s later, the
 *     install step fails, or the updater emits 'error', the caller's `onFailed` runs once (the launcher lets the player
 *     in); a pack switch that did not quit also takes its current.json back. 2 tries per version; a version that used
 *     them up is skipped (`skipped-update.json`) until a strictly newer one ships, so a failing install can never trap
 *     the player. Never shows an error itself.
 *   - A download pending from an earlier session is NOT installed at launch: its marker stays (it carries the attempt
 *     count), the check re-runs, the download re-validates (or the pack is found unpacked) and the state becomes 'ready'.
 *   - The first launch on the version a marker names is a finished install: `justInstalled` reports it for this launch
 *     and the marker is dropped. (Boot sets the app version to the pack's, so `app.getVersion()` is the RUNNING version.)
 *   - `restartToInstall` (the in-game "restart and install" notice): with a pack ready it switches at once (the same
 *     counted install, one relaunch); with an installer update ready it relaunches with `--ascent-install`, which makes
 *     the next launch's launcher start the install as soon as the update is ready.
 *   - `markStarted` (the running game loaded): clears the pack boot count, marks a running pack confirmed
 *     (`pack-ran.json`), and removes every pack folder but the running one, one waiting to be installed, and (on the
 *     built-in files) a still-usable pack that current.json names; any other current.json is cleared.
 *
 * OFF unless every one of these holds (`updatesAllowed`): UPDATES_ENABLED, a packaged app, not the smoke test,
 * ASCENT_NO_UPDATE !== '1', and `resources/app-update.yml` exists. electron-builder writes that file only for the NSIS
 * install, so the hand-packaged zip exe (`npm run release:desktop`) can never self-update. Off: state 'off', nothing else.
 *
 * The feed is `.../releases/latest/download` (electron-updater reads it from app-update.yml); `ASCENT_UPDATE_URL`
 * overrides both paths' feed (testing only). Every side effect is injectable so `updater.test.ts` drives this with fakes
 * and fake timers.
 */
const path = require('node:path');
const { parse, isNewer } = require('./semver.cjs');
const { UPDATES_ENABLED, updatesAllowed } = require('./updateGate.cjs');
const { RUNTIME } = require('./runtime.cjs');
const { validPackJson, completePack, usablePack, readCurrent, clearCurrent, clearStarts } = require('./packs.cjs');
const { writeCurrent, confirmPack, cleanPacks } = require('./packShell.cjs');

const MARKER_FILE = 'pending-update.json';
const SKIP_FILE = 'skipped-update.json';
/** Consecutive pack DOWNLOAD failures (network) of one version, across launches: { version, count }. */
const FAILURES_FILE = 'pack-failures.json';
/** That many download failures in a row of one version, and the installer path takes over for it. */
const MAX_PACK_DOWNLOAD_FAILURES = 3;
/** Pack failures that are not this machine failing to install the pack: never a reason to try the installer. */
const PACK_RETRY_LATER = new Set(['download', 'aborted']);
/** After quitAndInstall / the pack relaunch the app should be gone within moments; if it is still here, it did not start. */
const QUIT_WATCHDOG_MS = 15_000;
/** Install tries per pending version (the first + one retry). A version that used them up is skipped. */
const MAX_INSTALL_ATTEMPTS = 2;
/** The relaunch flag that makes the next launch install the downloaded update at once. */
const INSTALL_FLAG = '--ascent-install';
/** The release feed (GitHub's "latest release" download path) and the versioned path a pack zip is fetched from. */
const FEED_URL = 'https://github.com/kcodea/ascent/releases/latest/download';
const RELEASE_URL = 'https://github.com/kcodea/ascent/releases/download';
const PACK_ZIP = 'ASCENT-pack.zip';
/** pack.json lists every file (about 9,600: 1.5-2 MB), so a slow link needs time; a timeout costs a 556 MB installer. */
const PACK_JSON_TIMEOUT_MS = 30_000;

/**
 * What a launch does with the marker it finds (pure):
 *   'none'          no usable marker
 *   'justInstalled' it names the running version: an install finished (report it once, drop the marker)
 *   'stale'         it names an older version (drop it)
 *   'skipped'       a newer version already in the skip file (drop it)
 *   'exhausted'     a newer version whose install attempts ran out (write the skip, drop the marker)
 *   'pending'       a newer version still to install (KEEP it: it carries the attempt count)
 * `marker.attempts` is written just before each install; if the install then fails after the app quit (Defender, a
 * locked file, a full disk, a pack that will not start), the next launch still runs the OLD version and sees the count.
 * `skip` (optional, from skipped-update.json): a version whose install already failed twice; only a strictly newer
 * one is installed.
 */
function classifyMarker(marker, current, skip = null) {
  if (!marker || typeof marker.version !== 'string' || !parse(marker.version)) return 'none';
  if (isNewer(current, marker.version)) return 'stale';
  if (!isNewer(marker.version, current)) return 'justInstalled';
  if (isSkipped(marker.version, skip)) return 'skipped';
  return attemptsExhausted(marker) ? 'exhausted' : 'pending';
}

function attemptsExhausted(marker) {
  return (Number(marker?.attempts) || 0) >= MAX_INSTALL_ATTEMPTS;
}

/** True when `version` is the skipped one (or older). A garbage/missing skip skips nothing. */
function isSkipped(version, skip) {
  if (!skip || typeof skip.version !== 'string' || !parse(skip.version)) return false;
  return !isNewer(version, skip.version);
}

/** A pack.json this launch can act on: well formed, and its version exactly canonical (it names a folder). */
function usablePackJson(x) {
  return validPackJson(x) && x.version === x.version.trim() && !x.version.startsWith('v');
}

/** Default `fetchJson`: GET with redirects followed, no cache, a 30 s timeout; rejects on a non-2xx answer. */
async function fetchJsonDefault(url) {
  const res = await fetch(url, { redirect: 'follow', cache: 'no-store', signal: AbortSignal.timeout(PACK_JSON_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/**
 * Default `runPackInstall`: run packWorker.cjs (bundled beside main.cjs) in a utility process. Never rejects; an exit
 * before the worker's `done` message is a failed install ('worker-exit').
 */
function forkPackInstall({ dir, pack, zipUrl, onProgress }) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (r) => { if (!settled) { settled = true; resolve(r); } };
    try {
      const child = require('electron').utilityProcess.fork(path.join(__dirname, 'packWorker.cjs'));
      child.on('message', (m) => {
        if (m?.type === 'progress') onProgress(m.percent);
        else if (m?.type === 'done') finish(m.ok ? { ok: true } : { ok: false, why: String(m.why), detail: m.detail });
      });
      child.on('exit', (code) => finish({ ok: false, why: 'worker-exit', detail: `code ${code}` }));
      child.postMessage({ dir, pack, zipUrl });
    } catch (e) {
      finish({ ok: false, why: 'worker-fork', detail: String(e?.message ?? e) });
    }
  });
}

/**
 * The version downloaded and ready to install this launch (null = none). The game asks for it
 * (`ascent:get-update-ready`, main.cjs) when its notice mounts, because a one-shot push is lost when it fires before
 * the game is listening (owner 2026-11-09, R-UPDATE-NOTICE-SEEN-01).
 */
let readyVersion = null;
function getReadyUpdate() { return readyVersion; }

/**
 * Where this launch's update check stands (R-UPDATE-CHECK-LOADING-01):
 * 'off' (no updater here), 'checking', 'current' (up to date, or only a skipped version is offered), 'downloading'
 * (a newer `version`, `percent` 0-100), 'ready' (downloaded: `installNow` will install it) or 'error' (the check
 * failed; say nothing). `justInstalled` names the version this launch finished installing (null = none); it holds for
 * the whole launch.
 * @typedef {{ state: 'off'|'checking'|'current'|'downloading'|'ready'|'error', version: string|null, percent: number, justInstalled: string|null }} UpdateStatus
 */
/** @type {UpdateStatus} */
let status = { state: 'off', version: null, percent: 0, justInstalled: null };
function getUpdateStatus() { return { ...status }; }

/** This launch's install routine (set by startUpdater when the updater runs; null when it is off). */
let installImpl = null;
/** This launch's pack path: { dir, installing (the version being unpacked, or null) }; null on the installer path. */
let packPath = null;
/** The old-pack cleanup started by markStarted, while it runs: a pack install waits for it (its delete list is fixed at
 *  markStarted, so a leftover download.tmp / <version>.partial could be mid-delete while a new install writes it). */
let cleanupRun = null;
/** Reads the version pending-update.json names (set by startUpdater; null before it ran). */
let readPendingVersion = null;
/** userData (set by startUpdater when the updater runs): markStarted reads the skip file there. */
let userDataDir = null;

/**
 * The launcher's Install Update click. Does nothing and returns false unless the state is 'ready' (and no install is
 * already under way). Otherwise counts the attempt in the marker, installs (pack: current.json and a relaunch;
 * installer: `quitAndInstall(true, true)`), and returns true; `onFailed` runs once if the app is still running after
 * QUIT_WATCHDOG_MS, the install step fails, or the updater emits 'error'.
 * @param {() => void} onFailed
 */
function installNow(onFailed) {
  return installImpl ? installImpl(onFailed) : false;
}

/**
 * The in-game "restart and install" click. Does nothing unless an update is downloaded. A pack: the same counted
 * install as `installNow` (one relaunch straight into the pack). An installer update: relaunch with INSTALL_FLAG (never
 * doubled) so the next launch's launcher installs it as soon as it is ready again, then quit. Returns whether it ran.
 * @param {{ relaunch(o: { args: string[] }): void, quit(): void }} app
 * @param {string[]} [argv] the current process arguments (process.argv: the exe, then its arguments)
 */
function restartToInstall(app, argv = process.argv) {
  if (!readyVersion) return false;
  if (packPath) return installImpl ? installImpl(() => {}, { app, argv }) : false;
  const args = argv.slice(1).filter((a) => a !== INSTALL_FLAG);
  args.push(INSTALL_FLAG);
  app.relaunch({ args });
  app.quit();
  return true;
}

/**
 * The running game loaded (its start is confirmed): clear the pack boot count, mark a running pack confirmed
 * (`pack-ran.json`: boot then never skips it for a few unlucky starts), and remove every pack folder except the running
 * pack and one downloaded and waiting to be installed (ready now, or named by pending-update.json). A pack install
 * under way in this process keeps its work files. On the built-in files (a fresh install, an installer update, or a
 * pack boot skipped this once), a current.json naming a still-usable pack (the same test boot uses) keeps that pack,
 * pointer and folder; a current.json naming anything else is cleared, so it never points at a folder this deletes.
 * No-op when packs are not in use in this launch (`boot.packsDir` null). Never throws.
 * Everything but the removal runs synchronously (what to keep is fixed at this call); the folders are removed in the
 * background (cleanPacks, async), so the main process never blocks on a big delete. The returned promise (the names
 * that could not be removed) is for tests; callers may ignore it. It never rejects.
 * @param {{ fs?: object, env?: object, userData?: string|null, boot?: { packsDir?: string|null, builtIn?: boolean, version?: string } }} [o]
 * @returns {Promise<string[]>}
 */
function markStarted({ fs = require('node:fs'), boot = globalThis.__ascentBoot, userData = userDataDir } = {}) {
  try {
    const dir = boot?.packsDir;
    if (!dir) return Promise.resolve([]);
    clearStarts(fs, dir);
    const keep = [];
    if (boot.builtIn) {
      const named = readCurrent(fs, dir);
      if (named) {
        const usable = usablePack({ fs, dir, builtInVersion: boot.version, runtime: RUNTIME, isNewer, userData });
        if (usable) keep.push(usable.version); else clearCurrent(fs, dir);
      }
    } else if (boot.version) {
      keep.push(boot.version);
      confirmPack(fs, path.join(dir, boot.version));
    }
    if (readyVersion) keep.push(readyVersion);
    try { const pending = readPendingVersion?.(); if (pending) keep.push(pending); } catch { /* no pending marker */ }
    if (packPath?.installing) keep.push(packPath.installing, `${packPath.installing}.partial`, 'download.tmp');
    const run = cleanPacks({ fs, dir, keep }).catch(() => []);
    cleanupRun = run;
    void run.then(() => { if (cleanupRun === run) cleanupRun = null; });
    return run;
  } catch { /* cleanup is retried on the next start; it never blocks the game */ }
  return Promise.resolve([]);
}

/**
 * Called at app-ready, ONCE per process (its autoUpdater listeners are never removed). Creates no window and never
 * installs by itself.
 * @param {object} deps
 * @param {import('electron').App} deps.app
 * @param {(status: UpdateStatus) => void} [deps.onStatus] every status change (a snapshot)
 * Injectable for tests: autoUpdater, fs, env, resourcesPath, fetchJson(url), runPackInstall({ dir, pack, zipUrl,
 * onProgress }), boot (default globalThis.__ascentBoot), releaseLock (default app.releaseSingleInstanceLock), argv.
 */
async function startUpdater(deps) {
  readyVersion = null;
  installImpl = null;
  packPath = null;
  readPendingVersion = null;
  userDataDir = null;
  status = { state: 'off', version: null, percent: 0, justInstalled: null };
  const { app } = deps;
  const fs = deps.fs ?? require('node:fs');
  const env = deps.env ?? process.env;
  const resourcesPath = deps.resourcesPath ?? process.resourcesPath;
  const onStatus = typeof deps.onStatus === 'function' ? deps.onStatus : () => {};
  const fetchJson = deps.fetchJson ?? fetchJsonDefault;
  const runPackInstall = deps.runPackInstall ?? forkPackInstall;
  const boot = 'boot' in deps ? deps.boot : globalThis.__ascentBoot;
  const releaseLock = deps.releaseLock ?? (() => app.releaseSingleInstanceLock());
  const argv = deps.argv ?? process.argv;
  let log = () => {};
  /** Set the status (whatever it was) and report it, if it changed. */
  const publish = (next) => {
    const prev = status;
    status = { ...next, justInstalled: status.justInstalled };
    if (JSON.stringify(prev) === JSON.stringify(status)) return;
    try { onStatus({ ...status }); } catch (e) { log('warn', `onStatus threw: ${e}`); }
  };

  const hasUpdateConfig = !!resourcesPath && fs.existsSync(path.join(resourcesPath, 'app-update.yml'));
  if (!updatesAllowed({ isPackaged: app.isPackaged, env, hasUpdateConfig })) {
    try { onStatus({ ...status }); } catch { /* the caller's problem; the updater is off either way */ }
    return;
  }

  const userData = app.getPath('userData');
  userDataDir = userData;
  const markerPath = path.join(userData, MARKER_FILE);
  const logPath = path.join(userData, 'updater.log');
  log = (level, msg) => {
    const line = `${new Date().toISOString()} [${level}] ${msg}\n`;
    try { fs.appendFileSync(logPath, line); } catch { /* logging must never break launch */ }
  };
  const clearMarker = () => { try { fs.rmSync(markerPath, { force: true }); } catch (e) { log('warn', `clear marker: ${e}`); } };
  const readMarker = () => (fs.existsSync(markerPath) ? JSON.parse(fs.readFileSync(markerPath, 'utf8')) : null);
  readPendingVersion = () => readMarker()?.version ?? null;

  let marker = null;
  try { marker = readMarker(); } catch (e) { log('warn', `bad marker: ${e}`); }
  // R11: a version whose install failed twice is skipped until a strictly newer one ships (stops the try/try cycle).
  const skipPath = path.join(userData, SKIP_FILE);
  let skip = null;
  try { if (fs.existsSync(skipPath)) skip = JSON.parse(fs.readFileSync(skipPath, 'utf8')); } catch (e) { log('warn', `bad skip file: ${e}`); }
  if (!skip || typeof skip !== 'object') skip = null;
  const writeSkip = (version) => {
    skip = { version };
    log('warn', `install of ${version} failed ${MAX_INSTALL_ATTEMPTS} times; skipping it until a newer version ships`);
    try { fs.writeFileSync(skipPath, JSON.stringify(skip)); } catch (e) { log('error', `write skip: ${e}`); }
  };

  const current = app.getVersion();
  const kind = classifyMarker(marker, current, skip);
  if (kind === 'pending') {
    log('info', `pending ${marker.version} (attempts ${Number(marker.attempts) || 0}); re-checking, the launcher installs it on request`);
  } else if (marker) {
    log('info', `dropping marker ${JSON.stringify(marker)} (${kind}, running ${current})`);
    if (kind === 'justInstalled') status = { ...status, justInstalled: current };
    if (kind === 'exhausted') writeSkip(marker.version);
    clearMarker();
  }

  let autoUpdater;
  try {
    autoUpdater = deps.autoUpdater ?? require('electron-updater').autoUpdater;
    autoUpdater.logger = { info: (m) => log('info', m), warn: (m) => log('warn', m), error: (m) => log('error', m), debug: () => {} };
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = false; // install only when the player asks, never on a plain quit
    if (env.ASCENT_UPDATE_URL) autoUpdater.setFeedURL({ provider: 'generic', url: env.ASCENT_UPDATE_URL });
  } catch (e) {
    log('error', `updater init failed: ${e}`);
    // Any other marker was already handled above; a pending one keeps its attempt count for a later launch.
    try { onStatus({ ...status }); } catch { /* ignore */ }
    return;
  }
  const check = () => {
    try {
      // checkForUpdates rejects AND emits 'error' on failure; the listener handles it, so swallow the rejection.
      void Promise.resolve(autoUpdater.checkForUpdates()).catch((e) => log('warn', `check: ${e?.message ?? e}`));
    } catch (e) { log('warn', `check threw: ${e}`); }
  };

  // A status never moves off 'ready' by itself: a late event must not hide a downloaded update. (Only a failed
  // install that retires the version moves it, through `publish`.)
  const setStatus = (next) => { if (status.state !== 'ready') publish(next); };

  /** A finished download (either path): record it in the marker and report 'ready'. */
  const recordDownload = (info) => {
    const version = String(info?.version ?? '');
    if (isSkipped(version, skip)) { log('info', `downloaded ${version}, but it is skipped (install failed twice); ignoring`); return; }
    if (skip) { log('info', `${version} is newer than skipped ${skip.version}; clearing the skip`); skip = null; try { fs.rmSync(skipPath, { force: true }); } catch (e) { log('warn', `clear skip: ${e}`); } }
    log('info', `downloaded ${version}; ready to install`);
    // The same version as a marker already on disk keeps its install-attempt count; a different version starts fresh.
    let next = { version };
    try {
      const prev = readMarker();
      if (prev && prev.version === version && Number(prev.attempts) > 0) next = { version, attempts: Number(prev.attempts) };
    } catch { /* unreadable marker: start fresh */ }
    // A download that cannot be recorded cannot be installed safely (no attempt count): report 'error' for this
    // launch so the launcher lets the player in at once instead of waiting out the download stall.
    try { fs.writeFileSync(markerPath, JSON.stringify(next)); } catch (e) {
      log('error', `write marker: ${e}`);
      setStatus({ state: 'error', version: null, percent: 0 });
      return;
    }
    readyVersion = version;
    setStatus({ state: 'ready', version, percent: 100 });
  };

  /** Pack path install: point current.json at the pack and relaunch into it (boot starts it). Throws on failure. */
  const switchToPack = (version, target) => {
    writeCurrent(fs, packPath.dir, version);
    try { releaseLock(); } catch (e) { log('warn', `release lock: ${e}`); }
    target.app.relaunch({ args: target.argv.slice(1).filter((a) => a !== INSTALL_FLAG) });
    target.app.quit();
  };

  // NB quitAndInstall NEVER throws on failure in electron-updater 6.x: it emits 'error' and returns (BaseUpdater.install),
  // or spawns the installer and returns true. So failure is detected by that 'error' or by the watchdog.
  let installFail = null; // set while an install is under way
  installImpl = (onFailed, target = { app, argv }) => {
    if (status.state !== 'ready' || !readyVersion || installFail) return false;
    const version = readyVersion;
    let attempts = 1;
    try {
      const prev = readMarker();
      if (prev && prev.version === version) attempts = (Number(prev.attempts) || 0) + 1;
    } catch { /* unreadable marker: this is the first counted attempt */ }
    // Count the attempt BEFORE acting: if the install fails after we are gone, the next launch sees it. An attempt
    // that cannot be counted is never made: an uncounted install that fails after quitting would repeat every
    // launch (the 2-try cap never triggers) while the launcher holds Enter for the install. So let the player in;
    // it uses no try, writes no skip, and the state stays 'ready' for a later click.
    try { fs.writeFileSync(markerPath, JSON.stringify({ version, attempts })); } catch (e) {
      log('error', `write attempt: ${e}; not installing`);
      try { onFailed(); } catch (err) { log('warn', `onFailed threw: ${err}`); }
      return true;
    }
    const pack = !!packPath;
    log('info', `installing ${version} (attempt ${attempts}); ${pack ? 'switching to the pack' : 'quitAndInstall'}`);
    let watchdog = null;
    installFail = (why) => {
      installFail = null;
      clearTimeout(watchdog);
      log('warn', `install of ${version} did not start (${why}); keeping the attempt-counted marker`);
      // A pack switch that did not happen takes current.json back, so a later plain restart does not switch silently.
      // Running from a pack: point back at THAT pack (clearing would drop the player to the older built-in copy and
      // the next cleanup would delete the pack they were happily running).
      if (pack) {
        try {
          if (boot && !boot.builtIn && boot.version) writeCurrent(fs, packPath.dir, boot.version);
          else clearCurrent(fs, packPath.dir);
        } catch (e) { log('warn', `restore current.json: ${e}`); }
      }
      if (attempts >= MAX_INSTALL_ATTEMPTS) {
        writeSkip(version);
        clearMarker();
        readyVersion = null;
        publish({ state: 'current', version: null, percent: 0 });
      }
      try { onFailed(); } catch (e) { log('warn', `onFailed threw: ${e}`); }
    };
    watchdog = setTimeout(() => installFail?.(`still running after ${pack ? 'the relaunch' : 'quitAndInstall'}`), QUIT_WATCHDOG_MS);
    if (pack) {
      try { switchToPack(version, target); } catch (e) { installFail?.(`pack switch failed: ${e}`); }
    } else {
      try { autoUpdater.quitAndInstall(true, true); } catch (e) { installFail?.(`quitAndInstall threw: ${e}`); }
    }
    return true;
  };

  autoUpdater.on('error', (e) => {
    if (installFail) { installFail(`error: ${e?.message ?? e}`); return; }
    log('warn', `updater: ${e?.message ?? e}`);
    setStatus({ state: 'error', version: null, percent: 0 });
  });
  autoUpdater.on('update-not-available', () => setStatus({ state: 'current', version: null, percent: 0 }));
  autoUpdater.on('update-available', (info) => {
    const version = String(info?.version ?? '');
    // A skipped version (its install failed twice) is never offered: to the player this build is the newest usable one.
    setStatus(isSkipped(version, skip) ? { state: 'current', version: null, percent: 0 } : { state: 'downloading', version, percent: 0 });
  });
  autoUpdater.on('download-progress', (p) => {
    if (status.state === 'downloading') publish({ ...status, percent: Math.max(0, Math.min(100, Number(p?.percent) || 0)) });
  });
  autoUpdater.on('update-downloaded', recordDownload);
  publish({ state: 'checking', version: null, percent: 0 });

  // Choose the path. Packs unusable in this launch: the installer, without even asking for pack.json.
  const dir = boot?.packsDir ?? null;
  if (!dir) { check(); return; }
  const feed = (env.ASCENT_UPDATE_URL || FEED_URL).replace(/\/+$/, '');
  let pack = null;
  try {
    const got = await fetchJson(`${feed}/pack.json`);
    if (usablePackJson(got)) pack = got; else log('warn', 'pack.json is malformed; using the installer');
  } catch (e) { log('warn', `pack.json: ${e?.message ?? e}; using the installer`); }
  if (!pack || pack.runtime !== RUNTIME) {
    if (pack) log('info', `pack ${pack.version} is for runtime ${pack.runtime}, this is ${RUNTIME}; using the installer`);
    check();
    return;
  }
  // Same runtime from here on: the installer could add nothing the pack does not, so it starts only when this machine
  // cannot install the pack (toInstaller, below), after the pack path has stopped.
  if (!isNewer(pack.version, current) || isSkipped(pack.version, skip)) {
    log('info', `pack ${pack.version}: nothing to install (running ${current}${skip ? `, skipped ${skip.version}` : ''})`);
    publish({ state: 'current', version: null, percent: 0 });
    return;
  }

  const version = pack.version;
  // Consecutive download failures of this version (network), across launches. Unreadable = none; never breaks the flow.
  const failuresPath = path.join(userData, FAILURES_FILE);
  const failures = () => {
    try {
      const f = JSON.parse(fs.readFileSync(failuresPath, 'utf8'));
      return f && f.version === version && Number.isFinite(f.count) && f.count > 0 ? f.count : 0;
    } catch { return 0; }
  };
  const clearFailures = () => { try { fs.rmSync(failuresPath, { force: true }); } catch (e) { log('warn', `clear pack failures: ${e}`); } };
  /** The pack path is over for this launch: the installer path (electron-updater) takes over. Nothing else downloads now. */
  const toInstaller = (why) => {
    log('warn', `pack ${version}: ${why}; using the installer`);
    packPath = null;
    publish({ state: 'checking', version: null, percent: 0 });
    check();
  };
  if (completePack({ fs, root: path.join(dir, version), version, runtime: RUNTIME })) {
    log('info', `pack ${version} is already unpacked`);
    packPath = { dir, installing: null };
    clearFailures();
    recordDownload({ version });
    return;
  }
  if (failures() >= MAX_PACK_DOWNLOAD_FAILURES) { toInstaller(`its download failed ${MAX_PACK_DOWNLOAD_FAILURES} times in a row`); return; }
  packPath = { dir, installing: null };
  const zipUrl = env.ASCENT_UPDATE_URL ? `${feed}/${PACK_ZIP}` : `${RELEASE_URL}/v${version}/${PACK_ZIP}`;
  log('info', `downloading pack ${version} from ${zipUrl}`);
  publish({ state: 'downloading', version, percent: 0 });
  const thisPack = packPath;
  thisPack.installing = version;
  const onProgress = (p) => {
    if (status.state === 'downloading') publish({ ...status, percent: Math.max(0, Math.min(100, Number(p) || 0)) });
  };
  if (cleanupRun) { try { await cleanupRun; } catch { /* the cleanup never rejects */ } }
  let result;
  try {
    result = runPackInstall({ dir, pack, zipUrl, onProgress });
  } catch (e) {
    result = { ok: false, why: 'worker-fork', detail: String(e?.message ?? e) };
  }
  void Promise.resolve(result)
    .catch((e) => ({ ok: false, why: 'worker', detail: String(e?.message ?? e) }))
    .then((r) => {
      thisPack.installing = null;
      if (r?.ok) { clearFailures(); recordDownload({ version }); return; }
      const why = r?.why ?? 'unknown';
      log('error', `pack ${version} install failed: ${why}${r?.detail ? ` (${r.detail})` : ''}`);
      // This machine cannot install the pack (disk, antivirus, a bad unpack, a worker fault): the installer, now.
      if (!PACK_RETRY_LATER.has(why)) { toInstaller(`it cannot be installed here (${why})`); return; }
      if (why === 'download') {
        const count = failures() + 1;
        try { fs.writeFileSync(failuresPath, JSON.stringify({ version, count })); } catch (e) { log('warn', `write pack failures: ${e}`); }
        if (count >= MAX_PACK_DOWNLOAD_FAILURES) { toInstaller(`its download failed ${count} times in a row`); return; }
      }
      setStatus({ state: 'error', version: null, percent: 0 });
    });
}

module.exports = {
  UPDATES_ENABLED, MAX_INSTALL_ATTEMPTS, QUIT_WATCHDOG_MS, INSTALL_FLAG,
  isNewer, classifyMarker, isSkipped, updatesAllowed,
  startUpdater, getReadyUpdate, getUpdateStatus, installNow, restartToInstall, markStarted,
};
