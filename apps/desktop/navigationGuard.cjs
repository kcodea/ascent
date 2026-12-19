/**
 * WHERE THE GAME WINDOW MAY GO (R-DESKTOP-NAV-01, pre-Steam security pass 2026-12-09).
 *
 * The game window loads the bundle from `app://ascent` and carries the preload bridge (quit, install update, crash
 * reports). Two things must hold whatever the page does, including a page showing text another player typed:
 *
 *   1. Only a plain web link leaves for the system browser. `shell.openExternal` hands a URL to Windows, which will
 *      start whatever program owns its scheme (`file:`, `ms-msdt:`, `search-ms:` and friends have all been used to run
 *      code), so anything that is not `https:` is refused.
 *   2. The window itself never navigates off the bundle. A remote page loaded into it would inherit the bridge.
 *
 * Pure (no Electron import) so it is unit-tested; main.cjs wires it.
 */
const GAME_ORIGIN = 'app://ascent';

/** True for a link the system browser may open: a well-formed https URL and nothing else. */
function isSafeExternalUrl(raw) {
  if (typeof raw !== 'string' || raw.length > 2048) return false;
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' && !!u.hostname && !u.username && !u.password;
  } catch {
    return false;
  }
}

/** True when a navigation stays inside the bundle. */
function isGameUrl(raw) {
  if (typeof raw !== 'string') return false;
  try {
    const u = new URL(raw);
    return u.protocol === 'app:' && u.host === 'ascent';
  } catch {
    return false;
  }
}

/** Wire both rules onto a game window's webContents. `openExternal` is Electron's `shell.openExternal`. */
function guardGameWindow(webContents, openExternal, log = () => undefined) {
  webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeExternalUrl(url)) void openExternal(url);
    else log(`blocked external link: ${String(url).slice(0, 80)}`);
    return { action: 'deny' };
  });
  const stop = (event, url) => {
    if (isGameUrl(url)) return;
    event.preventDefault();
    log(`blocked navigation: ${String(url).slice(0, 80)}`);
  };
  webContents.on('will-navigate', stop);
  webContents.on('will-redirect', stop);
}

module.exports = { GAME_ORIGIN, isSafeExternalUrl, isGameUrl, guardGameWindow };
