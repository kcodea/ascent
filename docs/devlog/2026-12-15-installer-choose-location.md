# 2026-12-15: the installer lets the player choose the install folder

Players complained there was no way to pick where ASCENT installs. The installer was electron-builder's one-click
NSIS build, which always installs to `%LOCALAPPDATA%\Programs\ASCENT` and shows no pages.

- `apps/desktop/electron-builder.json`: `oneClick: false` + `allowToChangeInstallationDirectory: true`. The installer
  is now a wizard with a "Choose install location" page.
- `apps/desktop/installer.nsh`: a `customInstallMode` macro sets `$isForceCurrentInstall`, so the install stays
  per-user and the wizard's "just me / all users" page is skipped. An all-users install would need admin on every
  update, and the uninstaller's `$LOCALAPPDATA\ASCENT\packs` cleanup would point at the wrong folder.
- **RUNTIME 1 -> 2** (`runtime.cjs`, `runtime.lock.json`). Both files above are installer-only inputs, so the lock
  requires the bump. The first release with this change therefore reaches every installed copy through the installer
  path (a full silent installer update), not a game pack.

What this does NOT do:

- It does not move an existing install. The silent auto-update reuses the folder recorded at install time. To move,
  a player uninstalls (Windows Settings, Apps, ASCENT, Uninstall) and runs the latest `ASCENT-Setup.exe`.
- It does not move downloaded game packs. They still live in `%LOCALAPPDATA%\ASCENT\packs` (`packs.cjs packsDir`),
  whatever install folder was chosen.

Not verified locally: the installer is only built in the desktop-release workflow, so the wizard pages have not been
seen on a real machine yet. Check them on the first release build.
