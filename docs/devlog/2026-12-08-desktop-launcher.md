# 2026-12-08: the desktop app opens in a launcher (project 1 of 3)

Owner: "is it possible to start the load screen as a windowed launcher instead? that loads and you press Enter Ascent
once ready?" Design approved 2026-12-07 ("Yes, approved", with its nine calls):
`docs/superpowers/specs/2026-12-07-desktop-launcher-design.md`; plan: `docs/superpowers/plans/2026-12-07-desktop-launcher.md`.

## What shipped

- **A frameless 1280x720 launcher window** (`apps/desktop/launcher/`: a self-contained page with its own sandboxed
  preload, `launcher.html` / `launcher.js` / `render.js`) opens first on the desktop: portrait art, logo, version, three
  news tiles, and a bottom bar with the loading row, the update row, Install Update and Enter Ascent.
- **Every "what shows, what is lit" decision is one pure function**, `launcherView.cjs`, fed by `launcherShell.cjs` (the
  main-process controller) from the game's progress, the updater's status and the clock. Limits live in
  `launchTiming.cjs`: 8 s check hold, 45 s download stall, 60 s load stall.
- **Enter Ascent**: the whole screen fades to black (1.2 s), then the game fades in from black onto the main menu
  (1.2 s). The game page covers itself in black, the shell raises that still see-through window over everything and
  steps its window opacity 0 to 1 (`launcherShell.cjs` beginFade), then it becomes the app and fades its cover away once
  its frames are steady (three gaps of 34 ms or less, or 600 ms). The launcher page draws nothing. History, all the
  same day on the owner's word: the first build charged the button and rippled gold light out of it, then threw
  sparks, then faded only the launcher window. The code still calls the cover "the light".
- **The launcher outlives the hand-off by 4 s**, hidden: closing it at once cut the Enter sound short.
- **Sounds**: Enter Ascent plays the game's End Turn cue (`combatStart`); every other launcher control plays the
  click thock on press. Both are byte-identical copies of the game's clips, at the game's default mix.
- **Updates in the launcher**: the update row fills while a download runs, Install Update lights gold when it is ready
  and Enter Ascent stays dim (no "Not now" on the desktop, call 2). Install Update closes the held game window and runs
  the stock installer; the launcher's own "Installing" bar is on screen for about a second until project 2. The first
  launch on the new version says "V1.5 complete". The in-game notice under START relaunches with `--ascent-install`,
  which starts the install as soon as the launcher has it ready again.
- **Never trapped**: a check that hangs, a download that stops moving, an install that does not start (15 s watchdog, a
  version that fails twice is skipped) and a game that does not load (Try again) each end in a way in. A launcher window
  that fails twice to show or load opens the game directly instead of quitting. Closing the launcher quits the app.
- **News tiles** come from the patch notes, loaded lazily off the boot path so they can never break boot.
- **Smokes**: `ASCENT_SMOKE=launcher` runs the real launcher flow with the shell pressing Enter as soon as it lights;
  `ASCENT_SMOKE_FULLSCREEN=1` keeps that run's game window fullscreen. CI (`desktop-release.yml`) and
  `scripts/release-desktop.mjs` now run it after the plain smoke and require `ok && shown && ready && entered`.
  `ASCENT_LAUNCHER_REPLAY=1` shows a "Replay launch" control that replays the launcher half only.

## The three Latest tiles (R-LAUNCHER-07)

Owner ask the same day: top = the latest gameplay note with a picture of what it is about; bottom left = the newest
cosmetics; bottom right = friends online and playing.

- A note file may carry `launcher: { kind, about, picture }` (`patchNoteFile.ts`). `launcherNews.ts` picks one
  gameplay and one cosmetics note and resolves `about` (hero / card / rune id) through the game's own art lookups, then
  sends the bundled file's path; the shell only accepts a path that exists inside the shipped files.
- `launcherFriends.ts` reads `friends_list` straight from the network layer (a read-only RPC) at 0 s, 3 s, 10 s and
  then once a minute, and stops at Enter. It never opens the friends hub, so the player stays offline to everyone.
- The friends tile is a short list (owner, same day, from a reference picture): two friends by round picture, name and
  what they are doing (the game's own status words), then "N others online · M offline". The shell accepts two rows at
  most and only a picture that exists in the shipped files.
- The two note tiles are buttons that open the FULL patch notes in a panel inside the launcher (Close, Escape or a
  click outside closes it): every note file grouped by day, sent on its own channel (`ascent:notes`). The older archive
  is not sent. The friends tile is not clickable.
- Friend dots, owner ruling: yellow = online, green = in a game. This is the reverse of the game's own Friends list,
  which was left alone.
- Nothing jumps on load: the friends tile holds its place before its numbers arrive, and a tile is redrawn only when
  its own content changes.
- First picks, not owner numbers: shop and interface notes are off the launcher; the friends tile wording; which note
  wins on a day with several (the last one that has a picture).

## Two windows, and how the game one is held

Approach B of the design: the game window is created exactly as before and loads behind the launcher, so windowed mode,
its frame and F11 are untouched once the player is in, and the menu music carries over without a break. The spike
measured how to hold it:

- a never-shown window (`show: false`) boots hollow: its art gate "opens" five times faster and the cost lands as a
  180 to 300 ms hitch on the first visible frames;
- a `transparent: true` window came out frameless after leaving fullscreen in 3 of 3 runs;
- **a normal framed fullscreen window, shown, held with `setOpacity(0)`, `setIgnoreMouseEvents(true)`,
  `setSkipTaskbar(true)`, `setFocusable(false)`** passed 6 of 6: first frame 4 to 9 ms after the reveal, largest frame
  gap 20.5 ms. That is what shipped.

Found in the real capture (2026-12-08, packaged exe, 1920x1080, 10 fps screen capture across the click): the first
captured frame of the game's light still had the Windows taskbar drawn over it (3 of 3 runs, about 100 ms) until
Explorer noticed the new fullscreen window. Reordering focus before opacity did not help; the reveal now raises the
game window above the taskbar (`setAlwaysOnTop(true, 'screen-saver')`) and drops it back to a normal window after
`TOP_HOLD_MS` (1 s). After the fix the light covered the whole screen from its first frame, the launcher's light and the
game's matched exactly, no frame was dark or half drawn, and F11 still gave a framed window.

## The "entered" signal

`packages/ui/src/entered.ts`: true when the launcher's light starts to recede, true from the start without a launcher
(browser, phone, plain smoke, older shells). Held until then: friends presence and invites, direct messages, the
live-game publisher, the game-session hub write, the Versus resume and the rivals Versus room, every SFX, the
announcer's voice lines, and the "seen" marks of the update panel, the Ancients prompt and the Pack Shop intro. The menu
theme is the one thing that plays: a probe in the real exe saw one `play()` of `menu.mp3` before Enter and none, no
pause and no rewind after it.

A Versus match waiting to be resumed lets the player enter before installing (call 8). There is no stored match record,
so the game keeps a local marker (`packages/ui/src/versus/resumeMarker.ts`, `ascent.versus.resume.v1`, 3 h expiry); a
match started on another device is not seen.

## Verified

Both smokes `ok: true` against the locally packaged exe (`scripts/package-desktop.mjs`); the launcher smoke saw the
launcher shown, Enter lit and the game entered. A real run with an unreachable update feed lit Enter Ascent while the
check was still hanging. NOT run on a real machine: the update path through the launcher (two built installers and a
test feed, `docs/desktop-update-testing.md` steps 5 to 7) and a truly unplugged launch; the unit tests pin both.

Rules: R-LAUNCHER-01..04; R-UPDATE-HOLD-LOADING-01 and R-UPDATE-CHECK-LOADING-01 amended.

## Left for projects 2 and 3

- **Project 2, the install helper**: keeps the install bar on screen while files are replaced (today the stock
  installer's small window shows for those seconds) and doubles as the first-time installer.
- **Project 3, the browser and phone loading screen** in the launcher's look. Both keep today's splash.
