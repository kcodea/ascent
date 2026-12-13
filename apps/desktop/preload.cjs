/**
 * Preload — the ONLY bridge between the game and Electron.
 *
 * The renderer runs with `contextIsolation: true` and `nodeIntegration: false` (the game is pure web code and
 * needs no Node), so it cannot reach `ipcRenderer` on its own. This exposes a deliberately tiny, frozen API
 * on `window.ascentDesktop`. Nothing here returns anything the page could exploit (`onUpdateReady` takes only a local
 * callback, fed by the main process). The only page data sent to the main process is the launcher reports below
 * (progress numbers, loaded, news), which the main process cleans and accepts only from the held game window.
 *
 * Its presence is also the DESKTOP FEATURE FLAG: the web build has no `window.ascentDesktop`, so the UI can
 * feature-detect rather than guess (see `packages/ui/src/desktop.ts`). That's why `isDesktop` is here at all —
 * a truthy marker is more honest than sniffing the user agent for "Electron".
 */
const { contextBridge, ipcRenderer } = require('electron');

/** Ask the main process (synchronously, once per load) whether this window is the one held behind the launcher. */
function heldBehindLauncher() {
  try { return ipcRenderer.sendSync('ascent:launcher-held') === true; } catch { return false; }
}

/**
 * The launcher hand-off pushes (`ascent:enter`, `ascent:recede`) are LATCHED here. IPC pushes are not buffered, and the
 * page subscribes only after its bundle has parsed and React has mounted; a push in that gap (the launcher lost, so the
 * shell reveals the game at once) would otherwise be lost and leave the splash up for good. So one listener per channel
 * is registered now, at preload time: it remembers the push and forwards it to the current subscribers, and a later
 * subscriber gets the remembered push asynchronously (never inside its own subscribe call). Kept inline: this preload
 * runs sandboxed and cannot require a helper file. Pinned by preload.test.ts.
 */
function latchedPush(channel, clean) {
  let latched = null; // { value } once a push came
  const subs = new Set();
  const deliver = (sub, value) => { try { sub.cb(value); } catch { /* one subscriber failing must not stop the rest */ } };
  ipcRenderer.on(channel, (_event, payload) => {
    latched = { value: clean(payload) };
    for (const sub of [...subs]) deliver(sub, latched.value);
  });
  return (cb) => {
    if (typeof cb !== 'function') return () => {};
    const sub = { cb };
    subs.add(sub);
    if (latched) {
      const { value } = latched;
      Promise.resolve().then(() => { if (subs.has(sub)) deliver(sub, value); });
    }
    return () => { subs.delete(sub); };
  };
}
const subscribeEnter = latchedPush('ascent:enter', (p) => ({
  light: String(p?.light ?? ''), recedeMs: Number(p?.recedeMs) || 0, reducedFadeMs: Number(p?.reducedFadeMs) || 0,
}));
const subscribeRecede = latchedPush('ascent:recede', () => undefined);

contextBridge.exposeInMainWorld('ascentDesktop', Object.freeze({
  isDesktop: true,
  /** Close the game. The main process quits the app; there is nothing to confirm here — the UI does that. */
  quit: () => ipcRenderer.send('ascent:quit'),
  /** Toggle borderless fullscreen (the shell also binds F11 for this). */
  toggleFullscreen: () => ipcRenderer.send('ascent:toggle-fullscreen'),
  /**
   * Subscribe to "an update finished downloading and installs next launch" (see updater.cjs). The callback gets
   * only the version string the MAIN process sends; nothing from the page reaches the main process. Returns an
   * unsubscribe function.
   */
  onUpdateReady: (cb) => {
    if (typeof cb !== 'function') return () => {};
    const listener = (_event, payload) => cb(String(payload?.version ?? ''));
    ipcRenderer.on('ascent:update-ready', listener);
    return () => ipcRenderer.removeListener('ascent:update-ready', listener);
  },
  /** Where this launch's update check stands: { state, version, percent } (see updater.cjs getUpdateStatus). */
  getUpdateStatus: () => ipcRenderer.invoke('ascent:get-update-status').then(
    (s) => ({ state: String(s?.state ?? 'off'), version: s?.version ? String(s.version) : null, percent: Number(s?.percent) || 0 }),
    () => ({ state: 'off', version: null, percent: 0 }),
  ),
  /** The player clicked "restart and install". Sends nothing from the page; a no-op unless an update is downloaded. */
  installUpdate: () => ipcRenderer.send('ascent:install-update'),
  /**
   * The update already downloaded this session, if any (resolves to its version, or null). The push above fires once,
   * possibly before the game is listening, so the notice also asks on mount. Sends no page data to the main process.
   */
  getUpdateReady: () => ipcRenderer.invoke('ascent:get-update-ready').then((v) => (v ? String(v) : null), () => null),
  /**
   * The crash reports the shell recorded since the last session (crashReports.cjs), handed over once: the main process
   * deletes its file as it answers. Sends no page data to the main process. The page checks every field it gets.
   */
  takeCrashReports: () => ipcRenderer.invoke('ascent:take-crash-reports').then((v) => (Array.isArray(v) ? v : []), () => []),
  /**
   * How the launch BEFORE this one ended, as the main process saw it (crashReports.cjs trackExit): { startedAt, clean,
   * endedAt } or null (unknown, or already asked this launch). Sends no page data to the main process.
   */
  takeLastExit: () => ipcRenderer.invoke('ascent:take-last-exit').then(
    (v) => (v && typeof v === 'object' && typeof v.startedAt === 'number'
      ? { startedAt: v.startedAt, clean: v.clean === true, endedAt: typeof v.endedAt === 'number' ? v.endedAt : null }
      : null),
    () => null,
  ),

  // -- The desktop launcher (apps/desktop/launcher/launcherShell.cjs) -------------------------------------------------
  // The game boots in a window held invisible behind the launcher. These report its progress to the shell and carry
  // the hand-off. The main process cleans everything sent here (launcherInput.cjs) and ignores it from any other window.
  /**
   * True only while this window is held behind the launcher: the shell passed --ascent-launcher AND the main process
   * confirms this window is the held one now (after Enter, a reload of the game boots normally). Never throws.
   */
  launcher: process.argv.includes('--ascent-launcher') && heldBehindLauncher(),
  /** Boot loading progress: items done of total. */
  reportLoadProgress: (done, total) => ipcRenderer.send('ascent:load-progress', done, total),
  /** The gate is open and the warm-up is done. `resumable`: a match is waiting to be resumed. */
  reportLoaded: (resumable) => ipcRenderer.send('ascent:loaded', { resumable: resumable === true }),
  /** The launcher's news tiles: the latest gameplay and cosmetics notes ({ kind, date, tag, text, category, picture, details }). */
  reportNews: (entries) => {
    try { ipcRenderer.send('ascent:news', entries); } catch { /* not cloneable: no news */ }
  },
  /** The full patch notes a news tile opens: [{ date, changes: [{ category, text, details }] }], newest day first. */
  reportNotes: (days) => {
    try { ipcRenderer.send('ascent:notes', days); } catch { /* not cloneable: the tile opens its own line only */ }
  },
  /** The launcher's friends tile: { state: 'signedOut' } or { state: 'ok', friends, online, playing }. */
  reportFriends: (friends) => {
    try { ipcRenderer.send('ascent:friends', friends); } catch { /* not cloneable: no friends tile */ }
  },
  /**
   * The shell's "cover yourself with the light now": { light, recedeMs, reducedFadeMs }. Latched (see latchedPush): an
   * enter that came before this call is delivered asynchronously. Returns an unsubscribe.
   */
  onEnter: (cb) => subscribeEnter(cb),
  /** The page is covered by the solid light. */
  lightOn: () => ipcRenderer.send('ascent:light-on'),
  /**
   * The shell revealed this window and closed the launcher: recede the light. Latched (see latchedPush): a recede that
   * came before this call is delivered asynchronously. Returns an unsubscribe.
   */
  onRecede: (cb) => (typeof cb === 'function' ? subscribeRecede(() => cb()) : () => {}),
  /** The light is gone: the player is in. */
  reportEntered: () => ipcRenderer.send('ascent:entered'),
}));
