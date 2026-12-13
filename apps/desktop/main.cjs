/**
 * ASCENT desktop shell (Electron) — a thin wrapper around the SAME production web build that ships to itch.
 * It builds nothing of its own: `apps/web/dist` is served as-is, so what you test here is byte-identical to
 * what players get in the browser.
 *
 * ── Why a custom `app://` protocol instead of `file://` ────────────────────────────────────────────────
 * Loading the bundle over `file://` gives the page a **null origin**, which breaks two things this game
 * actually uses:
 *   - **Supabase** (leaderboard / board sync) — a null-origin request is not a normal CORS origin, and the
 *     browser treats the response as opaque.
 *   - **localStorage partitioning** — a null origin makes the save + every tuner config's persistence
 *     fragile across sessions.
 * `app://ascent/…` is registered as a *standard, secure* scheme, so the renderer gets a real, stable origin
 * with none of that. It costs ~15 lines and removes the whole class of problem up front.
 *
 * The build's `base: './'` (see apps/web/vite.config.ts, set for itch.io's CDN sub-path) is what makes this
 * work unchanged — every asset resolves relative to `app://ascent/`.
 *
 * ── The handler serves from disk WITH cache headers (2026-09-04) ──────────────────────────────────────
 * It used to proxy every request through `net.fetch(file://…)` with no headers, so Chromium could cache
 * nothing and re-requested every evicted image/clip/chunk through a main-process round trip — the exe hitched
 * ("worse as the game went on") while the identical bundle was smooth in Chrome. See the handler.
 */
const { Menu, app, BrowserWindow, dialog, ipcMain, protocol, net, screen, shell, systemPreferences } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { performance } = require('node:perf_hooks');
const { isRemoteNetworkError, smokeIdentity } = require('./smokeClassify.cjs');
const { startUpdater, getReadyUpdate, getUpdateStatus, installNow, restartToInstall, markStarted, INSTALL_FLAG } = require('./updater.cjs');
const { clearStarts } = require('./packs.cjs');
const { installCrashRecording, promptReload } = require('./crashReports.cjs');
const { createLauncherShell } = require('./launcher/launcherShell.cjs');
const { gameWindowOptions } = require('./gameWindowOptions.cjs');
const { guardGameWindow } = require('./navigationGuard.cjs');

// ── SMOKE MODE (scripts/release-desktop.mjs) ──────────────────────────────────────────────────────────────
// `ASCENT_SMOKE=1` turns the shell into a self-check of the packaged bundle: a windowed (not fullscreen) boot
// that waits for the boot loader — which preloads EVERY image, font, clip and effect the game will ever show —
// then writes a JSON report to `ASCENT_SMOKE_OUT` and exits non-zero if anything was missing: an `app://`
// asset the handler could not find, a boot stage that failed, a font that failed to load, or an FX def that
// would not fire. The point is that the check runs against the exe's own `resources/dist`, over the exe's own
// protocol handler — the exact code path a player's machine takes — not against a dev server.
const SMOKE = process.env.ASCENT_SMOKE === '1';
// `ASCENT_SMOKE=launcher` is the launcher's own self-check: the real launcher flow (windowed game window, no updater),
// Enter clicked by the shell as soon as it lights, and the same report plus a `launcher` block. Shares the smoke
// asset recording, the lock skip and the crash-report skip with `ASCENT_SMOKE=1`.
const LAUNCHER_SMOKE = process.env.ASCENT_SMOKE === 'launcher';
const ANY_SMOKE = SMOKE || LAUNCHER_SMOKE;
// The in-game "restart and install" relaunch passes this flag (updater.cjs restartToInstall, which never doubles it):
// the launcher then starts the install as soon as the update is ready. Read once. It is not the only relaunch: the pack
// install's switch (updater.cjs) relaunches without the flag, and boot.cjs relaunches (same arguments) after retiring
// a pack whose main.cjs threw.
const AUTO_INSTALL = process.argv.includes(INSTALL_FLAG);

/** The launcher controller (launcher/launcherShell.cjs); null in `ASCENT_SMOKE=1`, which opens the game directly. */
let launcherShell = null;

// ONE INSTANCE. A second launch (a double-clicked shortcut, the installer's relaunch racing a stale process) would
// fight the first over the update marker and the install. boot.cjs takes the lock FIRST, before it counts a pack start,
// and a second instance exits there; asking again here is harmless (this process already holds it) and keeps a
// boot-less start (a dev run of main.cjs) single-instance too. The first instance's window is brought forward.
// Smoke runs skip the lock so a game the developer has open cannot make the self-check exit early.
const GOT_LOCK = ANY_SMOKE || app.requestSingleInstanceLock();
if (!GOT_LOCK) app.exit(0);
app.on('second-instance', () => {
  // The launcher while it is up, the game window after Enter: never the held (invisible) game window.
  if (launcherShell) { launcherShell.focus(); return; }
  const win = BrowserWindow.getAllWindows().find((w) => !w.isDestroyed());
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
});
const smoke = { requests: 0, missing: [], consoleErrors: [], networkErrors: [] };
/** What the launcher smoke saw of the launcher (null outside it). `console` holds the launcher page's console lines. */
const smokeLauncher = LAUNCHER_SMOKE
  ? { shown: false, ready: false, entered: false, bridgeFlag: null, console: [], focusSamples: {}, held: null }
  : null;
/** The launcher smoke watches the FIRST held game window only (a Try again replacement is not re-watched). */
let smokeStarted = false;
/** Set once a smoke report is written, so the launcher smoke's quit path does not write a second one. */
let smokeFinished = false;

// CRASH REPORTS (R-CRASH-REPORT-DESKTOP-01, crashReports.cjs): a renderer / GPU process gone, a hung window and this
// process's own uncaught errors go to a small file the next game session sends. Not in smoke runs (a self-check must not
// leave reports behind, and it has its own failure report).
// A second instance (no lock) is on its way out: it must not record anything, least of all overwrite how the FIRST
// instance's last launch ended (R-CRASH-QUIT-01).
const crashes = ANY_SMOKE || !GOT_LOCK ? null : installCrashRecording({ app, ipcMain, fs, path, os, process });
if (!crashes) {
  ipcMain.handle('ascent:take-crash-reports', () => []);
  ipcMain.handle('ascent:take-last-exit', () => null);
}

/** The web build. Packaged: copied into resources/ by electron-builder. Dev: read straight from the repo. */
const BOOT = globalThis.__ascentBoot ?? null;
const DIST = BOOT?.distDir ?? (app.isPackaged
  ? path.join(process.resourcesPath, 'dist')
  : path.join(__dirname, '..', 'web', 'dist'));

// Must run BEFORE app-ready. `standard` gives it a real origin; `secure` puts it in a secure context (Web
// Audio, WebGL and Supabase all behave as they do over https); `supportFetchAPI` lets the bundle's own
// fetch/XHR reach its assets.
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
]);

// Audio starts on the title screen's first interaction anyway, but Chromium's autoplay gate has no meaning
// in a standalone game window — lift it so nothing depends on the gesture landing.
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
// PERF: keep the Pixi ticker + GSAP running at full rate when the window is not focused. Chromium throttles
// background renderers hard, which would otherwise make an unfocused combat replay crawl.
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');

// No application menu at all. `autoHideMenuBar` still reserves the strip and pops it on Alt — which a game
// does not want, least of all mid-alt-tab — and the default menu binds Ctrl+W / Ctrl+R, both of which are
// hostile in a game window. F11/F12 below replace the only two entries worth keeping.
Menu.setApplicationMenu(null);

/**
 * The game window's options (gameWindowOptions.cjs). `behindLauncher`: identical apart from `--ascent-launcher`; the
 * launcher shell holds that window invisible (opacity 0, click-through, off the taskbar, not focusable) and reveals it.
 * `ASCENT_SMOKE_FULLSCREEN=1` keeps the launcher smoke's game window fullscreen (a check of the real fullscreen hold).
 */
function windowOptions({ behindLauncher = false } = {}) {
  const fullscreen = !ANY_SMOKE || (LAUNCHER_SMOKE && process.env.ASCENT_SMOKE_FULLSCREEN === '1');
  return gameWindowOptions({ dirname: __dirname, fullscreen, behindLauncher });
}

/** Every game window this process made, for the update-ready push (the launcher window is not one). */
const gameWindows = new Set();

/**
 * The game window. `behindLauncher`: created for the launcher shell, which holds it invisible and reveals it at the
 * hand-off, so it is never shown here.
 */
function createWindow({ behindLauncher = false } = {}) {
  const win = new BrowserWindow(windowOptions({ behindLauncher }));
  gameWindows.add(win);
  win.on('closed', () => gameWindows.delete(win));

  // F11 escapes fullscreen — without it a borderless-fullscreen default is a trap (no title bar to click, and
  // Esc belongs to the in-game menu). F12 opens DevTools, which the removed menu used to provide and which a
  // test build genuinely wants. Handled before the page sees the key so nothing can swallow them.
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') {
      win.setFullScreen(!win.isFullScreen());
      event.preventDefault();
    } else if (input.key === 'F12') {
      win.webContents.toggleDevTools();
      event.preventDefault();
    }
  });

  if (!behindLauncher) win.once('ready-to-show', () => win.show());
  // The renderer crashed / ran out of memory / was killed: recorded (above), then the player chooses Reload or Quit
  // instead of staring at a white window. A held window that dies before Enter is the launcher's to handle (its loading
  // row offers Try again), never a dialog over an invisible window.
  crashes?.watchWindow(win, {
    onGone: (details) => {
      if (behindLauncher && !launcherShell?.entered()) return;
      void promptReload(win, details.reason, { dialog, app, createWindow });
    },
  });
  // External links open in the real browser, https only, and the window never navigates off the bundle
  // (R-DESKTOP-NAV-01, navigationGuard.cjs).
  guardGameWindow(win.webContents, (url) => shell.openExternal(url), (line) => console.warn(`[nav] ${line}`));
  void win.loadURL('app://ascent/index.html');
  if (SMOKE) runSmoke(win);
  else if (LAUNCHER_SMOKE && behindLauncher && !smokeStarted) { smokeStarted = true; runSmoke(win); }
  return win;
}

/** The smoke report goes to ASCENT_SMOKE_OUT, or stdout. Every report names the files that ran (pack or built-in) and the version. */
function writeSmokeReport(fields) {
  smokeFinished = true;
  const report = { ...fields, ...smokeIdentity(BOOT, app.getVersion()) };
  const out = process.env.ASCENT_SMOKE_OUT;
  if (out) fs.writeFileSync(out, JSON.stringify(report, null, 2));
  else console.log(JSON.stringify(report, null, 2));
}

/** The launcher smoke's cap: ASCENT_SMOKE_CAP_MS (a short manual run), else the same 4 minutes. */
function launcherSmokeCapMs() {
  const ms = Number(process.env.ASCENT_SMOKE_CAP_MS);
  return Number.isFinite(ms) && ms > 0 ? ms : 4 * 60_000;
}

/**
 * Poll for the readiness, gather the failure evidence, write it, exit. Never hangs: hard cap at 4 minutes.
 * In the launcher smoke, "ready" also needs the hand-off to have completed, and the report carries `launcher`.
 */
function runSmoke(win) {
  const started = Date.now();
  const capMs = smokeLauncher ? launcherSmokeCapMs() : 4 * 60_000;
  let readyMs = 0;
  const finish = async (timedOut) => {
    let fontErrors = [];
    try {
      fontErrors = await win.webContents.executeJavaScript(
        "Array.from(document.fonts).filter((f) => f.status === 'error').map((f) => f.family + ' ' + f.weight)", true);
    } catch (e) { smoke.consoleErrors.push(`executeJavaScript failed: ${e}`); }
    // "Ready" = the title screen mounted (window.__ascentReady, set in Title.tsx). Offline runs (CI pull_request) tolerate
    // cross-origin network refusals; a publish run keeps them fatal.
    const offline = process.env.ASCENT_SMOKE_OFFLINE === '1';
    const ok = !timedOut && smoke.missing.length === 0 && fontErrors.length === 0 && smoke.consoleErrors.length === 0 && (offline || smoke.networkErrors.length === 0);
    const report = { ok, timedOut, ms: Date.now() - started, boot: timedOut ? null : { ready: true, ms: readyMs }, fontErrors, requests: smoke.requests, missing: smoke.missing, consoleErrors: smoke.consoleErrors, networkErrors: smoke.networkErrors, offline };
    if (smokeLauncher) {
      // An error in the launcher page's console (a CSP refusal, a script error) fails the launcher smoke.
      const launcherErrors = smokeLauncher.console.some((line) => line.level === 'error');
      report.ok = ok && smokeLauncher.shown && smokeLauncher.ready && smokeLauncher.entered && !launcherErrors;
      report.launcher = smokeLauncher;
    }
    // `ASCENT_SMOKE=1` has no launcher: the game booting here is the "started" signal (the launcher smoke goes through onGameLoaded).
    if (SMOKE && report.ok) { try { markStarted({ fs, userData: app.getPath('userData') }); } catch { /* never breaks the smoke */ } }
    writeSmokeReport(report);
    app.exit(report.ok ? 0 : 1);
  };
  win.webContents.on('console-message', (_e, level, message, _line, sourceId) => {
    if (level < 3) return; // 3 = error
    // A cross-origin network refusal (CORS-blocked / net::ERR_* against a non-app:// URL) is the network's doing, not a defect in the build.
    const network = isRemoteNetworkError(message, sourceId);
    (network ? smoke.networkErrors : smoke.consoleErrors).push(message);
  });
  win.webContents.on('did-fail-load', (_e, code, desc) => { smoke.consoleErrors.push(`did-fail-load ${code} ${desc}`); void finish(false); });
  const poll = setInterval(async () => {
    if (Date.now() - started > capMs) { clearInterval(poll); return finish(true); }
    let done = false;
    try { done = await win.webContents.executeJavaScript('!!window.__ascentReady', true); } catch { /* not loaded yet */ }
    if (smokeLauncher) {
      // The game's preload saw --ascent-launcher (true), or not (false); null until the page answers.
      if (smokeLauncher.bridgeFlag === null) {
        try { smokeLauncher.bridgeFlag = await win.webContents.executeJavaScript('window.ascentDesktop ? window.ascentDesktop.launcher === true : null', true); } catch { /* not loaded yet */ }
      }
      // Before Enter: which window has focus (the held game window must never take it), and how the held window stands.
      if (!smokeLauncher.entered && !win.isDestroyed()) {
        const focused = BrowserWindow.getFocusedWindow();
        const who = !focused ? 'none' : focused === win ? 'game' : 'launcher';
        smokeLauncher.focusSamples[who] = (smokeLauncher.focusSamples[who] || 0) + 1;
        smokeLauncher.held = { opacity: win.getOpacity(), visible: win.isVisible(), focusable: win.isFocusable() };
      }
      done = done && smokeLauncher.entered;
    }
    if (done) {
      clearInterval(poll);
      readyMs = Date.now() - started;
      // Give the fire-everything pass + font loads a beat to settle their final requests before reading.
      setTimeout(() => void finish(false), 1500);
    }
  }, 500);
}

/**
 * The launcher smoke's observers on the shell: the launcher window shown, its console (a CSP refusal shows up here),
 * Enter lit ("ready"), and the game's "entered". If the app quits before the report is written (the launcher closed,
 * the game window gone), a failure report with what was seen is written on the way out.
 */
function launcherSmokeHooks() {
  const started = Date.now();
  app.on('will-quit', () => {
    if (smokeFinished) return;
    writeSmokeReport({
      ok: false, timedOut: false, closed: true, ms: Date.now() - started, boot: null, fontErrors: [], requests: smoke.requests,
      missing: smoke.missing, consoleErrors: smoke.consoleErrors, networkErrors: smoke.networkErrors,
      offline: process.env.ASCENT_SMOKE_OFFLINE === '1', launcher: smokeLauncher,
    });
    app.exit(1);
  });
  return {
    onLauncherWindow: (win) => {
      win.once('show', () => { smokeLauncher.shown = true; });
      win.webContents.on('console-message', (e) => {
        if (smokeLauncher.console.length >= 100) return;
        smokeLauncher.console.push({ level: String(e.level), message: String(e.message), source: String(e.sourceId ?? '') });
      });
    },
    onState: (state) => { if (state?.view?.enter === 'lit') smokeLauncher.ready = true; },
    onEntered: () => { smokeLauncher.entered = true; },
  };
}

// Is this game window the one held behind the launcher right now? The preload asks synchronously on every load, so
// `ascentDesktop.launcher` is true only for the held window before Enter: never after the hand-off (a reload of the game
// boots normally), never in smoke mode. Registered unconditionally so the sendSync is always answered.
ipcMain.on('ascent:launcher-held', (event) => {
  event.returnValue = launcherShell ? launcherShell.isHeld(event.sender) === true : false;
});

// The renderer's only two levers (see preload.cjs). `quit` is what Settings → Quit game calls; the UI owns
// the confirmation, so by the time this fires the player has already double-tapped.
ipcMain.on('ascent:quit', () => app.quit());
// The downloaded update the game should announce (a version string or null). Asked for, not pushed, so it cannot be missed
// by a game that was still on its loading screen when the download finished (R-UPDATE-NOTICE-SEEN-01).
ipcMain.handle('ascent:get-update-ready', () => getReadyUpdate());
// The loading screen's update line (R-UPDATE-CHECK-LOADING-01): where this launch's check stands, and the player's
// "restart and install" click (a relaunch; the new launch installs the downloaded update). No page data is trusted:
// the click carries nothing, and it does nothing unless an update is downloaded.
ipcMain.handle('ascent:get-update-status', () => getUpdateStatus());
ipcMain.on('ascent:install-update', () => { restartToInstall(app); });
ipcMain.on('ascent:toggle-fullscreen', (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  win?.setFullScreen(!win.isFullScreen());
});

app.whenReady().then(() => {
  if (!GOT_LOCK) return; // a second instance: app.exit(0) is already on its way
  const MIME = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
    '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.mp4': 'audio/mp4', '.ogg': 'audio/ogg',
    '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8',
  };
  protocol.handle('app', (request) => {
    const { pathname } = new URL(request.url);
    const rel = pathname === '/' || pathname === '' ? '/index.html' : decodeURIComponent(pathname);
    const target = path.normalize(path.join(DIST, rel));
    // Path-traversal guard: a crafted `app://ascent/../../…` must not escape the bundle.
    if (!target.startsWith(DIST)) return new Response('Forbidden', { status: 403 });
    // A request for a file the bundle does not contain is a real 404 (not a protocol error), and in smoke
    // mode it is recorded — this is the authoritative "every asset the game asked for exists" check.
    if (!fs.existsSync(target)) {
      if (ANY_SMOKE) smoke.missing.push(rel);
      return new Response('Not Found', { status: 404 });
    }
    if (ANY_SMOKE) smoke.requests++;
    // SERVE FROM DISK WITH CACHE HEADERS (2026-09-04). This used to proxy through `net.fetch(file://…)` with no
    // headers, so Chromium could not cache a single response: every image, clip or chunk the renderer needed —
    // and needed AGAIN once its cache evicted it under memory pressure — was a fresh round trip through the main
    // process. The owner measured it: the same bundle was "butter smooth" in Chrome from a local static server,
    // hitched in the exe "worse as the game went on", and a bisect exe loading over http was smooth in this same
    // shell. Vite's `assets/` are content-hashed (immutable forever); the rest is fixed for the life of the exe.
    const body = require('node:fs').readFileSync(target);
    const ext = path.extname(target).toLowerCase();
    return new Response(body, {
      status: 200,
      headers: {
        'Content-Type': MIME[ext] ?? 'application/octet-stream',
        'Content-Length': String(body.byteLength),
        'Cache-Control': rel.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'public, max-age=86400',
      },
    });
  });

  // `ASCENT_SMOKE=1`: no launcher, the game window opens directly (exactly as before the launcher). Otherwise the
  // launcher opens in front and holds the game window invisible behind it until Enter (launcher/launcherShell.cjs).
  if (SMOKE) {
    createWindow();
  } else {
    launcherShell = createLauncherShell({
      BrowserWindow, ipcMain, screen, app,
      createGameWindow: createWindow,
      updater: { getUpdateStatus, installNow },
      fs, distDir: DIST, launcherDir: path.join(__dirname, 'launcher'), version: app.getVersion(),
      icon: path.join(__dirname, 'icon.png'),
      autoInstall: AUTO_INSTALL,
      replay: process.env.ASCENT_LAUNCHER_REPLAY === '1',
      // Monotonic: a system-clock jump must not stretch or cut the 8 s / 45 s / 60 s limits. Every value from this clock
      // is compared only with another value from it (startedAt, lastProgressAt, percentMovedAt), never a wall time.
      now: () => performance.now(),
      setTimeout: (fn, ms) => setTimeout(fn, ms), clearTimeout: (t) => clearTimeout(t),
      setInterval: (fn, ms) => setInterval(fn, ms), clearInterval: (t) => clearInterval(t),
      fullscreen: !LAUNCHER_SMOKE,
      // The player's "reduce motion" setting shortens the Enter Ascent screen fade.
      reducedMotion: () => systemPreferences.getAnimationSettings().prefersReducedMotion === true,
      autoEnter: LAUNCHER_SMOKE,
      // The pack start count (boot.cjs): cleared once the game page has really loaded, or when the player closes the
      // launcher themself before Enter. A failed load calls neither, so a broken pack is retired on its third start.
      onGameLoaded: () => { try { markStarted({ fs, userData: app.getPath('userData') }); } catch { /* never breaks the launcher */ } },
      onPlayerQuit: () => {
        try { if (BOOT && !BOOT.builtIn && BOOT.packsDir) clearStarts(fs, BOOT.packsDir); } catch { /* never breaks the launcher */ }
      },
      ...(smokeLauncher ? launcherSmokeHooks() : {}),
    });
    launcherShell.open();
  }

  // The updater only checks and downloads; it creates no window and installs only when the launcher asks
  // (updater.cjs). Off in dev, both smokes, the zip exe and with ASCENT_NO_UPDATE=1 (the launcher smoke never starts it).
  // Every status change re-evaluates the launcher; a finished download is also pushed to the game window (the in-game
  // notice under START, for an update that lands after the player is in).
  if (!LAUNCHER_SMOKE) {
    void startUpdater({
      app,
      onStatus: (status) => {
        launcherShell?.onUpdateStatus();
        if (status?.state !== 'ready' || !status.version) return;
        for (const win of gameWindows) {
          if (!win.isDestroyed()) win.webContents.send('ascent:update-ready', { version: status.version });
        }
      },
    });
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
