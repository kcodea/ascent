# Launcher Self-Update (Game Packs) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ordinary updates are downloaded, verified and unpacked by the launcher into a versioned pack folder, and Install Update switches to it with a one-second relaunch; the Windows installer is only used for engine changes and as the fallback.

**Architecture:** `app.asar`'s entry becomes a small `boot.cjs` that picks a usable pack in `%LOCALAPPDATA%\ASCENT\packs` (or the built-in files) and starts that pack's `shell/main.cjs`. `updater.cjs` keeps its public surface; inside it reads `pack.json` from the release feed and either runs the pack path (a utility process downloads, verifies, unzips) or today's electron-updater path. CI builds `ASCENT-pack.zip` + `pack.json` beside the installer and smoke-tests the pack path.

**Tech Stack:** Electron 44 (CommonJS shell, esbuild bundle), electron-updater 6.8.11, `yauzl` (unzip, bundled by esbuild), Vitest, GitHub Actions (windows-latest, 7-Zip preinstalled), NSIS via electron-builder 26.18.1.

**Spec:** `docs/superpowers/specs/2026-12-08-launcher-self-update-design.md` (approved 2026-12-08). Read it first.

## Global Constraints

- Work only in the worktree `C:\Users\micha\Desktop\ascent\.claude\worktrees\self-update`, branch `feat/launcher-self-update`. Run `npm install` there once (with `FFMPEG_BIN` set to an existing file) before trusting any check.
- Never commit or push to `main`; never run `npm run ship` or `npm run release:web`.
- `updater.cjs` keeps these exports and their meaning: `startUpdater, getReadyUpdate, getUpdateStatus, installNow, restartToInstall, isNewer, classifyMarker, isSkipped, updatesAllowed, UPDATES_ENABLED, MAX_INSTALL_ATTEMPTS (2), QUIT_WATCHDOG_MS (15000), INSTALL_FLAG ('--ascent-install')`. The status object stays `{ state: 'off'|'checking'|'current'|'downloading'|'ready'|'error', version, percent, justInstalled }`.
- All 66 existing `updater.test.ts` cases keep passing unchanged unless a task below names the change.
- Nothing heavy on the main process: download, hashing and unzip run in a utility process.
- Every side effect is injectable (fs, env, net, clock), as in `updater.cjs` today; tests use fakes and fake timers.
- Pack folder: `env.ASCENT_PACKS_DIR` if set, else `path.join(env.LOCALAPPDATA, 'ASCENT', 'packs')`. Files in it: `current.json` `{ version }`, `boot.json` `{ version, starts }`, `<version>/` (with `pack.json`, `pack-ok.json`, `dist/`, `shell/`), `<version>.partial/`, `download.tmp`.
- Feed: `pack.json` from `https://github.com/kcodea/ascent/releases/latest/download/pack.json` (base overridable by `ASCENT_UPDATE_URL`, as today); the zip from `https://github.com/kcodea/ascent/releases/download/v<version>/ASCENT-pack.zip` (with `ASCENT_UPDATE_URL` set: `<that url>/ASCENT-pack.zip`).
- `pack.json` shape: `{ version: string, runtime: number, file: 'ASCENT-pack.zip', size: number, sha512: string(base64), files: [{ path: string(posix, relative), size: number, sha256: string(hex) }] }`.
- Free space required before a download: `Math.ceil(size * 2.5)` bytes.
- Repo rules: no `title=`, no bare `cursor:`; every behaviour rule lands as an approved rule in `packages/rules/src/registry/approved/foundation.ts` (apostrophes as `\x27`); commit trailer `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.
- Gate before the PR: `npm run typecheck && npm run lint && npm test && npm run build:web`, plus `npm run docbot:report -- --check`.

## Review Focus

- A second launch (double-clicked shortcut) while a pack is starting must not count as a failed start or retire the pack.
- A zip entry named `../x` or an absolute path must fail the unpack and leave no file outside the `.partial` folder.
- The player closing the launcher mid-download, then reopening: no `ready` state from a half-written pack; the download starts again.
- A pack on disk that is older than (or equal to) the built-in version after an installer update must be ignored and deleted, not started.
- `pack.json` that is unreachable, not JSON, or missing fields must fall back to the installer path, never to `error` forever.

---

### Task 1: The pack store (`packs.cjs`)

**Files:**
- Create: `apps/desktop/packs.cjs`, `apps/desktop/packs.test.ts`, `apps/desktop/runtime.cjs`, `apps/desktop/runtime.lock.json`, `apps/desktop/runtime.test.ts`
- Modify: `apps/desktop/package.json` (pin `electron` to the exact installed version: read it with `node -p "require('electron/package.json').version"`, write it without `^`)

**Interfaces (produces):**
- `runtime.cjs`: `module.exports = { RUNTIME: 1 }`.
- `runtime.lock.json`: `{ "runtime": 1, "electron": "<exact version>", "installerInputs": "<sha256 hex>" }` where `installerInputs` hashes, in this order, the bytes of `electron-builder.json`, `boot.cjs`, `icon.ico`, `installer.nsh`. (Tasks 2 and 6 create two of those; each recomputes the hash.)
- `packs.cjs`:
  - `packsDir(env): string | null` (null when neither variable is set)
  - `validPackJson(x): boolean` (the shape in Global Constraints; version must parse as semver; every `files[].path` relative, forward slashes, no `..` segment, not absolute)
  - `readCurrent(fs, dir): string | null`, `writeCurrent(fs, dir, version): void`, `clearCurrent(fs, dir): void`
  - `usablePack({ fs, dir, builtInVersion, runtime, isNewer }): { version, root } | null` — `current.json` names it, `<v>/pack-ok.json` exists, `<v>/pack.json` is valid with `runtime === runtime` and `version === v`, and `isNewer(v, builtInVersion)`.
  - `countStart(fs, dir, version): number` (increments `boot.json` for that version, starting at 1; a different version resets), `clearStarts(fs, dir): void`, `MAX_STARTS = 2`
  - `retirePack({ fs, dir, version, userData }): void` — clears `current.json` and `boot.json`, writes `skipped-update.json` `{ version }` in `userData`.
  - `cleanPacks({ fs, dir, keep }): string[]` — removes every entry except `<keep>`, `current.json`, `boot.json`; each removal retried up to 5 times; returns names it could not remove; never throws.

- [ ] **Step 1: Write failing tests** in `packs.test.ts` (use a real temp dir via `fs.mkdtempSync`) and `runtime.test.ts`:

```ts
it('packsDir prefers ASCENT_PACKS_DIR, then LOCALAPPDATA\\ASCENT\\packs, else null', () => {
  expect(packsDir({ ASCENT_PACKS_DIR: 'X:\\p' })).toBe('X:\\p');
  expect(packsDir({ LOCALAPPDATA: 'C:\\L' })).toBe(path.join('C:\\L', 'ASCENT', 'packs'));
  expect(packsDir({})).toBeNull();
});
it('validPackJson rejects escaping paths', () => {
  for (const p of ['../x', 'a/../../x', '/abs', 'C:/x', 'a\\b']) expect(validPackJson({ ...good, files: [{ path: p, size: 1, sha256: 'ab' }] })).toBe(false);
  expect(validPackJson(good)).toBe(true);
});
it('usablePack needs current.json, pack-ok.json, matching runtime, and a version newer than built-in', () => { /* one case per missing condition -> null; all present -> { version: '1.5.0', root } */ });
it('a pack equal to or older than the built-in version is not usable', () => { /* builtIn 1.5.0 and 1.6.0 -> null */ });
it('countStart counts per version and resets for another version', () => { expect([countStart(fs, d, '1.5.0'), countStart(fs, d, '1.5.0'), countStart(fs, d, '1.6.0')]).toEqual([1, 2, 1]); });
it('retirePack clears current and boot and writes the skip file', () => { /* skipped-update.json === { version: '1.5.0' } */ });
it('cleanPacks keeps only the kept version and the two json files', () => { /* dirs 1.4.0, 1.5.0, 1.6.0.partial, download.tmp; keep 1.5.0 */ });
// runtime.test.ts
it('the lock names the pinned Electron version, exactly', () => { expect(pkg.devDependencies.electron).toBe(lock.electron); expect(lock.electron).toMatch(/^\d+\.\d+\.\d+$/); });
it('RUNTIME matches the lock', () => expect(RUNTIME).toBe(lock.runtime));
it('installer-only inputs are unchanged since the lock (changed? bump RUNTIME in runtime.cjs and the lock, then update the hash)', () => expect(hashInputs()).toBe(lock.installerInputs));
```

- [ ] **Step 2:** `npx vitest run apps/desktop/packs.test.ts apps/desktop/runtime.test.ts` → FAIL (modules missing).
- [ ] **Step 3:** Implement `packs.cjs`, `runtime.cjs`, the lock (hash only the inputs that exist yet; missing files hash as empty), pin Electron, `npm install`.
- [ ] **Step 4:** Same command → PASS. Also `npx vitest run apps/desktop` → PASS.
- [ ] **Step 5:** Commit `feat(desktop): pack store and runtime lock`.

### Task 2: Boot entry and packaging

**Files:**
- Create: `apps/desktop/boot.cjs`, `apps/desktop/bootChoice.cjs`, `apps/desktop/bootChoice.test.ts`
- Modify: `apps/desktop/main.cjs` (lines 85-88 `DIST`; line 344 `version:`), `scripts/bundle-shell.mjs`, `scripts/package-desktop.mjs` (only if it names `main.cjs` as the entry), `apps/desktop/launcherPackaging.test.ts`, `apps/desktop/runtime.lock.json`

**Interfaces:**
- Consumes: Task 1's `packs.cjs`, `RUNTIME`; `isNewer`, `updatesAllowed` from `updater.cjs`.
- Produces:
  - `bootChoice.cjs`: `chooseBoot({ fs, env, app: { isPackaged, getVersion() }, resourcesPath, builtInShellDir, userData, hasLock }): { version, distDir, shellDir, runtime, builtIn, packsDir }` — pure decision plus the start count. Uses packs only when `updatesAllowed({ isPackaged, env, hasUpdateConfig })` and `packsDir(env)` is not null; when `hasLock` is false it never counts a start. On choosing a pack: `countStart`; if the count is greater than `MAX_STARTS`, `retirePack` and return the built-in choice.
  - `boot.cjs` (the asar entry): takes the single-instance lock (skipped when `ASCENT_SMOKE` is set, as `main.cjs` does today), calls `chooseBoot`, sets `globalThis.__ascentBoot = choice`, calls `app.setVersion(choice.version)`, then `require(path.join(choice.shellDir, 'main.cjs'))`. If that `require` throws for a pack: `retirePack`, `app.relaunch()`, `app.exit(0)` (never fall back in-process: `main.cjs` has top-level side effects). If it throws for the built-in shell: rethrow.
  - `main.cjs` reads `const BOOT = globalThis.__ascentBoot ?? null;` and uses `BOOT?.distDir` for `DIST` when present (dev runs via `electron .` keep today's branch). `app.getVersion()` call sites stay as they are (boot already set the version).
  - `bundle-shell.mjs`: second esbuild entry `boot.cjs` → `build/boot.cjs` (same options); `build/package.json` `main` becomes `'boot.cjs'`. `build/main.cjs` stays the shell entry.

- [ ] **Step 1: Failing tests** in `bootChoice.test.ts` (temp dir, fake app):

```ts
it('runs the built-in files when updates are not allowed, even with a usable pack on disk', () => { /* isPackaged false, or no app-update.yml, or ASCENT_NO_UPDATE=1 -> builtIn true, packsDir untouched (no boot.json written) */ });
it('runs a usable pack and counts the start', () => { /* -> { version: '1.5.0', builtIn: false, distDir: <root>/dist, shellDir: <root>/shell }, boot.json starts 1 */ });
it('a process without the single-instance lock never counts a start', () => { /* hasLock false, twice -> boot.json absent */ });
it('the third start of a pack that never cleared its count retires it to the built-in files', () => { /* starts 2 on disk -> builtIn true, current.json gone, skipped-update.json { version: '1.5.0' } */ });
```
and in `launcherPackaging.test.ts`: `build/package.json` `main` is `boot.cjs`; `bundle-shell.mjs` names both `boot.cjs` and `main.cjs` entries.

- [ ] **Step 2:** `npx vitest run apps/desktop/bootChoice.test.ts apps/desktop/launcherPackaging.test.ts` → FAIL.
- [ ] **Step 3:** Implement; recompute `installerInputs` in the lock (boot.cjs now exists).
- [ ] **Step 4:** Tests PASS. Then build and run the real app: `node scripts/bundle-shell.mjs && node scripts/package-desktop.mjs` (stop any running test copy first), then `ASCENT_SMOKE=launcher ASCENT_NO_UPDATE=1 ASCENT_SMOKE_OUT=<file> apps/desktop/release/ASCENT-win32-x64/ASCENT.exe`; the report must say `"ok":true`.
- [ ] **Step 5:** Commit `feat(desktop): boot entry picks a pack or the built-in files`.

### Task 3: Fetching and unpacking a pack

**Files:**
- Create: `apps/desktop/packInstall.cjs` (pure-ish steps, injectable), `apps/desktop/packWorker.cjs` (utility-process entry: runs the steps, posts messages), `apps/desktop/packInstall.test.ts`
- Modify: `apps/desktop/package.json` (devDependency `yauzl`, exact version; look its API up with Context7 before use), `scripts/bundle-shell.mjs` (third entry `packWorker.cjs` → `build/packWorker.cjs`)

**Interfaces (produces):**
- `installPack({ fs, dir, pack, zipUrl, fetchTo, freeBytes, onProgress, signal }): Promise<{ ok: true } | { ok: false, why: string }>` where `pack` is a valid `pack.json`, `fetchTo(url, file, onBytes, signal)` streams a URL to a file, `freeBytes(dir)` returns free bytes, `onProgress(percent 0-100)`.
  Order: free-space check (`why: 'disk'`) → remove stale `<v>.partial` and `download.tmp` → download to `download.tmp` (progress 0-80 by bytes of `pack.size`) → sha512 base64 must equal `pack.sha512` (`why: 'hash'`) → unzip into `<v>.partial` (progress 80-95 by entries); any entry not listed in `pack.files` other than `pack.json`, or whose resolved path leaves `<v>.partial`, fails (`why: 'entry'`) → every `pack.files` entry exists with its size and sha256 (`why: 'verify'`, progress 95-100) → write `<v>.partial/pack.json` and `pack-ok.json` → rename to `<v>` (up to 5 tries with backoff, `why: 'rename'`) → delete `download.tmp`. On any failure delete `<v>.partial` and `download.tmp` and resolve `{ ok: false }`; never reject.
- `packWorker.cjs`: receives `{ dir, pack, zipUrl }` over `process.parentPort`, runs `installPack` with real `fetch`/`fs.statfs`, posts `{ type: 'progress', percent }` and finally `{ type: 'done', ok, why? }`.

- [ ] **Step 1: Failing tests** (build a real small zip in the test with `yauzl`'s sibling writer or a hand-written stored zip helper in the test file; `fetchTo` copies it from disk):

```ts
it('installs a good pack: folder renamed, pack-ok.json written, temp files gone, progress ends at 100', ...);
it('refuses when free space is under 2.5x the zip size and downloads nothing', ...); // why 'disk', fetchTo not called
it('a zip whose hash differs is rejected and leaves nothing behind', ...);           // why 'hash'
it('an entry that escapes the folder is rejected and writes nothing outside it', ...); // entry '../evil.txt' -> why 'entry', no evil.txt in dir's parent
it('an entry the manifest does not list is rejected', ...);                          // why 'entry'
it('a file whose bytes differ from the manifest is rejected', ...);                  // why 'verify'
it('a stale .partial and download.tmp from an interrupted run are replaced', ...);
```

- [ ] **Step 2:** `npx vitest run apps/desktop/packInstall.test.ts` → FAIL.
- [ ] **Step 3:** Implement both files and the bundle entry.
- [ ] **Step 4:** PASS; `node scripts/bundle-shell.mjs` writes `build/packWorker.cjs`.
- [ ] **Step 5:** Commit `feat(desktop): download, verify and unpack a game pack`.

### Task 4: The updater's pack path

**Files:**
- Modify: `apps/desktop/updater.cjs`, `apps/desktop/updater.test.ts`

**Interfaces:**
- Consumes: `packs.cjs`, `RUNTIME`, a `runPackInstall` dependency.
- Produces: `startUpdater(deps)` gains injectable `deps.fetchJson(url): Promise<unknown>`, `deps.runPackInstall({ dir, pack, zipUrl, onProgress }): Promise<{ ok, why? }>` (default: fork `packWorker.cjs` beside the running `main.cjs` with `utilityProcess`), `deps.boot` (default `globalThis.__ascentBoot`), `deps.releaseLock` (default `app.releaseSingleInstanceLock`). New export `markStarted({ fs, env }): void` — clears the boot count and runs `cleanPacks` keeping the running pack (no-op for built-in or no packs dir).

Behaviour inside `startUpdater`, after the existing marker handling:
1. `fetchJson(<feed>/pack.json)`. Invalid, unreachable, `!isNewer(pack.version, current)`-and-nothing-else-known, or `pack.runtime !== RUNTIME` → the existing electron-updater flow exactly as today, except `quitAndInstall(true, true)`. `checkForUpdates` is not called on the pack path.
2. Pack path (`isNewer(pack.version, current)`, same runtime, not skipped): if `<dir>/<version>/pack-ok.json` already exists → `recordDownload`-equivalent at once (`ready`). Else `downloading` with `runPackInstall` progress; `ok` → marker written, `ready`; not ok → log `why`, `error`.
3. `installNow` on the pack path: same attempt counting and refusal rules as today; then `writeCurrent`, `releaseLock()`, `app.relaunch()` (arguments without `INSTALL_FLAG`), `app.quit()`; watchdog and `onFailed` unchanged.
4. `restartToInstall` with a pack ready: do step 3 directly (count the attempt, one relaunch). With an installer update ready: unchanged.

- [ ] **Step 1: Failing tests** added to `updater.test.ts`:

```ts
it('a newer pack with the same runtime downloads through runPackInstall and never calls checkForUpdates', ...);
it('pack progress is reported as downloading percent, then ready', ...);
it('a pack already unpacked on disk is ready at once without runPackInstall', ...);
it('a different runtime uses the installer path', ...);           // checkForUpdates called
it('pack.json unreachable or malformed uses the installer path', ...);
it('a failed pack install reports error and writes no marker', ...);
it('installNow on a pack counts the attempt, writes current.json, releases the lock and relaunches without the install flag', ...);
it('the installer path installs silently', ...);                  // quitAndInstall called with (true, true)
it('restartToInstall with a pack ready switches in one relaunch', ...);
it('a skipped version is not offered as a pack', ...);
it('markStarted clears the boot count and removes other packs', ...);
```
Change the one existing assertion that expects `quitAndInstall(false, true)` to `(true, true)`.

- [ ] **Step 2:** `npx vitest run apps/desktop/updater.test.ts` → the new cases FAIL.
- [ ] **Step 3:** Implement; update the file's header comment to describe both paths.
- [ ] **Step 4:** PASS (all old cases too).
- [ ] **Step 5:** Commit `feat(desktop): updater installs game packs, installer path as fallback`.

### Task 5: Started, failed, and clean-quit signals

**Files:**
- Modify: `apps/desktop/main.cjs`, `apps/desktop/launcher/launcherShell.cjs` (around lines 212, 330, 391-402, 426), `apps/desktop/launcher/launcherShell.test.ts`

**Interfaces:**
- Consumes: `markStarted` (Task 4), `clearStarts` (Task 1).
- Produces: `createLauncherShell` deps gain optional `onGameLoaded()` (called once, when `load.loaded` first becomes true) and `onPlayerQuit()` (called when the player closes the launcher before entering). `main.cjs` wires `onGameLoaded → markStarted`, `onPlayerQuit → clearStarts` (only when `BOOT && !BOOT.builtIn`). A load failure calls neither, so the count stands. In `ASCENT_SMOKE=1` (no launcher) `main.cjs` calls `markStarted` from the existing game-loaded point of the smoke.

- [ ] **Step 1: Failing tests** in `launcherShell.test.ts`: `onGameLoaded` fires exactly once on load and not on a failed load; `onPlayerQuit` fires on the launcher's close action before Enter and not after hand-off; "Try again" fires neither.
- [ ] **Step 2:** `npx vitest run apps/desktop/launcher/launcherShell.test.ts` → FAIL.
- [ ] **Step 3:** Implement and wire.
- [ ] **Step 4:** PASS; `npx vitest run apps/desktop` PASS.
- [ ] **Step 5:** Commit `feat(desktop): clear the pack start count once the game loads`.

### Task 6: Build, smoke and publish the pack

**Files:**
- Create: `apps/desktop/packBuild.cjs` (+ `packBuild.test.ts`), `apps/desktop/installer.nsh`
- Modify: `.github/workflows/desktop-release.yml`, `apps/desktop/electron-builder.json` (`nsis.include: "installer.nsh"`), `apps/desktop/electronBuilderConfig.test.ts`, `apps/desktop/main.cjs` (smoke report), `scripts/ship.mjs`, `apps/desktop/ship/shipLib.mjs` (+ `.d.mts`, test), `apps/desktop/runtime.lock.json`

**Interfaces (produces):**
- `packBuild.cjs`: `packManifest({ version, runtime, root, zipFile }): Promise<PackJson>` (walks `root/dist` and `root/shell`, posix paths, sha256 per file, size + sha512 of the zip). CLI: `node packBuild.cjs <stageDir> <zip> <version>` writes `<stageDir>/../pack.json`.
- Smoke reports gain `ranFrom: 'built-in' | 'pack'` and `version` (from `globalThis.__ascentBoot`).
- `shipLib.mjs`: `packFeedProblem(text, version): string | null` (null when the text parses, `version` matches and the shape is valid).
- `installer.nsh`: a `customUnInstall` macro removing `$LOCALAPPDATA\ASCENT\packs` (check electron-builder's NSIS include docs with Context7).

Workflow steps, after "Smoke-test the launcher":
1. Stage `pack-stage/dist` (copy of `apps/web/dist`) and `pack-stage/shell` (copy of `apps/desktop/build` without `boot.cjs` and `package.json`); write the manifest's `pack.json` into the stage root as part of the zip in a second pass (zip `dist` + `shell` with `7z a -tzip -mx=1`, run `packBuild.cjs`, then add `pack.json` to the zip is NOT allowed since it would change the hash: so the zip's own `pack.json` entry is omitted and `installPack` writes it from the feed copy, per Task 3).
2. **Pack smoke:** unzip into `$RUNNER_TEMP/packs/<v2>/` where `<v2>` is `BUILD_VERSION` with its patch number raised by one; write that folder's `pack.json` (version `<v2>`), `pack-ok.json`, and `current.json`; run `ASCENT_PACKS_DIR=... ASCENT_SMOKE=launcher apps/desktop/release-ci/win-unpacked/ASCENT.exe` WITHOUT `ASCENT_NO_UPDATE` but with `ASCENT_UPDATE_URL=http://127.0.0.1:9/` (unreachable feed); require `ok`, `ranFrom === 'pack'`, `version === <v2>`.
3. **Broken-pack smoke:** replace `<v2>/shell/main.cjs` with `throw new Error('broken')`; run the same command; require `ok` and `ranFrom === 'built-in'` (boot retires it and relaunches once; the report comes from the relaunched run), and `current.json` gone.
4. Upload `ASCENT-pack.zip` and `pack.json` in the artifact; the publish job attaches both to the draft release.

`ship.mjs`: after the `latest.yml` check, fetch `releases/latest/download/pack.json` and `die` with the same "published, check by hand" wording when `packFeedProblem` is not null. `verifyDraft` must require the two new assets.

Note for the implementer: the launcher smoke currently never starts the updater (`if (!LAUNCHER_SMOKE)` in `main.cjs`); the pack smoke needs `updatesAllowed` true for boot only, so keep the updater itself off in smoke and let `chooseBoot` treat `ASCENT_SMOKE=launcher` + `ASCENT_PACKS_DIR` as allowed. Add that case to `bootChoice.test.ts`.

- [ ] **Step 1: Failing tests:** `packBuild.test.ts` (manifest lists every file under dist/ and shell/ with posix paths and correct hashes; `validPackJson(manifest)` true); `shipLib.test.ts` (`packFeedProblem` null for a good feed, a message for wrong version / bad JSON / bad shape; `verifyDraft` fails without the pack assets); `electronBuilderConfig.test.ts` (`nsis.include === 'installer.nsh'`); `bootChoice.test.ts` (the smoke case).
- [ ] **Step 2:** `npx vitest run apps/desktop` → those FAIL.
- [ ] **Step 3:** Implement; recompute the lock hash (`installer.nsh` and `electron-builder.json` changed; this is the first lock, `RUNTIME` stays 1).
- [ ] **Step 4:** PASS. Push the branch and open the PR as a draft so the `desktop-release` PR run executes both new smokes; it must be green.
- [ ] **Step 5:** Commit `ci(desktop): build, smoke-test and publish the game pack`.

### Task 7: Rules, docs, notes

**Files:**
- Modify: `packages/rules/src/registry/approved/foundation.ts`, `docs/desktop-update-testing.md`, `docs/superpowers/specs/2026-11-04-desktop-auto-update-design.md` (one pointer line to the new spec)
- Create: `docs/devlog/2026-12-08-launcher-self-update.md`, one file in `packages/ui/src/patch-notes/` (follow that folder's README; `launcher: { kind: 'none' }`)

- [ ] **Step 1:** Append two approved rules at the end of `foundation.ts` (next free `R-LAUNCHER-NN` ids; grep first): (a) an ordinary update shows nothing but the launcher: the launcher downloads and unpacks it and Install Update is a relaunch; owner-chat evidence "Updates first" and "Option 3" (2026-12-08); enforcement refs `apps/desktop/updater.test.ts`, `apps/desktop/packInstall.test.ts`. (b) a pack that fails to start twice is retired to the built-in files; evidence: the owner's approval of the design ("Approve", 2026-12-08) plus the spec path; refs `apps/desktop/bootChoice.test.ts`.
- [ ] **Step 2:** Add a "Pack updates" section to `docs/desktop-update-testing.md`: two CI builds A then B, install A, serve B's `pack.json` + zip from a local folder via `ASCENT_UPDATE_URL`, expect the bar, Install Update, relaunch on B, "complete" line, old pack folder gone; then the broken-pack and the runtime-mismatch (installer path) cases.
- [ ] **Step 3:** Devlog entry and patch note.
- [ ] **Step 4:** `npx vitest run packages/rules && npm run docbot:report -- --check`, then the full gate from Global Constraints. All green.
- [ ] **Step 5:** Commit `docs: self-update rules, testing steps, devlog`; mark the PR ready.
