/**
 * Launcher preload: the ONLY bridge between the launcher page and the shell (see the channel table in the launcher
 * plan's shared contract). The page runs sandboxed with `contextIsolation`, so this exposes a tiny frozen API on
 * `window.ascentLauncher`. Sends carry no arguments: the page reports clicks, it never sends data. Subscriptions
 * take only a local callback, fed by the main process, and return an unsubscribe function.
 */
const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, cb, withPayload) {
  if (typeof cb !== 'function') return () => {};
  const listener = withPayload ? (_event, payload) => cb(payload) : () => cb();
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('ascentLauncher', Object.freeze({
  /** The current LauncherState (version, view, news, timing, replay). */
  getState: () => ipcRenderer.invoke('launcher:get-state'),
  /** Called with every new LauncherState the shell pushes. */
  onState: (cb) => subscribe('launcher:state', cb, true),
  /** The shell cancelled a launch that was under way (the page restores itself). */
  onAbortLaunch: (cb) => subscribe('launcher:abort-launch', cb, false),
  minimise: () => ipcRenderer.send('launcher:minimise'),
  close: () => ipcRenderer.send('launcher:close'),
  install: () => ipcRenderer.send('launcher:install'),
  enter: () => ipcRenderer.send('launcher:enter'),
  tryAgain: () => ipcRenderer.send('launcher:try-again'),
  /** Open the major update's page in the system browser (the shell holds the address). */
  openMajor: () => ipcRenderer.send('launcher:open-major'),
}));
