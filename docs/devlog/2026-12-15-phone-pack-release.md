# Every release carries the phone pack (R-MOBILE-PACK-01)

**Owner ask (2026-12-15):** "Yes, start it", on publishing the phone version of the game with each release. The app
shell (R-MOBILE-SHELL-01, `apps/mobile`) downloads `phone.json` + `ASCENT-phone.zip` from the release feed; until
this, no release had them.

## What changed

- **`apps/mobile/pack/phonePackBuild.mjs`**, the phone twin of `apps/desktop/packBuild.cjs`:
  - `stage <dist> <stageDir>` copies the web build into a new folder, leaving out each full-size original that has a
    phone copy (`assets/x` when `assets/m1/x` exists, `frames/y` when `m1/frames/y` exists). The build is not touched.
  - `manifest <stageDir> <zip> <version>` checks the zip is exactly the staged files with `index.html` at its root,
    then writes `phone.json` (`version`, `runtime` read from `mobileRuntime.ts`, `size`, `sha256`).
- **`desktop-release.yml`**: a "Build the phone pack" step right after `release.json` is written and BEFORE
  `gamePak.cjs` packs the loose files into `game.pak`. One web build feeds both platforms, so they can never differ.
  The pack is its own artifact (`ascent-phone-<version>`, publish or keepPack runs only) so the game pack artifact
  keeps its layout; the publish job attaches both files to the draft.
- **Ship**: `RELEASE_ASSETS` is now eight files, so a draft without the phone pack is never published; after
  publishing, ship checks `releases/latest/download/phone.json` names the version and the zip is the size it names.

## Numbers (local dry run on a real production build)

| | Files | Size |
|---|---|---|
| Full web build | 9,830 | 476.6 MB |
| Full-size originals left out | 2,782 | 185.3 MB |
| Phone pack, staged | 7,048 | 291.3 MB |
| `ASCENT-phone.zip` | | 270.4 MB |

Staging took 6 seconds locally. GitHub's limit for a release file is 2 GB.

## Decisions

- **Same job, same build** as the desktop release, not a second build on another runner: the phone and PC games are
  byte-for-byte the same code, and there is no second ten-minute web build.
- **A phone-pack failure fails the release run.** Once apps are in the stores, a release without `phone.json` would
  leave new installs with nothing to download, so the two ship together or not at all.
- **The manifest check is duplicated in three places on purpose** (the shell's `validPhoneJson`, the build script,
  shipLib) because they run in three runtimes (TypeScript in a web view, plain Node in CI, ship). Tests feed the same
  cases to all three.

## Not done

- No real release has carried the pack yet; the next Ship Ascent is the first.
- Nothing proves, on a device, that the game inside the pack never asks for a left-out original.
- Updates download the whole zip. The updater supports per-file downloads, which would make a typical update small;
  that needs a file list in the manifest and is the obvious next optimisation.
- The running game does not yet check for a newer pack.
