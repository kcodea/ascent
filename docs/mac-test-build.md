# Mac test build

An unsigned copy of the desktop app for trying ASCENT on a Mac. It is a test, not a release: `npm run ship` does not
build it, friends never see it, and it never updates itself. Each new version is a new download.

## Make one

GitHub → Actions → **mac-test-build** → Run workflow, then pick `arm64` (Apple Silicon, M1 and later) or `x64` (Intel).
When it finishes, download `ASCENT-mac-test-<arch>` from the run's Artifacts (kept 14 days; needs a GitHub login).

It uses the latest release's servers. Versus only works while the built commit has the same game content as that release.

## Open it on a Mac

1. Unzip the download, open the `.dmg`, and drag ASCENT into Applications.
2. Open it. macOS blocks it, because it is not signed by a registered Apple developer.
3. System Settings → Privacy & Security → scroll down → **Open Anyway**, then confirm.

## What to check

- Smoothness in the shop and in combat, above all on a Retina screen.
- Launcher → Enter → fullscreen, the Fullscreen setting, and switching apps with Cmd+Tab.
- Dragging cards with a trackpad, the gauntlet cursor, and sound.
- Cmd+Q, and copy/paste in the sign-in fields.

## Before a real Mac release

Developer ID signing and notarization, a Mac update feed (the installer updater and the game-pack folder are Windows
only today), and Mac steps in Ship Ascent.
