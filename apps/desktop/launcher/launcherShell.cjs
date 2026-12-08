'use strict';

/**
 * The desktop launcher's controller (main process). Two windows:
 *   - the LAUNCHER: a small frameless page in front (launcher.html, its own sandboxed preload);
 *   - the GAME: the real game window, created at once and HELD invisible behind the launcher while it boots
 *     (transparent, opacity 0, click-through, off the taskbar, not focusable; see the plan's "Spike result":
 *     a never-shown window boots hollow and hitches on reveal, a shown-but-transparent one does not).
 *
 * It relays the game's loading progress, news and "loaded" to the launcher, folds them with the updater's status
 * into one LauncherInput, asks `launcherView` what to show, and pushes `launcher:state` when that changes. On Enter it
 * runs the hand-off: the game covers itself with the light, the game window is revealed fullscreen, the launcher
 * closes, the game recedes the light. After that the game window is the app, exactly as without a launcher.
 *
 * Trust: every IPC message is checked against the sender (the current game window's webContents, or the launcher's),
 * numbers and news are cleaned by launcherInput.cjs, click messages carry nothing and are honoured only when the
 * current view offers that button. Bundled into main.cjs by esbuild, so page files are found through
 * `deps.launcherDir`, never `__dirname`.
 */

const path = require('node:path');
const T = require('./launchTiming.cjs');
const { launcherView } = require('./launcherView.cjs');
const { cleanProgress, cleanNews } = require('./launcherInput.cjs');

const TICK_MS = 1000;
/** Show the launcher this long after its page loaded if ready-to-show never came. */
const SHOW_FALLBACK_MS = 3000;
const UPDATE_STATES = ['off', 'checking', 'current', 'downloading', 'ready', 'error'];
const MAX_VERSION = 40;

const finite = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const versionText = (v) => (typeof v === 'string' && v !== '' ? v.slice(0, MAX_VERSION) : null);

/** The one zoom factor that fits 1280x720 into the work area; never above 1. */
function fitZoom(workArea) {
  const z = Math.min(1, finite(workArea && workArea.width) / T.WIDTH, finite(workArea && workArea.height) / T.HEIGHT);
  return Number.isFinite(z) && z > 0 ? z : 1;
}

/** Hold a game window invisible behind the launcher: shown (so it boots for real) but see-through and inert. */
function holdGameWindow(win) {
  win.setOpacity(0);
  win.setIgnoreMouseEvents(true);
  win.setSkipTaskbar(true);
  win.setFocusable(false);
  win.showInactive();
}

/** The swap: the held window becomes the game window exactly as today's ready-to-show leaves it. */
function revealGameWindow(win, fullscreen) {
  win.setOpacity(1);
  win.setIgnoreMouseEvents(false);
  win.setSkipTaskbar(false);
  win.setFocusable(true);
  if (fullscreen && !win.isFullScreen()) win.setFullScreen(true);
  win.show();
  win.focus();
}

function freshLoad(at) {
  return { done: 0, total: 0, loaded: false, failed: false, lastProgressAt: at };
}

/**
 * @param {object} deps see the task brief; plus optional `fullscreen` (default true; false in the launcher smoke),
 *   `autoEnter` (launcher smoke: click Enter as soon as it lights), `icon`, `onLauncherWindow(win)` and
 *   `onState(state)` (smoke observers).
 */
function createLauncherShell(deps) {
  const { BrowserWindow, ipcMain, screen, app, updater } = deps;
  const fullscreen = deps.fullscreen !== false;
  const clock = () => finite(deps.now());

  let opened = false;
  let launcherWin = null;
  let gameWin = null;
  let tick = null;
  let handedOff = false; // the swap ran: the game window is the app now
  let enteredReported = false;
  let startedAt = 0;
  let load = freshLoad(0);
  let update = { state: 'off', version: null, percent: 0, percentMovedAt: 0 };
  let justInstalled = null;
  let installing = false;
  let installFailed = false;
  let installRun = 0;
  let resumable = false;
  let enterLatched = false;
  let autoInstallPending = deps.autoInstall === true;
  let news = [];
  let view = null;
  let lastPushed = '';
  /** The launch under way: { lightFull, lightOn, timer }, or null. */
  let launch = null;

  const alive = (w) => !!w && !w.isDestroyed();
  const fromLauncher = (e) => !handedOff && alive(launcherWin) && !!e && e.sender === launcherWin.webContents;
  const fromGame = (e) => alive(gameWin) && !!e && e.sender === gameWin.webContents;
  const send = (win, channel, payload) => {
    if (!alive(win)) return;
    try { win.webContents.send(channel, payload); } catch { /* a window going away mid-send */ }
  };

  function readUpdate() {
    let s = null;
    try { s = updater.getUpdateStatus(); } catch { s = null; }
    s = s && typeof s === 'object' ? s : {};
    const state = UPDATE_STATES.includes(s.state) ? s.state : 'off';
    const percent = Math.max(0, Math.min(100, finite(s.percent)));
    const moved = state !== update.state || percent !== update.percent;
    update = { state, version: versionText(s.version), percent, percentMovedAt: moved ? clock() : update.percentMovedAt };
    justInstalled = versionText(s.justInstalled);
  }

  function currentState() {
    return {
      version: String(deps.version ?? ''),
      view,
      news,
      timing: { chargeMs: T.CHARGE_MS, rippleMs: T.RIPPLE_MS, reducedFadeMs: T.REDUCED_FADE_MS, light: T.LIGHT },
      replay: deps.replay === true,
    };
  }

  /** Facts -> view -> push (only on change). Also the latch, the smoke's auto-Enter and the relaunch's auto-install. */
  function recompute() {
    if (!opened || handedOff) return;
    view = launcherView({
      now: clock(), startedAt, load: { ...load }, update: { ...update },
      installing, installFailed, justInstalled, resumable, enterLatched,
    });
    if (view.enter === 'lit') enterLatched = true;
    const state = currentState();
    const text = JSON.stringify(state);
    if (text !== lastPushed) {
      lastPushed = text;
      send(launcherWin, 'launcher:state', state);
      if (typeof deps.onState === 'function') deps.onState(state);
    }
    if (autoInstallPending && view.install === 'lit' && !launch) {
      autoInstallPending = false;
      startInstall();
    } else if (deps.autoEnter === true && view.enter === 'lit' && !launch) {
      startLaunch();
    }
  }

  function stopTick() {
    if (tick !== null) deps.clearInterval(tick);
    tick = null;
  }

  // -- the game window ------------------------------------------------------------------------------------------
  function createHeldGame() {
    const win = deps.createGameWindow({ behindLauncher: true });
    gameWin = win;
    load = freshLoad(clock());
    resumable = false;
    holdGameWindow(win);
    // A transparent window shown later than the launcher sits above it in the z-order: put the launcher back on top.
    if (alive(launcherWin) && launcherWin.isVisible()) {
      launcherWin.moveTop();
      launcherWin.focus();
    }
    win.on('closed', () => {
      if (gameWin !== win) return;
      gameWin = null;
      gameDied();
    });
    win.webContents.on('render-process-gone', () => { if (gameWin === win) gameDied(); });
    win.webContents.on('did-fail-load', (_e, code, _desc, _url, isMainFrame) => {
      // -3 is ERR_ABORTED (a navigation replaced by another); a sub-frame failing is not the game failing.
      if (gameWin === win && isMainFrame !== false && code !== -3) gameDied();
    });
  }

  /** Close the game window on purpose (its 'closed' is then not a failure). */
  function destroyGame() {
    const win = gameWin;
    gameWin = null;
    if (alive(win)) win.destroy();
  }

  function gameDied() {
    if (handedOff) return; // after the swap, main.cjs's crash handling owns the game window
    if (launch) {
      cancelLaunch();
      send(launcherWin, 'launcher:abort-launch');
    }
    load = { ...load, failed: true };
    recompute();
  }

  // -- the launch -------------------------------------------------------------------------------------------------
  function cancelLaunch() {
    if (launch && launch.timer !== null) deps.clearTimeout(launch.timer);
    launch = null;
  }

  function startLaunch() {
    if (launch || handedOff || installing || !view || view.enter !== 'lit' || !alive(gameWin)) return;
    launch = { lightFull: false, lightOn: false, timer: null };
    send(gameWin, 'ascent:enter', { light: T.LIGHT, recedeMs: T.RECEDE_MS, reducedFadeMs: T.REDUCED_FADE_MS });
    launch.timer = deps.setTimeout(onLightFull, T.CHARGE_MS + T.RIPPLE_MS + T.LIGHT_FULL_GRACE_MS);
  }

  function onLightFull() {
    if (!launch || launch.lightFull) return;
    launch.lightFull = true;
    if (launch.timer !== null) deps.clearTimeout(launch.timer);
    launch.timer = null;
    if (launch.lightOn) swap();
    else launch.timer = deps.setTimeout(swap, T.LIGHT_ON_GRACE_MS);
  }

  function onLightOn() {
    if (!launch || launch.lightOn) return;
    launch.lightOn = true;
    if (launch.lightFull) swap();
  }

  function swap() {
    if (!launch) return;
    const game = gameWin;
    if (!alive(game)) { gameDied(); return; } // aborts the launch and offers Try again
    cancelLaunch();
    handedOff = true;
    stopTick();
    revealGameWindow(game, fullscreen);
    const launcher = launcherWin;
    launcherWin = null;
    if (alive(launcher)) launcher.close();
    send(game, 'ascent:recede');
  }

  // -- installing -------------------------------------------------------------------------------------------------
  function startInstall() {
    if (installing || launch || handedOff) return;
    const run = ++installRun;
    installing = true;
    installFailed = false;
    load = freshLoad(clock());
    resumable = false;
    recompute();
    destroyGame();
    let failed = false;
    const onFailed = () => {
      if (failed || run !== installRun || handedOff) return;
      failed = true;
      installing = false;
      installFailed = true;
      if (!alive(launcherWin)) return; // the app is on its way out
      createHeldGame();
      recompute();
    };
    let started = false;
    try { started = updater.installNow(onFailed) === true; } catch { started = false; }
    if (!started) onFailed();
  }

  function tryAgain() {
    if (!view || !view.load.tryAgain || installing || launch) return;
    enterLatched = false;
    destroyGame();
    createHeldGame();
    recompute();
  }

  // -- IPC ----------------------------------------------------------------------------------------------------------
  function registerIpc() {
    ipcMain.handle('launcher:get-state', (e) => (fromLauncher(e) ? currentState() : null));
    ipcMain.on('launcher:minimise', (e) => { if (fromLauncher(e)) launcherWin.minimize(); });
    ipcMain.on('launcher:close', (e) => { if (fromLauncher(e)) launcherWin.close(); });
    ipcMain.on('launcher:install', (e) => { if (fromLauncher(e) && view && view.install === 'lit') startInstall(); });
    ipcMain.on('launcher:enter', (e) => { if (fromLauncher(e)) startLaunch(); });
    ipcMain.on('launcher:light-full', (e) => { if (fromLauncher(e)) onLightFull(); });
    ipcMain.on('launcher:try-again', (e) => { if (fromLauncher(e)) tryAgain(); });

    ipcMain.on('ascent:load-progress', (e, done, total) => {
      if (!fromGame(e) || handedOff || load.loaded || load.failed) return;
      const p = cleanProgress(done, total);
      if (!p) return;
      if (p.done !== load.done) load.lastProgressAt = clock();
      load = { ...load, done: p.done, total: p.total };
      recompute();
    });
    ipcMain.on('ascent:loaded', (e, payload) => {
      if (!fromGame(e) || handedOff || load.failed) return;
      load = { ...load, loaded: true, lastProgressAt: clock() };
      resumable = !!(payload && typeof payload === 'object' && payload.resumable);
      recompute();
    });
    ipcMain.on('ascent:news', (e, raw) => {
      if (!fromGame(e) || handedOff) return;
      news = cleanNews(raw, deps.distDir, deps.fs);
      recompute();
    });
    ipcMain.on('ascent:light-on', (e) => { if (fromGame(e)) onLightOn(); });
    ipcMain.on('ascent:entered', (e) => {
      if (!fromGame(e) || !handedOff || enteredReported) return;
      enteredReported = true;
      if (typeof deps.onEntered === 'function') deps.onEntered();
    });
  }

  // -- the launcher window ----------------------------------------------------------------------------------------
  function createLauncher() {
    const zoom = fitZoom(screen.getPrimaryDisplay().workArea);
    const win = new BrowserWindow({
      width: Math.round(T.WIDTH * zoom),
      height: Math.round(T.HEIGHT * zoom),
      useContentSize: true,
      center: true,
      frame: false,
      resizable: false,
      maximizable: false,
      fullscreenable: false,
      show: false,
      backgroundColor: T.BACKGROUND,
      title: 'ASCENT',
      ...(deps.icon ? { icon: deps.icon } : {}),
      webPreferences: {
        preload: path.join(deps.launcherDir, 'launcherPreload.cjs'),
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        // The zoom is the page's DEFAULT, set here: a setZoomFactor before the first paint suppresses ready-to-show
        // (measured, Electron 44), and the window would never appear.
        zoomFactor: zoom,
      },
    });
    launcherWin = win;
    win.webContents.on('will-navigate', (e) => e.preventDefault());
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    let shown = false;
    let showFallback = null;
    const showLauncher = () => {
      if (showFallback !== null) deps.clearTimeout(showFallback);
      showFallback = null;
      if (shown || !alive(win) || handedOff) return;
      shown = true;
      win.show();
      win.focus();
      // Chromium remembers a zoom per origin across launches; this display's zoom wins (now safe: it has painted).
      win.webContents.setZoomFactor(zoom);
    };
    win.once('ready-to-show', showLauncher);
    // Never a launcher that does not appear: if ready-to-show is lost, show it shortly after the page has loaded.
    win.webContents.once('did-finish-load', () => {
      if (!shown && showFallback === null) showFallback = deps.setTimeout(showLauncher, SHOW_FALLBACK_MS);
    });
    win.on('closed', () => {
      if (showFallback !== null) deps.clearTimeout(showFallback);
      showFallback = null;
      if (launcherWin === win) launcherWin = null;
      if (handedOff) return; // the hand-off closed it: the game window is the app
      cancelLaunch();
      stopTick();
      destroyGame();
      app.quit();
    });
    if (typeof deps.onLauncherWindow === 'function') deps.onLauncherWindow(win);
    void Promise.resolve(win.loadFile(path.join(deps.launcherDir, 'launcher.html'))).catch(() => { /* did-fail-load */ });
  }

  function open() {
    if (opened) return;
    opened = true;
    startedAt = clock();
    load = freshLoad(startedAt);
    readUpdate();
    update.percentMovedAt = startedAt;
    registerIpc();
    createLauncher();
    createHeldGame();
    tick = deps.setInterval(recompute, TICK_MS);
    recompute();
  }

  /** A second launch of the app: bring the visible window forward. */
  function focus() {
    let target = handedOff ? gameWin : launcherWin;
    if (!alive(target) && handedOff && typeof BrowserWindow.getAllWindows === 'function') {
      target = BrowserWindow.getAllWindows().find((w) => !w.isDestroyed()) || null;
    }
    if (!alive(target)) return;
    if (target.isMinimized()) target.restore();
    target.show();
    target.focus();
  }

  function onUpdateStatus() {
    if (!opened || handedOff) return;
    readUpdate();
    recompute();
  }

  return { open, focus, onUpdateStatus, entered: () => handedOff };
}

module.exports = { createLauncherShell, fitZoom, holdGameWindow, revealGameWindow };
