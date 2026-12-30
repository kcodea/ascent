'use strict';

/**
 * The desktop launcher's controller (main process). Two windows:
 *   - the LAUNCHER: a small frameless page in front (launcherWindow.cjs: launcher.html with its own sandboxed preload);
 *   - the GAME: the real game window, created at once and HELD invisible behind the launcher while it boots. It is a
 *     normal window with the normal options (gameWindowOptions.cjs), shown but held by opacity 0, click-through, off
 *     the taskbar and not focusable (see the plan's "Spike result": a never-shown window boots hollow and hitches on
 *     reveal; a shown, opacity-held one does not).
 *
 * It relays the game's loading progress, news and "loaded" to the launcher, folds them with the updater's status
 * into one LauncherInput, asks `launcherView` what to show, and pushes `launcher:state` when that changes. On Enter it
 * runs the hand-off: the game covers itself with the light, the game window is revealed fullscreen, the launcher
 * closes, the game recedes the light. After that the game window is the app, exactly as without a launcher. If the
 * launcher itself cannot be kept on screen, the player is let straight into the game (never a ghost process).
 *
 * Trust: every IPC message is checked against the sender (the current game window's webContents, or the launcher's),
 * numbers and news are cleaned by launcherInput.cjs, click messages carry nothing and are honoured only when the
 * current view offers that button. Bundled into main.cjs by esbuild, so page files are found through
 * `deps.launcherDir`, never `__dirname`.
 */

const T = require('./launchTiming.cjs');
const { launcherView } = require('./launcherView.cjs');
const { cleanProgress, cleanNews, cleanNotes, cleanFriends } = require('./launcherInput.cjs');
const { createLauncherWindow, fitZoom } = require('./launcherWindow.cjs');
const { MAJOR_UPDATE } = require('./majorUpdate.cjs');
const { isFullscreen, setFullscreen } = require('../fullscreen.cjs');

const TICK_MS = 1000;
const UPDATE_STATES = ['off', 'checking', 'current', 'downloading', 'ready', 'error'];
const MAX_VERSION = 40;

const finite = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const versionText = (v) => (typeof v === 'string' && v !== '' ? v.slice(0, MAX_VERSION) : null);

/** Hold a game window invisible behind the launcher: shown (so it boots for real) but invisible (opacity 0) and inert. */
function holdGameWindow(win) {
  win.setOpacity(0);
  win.setIgnoreMouseEvents(true);
  win.setSkipTaskbar(true);
  win.setFocusable(false);
  win.showInactive();
}

/**
 * The swap: the held window becomes the game window exactly as today's ready-to-show leaves it. It is raised above the
 * taskbar first: a plain fullscreen reveal showed the taskbar over the light for about 100 ms (Task 11's real capture)
 * until Windows noticed the new fullscreen window. `handOff` drops it back to a normal window after TOP_HOLD_MS.
 */
function raiseGameWindow(win, fullscreen) {
  win.setAlwaysOnTop(true, 'screen-saver');
  if (fullscreen && !isFullscreen(win)) setFullscreen(win, true);
}

function revealGameWindow(win, fullscreen) {
  raiseGameWindow(win, fullscreen);
  win.setOpacity(1);
  win.setIgnoreMouseEvents(false);
  win.setSkipTaskbar(false);
  win.setFocusable(true);
  if (fullscreen && !isFullscreen(win)) setFullscreen(win, true);
  win.show();
  win.focus();
}

/** Call an optional hook from main.cjs. These signals must never break the launcher. */
function callHook(fn) {
  if (typeof fn !== 'function') return;
  try { fn(); } catch { /* a failing hook is never the launcher's problem */ }
}

function freshLoad(at) {
  return { done: 0, total: 0, loaded: false, failed: false, lastProgressAt: at };
}

/**
 * @param {object} deps see the task brief; plus optional `fullscreen` (default true; false in the launcher smoke),
 *   `autoEnter` (launcher smoke: click Enter as soon as it lights), `icon`, `onLauncherWindow(win)` and
 *   `onState(state)` (smoke observers), and `openExternal(url)` (the system browser; without it there is no parchment).
 */
function createLauncherShell(deps) {
  const { BrowserWindow, ipcMain, app, updater } = deps;
  const fullscreen = deps.fullscreen !== false;
  const clock = () => finite(deps.now());
  const canOpenMajor = !!MAJOR_UPDATE && typeof deps.openExternal === 'function';

  let opened = false;
  let launcherWin = null;
  let gameWin = null;
  let tick = null;
  let handedOff = false; // the game window is the app now (the swap ran, or the launcher was lost)
  let closing = false; // the player closed the launcher before entering: the app is quitting
  let enteredReported = false;
  let gameLoadedReported = false; // onGameLoaded is called once, the first time the game page has really loaded
  let loadFailureSeen = false; // the launcher ever showed its load-failed state (failed OR stalled): never reset by Try again
  let launcherLost = false; // the launcher page failed: its window is dropped by us, not closed by the player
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
  let notes = [];
  let friends = null;
  let view = null;
  let lastPushed = '';
  /** The launch under way: { fading, timer, fade }, or null. `timer` waits for the game to say it is covered; `fade`
   *  is the interval stepping the game window's opacity. */
  let launch = null;

  const alive = (w) => !!w && !w.isDestroyed();
  const fromLauncher = (e) => !handedOff && !closing && alive(launcherWin) && !!e && e.sender === launcherWin.webContents;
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
      notes,
      friends,
      major: canOpenMajor ? { name: MAJOR_UPDATE.name } : null,
      timing: { fadeMs: T.FADE_MS, reducedFadeMs: T.REDUCED_FADE_MS, light: T.LIGHT },
      replay: deps.replay === true,
    };
  }

  /** Facts -> view -> push (only on change). Also the latch, the smoke's auto-Enter and the relaunch's auto-install. */
  function recompute() {
    if (!opened || handedOff || closing) return;
    view = launcherView({
      now: clock(), startedAt, load: { ...load }, update: { ...update },
      installing, installFailed, justInstalled, resumable, enterLatched,
    });
    if (view.load.tryAgain) loadFailureSeen = true;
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
    // A window shown later than the launcher sits above it in the z-order: put the launcher back on top.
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
    // A main-frame navigation after the first one is the page loading again (a reload): it is not ready any more.
    let navigations = 0;
    win.webContents.on('did-navigate', () => {
      navigations += 1;
      if (navigations > 1 && gameWin === win) gameReloaded();
    });
  }

  /** Close the game window on purpose (its 'closed' is then not a failure). */
  function destroyGame() {
    const win = gameWin;
    gameWin = null;
    if (alive(win)) win.destroy();
  }

  function abortLaunch() {
    if (!launch) return;
    const fading = launch.fading;
    cancelLaunch();
    if (fading) unfade();
    send(launcherWin, 'launcher:abort-launch');
  }

  function gameDied() {
    if (handedOff || closing) return; // after the hand-off, main.cjs's crash handling owns the game window
    abortLaunch();
    load = { ...load, failed: true };
    recompute();
  }

  function gameReloaded() {
    if (handedOff || closing) return;
    abortLaunch();
    load = freshLoad(clock());
    resumable = false;
    enterLatched = false;
    recompute();
  }

  // -- the launch -------------------------------------------------------------------------------------------------
  function cancelLaunch() {
    if (launch && launch.timer !== null) deps.clearTimeout(launch.timer);
    if (launch && launch.fade !== null) deps.clearInterval(launch.fade);
    launch = null;
  }

  /** Put a half-faded game window back as it is held (the launch was aborted mid-fade). */
  function unfade() {
    if (!alive(gameWin)) return;
    try {
      gameWin.setOpacity(0);
      gameWin.setAlwaysOnTop(false);
    } catch { /* a window going away */ }
  }

  /** Start the launch; false when it is refused (no launch was created). */
  function startLaunch() {
    if (launch || handedOff || closing || installing || !view || view.enter !== 'lit' || !alive(gameWin)) return false;
    launch = { fading: false, timer: null, fade: null };
    send(gameWin, 'ascent:enter', { light: T.LIGHT, recedeMs: T.RECEDE_MS, reducedFadeMs: T.REDUCED_FADE_MS });
    launch.timer = deps.setTimeout(beginFade, T.LIGHT_ON_GRACE_MS);
    return true;
  }

  function reducedMotion() {
    try { return typeof deps.reducedMotion === 'function' && deps.reducedMotion() === true; } catch { return false; }
  }

  /**
   * The whole screen fades to black (owner 2026-12-08: "i want the whole screen to fade to black, not just the
   * launcher"): the game window, by now a solid black page, is raised over everything (the launcher and the taskbar
   * included) while still see-through and click-through, and its window opacity is stepped from 0 to 1. At the end
   * the swap makes it the app.
   */
  function beginFade() {
    if (!launch || launch.fading) return;
    if (launch.timer !== null) deps.clearTimeout(launch.timer);
    launch.timer = null;
    if (!alive(gameWin)) { gameDied(); return; }
    launch.fading = true;
    try { raiseGameWindow(gameWin, fullscreen); } catch { swap(); return; }
    const win = gameWin;
    const duration = reducedMotion() ? T.REDUCED_FADE_MS : T.FADE_MS;
    const startedAt = clock();
    launch.fade = deps.setInterval(() => {
      if (!launch) return;
      if (!alive(win)) { gameDied(); return; }
      const t = duration > 0 ? (clock() - startedAt) / duration : 1;
      if (t >= 1) { swap(); return; }
      // Ease in and out, so the dark neither snaps on nor lands hard.
      try { win.setOpacity(t * t * (3 - 2 * t)); } catch { /* a window going away: the next step sees it */ }
    }, T.FADE_STEP_MS);
  }

  /**
   * The page's Enter click. The page has already locked its buttons, so a refusal (Enter not lit by our latest view,
   * installing, the game window gone) must tell it to unlock, or it would sit there dead for good.
   * A duplicate Enter during a live launch changes nothing. (Closing / handed off: fromLauncher already dropped it.)
   */
  function onEnterClicked() {
    if (launch) return;
    if (!startLaunch()) send(launcherWin, 'launcher:abort-launch');
  }

  /** The game says it is covered in black: the screen fade can start. */
  function onLightOn() {
    beginFade();
  }

  /**
   * Reveal the game window and make it the app; false (nothing handed off) if the reveal threw. `dropLauncher`: close the
   * launcher normally, or destroy it (its renderer is gone).
   */
  function handOff(game, dropLauncher = 'close', holdMs = 0) {
    try { revealGameWindow(game, fullscreen); } catch { return false; }
    deps.setTimeout(() => { if (alive(game)) game.setAlwaysOnTop(false); }, T.TOP_HOLD_MS);
    handedOff = true;
    stopTick();
    const launcher = launcherWin;
    launcherWin = null;
    if (alive(launcher)) {
      if (dropLauncher === 'close' && typeof launcher.hide === 'function') {
        // Hidden now, closed a little later: closing it at once cut the Enter sound it is still playing.
        launcher.hide();
        deps.setTimeout(() => { if (alive(launcher)) launcher.close(); }, T.LAUNCHER_LINGER_MS);
      } else {
        launcher[dropLauncher]();
      }
    }
    // The Enter Ascent fade rests on black for a moment (owner 2026-12-08: "hold on the black for just a moment before
    // fading back out to the menu"); letting the player in directly does not wait.
    if (holdMs > 0) deps.setTimeout(() => send(game, 'ascent:recede'), holdMs);
    else send(game, 'ascent:recede');
    return true;
  }

  function swap() {
    if (!launch) return;
    if (!alive(gameWin)) { gameDied(); return; } // aborts the launch and offers Try again
    cancelLaunch();
    if (handOff(gameWin, 'close', T.BLACK_HOLD_MS)) return;
    // The reveal threw: the game window is unusable. Drop it; the launcher stays (its close still quits) with Try again.
    destroyGame();
    send(launcherWin, 'launcher:abort-launch');
    load = { ...load, failed: true };
    recompute();
  }

  /**
   * The launcher page failed twice (launcherWindow.cjs): the player came to play, so let them straight into the game,
   * as the normal path would show it (the game treats a recede without an enter as "let the player in"). With no
   * usable game window left, quit.
   */
  function enterDirectly() {
    if (handedOff || closing) return;
    cancelLaunch();
    launcherLost = true;
    // A held window whose load already failed is not a usable game: never reveal it (that would be a dead page).
    if (alive(gameWin) && load.failed) destroyGame();
    if (alive(gameWin) && handOff(gameWin, 'destroy')) return;
    if (alive(launcherWin)) launcherWin.destroy(); // its 'closed' quits the app
  }

  // -- installing -------------------------------------------------------------------------------------------------
  function startInstall() {
    if (installing || launch || handedOff || closing) return;
    const run = ++installRun;
    installing = true;
    installFailed = false;
    load = freshLoad(clock());
    resumable = false;
    recompute();
    destroyGame();
    let failed = false;
    const onFailed = () => {
      if (failed || run !== installRun || handedOff || closing) return;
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
    ipcMain.on('launcher:enter', (e) => { if (fromLauncher(e)) onEnterClicked(); });
    // The parchment: always our own address, never one the page sends.
    ipcMain.on('launcher:open-major', (e) => { if (fromLauncher(e) && canOpenMajor) callHook(() => deps.openExternal(MAJOR_UPDATE.url)); });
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
      // Handed off but not entered yet: the recede may have been sent before the page listened (the launcher was lost
      // while the game was still parsing). The page is listening now, so say it again; its recede handling is idempotent.
      if (handedOff && fromGame(e) && !enteredReported) {
        // A launcher-lost hand-off before the load finished: the player is in a healthy game, so it has started.
        if (!gameLoadedReported && !load.failed) {
          gameLoadedReported = true;
          callHook(deps.onGameLoaded);
        }
        send(gameWin, 'ascent:recede');
        return;
      }
      if (!fromGame(e) || handedOff || load.failed) return;
      load = { ...load, loaded: true, lastProgressAt: clock() };
      resumable = !!payload && typeof payload === 'object' && payload.resumable === true;
      if (!gameLoadedReported) {
        gameLoadedReported = true;
        callHook(deps.onGameLoaded);
      }
      recompute();
    });
    ipcMain.on('ascent:news', (e, raw) => {
      if (!fromGame(e) || handedOff) return;
      news = cleanNews(raw, deps.distDir, deps.fs);
      recompute();
    });
    ipcMain.on('ascent:notes', (e, raw) => {
      if (!fromGame(e) || handedOff) return;
      notes = cleanNotes(raw);
      recompute();
    });
    ipcMain.on('ascent:friends', (e, raw) => {
      if (!fromGame(e) || handedOff) return;
      friends = cleanFriends(raw, deps.distDir, deps.fs);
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
    const win = createLauncherWindow({
      BrowserWindow, screen: deps.screen, launcherDir: deps.launcherDir, icon: deps.icon,
      setTimeout: deps.setTimeout, clearTimeout: deps.clearTimeout,
      isHandedOff: () => handedOff || closing,
      onLost: enterDirectly,
    });
    launcherWin = win;
    win.on('closed', () => {
      if (launcherWin === win) launcherWin = null;
      if (handedOff) return; // the hand-off closed it: the game window is the app
      closing = true;
      // The player closed the launcher before Enter, on a game that had not failed to load: a clean quit, so the pack
      // start count is cleared. A failed load leaves it standing (a broken pack must be retired).
      if (!load.failed && !loadFailureSeen && !launcherLost) callHook(deps.onPlayerQuit);
      cancelLaunch();
      stopTick();
      destroyGame();
      app.quit();
    });
    if (typeof deps.onLauncherWindow === 'function') deps.onLauncherWindow(win);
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
    if (!opened || handedOff || closing) return;
    readUpdate();
    recompute();
  }

  /** True only for the current held game window's webContents, before the hand-off and while not closing. */
  function isHeld(webContents) {
    return opened && !handedOff && !closing && alive(gameWin) && !!webContents && webContents === gameWin.webContents;
  }

  return { open, focus, onUpdateStatus, entered: () => handedOff, isHeld };
}

module.exports = { createLauncherShell, fitZoom, holdGameWindow, revealGameWindow };
