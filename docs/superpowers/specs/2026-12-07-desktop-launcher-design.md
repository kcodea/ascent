# Desktop launcher (project 1 of 3)

Status: APPROVED by the owner 2026-12-07 ("Yes, approved"), including the nine calls listed at the end. Owner: Mike.

The agreed look is the mock in [`assets/2026-12-07-launcher/`](assets/2026-12-07-launcher/):
`launcher-mock.html` (open it in a browser; the buttons under the window step through every state) and the still
`ready.png`. **The mock's rendered result is the visual source of truth.** Its
CSS is a throwaway stack of overrides: rebuild it clean, do not copy it.

## Why

The desktop app opens straight into a borderless fullscreen loading splash: an icon, a bar and one line of update text.
An earlier attempt to make the boot feel special (an animated "entrance sequence") was built and cut on 2026-12-06. The
owner's reason: "the look and the immersion". He then asked for a windowed launcher like the Riot Client: "is it
possible to start the load screen as a windowed launcher instead? that loads and you press Enter Ascent once ready?"
and "i want to ... create a masterclass launcher experience."

The launcher is the first thing every desktop player sees on every launch. It has to look like a finished product,
show honest progress, and hand the player into the game with one deliberate click.

## What the player gets

1. Double-click ASCENT. A small window (not fullscreen) opens at once: the team portrait, the logo, three news tiles,
   and a bar along the bottom that fills as the game loads.
2. Menu music starts and keeps playing, without a break, into the main menu.
3. If there is an update, a second bar appears under the first and fills as it downloads. When it is ready, **Install
   Update** lights up. The player clicks it; that bar becomes the install bar and the loading bar resets to zero. After
   the install the launcher comes back, says "V1.5 complete", and loads.
4. When loading is done, **Enter Ascent** lights up. The player clicks it: the button charges, gold light ripples out to
   fill the window, and the light recedes onto the fullscreen main menu.

## Scope

In scope (this project):

- The launcher window on the Windows desktop app, in the agreed look.
- Loading bar driven by the game's real loading progress.
- Update row: download progress, Install Update, "complete" state, using today's installer step.
- Enter Ascent and the charge-and-ripple hand-off into the fullscreen game.
- Menu music that starts in the launcher and carries into the menus.
- Three news tiles fed by the latest patch notes.

Not in scope:

- **Project 2: the install helper.** A small program in the launcher's look that keeps the install bar on screen while
  files are replaced, and doubles as the first-time installer. Until it exists, the stock installer's own small
  progress window appears for the seconds the files are being replaced. That gap is accepted for project 1.
- **Project 3: the browser and phone loading screen** in the same look. The browser and phone keep today's splash,
  untouched, in this project.
- A news system. Tiles show patch notes only (see "News tiles").
- Rotating art. One background image.

Anti-goals (these would make it a failure even if it works):

- The player can ever be trapped in the launcher: by a dead network, a stuck download, a failed install or a game that
  will not load.
- The game hitches or shows a half-drawn frame when the light recedes.
- Any change to how the game looks or behaves once the player is in it, including windowed mode after F11.
- Any change to the browser or phone build's boot.

## Approaches

**A. One window: the game's own window starts small and frameless, then goes fullscreen.** The launcher would be the
splash in `apps/web/index.html`, restyled. Everything is already in one page, so the hand-off is a resize. Rejected:
Electron cannot change a window's frame after it is created. A frameless launcher means the game's windowed mode (F11,
Settings > Fullscreen) would lose its title bar, so it could not be dragged, resized by its edge or closed, unless the
game grew its own title strip. That breaks the "no change once in the game" anti-goal. The game would also lay out at
launcher size and re-lay-out at fullscreen under the light.

**B. Two windows in the one app: a launcher window in front, the game window loading invisibly behind it. (Chosen.)**
The game window is created exactly as today (a normal framed fullscreen window, never `transparent`, never `show: false`)
and shown, but held at opacity 0, click-through, off the taskbar and unfocusable (see "Must be proven first" for why).
It loads, reports progress to the launcher through the shell,
and plays the music. At Enter Ascent the launcher fills with light, the shell reveals the game window fullscreen already
covered in the same light, closes the launcher, and the light recedes. The game window, its frame and F11 are
untouched. The launcher is a small self-contained page, which project 2's helper can reuse. Cost: a relay of progress
between windows, and one thing to prove early (see "Must be proven first").

**C. A separate launcher program that starts the game.** Rejected: the game would load only after the click (a second
wait), music could not carry across two programs, and a second signed executable is exactly project 2's risk. Not
needed here.

Note for the owner: earlier in the conversation I described this as "the game's own window shown small". B replaces
that. It is still one app and one icon in the taskbar; the player cannot tell the difference, except that windowed
mode keeps working.

## The launcher window

- Its own `BrowserWindow`: frameless, not resizable, centred on the primary display, 1280 x 720 logical pixels. On a
  display whose work area is smaller than that, scale the whole page down to fit (one zoom factor, same idea as the
  game's stage); never scroll.
- Draggable by the top strip. Two controls top-right: minimise and close. Close quits the app. (The mock shows a gear
  too; it has no job in this project, so it is dropped. Builder's call, flagged for the owner.)
- Background colour matches the launcher's darkest tone so there is no flash before first paint. Shown on
  `ready-to-show`.
- The taskbar entry and icon are the app's. A second launch focuses whichever window is visible.
- The page is self-contained under `apps/desktop/launcher/` (HTML, CSS, a small script, its own preload, the art, the
  font files). It has no network access, and no access to the game bundle except read-only tile pictures (see "News
  tiles"). It must be packaged (check how
  `apps/desktop/build` is staged and that `electronBuilderConfig.test.ts` covers the new files).
- Smoke mode (`ASCENT_SMOKE=1`) skips the launcher entirely and behaves exactly as today. Because the launcher becomes
  the only way into the game, the ship gate also gets a launcher check: the packaged app opens the launcher, reaches
  "Ready", enters, and the title screen is up.
- When the updater is off (dev run, the zip exe, `ASCENT_NO_UPDATE=1`) the launcher still appears; it just never shows
  the update row.

## Look

Match the mock. The points below are the decisions the owner made, in his words where he gave them, so the builder
knows which parts are rulings and which are mine.

| Part | Decision | Source |
|---|---|---|
| Background | The team portrait, one image, group right of centre, fading into the dark left side. A 2560 px wide WebP cut from the owner's 13376 x 7528 original is committed beside this doc as `assets/2026-12-07-launcher/team-portrait-2560.webp`; ship from that. (The original is on the owner's machine at `C:\Users\micha\Downloads\Midnight%20Fantasy%20Team%20Portrait_upscayl_8x.png`, 64 MB, not committed.) | Owner: "here is the background to use for the launcher"; chose it over a second candidate: "lets go with this for now" |
| Colour wash | A heavily blurred, darkened copy of the same image sits behind everything so the dark side takes the art's colour. | Mine, accepted in the mock |
| Logo | Gold icon plus "ASCENT", top-left, with the version under it. | Owner: "bring the logo to the left a little and increase its size a bit" (already applied in the mock) |
| News tiles | Left column under a small "Latest" heading. Picture on top, tag and text under. Thin gold outline. One large tile, two small ones side by side under it. Text area is a near-solid dark panel. | Owner: "notes/updates/blocks on the left side ... thin outlines in gold"; "use picture tiles with images instead of text only"; "make the ... description sections of the news modules darker" |
| Bottom bar | Its own section attached to the bottom of the window, separated by a hard 1 px gold line, no fade. Near-black, carrying the same art at very low strength, heavily blurred. Fixed height whether one row or two is showing. | Owner: "Make the download section look like its own section. Have a hard line separating it. Don't fade but instead make it look attached"; "put the same character art in the download bar section but lower its opacity and blur it heavily"; "darken the bottom section even more" |
| Bars | Along the bottom, each with its button to the right. Loading bar gold, update bar blue, thin. Label left, percent right. | Owner: "i want the load bars along the bottom with their associated buttons to the right of them" |
| Enter Ascent | The game's shared navy plate with the metallic gold gradient edge (the "Gem plate" recipe in `uiTheme.css`: `--ui-plate`, `--ui-edge`, `--ui-sheen`, `--ui-bevel`). Pill shape. No icon. All caps. | Owner: "match the style we use that is dark navy with a golden gradient that makes the outline look metallic"; "remove the arrow in Enter ascent, and make the text all caps" |
| Install Update | Solid gold (the game's `--ph-metal-gold` fill, navy text), same pill. All caps. | Owner: "differentiate the install update button colors"; "make the button gold" |
| Unlit buttons | Same button, dimmed, not clickable. The lit one has a soft breathing glow. | Mine, accepted in the mock |

Rules that apply to the launcher page as they do to the game: animate only `transform` and `opacity` in anything that
loops (the breathing glow is the opacity of a layer with a static shadow); no `title=` attributes; the game's gauntlet
cursor, not the OS arrow, including on buttons; Outfit as the font. Use the game's token values (copy the numbers into
the launcher's own stylesheet with a comment naming the token; the page cannot import the game's CSS).

Reduced motion (`prefers-reduced-motion`): no breathing glow, no hover zoom, and the launch is a plain fade.

## Loading row

- Label "Loading", percent on the right, gold fill. The fill is `transform: scaleX`.
- It shows the game's real art gate: items decoded / total, the same numbers `Boot.tsx` paints onto today's splash.
- When the gate is open and the boot warm-up has finished, the label becomes "Ready" at 100% and Enter Ascent may
  light (subject to the update rules below).
- Before the game window has reported anything, the bar sits at 0%.
- If the game window fails to load or its renderer dies before it is ready, the row says so in plain words and offers
  one "Try again" action that reloads the game window and restarts the bar. The player is never left with a frozen bar
  and no explanation.

## Update row

Hidden unless there is something to say. All states come from the shell's updater (`updater.cjs`, which already tracks
`off / checking / current / downloading / ready / error`).

| Updater state | Update row | Install Update | Enter Ascent |
|---|---|---|---|
| off, current, error | hidden | hidden | lights when loaded |
| checking | hidden | hidden | waits up to 8 s for the check, then lights when loaded |
| downloading | "Downloading V1.5", percent, blue fill | shown, dim | dim while the download is moving; lights if the percent has not moved for 45 s |
| ready | "V1.5 downloaded", 100% | lit (gold) | dim |
| installing | "Installing V1.5", fill running | hidden | dim. Loading row reset to 0%. |
| just installed (first launch on the new version) | "V1.5 complete", 100% | hidden | lights when loaded |
| install failed twice (version skipped) | hidden | hidden | lights when loaded |

Decisions inside that table:

- **A downloaded update must be installed before entering.** There is no "Not now". This replaces today's splash
  behaviour, which had one. Reason: the owner's described flow has no skip ("once the install completes ... the load
  bar starts back up. once thats full, the Enter Ascent button lights up"), and Versus needs every player on the same
  build. My call; flagged for the owner.
- **The player is still never trapped.** The 8 s check limit and the 45 s stall limit carry over from
  `updateCheck.ts` (`CHECK_HOLD_MS`, `STALL_MS`). An install that fails twice is skipped until a newer version ships,
  as today. Once Enter Ascent has lit, it stays lit, even if a late download then finishes (both buttons lit).
- **Install happens in the launcher, without a relaunch first.** Clicking Install Update: the launcher switches to the
  installing state, the shell closes the held (invisible) game window, counts the attempt in the marker (as today, before
  quitting), and calls `quitAndInstall`. The stock installer's own small progress window then shows while files are
  replaced (project 2 removes it), and the app relaunches into the launcher.
- **"Installing" is brief in this project.** `quitAndInstall` closes the app, so the launcher's installing state is on
  screen for about a second before the stock installer's window takes over. The full in-launcher install bar the
  owner described arrives with project 2.
- **The install bar is honest about what it knows.** The stock installer reports no progress to us, so "Installing"
  shows an indeterminate moving fill, not a made-up percent. The existing 15 s watchdog still applies: if the app is
  still running after `quitAndInstall`, the launcher says the install could not start, keeps the attempt count, and
  lets the player in.
- **"V1.5 complete"** is shown on the first launch after a successful install. The signal is the pending-update marker
  naming the version that is now running (today that marker is silently dropped at boot). It shows once.
- **A pending update from an earlier session** (downloaded, launcher closed before installing) no longer installs by
  itself at launch. The launcher opens, the cached download re-validates within a moment, and Install Update lights.
  `updating.html` and its preload are retired.
- **An update that finishes downloading after the player is in the game** keeps today's notice under START. Its
  "restart and install" click relaunches the app with a flag that makes the launcher begin the install at once, so the
  player does not have to click twice.

## Enter Ascent and the hand-off

Sequence, about 1.5 s in total, every duration a named constant in one place:

1. Click (or Enter/Space with the button focused). The button ignores further clicks.
2. **Charge**, about 0.5 s: the button's glow tightens and brightens, in the manner of Select Hero's launch charge
   (`hero-select/heroLaunchController.ts`, `HeroLaunchCurtain.tsx` are the reference for feel; do not import them).
3. **Ripple**, about 0.5 s: a gold-white light expands from the button until it covers the launcher window.
4. **Swap**, at full light: the shell tells the game window to cover itself with the same solid light, shows the game
   window fullscreen, then closes the launcher. The player sees light the whole time.
5. **Recede**, about 0.5 s: the light fades off the main menu.

- The game window must have painted the main menu under its cover before step 4 begins. Nothing in the game starts
  early: the title screen's own entrance, if any, begins when the light starts to recede.
- Reduced motion: steps 2 to 5 collapse to a short plain fade.
- A dev-only way to replay the launch without restarting the app (an environment flag that adds a Replay control) is
  wanted for tuning. Owner, on the launch: tunable "with Replay".
- If the game window cannot be shown (it died between ready and click), fall back to the "Try again" state in the
  loading row. Never leave the launcher white.

## The game is not "in" until Enter

In approach B the title screen is really mounted behind the launcher, possibly for a long time. Today, mounting it has
side effects: it resumes a Versus match in progress (`Title.tsx`, `resumeVersusMatch`), and the friends store starts
publishing the player as online. None of that may happen while the launcher is up.

- Until Enter Ascent is clicked, the game does nothing a player or another player could notice: no presence, no
  invites or chat sounds, no Versus resume, no match timers, no "seen" marks, no SFX. Loading art, warming up and the
  menu theme are the only things that run. The builder finds every on-mount side effect on the title path and holds
  it behind one "entered" signal; in a shell without a launcher that signal is true from the start, so nothing changes
  there.
- **A Versus match waiting to be resumed outranks the update gate.** If the game reports a resumable match, Enter
  Ascent lights as soon as loading is done even with an update downloaded, and the launcher says so in the update row
  ("Match in progress. Update after your match."). Install Update stays available. Reason: forcing the install first
  would cost the player the match. My call; flagged for the owner.

## Menu music

Today music plays only inside lobby runs (owner rule 2026-09-23, `music.ts`); menus are silent. New ruling, owner
2026-12-07: asked whether the launcher music should carry into the main menu, "Yes, carry to menu"; and
"here is the soundtrack to play on loop" (`Harnessing the Ascent.mp3`, 3.8 MB, on the owner's machine at `C:\Users\micha\Downloads\Harnessing the Ascent.mp3`; the build copies it into `apps/web/public/music/`).

- The track is a menu theme. It plays in the launcher and on every pre-run screen (title, party home pages, hero
  select, practice setup), and stops when a run's shop appears, with the same short stop fade the lobby music uses.
  Lobby music then follows its existing rules, unchanged. Returning from a run to the menus starts the theme again.
- It loops. At the loop point it fades out and back in (the same fade length the lobby tracks use) unless the file
  proves to loop cleanly, in which case loop it gapless. Builder checks the file.
- It lives in the game window, not the launcher page, so it is one continuous playback across the hand-off. It starts
  as soon as the game's script is running, so it will come in a second or two after the launcher appears, with a fade.
  Note: music is wired today from `Game.tsx`, which mounts only after the loading gate; the menu theme needs to start
  before the gate.
- It obeys the existing Music slider and mute in Settings, and is not on the SFX bus, exactly like the lobby tracks.
- Streamed from `apps/web/public/music/`, never decoded into memory, like the lobby tracks.
- Browser and phone: the same theme plays on the menus, starting on the first interaction (browsers block audio before
  one). My call, to keep one rule for "menus have music"; flagged for the owner.
- Not during a replay, a tutorial, or a Scene Builder rig, matching the lobby music's exclusions.

## News tiles

- Up to three tiles, chosen from the patch notes (`packages/ui/src/patch-notes/`). A day can hold many notes, most of
  them small fixes, so "the newest three" is not good enough. The rule: a patch note may be marked for the launcher
  (a new optional field on the entry, which also carries its picture). Marked notes come first, newest first. If fewer
  than three are marked, the remaining tiles are filled with one note from each of the most recent dates not already
  shown (the first note of that date in file order). The first tile chosen is the large one. With only one or two
  tiles to show, the layout simply shows fewer. Tag reads "Patch notes" and the date ("Dec 7"); text is the entry's
  `text`, clamped to two lines. My call; flagged for the owner.
- The game window sends these to the launcher through the shell once its script is running. Until they arrive the
  tile area is empty (no skeletons); the tiles fade in. If nothing arrives, the area stays empty.
- Pictures: the launcher mark names a picture by its path inside the game's shipped files. An entry without one gets a
  default picture chosen by its `category`. The builder proposes the defaults; the owner will swap them.
- How the picture reaches the launcher: the launcher page may load images, read-only, from the game's shipped files
  over the existing `app://ascent/` route (already guarded against paths that escape the bundle). The shell passes a
  picture on to the launcher only after checking it is a relative path, has an image extension, and exists in the
  bundle; anything else is dropped and the default is used. This is the one exception to "the launcher has no access
  to the game bundle".
- Tiles are display only in this project: no click action. (The mock's hover zoom stays as a small flourish; the
  builder may drop it if it reads as "clickable" with nothing behind it.) My call; flagged for the owner.
- The "News" tile in the mock is a placeholder. There is no news source yet.
- Player-level voice only in anything shown here: the patch-note text already follows that rule.

## Shell and game contract

The launcher page and the game page never talk directly. Everything goes through the main process, and the main
process trusts nothing a page sends: numbers are clamped, strings are length-limited and treated as text, and a click
message carries no data.

Game window to shell (additions to `preload.cjs`, all no-ops in a shell without a launcher):

- loading progress: done and total (two non-negative integers, throttled to at most one message per animation frame);
- loaded: the gate is open and the warm-up is done;
- news: up to three entries of `{ date, tag, text, picture }`;
- a flag the game can read to know it is running behind a launcher.

Shell to game window:

- enter: cover yourself with the light now; then, once shown, recede.

Launcher page to shell (its own preload): minimise, close, install-update, enter, try-again, and a request for the
current combined state.

Shell to launcher page: one combined state object (loading numbers, update state, version, news), pushed on change.

In the game, behind the launcher flag only: `Boot.tsx` does not fade its splash on ready. It reports progress and
"loaded", holds the splash, and on "enter" swaps the splash for the solid light and fades that. Without the flag
(browser, phone, smoke, an older shell) `Boot.tsx` behaves exactly as today, and `updateCheck.ts` keeps driving the
splash's update line there.

The decision logic (which row shows, which button is lit, what each label says, given loading numbers, updater state,
elapsed times and the marker) is one pure function, tested with fakes and fake timers the way `updater.test.ts` already
tests the updater.

## Must be proven first

Approach B depends on the game window doing its whole boot while hidden: fetching and decoding every image, mounting
the title screen, running the boot warm-up (GPU layers and shader links), and playing audio. Chromium treats hidden
windows differently, and a hidden window may not produce frames.

The first task of the build is a spike that measures, in a packaged build on Windows: does the gate complete while the
window is hidden; does the warm-up run; how long is the first good frame after the window is shown. The bar is the
project's own: the recede must not hitch.

If hidden does not meet it, the fallback is to show the game window fullscreen but fully transparent and click-through
behind the launcher, off the taskbar, until Enter. If neither meets it, stop and come back to the owner before building
the rest; approach A with an in-game title strip is the remaining option and needs his say.

**Result (measured 2026-12-07, ruling since):** neither plain variant is what shipped. A never-shown window's art gate is
hollow and the cost lands as a 180 to 300 ms hitch on show; a `transparent: true` window came out frameless after
leaving fullscreen in 3 of 3 runs. The held game window is a normal framed fullscreen window, shown, with
`setOpacity(0)`, `setIgnoreMouseEvents(true)`, `setSkipTaskbar(true)` and `setFocusable(false)`, all undone at the
reveal. That variant passed 6 of 6 runs: first frame 4 to 9 ms after the reveal, largest frame gap 20.5 ms. The plan's
"Spike result" section has the table.

## Rules, notes and docs that ship with it

- Approved rules (owner quotes above as evidence), each with a pinning test:
  - the desktop app opens in the launcher, and the game is entered only by Enter Ascent;
  - the launcher can never trap the player (check limit, stall limit, failed install, failed load);
  - a downloaded update is installed before entering (amends `R-UPDATE-HOLD-LOADING-01`; `R-UPDATE-CHECK-LOADING-01`
    stays true for the browser-style splash and is amended to say the desktop shows it in the launcher);
  - menus have music: the menu theme plays on pre-run screens and stops when a run starts (amends the 2026-09-23
    lobby-only music rule; find its id in the registry).
- A player-facing patch note: the launcher, and menu music.
- A devlog entry; an update to `docs/superpowers/specs/2026-11-04-desktop-auto-update-design.md` or a pointer from it
  to this doc, since the install-at-launch flow it describes changes.
- Nothing ships to players until the owner says "Ship Ascent".

## Left to the builder

- File layout inside `apps/desktop/launcher/`, message names, and how the page is packaged.
- Exact easing and the split of the 1.5 s, within the sequence above.
- How the light is drawn (CSS or canvas), as long as it is compositor-only while it moves.
- The loop treatment for the music after listening to the file.
- Default tile pictures.

## Calls I made that the owner should check

1. Two windows in one app (approach B) instead of resizing the game's own window. Reason: windowed mode keeps working.
2. A downloaded update must be installed before entering; no "Not now".
3. The gear control is dropped from the launcher.
4. Tiles show the three latest patch notes, are not clickable, and get a default picture by category unless a note
   names one.
5. Menu music also plays in the browser and on phones, on the menus.
6. During the install itself, the stock installer's small window still appears until project 2, and the launcher's own
   "Installing" state is only on screen for about a second.
7. While the launcher is up the game stays invisible to other players: not shown online, no invites, no Versus resume.
8. A Versus match waiting to be resumed lets the player enter before installing a downloaded update.
9. Which notes become tiles: notes marked for the launcher first, then one note per recent date.
