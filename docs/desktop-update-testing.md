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
