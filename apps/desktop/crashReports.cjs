/**
 * DESKTOP CRASH REPORTS (R-CRASH-REPORT-DESKTOP-01, owner 2026-11-22, ahead of the Steam invite-only playtest).
 *
 * The renderer cannot report its own death: when it crashes, runs out of memory or is killed, nothing in the page runs.
 * The MAIN process sees it (`render-process-gone`, `child-process-gone`, a renderer that stops answering, its own
 * uncaught exceptions, and its own freezes: see createStallMeter), so it writes a small report to `<userData>/crash-reports.json`. The NEXT game session's page
 * takes the file over through the preload (`ascentDesktop.takeCrashReports`, which deletes it as it answers) and sends
 * the reports through the same pipeline and table as every other client report (packages/ui/src/errorReport.ts). No
 * network code here: the main process never talks to the backend.
 *
 * After a renderer crash the game window is not left white: the player is asked to reload it (or quit).
 *
 * Small by design: at most MAX_REPORTS reports in the file (the newest), each field capped, the player's home folder
 * scrubbed from paths. Every function here is pure or takes its fs / dialog / clock, so the tests need no Electron.
 */
const MAX_REPORTS = 10;
const MAX_TEXT = 2000;
const FILE_NAME = 'crash-reports.json';
/** How the last launch ended (R-CRASH-QUIT-01): `{ startedAt, clean, endedAt? }`, rewritten at start and at quit. */
const EXIT_FILE_NAME = 'last-exit.json';
const KINDS = new Set(['renderer-gone', 'child-gone', 'renderer-hang', 'main-exception', 'main-rejection', 'main-stall']);
/** THE FREEZE METER (R-DESKTOP-ASYNC-READ-01): how often the main process checks that it is still running, the stall
 *  lengths that are worth a report (one report per length per launch), and the gap that is the PC sleeping, not a stall. */
const STALL_TICK_MS = 500;
const STALL_TIERS_MS = [2000, 5000, 15000, 60000];
const STALL_SLEEP_MS = 5 * 60_000;

/** The player's user name out of a path (`C:\Users\<name>\…`, `/home/<name>/…`, `/Users/<name>/…`). */
function scrubPaths(s) {
  return String(s ?? '')
    .replace(/([A-Za-z]:[\\/]+(?:Users|Documents and Settings)[\\/]+)[^\\/\s'"]+/gi, '$1~')
    .replace(/(\/(?:Users|home)\/)[^/\s'"]+/g, '$1~');
}
const text = (v, max = MAX_TEXT) => (v === undefined || v === null || v === '' ? undefined : scrubPaths(v).slice(0, max));
const number = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

/** A short id for a report (time + counter: unique enough within one file, no randomness needed). */
let seq = 0;
function reportId(now) { seq = (seq + 1) % 1000; return `${now.toString(36)}${seq.toString(36)}`; }

/**
 * Pure: one report. `fields` carries the event's own facts (reason, exitCode, processType, serviceName, name, message,
 * stack); `meta` the shell's (app, os, mem, uptimeS). Undefined fields are left out.
 */
function makeReport(kind, fields, meta, now) {
  if (!KINDS.has(kind)) throw new Error(`unknown crash report kind ${kind}`);
  const f = fields ?? {};
  const r = {
    id: reportId(now), at: now, kind,
    reason: text(f.reason, 40), exitCode: number(f.exitCode), processType: text(f.processType, 40),
    serviceName: text(f.serviceName, 80), name: text(f.name, 80), message: text(f.message, 300), stack: text(f.stack),
    ms: number(f.ms),
    app: meta?.app, os: meta?.os, mem: meta?.mem, uptimeS: number(meta?.uptimeS),
  };
  for (const k of Object.keys(r)) if (r[k] === undefined) delete r[k];
  return r;
}

/** Pure: the reports in a file's text ([] for a missing, empty or broken file). */
function parseReports(raw) {
  try {
    const v = raw ? JSON.parse(raw) : [];
    return Array.isArray(v) ? v.filter((r) => r && typeof r === 'object' && KINDS.has(r.kind) && typeof r.id === 'string').slice(-MAX_REPORTS) : [];
  } catch { return []; }
}

/** Add a report to the file (the newest MAX_REPORTS kept). Synchronous: a main process about to die must not lose it.
 *  Never throws. */
function appendReport(file, report, fsx) {
  try {
    let raw = null;
    try { raw = fsx.readFileSync(file, 'utf8'); } catch { raw = null; }
    const list = [...parseReports(raw), report].slice(-MAX_REPORTS);
    fsx.writeFileSync(file, JSON.stringify(list));
    return true;
  } catch { return false; }
}

/** Hand the reports over ONCE: read them and delete the file. Never throws; [] when there is nothing. */
function takeReports(file, fsx) {
  let raw = null;
  try { raw = fsx.readFileSync(file, 'utf8'); } catch { return []; }
  try { fsx.unlinkSync(file); } catch { /* could not delete: they may be sent again, the page dedupes by id */ }
  return parseReports(raw);
}

/**
 * HOW THE LAST LAUNCH ENDED (R-CRASH-QUIT-01, owner 2026-12-12: a player's report list held 24 "session ended without
 * closing" rows and no way to tell a crash from a quit).
 *
 * The page's own sign that it closed normally is a localStorage write on `pagehide`, and nothing promises that write
 * reaches the disk before the process is gone. The MAIN process knows for certain: it writes `clean: false` when a
 * launch starts and `clean: true` (synchronously) when the app really quits. The next launch reads what the last one
 * left BEFORE it overwrites it, and hands it to the first page load, once (`ascentDesktop.takeLastExit`). The page
 * drops a "crashed session" that belongs to a launch the shell saw quit, and marks the rest `shellExit: 'unclean'`.
 */

/** Pure: a stored exit record, or null (missing, broken, or not this shape). */
function parseExit(raw) {
  try {
    const v = raw ? JSON.parse(raw) : null;
    if (!v || typeof v !== 'object' || typeof v.startedAt !== 'number' || !Number.isFinite(v.startedAt)) return null;
    const out = { startedAt: v.startedAt, clean: v.clean === true };
    if (out.clean && typeof v.endedAt === 'number' && Number.isFinite(v.endedAt)) out.endedAt = v.endedAt;
    return out;
  } catch { return null; }
}

/**
 * Start this launch's record. Returns `{ previous, markClean, take }`: `previous` is how the launch before ended (null
 * when unknown), `markClean()` records that this launch quit (synchronous, never throws, safe to call twice), and
 * `take()` hands `previous` over ONCE (null after: a page reloaded inside this launch has no earlier launch to ask about).
 */
function trackExit(file, fsx, now) {
  let previous = null;
  try { previous = parseExit(fsx.readFileSync(file, 'utf8')); } catch { previous = null; }
  const startedAt = now();
  const write = (rec) => { try { fsx.writeFileSync(file, JSON.stringify(rec)); return true; } catch { return false; } };
  write({ startedAt, clean: false });
  let taken = false;
  return {
    previous,
    markClean: () => write({ startedAt, clean: true, endedAt: now() }),
    take: () => { if (taken) return null; taken = true; return previous; },
  };
}

/** Should a `render-process-gone` / `child-process-gone` be recorded? Not a clean exit, and not while the app quits
 *  (Chromium kills its helpers on the way out). */
function worthRecording(details, quitting) {
  return !quitting && !!details && details.reason !== 'clean-exit';
}

/**
 * THE FREEZE METER. The main process owns the window: while it does not run (it waits on a slow disk, or on anything
 * else) the window does not answer, and Windows calls it "Not Responding". Nothing reported that: the renderer's
 * `unresponsive` event is about the page, and a frozen main process cannot write a report until it runs again.
 *
 * So a timer ticks every STALL_TICK_MS and measures how LATE each tick is. A tick that is 3 s late means the process did
 * not run for 3 s. Pure: `note(lateMs)` counts it and calls `onTier(tierMs, lateMs, counts)` the first time a launch
 * reaches each length in STALL_TIERS_MS (so at most one report per length per launch, the worst always among them).
 * A gap of STALL_SLEEP_MS or more is the PC sleeping and is ignored.
 */
function createStallMeter(onTier) {
  let over250 = 0; let over1000 = 0; let worstMs = 0; let tier = -1;
  return {
    note: (lateMs) => {
      if (!(lateMs >= 250) || lateMs >= STALL_SLEEP_MS) return;
      over250++;
      if (lateMs >= 1000) over1000++;
      if (lateMs > worstMs) worstMs = lateMs;
      let t = -1;
      for (let i = 0; i < STALL_TIERS_MS.length; i++) if (lateMs >= STALL_TIERS_MS[i]) t = i;
      if (t > tier) { tier = t; onTier(STALL_TIERS_MS[t], Math.round(lateMs), { over250, over1000 }); }
    },
    stats: () => ({ over250, over1000, worstMs: Math.round(worstMs) }),
  };
}

/** The "the game stopped" dialog after a renderer crash (no em dashes: player text). */
function reloadDialogOptions(reason) {
  const why = reason === 'oom' ? 'The game ran out of memory and stopped.' : 'The game stopped unexpectedly.';
  return {
    type: 'warning',
    title: 'ASCENT',
    message: why,
    detail: 'Reload to keep playing. A crash report will be sent the next time the game loads, to help us fix it.',
    buttons: ['Reload', 'Quit'],
    defaultId: 0,
    cancelId: 1,
    noLink: true,
  };
}

/**
 * After the game window's renderer died: ask, then reload the window (or quit). Never leaves a white window without a
 * choice. `deps`: { dialog, app, createWindow }. Resolves to what it did.
 */
async function promptReload(win, reason, deps) {
  try {
    const opts = reloadDialogOptions(reason);
    const res = win && !win.isDestroyed() ? await deps.dialog.showMessageBox(win, opts) : await deps.dialog.showMessageBox(opts);
    if (res.response === 1) { deps.app.quit(); return 'quit'; }
    if (win && !win.isDestroyed()) win.webContents.reload();
    else deps.createWindow();
    return 'reload';
  } catch {
    // The dialog itself failed: reload rather than leave the white window.
    try { if (win && !win.isDestroyed()) win.webContents.reload(); else deps.createWindow(); } catch { /* nothing left to try */ }
    return 'reload';
  }
}

/** The shell's facts every report carries. */
function shellMeta(app, proc, os) {
  let mem;
  try { const m = proc.getSystemMemoryInfo?.(); if (m) mem = { totalMB: Math.round(m.total / 1024), freeMB: Math.round(m.free / 1024) }; } catch { mem = undefined; }
  return {
    app: { version: app.getVersion(), electron: proc.versions?.electron, chrome: proc.versions?.chrome },
    os: { platform: proc.platform, release: os.release(), arch: proc.arch },
    mem,
    uptimeS: Math.round(proc.uptime()),
  };
}

/**
 * Wire it all (main.cjs, once, before app-ready). `deps`: { app, ipcMain, fs, path, os, process, now }. Returns
 * `{ record, watchWindow, setQuitting }`: `watchWindow(win, { onGone })` adds the hang report and the reload prompt to
 * the game window (and counts the operating system ending the session as a normal quit).
 */
function installCrashRecording(deps) {
  const { app, ipcMain, fs, path, os } = deps;
  const proc = deps.process ?? process;
  const now = deps.now ?? (() => Date.now());
  let quitting = false;
  const file = () => path.join(app.getPath('userData'), FILE_NAME);
  const record = (kind, fields) => {
    try { return appendReport(file(), makeReport(kind, fields, shellMeta(app, proc, os), now()), fs); } catch { return false; }
  };
  // Not at `before-quit`: a quit can still be cancelled there. `will-quit` and `quit` are past that point.
  let exit = null;
  try { exit = trackExit(path.join(app.getPath('userData'), EXIT_FILE_NAME), fs, now); } catch { exit = null; }
  app.on('before-quit', () => { quitting = true; });
  app.on('will-quit', () => { exit?.markClean(); });
  app.on('quit', () => { exit?.markClean(); });
  ipcMain.handle('ascent:take-last-exit', () => exit?.take() ?? null);
  app.on('render-process-gone', (_e, _wc, details) => {
    if (worthRecording(details, quitting)) record('renderer-gone', { reason: details.reason, exitCode: details.exitCode, processType: 'renderer' });
  });
  app.on('child-process-gone', (_e, details) => {
    if (worthRecording(details, quitting)) record('child-gone', { reason: details.reason, exitCode: details.exitCode, processType: details.type, serviceName: details.serviceName, name: details.name });
  });
  proc.on('uncaughtException', (err) => {
    console.error('[main] uncaught exception', err);
    record('main-exception', { name: err?.name, message: err?.message ?? String(err), stack: err?.stack });
  });
  proc.on('unhandledRejection', (reason) => {
    console.error('[main] unhandled rejection', reason);
    record('main-rejection', { name: reason?.name, message: reason?.message ?? String(reason), stack: reason?.stack });
  });
  ipcMain.handle('ascent:take-crash-reports', () => takeReports(file(), fs));

  // The freeze meter (see createStallMeter). One timer in THIS process, twice a second, never in the page. It starts
  // once the app is ready, stops counting when the app quits, and skips the tick after the PC wakes.
  const mono = deps.monotonic ?? (() => performance.now());
  const every = deps.setInterval ?? setInterval;
  const stalls = createStallMeter((tierMs, lateMs, n) => {
    record('main-stall', {
      processType: 'main', name: `stall-${tierMs / 1000}s`, ms: lateMs,
      message: `the main process did not run for ${lateMs} ms (${n.over250} stalls over 250 ms and ${n.over1000} over 1 s so far)`,
    });
  });
  const startMeter = () => {
    let last = mono();
    let skip = false;
    try {
      const pm = deps.getPowerMonitor?.();
      pm?.on?.('suspend', () => { skip = true; });
      pm?.on?.('resume', () => { skip = true; });
    } catch { /* no power events: the sleep gap cap still applies */ }
    const timer = every(() => {
      const t = mono();
      const late = t - last - STALL_TICK_MS;
      last = t;
      if (skip) { skip = false; return; }
      if (!quitting) stalls.note(late);
    }, STALL_TICK_MS);
    timer?.unref?.();
  };
  try { Promise.resolve(app.whenReady?.()).then(startMeter, () => {}); } catch { /* no meter */ }

  let hangRecorded = false;
  const watchWindow = (win, w) => {
    // Windows is shutting down or the player is logging off: the app is killed without `will-quit`. Still a normal end.
    win.on('session-end', () => { exit?.markClean(); });
    win.on('unresponsive', () => {
      if (hangRecorded || quitting) return; // once a launch: a long hang fires again and again
      hangRecorded = true;
      record('renderer-hang', { processType: 'renderer' });
    });
    win.webContents.on('render-process-gone', (_e, details) => {
      if (!worthRecording(details, quitting)) return;
      w?.onGone?.(details);
    });
  };
  return { record, watchWindow, setQuitting: (q) => { quitting = q; }, file, stallStats: () => stalls.stats() };
}

module.exports = {
  MAX_REPORTS, FILE_NAME, EXIT_FILE_NAME, STALL_TICK_MS, STALL_TIERS_MS, STALL_SLEEP_MS, createStallMeter, parseExit, trackExit, scrubPaths, makeReport, parseReports, appendReport, takeReports, worthRecording,
  reloadDialogOptions, promptReload, shellMeta, installCrashRecording,
};
