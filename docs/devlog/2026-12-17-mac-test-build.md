# Unsigned Mac test build

`mac-test-build.yml` builds an unsigned `.dmg` on a Mac runner, smoke-tests it and keeps it as an artifact
(`docs/mac-test-build.md`). Separate from Ship Ascent and from `electron-builder.json` on purpose: the Windows release is
unchanged.

Non-obvious parts:

- **Ad-hoc signature, no hardened runtime.** Apple Silicon will not run an app with a broken seal, so "unsigned" still
  needs `identity: "-"`; the hardened runtime would then reject Electron's own framework.
- **No `app-update.yml`.** With one, the test app would download the released game pack and replace itself with it.
- **Simple fullscreen on macOS** (`fullscreen.cjs`). Native fullscreen gives a window its own Space, which would take the
  held game window out from behind the launcher.
- **macOS keeps a small app menu.** With none there is no Cmd+Q and no copy/paste in text fields.
