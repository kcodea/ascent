'use strict';

/**
 * The launcher's own window: its options, its fit-to-display zoom, showing it, and what happens when its page cannot
 * load or its renderer dies. The controller (launcherShell.cjs) owns everything else. Bundled into main.cjs by
 * esbuild, so the page is found through `deps.launcherDir`, never `__dirname`.
 */

const path = require('node:path');
const T = require('./launchTiming.cjs');

/**
 * Show the launcher this long after it was created even if ready-to-show never came. Armed at creation, so a page that
 * never loads still gives the player a window (and its failure handling) rather than nothing on screen.
 */
const SHOW_FALLBACK_MS = 5000;

const finite = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/** The one zoom factor that fits 1280x720 into the work area; never above 1. */
function fitZoom(workArea) {
  const z = Math.min(1, finite(workArea && workArea.width) / T.WIDTH, finite(workArea && workArea.height) / T.HEIGHT);
  return Number.isFinite(z) && z > 0 ? z : 1;
}

/**
 * @param {object} deps
 * @param {Function} deps.BrowserWindow
 * @param {{ getPrimaryDisplay(): { workArea: { width: number, height: number } } }} deps.screen
 * @param {string} deps.launcherDir
 * @param {string} [deps.icon]
 * @param {Function} deps.setTimeout
 * @param {Function} deps.clearTimeout
 * @param {() => boolean} deps.isHandedOff  the hand-off ran: never show or reload the launcher any more
 * @param {() => void} deps.onLost  the page failed to load, or its renderer died, a SECOND time (the first is reloaded)
 * @returns {import('electron').BrowserWindow}
 */
function createLauncherWindow(deps) {
  const zoom = fitZoom(deps.screen.getPrimaryDisplay().workArea);
  const win = new deps.BrowserWindow({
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
  const html = path.join(deps.launcherDir, 'launcher.html');
  const wc = win.webContents;
  let shown = false;
  let failures = 0;
  let lost = false;
  let fallback = null;

  const clearFallback = () => {
    if (fallback !== null) deps.clearTimeout(fallback);
    fallback = null;
  };
  const show = () => {
    clearFallback();
    if (shown || win.isDestroyed() || deps.isHandedOff()) return;
    shown = true;
    win.show();
    win.focus();
    // Chromium remembers a zoom per origin across launches; this display's zoom wins (now safe: it has painted).
    try { wc.setZoomFactor(zoom); } catch { /* a renderer going away */ }
  };
  const load = () => { void Promise.resolve(win.loadFile(html)).catch(() => { /* reported by did-fail-load */ }); };
  /** First failure: load the page again. Second: give up on the launcher (the shell lets the player in). */
  const failed = () => {
    if (lost || win.isDestroyed() || deps.isHandedOff()) return;
    failures += 1;
    if (failures === 1) { load(); return; }
    lost = true;
    clearFallback();
    deps.onLost();
  };

  wc.on('will-navigate', (e) => e.preventDefault());
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  // -3 is ERR_ABORTED (a navigation replaced by another); a sub-frame failing is not the page failing.
  wc.on('did-fail-load', (_e, code, _desc, _url, isMainFrame) => { if (isMainFrame !== false && code !== -3) failed(); });
  wc.on('render-process-gone', () => failed());
  win.once('ready-to-show', show);
  win.on('closed', clearFallback);
  fallback = deps.setTimeout(show, SHOW_FALLBACK_MS);
  load();
  return win;
}

module.exports = { createLauncherWindow, fitZoom, SHOW_FALLBACK_MS };
