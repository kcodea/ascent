# Testing a desktop update end to end

Use this to prove auto-update on a real PC before the first "Ship Ascent", or after a risky shell change. Nothing here touches `main`. Prereleases never appear at `releases/latest`, so friends never see them.

Prereqs: this branch merged or checked out; `gh` authenticated; a Windows PC (ideally not your dev PC) you're happy
to install ASCENT on. Nothing here touches `main`; the prereleases are invisible at `releases/latest`.

1. Build two installers with the workflow (publish=false), same commit, two versions:
   `gh workflow run desktop-release.yml --ref feat/desktop-auto-update -f sha=<commit> -f version=0.2.0-test.2 -f versusUrl=<url> -f hubUrl=<url> -f contentRevision=<rev>`
   and the same with `-f version=0.2.0-test.3`. Wait for both runs: `gh run watch <id>`.
2. Download each artifact into its own empty folder: `gh run download <id> -n ascent-installer-0.2.0-test.2 -D t2`
   (and `-n ascent-installer-0.2.0-test.3 -D t3`). Check `t3/apps/desktop/release-ci/latest.yml` says
   `version: 0.2.0-test.3` and `path: ASCENT-Setup.exe`.
3. Publish each as a **prerelease** (target the same commit):
   `gh release create v0.2.0-test.2 --prerelease --target <commit> --title "test.2" t2/apps/desktop/release-ci/ASCENT-Setup.exe t2/apps/desktop/release-ci/ASCENT-Setup.exe.blockmap t2/apps/desktop/release-ci/latest.yml t2/apps/web/dist/release.json`
   and the same for test.3. Confirm `https://github.com/kcodea/ascent/releases/latest` does NOT show them.
4. On the test PC: run test.2's `ASCENT-Setup.exe` (SmartScreen: More info → Run anyway). Quit the game it launches.
5. Launch test.2 with the override feed, from PowerShell:
   `$env:ASCENT_UPDATE_URL='https://github.com/kcodea/ascent/releases/download/v0.2.0-test.3'; & "$env:LOCALAPPDATA\Programs\ASCENT\ASCENT.exe"`
   The launcher window opens (1280x720, the game loads invisibly behind it) and the check starts at once. Expect the
   download row under the loading row to fill ("Downloading V0.2.0-test.3", ~100–200 MB), then "V0.2.0-test.3
   downloaded" with **Install Update** lit gold while **Enter Ascent** stays dim. Do not press either yet: close the
   launcher with its X (the whole app quits).
6. Confirm: `%APPDATA%\ASCENT\pending-update.json` contains `{"version":"0.2.0-test.3"}`, and
   `%APPDATA%\ASCENT\updater.log` shows `downloaded 0.2.0-test.3; ready to install`.
7. Launch again **with the same env var** (step 5's command). The launcher re-checks, finds the download already on
   disk and lights Install Update again. Press it: the row reads "Installing V0.2.0-test.3", the launcher's own install
   bar shows for about a second (until the install helper of project 2 exists), then the small installer progress window,
   then a relaunch into test.3 (the relaunched game has the same env, finds nothing newer). The relaunched launcher shows
   "V0.2.0-test.3 complete" at 100% and lights Enter Ascent; enter and the title screen shows the "Updated to" panel.
   Check the version (the launcher's version line, or Explorer → ASCENT.exe → Details) and that `pending-update.json` is
   gone after that launch. Also try the in-game path once: with an update downloaded after you entered, the notice under
   START relaunches straight into the launcher's install.
8. Offline (the launcher must never trap the player): unplug the network (or block ASCENT.exe in the firewall) and
   launch. The check fails or hangs; the launcher waits at most 8 s for it, then Enter Ascent lights as soon as the game
   has loaded, with no update row. With a pending marker from steps 4–6 the result is the same or the install is offered
   from the cached download: either is fine, the point is that Enter Ascent is always reachable. A download that stops
   moving for 45 s also lights Enter Ascent.
9. Clean up: `gh release delete v0.2.0-test.2 --cleanup-tag -y` and `gh release delete v0.2.0-test.3 --cleanup-tag -y`;
   uninstall ASCENT from Windows Settings → Apps on the test PC if wanted.

## Pack updates

Since 2026-12-08 an ordinary update is a game "pack" the launcher downloads and unpacks itself; the Windows installer is
only the fallback (a different engine `runtime`, an unusable `pack.json`, or a pack this machine cannot install). Packs
live in `%LOCALAPPDATA%\ASCENT\packs`. These steps publish nothing: no release, no draft, nothing at `releases/latest`.
Never run `npm run ship` or a `publish=true` build for them.

**Build A and B (two versions, same commit, A older than B).** Use your branch for `--ref` and its head commit for `sha`:

1. A, the build you install: `gh workflow run desktop-release.yml --ref <branch> -f sha=<commit> -f version=0.2.0-test.4 -f versusUrl=<url> -f hubUrl=<url> -f contentRevision=<rev>`
2. B, the update, with its pack kept as an artifact (`keepPack` uploads it without publishing anything):
   `gh workflow run desktop-release.yml --ref <branch> -f sha=<commit> -f version=0.2.0-test.5 -f versusUrl=<url> -f hubUrl=<url> -f contentRevision=<rev> -f keepPack=true`
3. Find both run ids with `gh run list --workflow desktop-release.yml --limit 4` and wait for each: `gh run watch <id>`.
4. Download, each into its own new empty folder:
   - `gh run download <A-run-id> -n ascent-installer-0.2.0-test.4 -D A`
   - `gh run download <B-run-id> -n ascent-installer-0.2.0-test.5 -D B`
   - `gh run download <B-run-id> -n ascent-pack-0.2.0-test.5 -D B-pack`
5. Make the feed folder (`feed`, new and empty) and copy in exactly these four files:
   `B-pack\pack.json`, `B-pack\ASCENT-pack.zip`, `B\apps\desktop\release-ci\latest.yml`, `B\apps\desktop\release-ci\ASCENT-Setup.exe`.
   Check `feed\pack.json` says `"version":"0.2.0-test.5"` and `feed\latest.yml` says `version: 0.2.0-test.5`.
6. Serve it from a terminal you leave open: `npx http-server feed -p 8099`.
7. On the test PC install A: run `A\apps\desktop\release-ci\ASCENT-Setup.exe` (SmartScreen: More info, Run anyway) and
   quit the game it launches.

**Launching A against the feed.** Always open the app from ONE PowerShell window that set the variable, never from the
Start menu or a shortcut (those do not have it):

```powershell
$env:ASCENT_UPDATE_URL = 'http://localhost:8099'
& "$env:LOCALAPPDATA\Programs\ASCENT\ASCENT.exe"
```

The variable redirects both paths (the pack and the installer), so the `feed` folder is the whole feed. A relaunch the
app does itself (Install Update) inherits it; to start the app again by hand, use the same window.

**Case 1: normal pack update.** Launch A as above. Expect the download bar to fill (no installer window anywhere), then
Install Update lit gold. Press it: the app relaunches onto B (check the launcher's version line), shows the "complete"
line and lights Enter Ascent. Once the game has loaded, `%LOCALAPPDATA%\ASCENT\packs` holds only `0.2.0-test.5\` (with
`pack-ran.json` in it, written once the game loaded) and `current.json`.

**Case 2: broken pack.** After case 1, quit. Replace `%LOCALAPPDATA%\ASCENT\packs\0.2.0-test.5\shell\main.cjs` with the
single line `throw new Error('x');` and launch again (same window). The app must fall back to the installed files (the
launcher shows A, 0.2.0-test.4) and the pack is retired: `current.json` is gone, `%APPDATA%\ASCENT\skipped-update.json`
names 0.2.0-test.5, and `%APPDATA%\ASCENT\boot-error.json` records why. Launching again does not try that pack, and the
launcher offers no update (the feed's only version is the skipped one).

**Reset before case 3.** Cases 1 and 2 leave A running B's pack, or B skipped, and either one stops case 3 from
downloading anything. Quit the app, then either reinstall A, or delete these (PowerShell):

```powershell
Remove-Item -Recurse -Force "$env:LOCALAPPDATA\ASCENT\packs"
Remove-Item -Force "$env:APPDATA\ASCENT\skipped-update.json", "$env:APPDATA\ASCENT\pending-update.json" -ErrorAction SilentlyContinue
```

**Case 3: runtime mismatch (installer path).** Make the mismatch: open `feed\pack.json` in a text editor and change
`"runtime":1` to `"runtime":999` (any number other than `RUNTIME` in `apps/desktop/runtime.cjs`), save, and leave
`latest.yml` and `ASCENT-Setup.exe` in the folder. Launch A (same window). It must not download a pack (`updater.log` in
`%APPDATA%\ASCENT` says the pack is for runtime 999 and uses the installer); it downloads `ASCENT-Setup.exe` instead,
and Install Update runs it hidden (no installer window), relaunching onto 0.2.0-test.5. Put `"runtime":1` back afterwards.

**Clean up.** Stop the server (Ctrl+C), delete the `A`, `B`, `B-pack` and `feed` folders, and uninstall ASCENT from
Windows Settings, Apps on the test PC if wanted. No release was created, so there is nothing to delete on GitHub.
