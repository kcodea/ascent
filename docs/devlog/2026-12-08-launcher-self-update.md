# 2026-12-08: the launcher updates the game itself (project 2 of 3)

Owner picked "Updates first" for the install helper, then "Option 3" (the launcher updates the game itself) from
three approaches. Design approved ("Approve"): `docs/superpowers/specs/2026-12-08-launcher-self-update-design.md`.
Rules: R-LAUNCHER-08 and R-LAUNCHER-09. PR #3091.

## What changed

An ordinary update no longer shows the Windows installer. The launcher downloads, checks and unpacks a game "pack" and
Install Update is a relaunch onto it. The installer is now the fallback, and it runs hidden.

## Moving parts (all in `apps/desktop/`)

- `boot.cjs` is the entry of `app.asar`. It starts the shell from a pack in `%LOCALAPPDATA%\ASCENT\packs` when
  `current.json` names a usable one, else from the built-in files; `bootChoice.cjs` decides (newer than installed, same
  `RUNTIME`, `pack-ok.json` present).
- `updater.cjs` reads `pack.json` from the release feed. A newer version for this runtime goes down the pack path
  (`packWorker.cjs` in a utility process, `packInstall.cjs`, `packs.cjs`); a different runtime or an unusable feed file
  goes down the installer path (electron-updater, `quitAndInstall(true, true)`, silent). Never both in one launch.
- CI (`desktop-release.yml`) builds `ASCENT-pack.zip` + `pack.json` (`packBuild.cjs`) and ship verifies the new feed file.

## Fallback rules

- The installed files are always the fallback. A pack that does not clear its start count (the game loading) twice is
  retired on its third start and skipped until a newer version ships; a pack whose `main.cjs` throws is retired at once
  and `boot-error.json` in userData records why.
- A clean player quit before a load failure is shown does not count as a failed start; a failed or stalled load does,
  and a late load after hand-off counts as started.
- A game that loads clears the count and removes every other pack folder.

### Added after the final whole-branch review

- A pack that has loaded the game once is "confirmed" (`pack-ran.json` in its folder). Two failed starts in a row
  retire a confirmed pack WITHOUT the skip: its folder stops being trusted and the next launch downloads that version
  again. An unconfirmed pack is still retired with the skip; a throwing `main.cjs` always is.
- Boot refuses the exact pack the skip file names (never an older, working one), so a retired pack can never come back through a pointer that
  could not be deleted.
- A built-in launch (one bad `boot.json` write is enough) keeps a still-usable pack that `current.json` names;
  any other pointer is cleared. A launch that cannot use packs (zip exe, `ASCENT_NO_UPDATE=1`) passes no packs
  folder on and never touches it. A deleted pack loses `pack-ok.json` first.
- A pack this machine cannot install (disk, hash, unpack, a rename held past ~30 s, the worker dying) starts the
  installer path in the same launch; three network failures in a row for one version (`pack-failures.json`) do too.
- The runtime lock now hashes every file the installed boot bundles; shell-only pack code moved to `packShell.cjs`.
- `pack.json` gets 30 s to download; ship also checks the released zip's size against `pack.json`.
- `desktop-release.yml` has a `keepPack` input (artifact only, publishes nothing) so the hand test can get B's pack.

## What CI now proves

The smoke test runs the built app from a good pack (it must report `ranFrom: 'pack'` and clear the count) and from a
broken pack (it must retire it and run the built-in files).

## Not done

- The first-time installer look (the first install is still the stock installer).
- Smaller downloads (a pack is the whole dist, not a diff).
- Code signing.
- The real update between two CI-built installers has not been run by hand yet: `docs/desktop-update-testing.md`
  ("Pack updates").

## Notes for the next session

- Friends' existing copies take ONE last installer-window update before packs apply, because their installed shell has
  no `boot.cjs`.
- Bump `RUNTIME` in `apps/desktop/runtime.cjs` (and `runtime.lock.json`) whenever Electron or the installer-only inputs
  change; `runtime.test.ts` locks this and fails otherwise. A pack built for another runtime is never used, and that
  release then goes through the installer.
