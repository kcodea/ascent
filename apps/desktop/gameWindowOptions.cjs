'use strict';

const path = require('node:path');

/**
 * The game window's BrowserWindow options (moved out of main.cjs so a test can pin them; main.cjs inlines this file
 * when it is bundled, so `dirname` is passed in rather than read from `__dirname`).
 *
 * `behindLauncher`: the window the launcher holds behind itself while the game boots. Its options are EXACTLY the
 * normal ones plus `--ascent-launcher` (which the game's preload reads). It is a normal, framed window: the launcher
 * shell holds it invisible with setOpacity(0), click-through, off the taskbar and not focusable, and restores those at
 * the hand-off (measured: a held normal window boots and reveals cleanly and keeps its frame after leaving fullscreen;
 * a `transparent` window lost its frame, so it is not used).
 *
 * macOS: never created fullscreen (fullscreen.cjs says why); main.cjs and the launcher shell make it so when it is shown.
 *
 * @param {{ dirname: string, fullscreen: boolean, behindLauncher?: boolean, platform?: string }} o
 */
function gameWindowOptions({ dirname, fullscreen, behindLauncher = false, platform = process.platform }) {
  return {
    // BORDERLESS FULLSCREEN by default. Electron's `fullscreen` on Windows is the borderless kind (it does not take an
    // exclusive display mode), which is what a game wants: no chrome, instant alt-tab. The width/height below are the
    // WINDOWED size: what you get after F11 or the Fullscreen toggle, never the initial state.
    fullscreen: fullscreen && platform !== 'darwin',
    width: 1600,
    height: 950,
    minWidth: 1024,
    minHeight: 640,
    backgroundColor: '#211d27', // the board's dark surround, so the first paint isn't a white flash
    // Taskbar / alt-tab / window icon. NB this does NOT set the .exe's own icon in Explorer: that is embedded in the PE
    // by rcedit, which is electron-builder's job and cannot run here (see scripts/package-desktop.mjs on the Defender
    // false positive).
    icon: path.join(dirname, 'icon.png'),
    show: false, // revealed on ready-to-show (or by the launcher shell) to avoid a blank window while the bundle boots
    webPreferences: {
      preload: path.join(dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false, // the game is pure web code: it needs no Node, so don't hand it any
      backgroundThrottling: false, // pairs with the renderer-backgrounding switches in main.cjs
      ...(behindLauncher ? { additionalArguments: ['--ascent-launcher'] } : {}),
    },
  };
}

module.exports = { gameWindowOptions };
