# 2026-12-09: desktop shell link and navigation guards (R-DESKTOP-NAV-01)

Pre-Steam security pass over `apps/desktop`. Already right: `contextIsolation: true`, `nodeIntegration: false`, a
sandboxed launcher that denies navigation and popups, IPC handlers that check their sender, a path-traversal guard on
the `app://` file handler.

Two gaps in the GAME window, both closed by `navigationGuard.cjs`:

- `setWindowOpenHandler` passed any URL to `shell.openExternal`. Windows runs whatever owns the scheme, so only a
  well-formed `https:` URL goes through now.
- No `will-navigate` / `will-redirect` handler: a navigation off `app://ascent` would have given that page the preload
  bridge. It is cancelled now.

The game opens no external links today, so nothing visible changes. Not changed: `sandbox` is not set explicitly on the
game window (Electron's default applies); setting it wants an exe smoke run of its own.
