'use strict';

/**
 * The game's borderless fullscreen, per platform. Windows: Electron's own fullscreen. macOS: "simple" fullscreen,
 * which covers the screen in place. The native macOS kind moves a window to its own Space with an animation, which
 * would pull the held, invisible game window out from behind the launcher.
 */
function isFullscreen(win, platform = process.platform) {
  return platform === 'darwin' ? win.isSimpleFullScreen() : win.isFullScreen();
}

function setFullscreen(win, on, platform = process.platform) {
  if (platform === 'darwin') win.setSimpleFullScreen(on);
  else win.setFullScreen(on);
}

module.exports = { isFullscreen, setFullscreen };
