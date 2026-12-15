# 2026-12-15: game updates follow the chosen install folder (R-DESKTOP-PACKS-DIR-01)

The installer lets the player choose a folder since v0.2.34, but every game update (a pack, about half a GB) still went
to `%LOCALAPPDATA%\ASCENT\packs` on C:. `packs.cjs packsDir` now puts packs in `<install folder>\packs` when the install
is outside `%LOCALAPPDATA%` and the folder can be written to. Default installs, and folders that cannot be written, keep
the old place.

- **The uninstaller clears `$INSTDIR\packs` first.** electron-builder's update uninstall moves every file left in
  `$INSTDIR` to the temp folder one by one, so packs left there would be copied to C: on every installer update.
- **RUNTIME 3.** `packs.cjs` and `bootChoice.cjs` are boot code, so this reaches every player as a full installer update.
  The new logo (#3194) had already moved RUNTIME to 3 and neither has shipped, so the two share that one update. If a
  release goes out with the logo but without this, this needs RUNTIME 4.
- **CI now installs the real thing** (`apps/desktop/installerTest.ps1`): v0.2.33 updated in place, a chosen folder, a
  pack run from inside it, an update, an uninstall. It is CI only, because it removes an installed ASCENT.

- **The uninstaller now retries `ASCENT.exe` for up to 30 s.** Uninstalling right after an update could leave that one
  file behind (v0.2.34: 5 of 16 rounds on one CI machine, 14 of 16 on another), because electron-builder deletes once.
  What holds it is unknown: the file was free just before the uninstall started, so waiting beforehand did not help.

Still on C: whatever the folder: the updater's own download of a full installer, and settings in `%APPDATA%`.
