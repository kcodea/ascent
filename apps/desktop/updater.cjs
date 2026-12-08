/**
 * The shell's self-update (electron-updater, generic provider on GitHub Releases).
 *
 * Updates install ONLY WHEN THE PLAYER ASKS, from the launcher, never by themselves and never mid-session:
 *   - Every launch checks for a newer release AT ONCE and downloads it quietly (main process only, so it can never
 *     hitch a frame). Each status change goes to `deps.onStatus` and is readable with `getUpdateStatus`
 *     ('checking', 'current', 'downloading', 'ready', ...). When a download finishes, `pending-update.json`
 *     ({ version, attempts? }) is written in userData and the state becomes 'ready'.
 *   - The launcher's Install Update button calls `installNow`: it counts the attempt in the marker BEFORE quitting,
 *     then `quitAndInstall` (non-silent: NSIS shows its own progress window) with a relaunch. If the app is still
 *     running 15 s later, or the updater emits 'error', the caller's `onFailed` runs once (the launcher lets the
 *     player in). 2 tries per version; a version that used them up is skipped (`skipped-update.json`) until a
 *     strictly newer one ships, so a failing installer can never trap the player. Never shows an error itself.
 *   - A download pending from an earlier session is NOT installed at launch: its marker stays (it carries the
 *     attempt count), the check re-runs, the cached download re-validates and the state becomes 'ready' again.
 *   - The first launch on the version a marker names is a finished install: `justInstalled` reports it for this
 *     launch and the marker is dropped, so the next launch does not report it again.
 *   - `restartToInstall` (the in-game "restart and install" notice) relaunches with `--ascent-install`, which makes
 *     the next launch's launcher start the install as soon as the update is ready.
 *
 * OFF unless every one of these holds (`updatesAllowed`): UPDATES_ENABLED, a packaged app, not the smoke test,
 * ASCENT_NO_UPDATE !== '1', and `resources/app-update.yml` exists. electron-builder writes that file only for the NSIS
 * install, so the hand-packaged zip exe (`npm run release:desktop`) can never self-update. Off: state 'off', nothing else.
 *
 * The feed comes from app-update.yml (`.../releases/latest/download`); `ASCENT_UPDATE_URL` overrides it (testing only).
 * Every side effect is injectable so `updater.test.ts` drives this with fakes and fake timers.
 */
const path = require('node:path');

/** One switch for the whole updater (a Steam build flips it: Steam updates the game itself). */
const UPDATES_ENABLED = true;
const MARKER_FILE = 'pending-update.json';
const SKIP_FILE = 'skipped-update.json';
/** After quitAndInstall the app should be gone within moments; if it is still here, the install did not start. */
const QUIT_WATCHDOG_MS = 15_000;
/** Install tries per pending version (the first + one retry). A version that used them up is skipped. */
const MAX_INSTALL_ATTEMPTS = 2;
/** The relaunch flag that makes the next launch install the downloaded update at once. */
const INSTALL_FLAG = '--ascent-install';

/** Parse `1.2.3-pre.4` (leading `v` tolerated). Null when it is not a semver. */
function parse(v) {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(String(v ?? '').trim());
  if (!m) return null;
  return { nums: [Number(m[1]), Number(m[2]), Number(m[3])], pre: m[4] ? m[4].split('.') : [] };
}

/** Semver precedence: true when `a` is strictly newer than `b`. A pre-release sorts before its release. */
function isNewer(a, b) {
  const x = parse(a);
  const y = parse(b);
  if (!x || !y) return false;
  for (let i = 0; i < 3; i++) if (x.nums[i] !== y.nums[i]) return x.nums[i] > y.nums[i];
  if (!x.pre.length || !y.pre.length) return !x.pre.length && y.pre.length > 0;
  for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
    const p = x.pre[i];
    const q = y.pre[i];
    if (p === undefined) return false; // fewer identifiers = lower precedence
    if (q === undefined) return true;
    if (p === q) continue;
    const pn = /^\d+$/.test(p);
    const qn = /^\d+$/.test(q);
    if (pn && qn) return Number(p) > Number(q);
    if (pn !== qn) return !pn; // numeric identifiers sort below alphanumeric ones
    return p > q;
  }
  return false;
}

/**
 * What a launch does with the marker it finds (pure):
 *   'none'          no usable marker
 *   'justInstalled' it names the running version: an install finished (report it once, drop the marker)
 *   'stale'         it names an older version (drop it)
 *   'skipped'       a newer version already in the skip file (drop it)
 *   'exhausted'     a newer version whose install attempts ran out (write the skip, drop the marker)
 *   'pending'       a newer version still to install (KEEP it: it carries the attempt count)
 * `marker.attempts` is written just before each quitAndInstall; if the installer then fails after the app quit
 * (Defender, a locked file, a full disk), the next launch still runs the OLD version and sees the count.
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

/** The R8 gate. */
function updatesAllowed({ isPackaged, env, hasUpdateConfig }) {
  return UPDATES_ENABLED && !!isPackaged && env.ASCENT_SMOKE !== '1' && env.ASCENT_NO_UPDATE !== '1' && !!hasUpdateConfig;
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

/**
 * The launcher's Install Update click. Does nothing and returns false unless the state is 'ready' (and no install is
 * already under way). Otherwise counts the attempt in the marker, calls `quitAndInstall(false, true)`, and returns
 * true; `onFailed` runs once if the app is still running after QUIT_WATCHDOG_MS or the updater emits 'error'.
 * @param {() => void} onFailed
 */
function installNow(onFailed) {
  return installImpl ? installImpl(onFailed) : false;
}

/**
 * The in-game "restart and install" click: relaunch with INSTALL_FLAG (never doubled) so the next launch's launcher
 * installs the update as soon as it is ready again, then quit. Does nothing unless an update is downloaded.
 * Returns whether it ran.
 * @param {{ relaunch(o: { args: string[] }): void, quit(): void }} app
 * @param {string[]} [argv] the current process arguments (process.argv: the exe, then its arguments)
 */
function restartToInstall(app, argv = process.argv) {
  if (!readyVersion) return false;
  const args = argv.slice(1).filter((a) => a !== INSTALL_FLAG);
  args.push(INSTALL_FLAG);
  app.relaunch({ args });
  app.quit();
  return true;
}

/**
 * Called at app-ready, ONCE per process (its autoUpdater listeners are never removed). Creates no window and never
 * installs by itself.
 * @param {object} deps
 * @param {import('electron').App} deps.app
 * @param {(status: UpdateStatus) => void} [deps.onStatus] every status change (a snapshot)
 * Injectable for tests: autoUpdater, fs, env, resourcesPath.
 */
async function startUpdater(deps) {
  readyVersion = null;
  installImpl = null;
  status = { state: 'off', version: null, percent: 0, justInstalled: null };
  const { app } = deps;
  const fs = deps.fs ?? require('node:fs');
  const env = deps.env ?? process.env;
  const resourcesPath = deps.resourcesPath ?? process.resourcesPath;
  const onStatus = typeof deps.onStatus === 'function' ? deps.onStatus : () => {};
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
  const markerPath = path.join(userData, MARKER_FILE);
  const logPath = path.join(userData, 'updater.log');
  log = (level, msg) => {
    const line = `${new Date().toISOString()} [${level}] ${msg}\n`;
    try { fs.appendFileSync(logPath, line); } catch { /* logging must never break launch */ }
  };
  const clearMarker = () => { try { fs.rmSync(markerPath, { force: true }); } catch (e) { log('warn', `clear marker: ${e}`); } };
  const readMarker = () => (fs.existsSync(markerPath) ? JSON.parse(fs.readFileSync(markerPath, 'utf8')) : null);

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

  /** A finished download: record it in the marker and report 'ready'. */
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

  // NB quitAndInstall NEVER throws on failure in electron-updater 6.x: it emits 'error' and returns (BaseUpdater.install),
  // or spawns the installer and returns true. So failure is detected by that 'error' or by the watchdog.
  let installFail = null; // set while an install is under way
  installImpl = (onFailed) => {
    if (status.state !== 'ready' || !readyVersion || installFail) return false;
    const version = readyVersion;
    let attempts = 1;
    try {
      const prev = readMarker();
      if (prev && prev.version === version) attempts = (Number(prev.attempts) || 0) + 1;
    } catch { /* unreadable marker: this is the first counted attempt */ }
    // Count the attempt BEFORE quitting: if the installer fails after we are gone, the next launch sees it. An attempt
    // that cannot be counted is never made: an uncounted installer that fails after quitting would repeat every
    // launch (the 2-try cap never triggers) while the launcher holds Enter for the install. So let the player in;
    // it uses no try, writes no skip, and the state stays 'ready' for a later click.
    try { fs.writeFileSync(markerPath, JSON.stringify({ version, attempts })); } catch (e) {
      log('error', `write attempt: ${e}; not installing`);
      try { onFailed(); } catch (err) { log('warn', `onFailed threw: ${err}`); }
      return true;
    }
    log('info', `installing ${version} (attempt ${attempts}); quitAndInstall`);
    let watchdog = null;
    installFail = (why) => {
      installFail = null;
      clearTimeout(watchdog);
      log('warn', `install of ${version} did not start (${why}); keeping the attempt-counted marker`);
      if (attempts >= MAX_INSTALL_ATTEMPTS) {
        writeSkip(version);
        clearMarker();
        readyVersion = null;
        publish({ state: 'current', version: null, percent: 0 });
      }
      try { onFailed(); } catch (e) { log('warn', `onFailed threw: ${e}`); }
    };
    watchdog = setTimeout(() => installFail?.('still running after quitAndInstall'), QUIT_WATCHDOG_MS);
    try { autoUpdater.quitAndInstall(false, true); } catch (e) { installFail?.(`quitAndInstall threw: ${e}`); }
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
  check();
}

module.exports = {
  UPDATES_ENABLED, MAX_INSTALL_ATTEMPTS, QUIT_WATCHDOG_MS, INSTALL_FLAG,
  isNewer, classifyMarker, isSkipped, updatesAllowed,
  startUpdater, getReadyUpdate, getUpdateStatus, installNow, restartToInstall,
};
