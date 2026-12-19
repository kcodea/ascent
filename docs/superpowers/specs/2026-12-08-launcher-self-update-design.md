# Launcher self-update (game packs): design

Status: APPROVED by the owner 2026-12-08 ("Approve"). Step 2 of the desktop launcher project (step 1: `2026-12-07-desktop-launcher-design.md`,
PR #3088). Builds on `2026-11-04-desktop-auto-update-design.md`.

## Intent

When a player clicks **Install Update**, nothing but the ASCENT launcher is ever on screen. Today the launcher closes
and the stock Windows installer shows its own grey progress window while it replaces about 860 MB of files, then
reopens the app. The owner picked "updates first" over a branded first-time installer (2026-12-08) and picked the
approach below ("Option 3").

## Goals

- An ordinary update is downloaded, checked and unpacked by the launcher itself, with the launcher's own bar showing
  real progress. Install Update then takes about a second: the launcher closes and reopens on the new version.
- No second program, no Windows installer window, for every update that does not change the app engine (Electron).
- A failed or broken update can never trap a player: the app always falls back to files known to start.
- The release pipeline (Ship Ascent) publishes what this needs, and CI proves the path before a release is published.

## Non-goals

- The first-time installer keeps the stock look (a later project).
- Smaller downloads. Each update still downloads the whole game (about the same size as today's 556 MB installer).
  The pack manifest is shaped so "download only changed files" can be added later without a new format.
- Code signing.
- A launcher that never blinks: on Install Update the window closes and reopens within about a second.

## Anti-goals

- Any state where the app cannot start, or cannot update again, without the player reinstalling by hand.
- A hitch in the launcher (bar, sounds, fade) while a pack downloads or unpacks.
- Two update systems that can disagree about which version is running.

## How it works today (facts)

- Installed layout: `resources/app.asar` (the shell: `main.cjs`, `preload.cjs`, `launcher/`, about 3 MB),
  `resources/dist` (the game's web build, 491 MB, about 9,600 files), and the Electron runtime.
- `main.cjs` serves `resources/dist` over `app://ascent/`, reads its version from `app.getVersion()` and finds the
  launcher page beside itself (`__dirname/launcher`).
- `updater.cjs` (electron-updater, generic feed `releases/latest/download/latest.yml`) downloads `ASCENT-Setup.exe`,
  writes `pending-update.json`, and on the Install click runs `quitAndInstall(false, true)`. Two attempts per version,
  then `skipped-update.json`. Its status object (`off|checking|current|downloading|ready|error`, `percent`,
  `justInstalled`) drives the launcher's update row.
- CI (`desktop-release.yml`) builds the installer, writes `latest.yml` (`latestYml.cjs`), smoke-tests the installed
  app, and `scripts/ship.mjs` publishes the draft release and checks the feed.

## Approaches considered

1. **Hide the installer window** (`quitAndInstall(true, true)`). Tiny. Leaves a blank screen for the whole install,
   which reads as a crash.
2. **A stand-in window**: a second small program draws the launcher's look while the hidden installer runs. Cannot
   show real progress, and adds a second unsigned executable for Defender to flag.
3. **The launcher updates the game itself** (chosen by the owner). Game and shell files live in versioned "pack"
   folders outside the install; the launcher fetches the next pack and switches to it. Real progress, no second
   program. Largest change, and it touches the updater friends rely on, so the installer path stays as the fallback.

## Design

### Packs

A **pack** is everything that changes in an ordinary release: the game build (`dist/`) and the shell bundle (`shell/`:
what `scripts/bundle-shell.mjs` writes today). Each release publishes two more assets beside the installer:

- `ASCENT-pack.zip`: `dist/` and `shell/`. (It does not hold `pack.json`, whose hash covers the zip; the launcher
  writes the feed copy into the unpacked folder.)
- `pack.json` (also a release asset): `{ version, runtime, file, size, sha512, files: [{ path, size, sha256 }] }`.

`runtime` is an integer naming the app-engine generation a pack needs. It is a constant in the repo, bumped by hand
whenever the Electron version or the boot contract (below) changes; a test pins it to the Electron major version so a
dependency bump without a `runtime` bump fails CI.

Packs unpack to `%LOCALAPPDATA%\ASCENT\packs\<version>\` (not roaming, not inside the install folder, so the Windows
installer never touches them). `packs\current.json` names the pack to start. The uninstaller removes the folder.
*(Changed 2026-12-15, R-DESKTOP-PACKS-DIR-01: an install in a folder the player chose keeps its packs in
`<install folder>\packs`, which the uninstaller clears before the installer moves anything.)*

### Boot

`app.asar`'s entry becomes a small **boot** file that never changes between runtime bumps. At start it:

1. Reads `current.json`. The named pack is usable when its folder has `pack-ok.json` (written last, after every file
   was verified), its `runtime` equals the boot's, and its version is strictly newer than the built-in version.
2. Starts the usable pack's `shell/main.cjs`, or else the built-in one. Either way it passes a small context object:
   `{ version, distDir, shellDir, runtime, builtIn: boolean }`.

`main.cjs` takes its version, game folder and launcher folder from that context instead of `app.getVersion()`,
`process.resourcesPath` and `__dirname`. The built-in copy is always a complete, working app: it is what a fresh
install runs, and what every failure falls back to.

**Bad-pack guard.** Boot counts each start of a pack in `packs\boot.json` before running it; the shell clears the
count once the game page has finished loading. A pack that fails to reach that point twice is retired: `current.json`
is cleared, the version goes into the existing skip file, and the built-in files run. A pack whose `main.cjs` throws
on load is retired at once. This is the same "2 tries, then skip until a newer version ships" rule as today.
*Added after the final review:* a pack that has loaded the game before (the shell writes `pack-ran.json` in its folder
then) is "confirmed": two failed starts in a row retire it WITHOUT the skip, and its folder stops being trusted
(`pack-ok.json` and `pack-ran.json` removed), so the next launch downloads and verifies that version again instead of
losing it to a power cut or a killed task. A throwing `main.cjs` is still retired with the skip, confirmed or not. Boot
also refuses the exact pack the skip file names (a skip of a newer version leaves a good pack alone), so a retired pack whose `current.json` could not be deleted can
never be chosen again.

### Update flow

`updater.cjs` keeps its public surface (`startUpdater`, `getUpdateStatus`, `installNow`, `restartToInstall`,
`getReadyUpdate`) and its status object, so the launcher page, the in-game notice and `updateCheck.ts` do not change.
Inside, each launch:

1. Fetches `pack.json` from the feed. Newer version and same `runtime`: the **pack path**. Newer version and a
   different `runtime`, or no usable `pack.json`: the **installer path** (today's electron-updater flow, unchanged
   except that the install runs silent, `quitAndInstall(true, true)`, so no installer window shows).
2. Pack path, all off the main thread (a utility process or worker, so the launcher never hitches): check free disk
   space, download the zip to a temp file, verify its sha512, unpack into `<version>.partial`, verify every file
   against `files`, write `pack-ok.json`, rename the folder to `<version>`. Status is `downloading` with a true
   percent across download and unpack (download 0 to 80, unpack and verify 80 to 100), then `ready`.
3. **Install Update** (`installNow`): count the attempt in the marker (as today), write `current.json`, relaunch.
   The existing 15 s watchdog and `onFailed` stay.
4. Next start runs the new pack; `justInstalled` reports it once ("V1.5 complete"), as today. Once the new pack has
   loaded the game, every other pack folder and any `.partial` is deleted. Disk use settles at the built-in files
   plus one pack.

An interrupted download or unpack leaves only a `.partial` folder or temp file; the next launch starts it again.
Unpacking rejects any zip entry whose path leaves the pack folder. A pack is trusted exactly as the installer is
today: a hash from the release feed over HTTPS.

Everything the launcher spec says about updates still holds: nothing installs by itself, a downloaded update must be
installed before entering, a resumable Versus match outranks that, updates are off for dev runs, the zip exe, the
smoke test and `ASCENT_NO_UPDATE=1`.

### After a Windows-installer update

A runtime-bump release installs through the installer; its built-in version is then newer than any pack on disk, so
boot ignores the old pack and the shell deletes it.

### Copies already installed

Friends' current copies have no boot file. Their next update comes through the Windows installer one last time
(with its window, as today). Every update after that uses packs.

### Release pipeline

- `desktop-release.yml` builds the pack from the same `dist` and shell bundle the installer contains, writes
  `pack.json`, uploads both to the draft release.
- CI smoke adds a pack run: install the build, place a pack with a higher version number, start the app, and require
  that it runs from the pack; then a deliberately broken pack, and require the built-in fallback.
- `scripts/ship.mjs` also checks `releases/latest/download/pack.json` reports the new version before it says shipped.

### Details settled after the builder check

- **One running version.** Boot calls `app.setVersion(<pack version>)` before it starts the shell, so
  `app.getVersion()` (the updater's marker logic, `justInstalled`, crash reports, electron-updater) all see the
  version that is actually running. electron-updater's `checkForUpdates` is called ONLY when step 1 chose the
  installer path; on the pack path it is never started, so the two can never both download.
- **Single instance.** The single-instance lock moves into boot and is taken before anything else. The boot count is
  written only by the process that holds the lock. Before the install relaunch the exiting process releases the lock.
- **What counts as a failed start.** Counted: the pack's `main.cjs` throws, the process dies before the game page
  loaded, or the launcher reaches its load-failed state. Not counted: the player closing the launcher (a clean quit
  clears the count), and "Try again".
- **Exact engine match.** `electron` is pinned to an exact version in `apps/desktop/package.json` and `runtime`
  is pinned to that exact version by a test. A second test hashes the installer-only inputs
  (`electron-builder.json`, the boot file, the icon) and fails when they change without a `runtime` bump.
- **Download URL.** `pack.json` is read from `releases/latest/download/`; the zip is fetched from the versioned
  `releases/download/v<version>/ASCENT-pack.zip`, so a release published mid-download cannot swap the file.
- **A pack already unpacked** (downloaded in an earlier session) is trusted on its `pack-ok.json` and reported
  `ready` at once; it is not re-verified. *(After the final review:* it must also pass the same check boot uses, a
  valid `pack.json` naming that version and runtime.)
- **In-game "restart and install"** with a pack ready: count the attempt, write `current.json`, relaunch once
  straight into the new pack (no second relaunch through the launcher's install step).
- **Windows file locks.** The `.partial` rename and old-pack cleanup retry with backoff; a cleanup that still fails
  is retried on the next launch and never blocks entering. Free space needed before a download: 2.5x the zip size;
  short of that, the state is `error` (the launcher lets the player in) and nothing is downloaded.
- **Where boot uses packs.** Only where updates are allowed (packaged, `app-update.yml` present,
  `ASCENT_NO_UPDATE` unset). The zip exe, dev runs and the plain smoke always run built-in files.
  `ASCENT_PACKS_DIR` overrides the packs folder for the CI pack smoke, whose report names which files ran.
  *Added after the final review:* such a launch also passes no packs folder on, so nothing in it (the old-pack
  cleanup included) touches the installed game's packs.
- **A built-in launch keeps a good pack** *(added after the final review)*. When the built-in files run while
  `current.json` names a pack that is still usable (the same test boot uses), the cleanup keeps that pack and its
  pointer; any other pointer is cleared, so `current.json` never names a folder the cleanup deletes. A pack folder
  loses its `pack-ok.json` first when it is deleted, so a half-deleted pack is never trusted.
- **A pack that cannot be installed falls back to the installer** *(added after the final review)*. A failure that is
  this machine failing to install the pack (disk space, hash or unpack fault, a folder rename antivirus holds past
  about 30 s, the worker dying) starts the installer path in the same launch, after the pack path has stopped. A
  network failure only reports `error`, but three in a row for one version (counted across launches in
  `pack-failures.json`) take the installer path too.
- **The runtime lock covers all of boot** *(added after the final review)*. Every file the installed boot bundles
  (`boot.cjs`, `bootChoice.cjs`, `packs.cjs`, `semver.cjs`, `updateGate.cjs`, `runtime.cjs`) is hashed, and a test fails
  when boot requires a file outside that list; shell-only pack code lives in `packShell.cjs`, outside the lock.

## Left to the builder

The zip library, worker vs utility process, exact file names and marker shapes, how the shell reports "game loaded" to
clear the boot count, how the uninstaller removes the packs folder, test layout.

## Calls made by Claude (not owner decisions)

- Install Update stays a button; the switch is not automatic when the download finishes.
- Whole-pack downloads for now; changed-files-only later.
- The built-in files are the fallback, so only one pack is kept on disk.
- Engine-changing updates use the hidden Windows installer (a short blank gap, rare).
- Download and unpack both finish before the button lights, so the click itself is about a second.

## Rules and docs

New approved rules (owner quotes from 2026-12-08: "Updates first", "Option 3") for: nothing but the launcher shows
during an ordinary update; a pack that fails to start twice is retired to the built-in files. Update
`docs/desktop-update-testing.md` with the pack steps, point the 2026-11-04 spec here, add a devlog entry and a
player-facing patch note.
