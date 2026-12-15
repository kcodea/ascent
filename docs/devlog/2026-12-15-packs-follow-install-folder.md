# 2026-12-15: game updates follow the chosen install folder (R-DESKTOP-PACKS-DIR-01)

The installer lets the player choose a folder since v0.2.34, but every game update (a pack, about half a GB) still went
to `%LOCALAPPDATA%\ASCENT\packs` on C:. `packs.cjs packsDir` now puts packs in `<install folder>\packs` when the install
is outside `%LOCALAPPDATA%` and the folder can be written to. Default installs, and folders that cannot be written, keep
the old place.

- **The uninstaller clears `$INSTDIR\packs` first.** electron-builder's update uninstall moves every file left in
  `$INSTDIR` to the temp folder one by one, so packs left there would be copied to C: on every installer update.
- **RUNTIME 2 -> 3.** `packs.cjs` and `bootChoice.cjs` are boot code, so the first release with this reaches every player
  as a full installer update. v0.2.34 had already shipped RUNTIME 2, so the two changes could not share one.
- **CI now installs the real thing** (`apps/desktop/installerTest.ps1`): v0.2.33 updated in place, a chosen folder, a
  pack run from inside it, an update, an uninstall. It is CI only, because it removes an installed ASCENT.

Still on C: whatever the folder: the updater's own download of a full installer, and settings in `%APPDATA%`.
