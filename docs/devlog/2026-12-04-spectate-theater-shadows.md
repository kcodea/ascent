# 2026-12-04 — Spectate theater: the hero's shadow lands under the hero; spectator copy trimmed to data

Two owner asks on the new spectator experience (#3018, #3020, #3021).

## A. "The shadows behind the hero are messed up" (R-SPECTATE-THEATER-02)

**Root cause.** The portrait's shade (the dark circle under the portrait, the hero power and the board corner) is a
radial gradient in `.boardbg-shade`, placed from `--psh-cx/cy/r0`, which `StatusBar` writes from the portrait's
`getBoundingClientRect()` on every stage change. Opening the theater publishes the new fit (`s * k`) at once, but the
stage's CSS `scale` EASES over 320 ms. So the rect was read at the old size and divided by the new scale: the shade
landed exactly `1/k` too far down and right (1600 x 900: centre 206, 1019 stage px instead of 171, 844; radius 161
instead of 133). It sat below the portrait, ran into the shrunk stage's bottom edge, and the strip cut it off with a
hard line. Nothing was clipped by an `overflow` (the stage is `overflow: visible` in the theater); the shadow was in
the right layer, at the wrong place.

**Fix.** `stage.ts` re-publishes the same fit once the ease has settled (`THEATER_SETTLE_MS`, one debounced timer per
theater change, never per frame), so every `onStageChange` measurer reads the stage at rest. Plus a soft static
skirt off the rail and off the strip (`::before` gradients in `liveTheater.css`) so the shrunk game fades into the
frame, and the two gold hairlines that drew the hard seam are gone.

## B. Copy trim across the spectator UI (R-SPECTATE-COPY-01)

Removed: "Featured · Final two / Fighting now / Ranked" (now just the Final 2 or Fight tag), "Round 13 · one fight
from 1st place", every Hot right now sentence ("A player was knocked out. 4 left, 9 Health.", "Made a triple...",
"Fighting X for 4th of 6..."), every "Nth of N" place line (rail tiles, peek, grid, Around the arena, the veil), the
pop-up's "Knockout in X's game", "X finished the game.", "Watching next in N", "Watch <name>", "Stay here", "Watch this
game", "Watching now", "N people watching", "N watching now", "Quiet for now...", the hub's empty and loading
sub-lines, the page eyebrow, " · Ranked" after the rank, "The game appears in a moment.", and the long Spectating
settings notes. `shortStep` now reads "R4 · Shop" / "R4 · Fight". The place shows only on the featured banner of a
Final 2, as a number ("1st").

Verified: focused vitest (live, gamesPages, versusGroupRoom, spectatorHud, backdrop, rules), typecheck, lint, and
before/after Playwright screenshots at 1280 / 1600 / 2560 on a fake live directory (`?fakeLiveRoom=1`; the new DEV
`__liveEndDemo` opens the Watch next notice).

## Round 2 (same day, owner: "make it as minimal as possible while being easy to use")

- **The theater no longer shrinks the game.** `setStageTheater(px)` now RESERVES the rail's width at the window's right
  and the stage re-fits as it would in a narrower window (`applyScaledStage` subtracts the reserve; the scaled branch is
  forced so `--lvw` is the narrower width). Full height, no bar under the game, no eased `scale` at all, so the shade
  measurement can no longer be read mid-ease (the round-1 settle timer went with it). The window-sized Pixi canvases
  widen by `--lvt-rail-l` so they still draw the whole window 1:1. Two window readers had to learn the reserve:
  `gameBox()` (its jsdom fallback compared the fit to `innerWidth` at s = 1) and `useDockedRail` (its `view` was the
  whole window, and it only re-measured on a window `resize`): at 2560 the docked lobby rail sat under the rail.
- **Minimal overlay.** The bottom strip (Around the arena, the two toggles, the keys) is gone. The rail is: who I watch
  and Leave, LIVE · N and an Auto switch, the tabs, compact tiles (moments live on the tiles' tags). The Prev / Next
  buttons and the permanent key row are gone; the key hints and tile numbers show on rail hover.
- **Auto-director** (`directorScores` / `byDirector` / `pickDirected` in `liveRoom.ts`): phase, Final 2s, rank, watched,
  APM, Gold spent, board power, close games; relative-to-best scoring, ties by the heat order, 30 s hold.
- **New listing status fields** (optional; `liveRoomExtras` plus `apmNow` in the publisher, on the existing 15 s beat):
  `apm` (rounded to 5), `gold` (goldSpent), `power` (board Attack + Health), `runes` and `rune`, `ancient`, `streak`.
- **New moments**: rune, ancient, tier (6 or 7), streak (3, 5, 7), friend (a game appearing; pops only for a friend).
  Every pop-up switch now defaults OFF; the prefs moved to `ascent.spectatorPrefs.v2` so the new defaults reach everyone.

## Round 3 (same day): the 1:1 view, a top bar, one glide (R-SPECTATE-THEATER-03)

Owner: "the animation for bring up the spectator panel and closing it is jarring and janky" and "i kinda want the view
shrinking for spectate to maintain the 1:1 view so that it doesnt jumble the way the game looks ... a bar up top".
The round 2 reserve re-laid the game out in one frame (the jank) and changed its composition (the jumble).

- **The 1:1 view.** The reserve is gone. `setStageTheater(k)` again draws the whole stage `k = (W - rail) / W` smaller
  (round 1's CSS `scale` on `#stage`, the settle re-publish after the ease), but ANCHORED AT THE BOTTOM-LEFT: `scale: k`
  about the top-left plus `translate: 0 oy`, `oy = H (1 - k)`. Both are linear in the same eased progress, so the game's
  foot never moves mid-glide. The game's layout never changes.
- **The coordinate rule grew an origin.** With the game anchored at the bottom, the stage's top edge is `oy` px down
  (`StageFit.oy`, 0 everywhere else). `pointToStage` / `rectToStage` / `gameBox` apply it; bare y positions now go through
  the new `yToStage` / `yToScreen` (lengths and x still use `toStage` / `toScreen`). Converted every y-position site that
  can show while spectating a lobby game (Recruit's floats, sparks and devour bolt, lobby damage floats, spell / ruby power
  numbers, pings, the emote menu and bubbles, cast previews, dice, the docked rail's view, Ancient FX, rune lock-in,
  draggable panels, the spectator HUD). Not converted: the player's own drag ghost and Versus / party / hero-select / tool
  screens, which never run in the theater (oy is 0 there). The Pixi `.pixi-screen` canvases take `scale: 1/k` about
  their bottom-left, the same corner, so measured screen points still land (exact at rest, within ~1% mid-glide).
- **The frame moved out of the stage.** The rail and the new top bar are portalled to `<body>` in screen px, so their
  slides are exact and flush with the game at every frame: rail `translateX(100%)` shut (exactly its width, no extra),
  bar `translateY(-100%)`. One `--lvt-glide` (460 ms, `cubic-bezier(0.22, 1, 0.36, 1)`) drives the stage, the canvases,
  the rail, the bar and the skirts. Reduced motion: instant.
- **The top bar** holds who I watch (moved off the rail): portrait, name, crest, round and phase, Health, Armor, tier,
  the place in a Final 2, watchers, Leave. Its navy is the top slice of the rail's gradient (`background-size: 100%
  100vh`), so bar and rail read as one L-shaped frame; a static skirt fades the game's top edge into it.

## Round 3 review: the bar goes to the bottom

Owner, approving round 3: "put the bar back at the bottom though, then we're good to merge it all down".

- The game is now anchored at the window's TOP-LEFT: plain `scale: k` about `#stage`'s top-left, no `translate`. So
  `StageFit.oy` is 0 again and `--lvt-oy` is no longer written. `theaterOriginY` returns 0 (`theaterBandY` gives the
  band). The `yToStage` / `yToScreen` plumbing and the converted call sites stay; with `oy` at 0 they reduce to the plain
  scale, which retires the risk of an unconverted y site.
- The bar fills the band under the game (`bottom: 0`, its navy the bottom slice of the rail's gradient), and shuts with
  `translateY(100%)`, so it slides up from the bottom in the same glide. Its skirt fades the game's BOTTOM edge into it.
  The `.pixi-screen` inverse scale is about the top-left now (`transform-origin: 0 0`).
- Rules THEATER-01/02/03, LIVERAIL-01 and COPY-01 say "bottom bar" and carry the quote; the patch note moved with it.
- Found in the review stills: with the top-left anchor the portrait's shade jumped mid-glide (StatusBar measured the
  portrait as the glide began and divided by the TARGET scale; the bottom anchor had mostly hidden that). In the
  theater StatusBar now measures the portrait against `#stage` as it is drawn at that moment, which is exact at any
  point of the ease; the settle re-publish stays as the backstop. R-SPECTATE-THEATER-02 says so.

## Round 4: the bottom bar becomes the game so far (R-SPECTATE-GAMESOFAR-01)

Owner: "what exactly does the bottom area show? how can we make that a bit more interesting? can we add stats for the
game so far like apm w/l fights, gold spent etc? it looks barren and pointless rn".

- **What the spectator already has.** The watch screen's run is the player's whole `RunState` less its secrets
  (`versus/spectatorView.ts`), so the lobby's fight log (`lobby.encounters`: per round, outcome and the damage both
  ways, seat 0 is the player), `goldSpent`, `triplesMade`, Health / Armor / Tier and `history` are all there, live. APM
  is on the listing row (`status.apm`, 15 s beat).
- **One new tally, display only.** Refreshes, minions bought and sold, and the round each Tier was reached were never
  kept run-wide (only per turn, or Pete's own `refreshCount`). `RunState.tally` (sim `displayTally.ts`) is written in
  ONE place, `reduce`, from the action's diff (an accepted `roll` / `sell` / Shop-minion `buy`, a tier rise), so every
  path counts the same and a refused action counts nothing. Nothing in the sim reads it. (Note: `runTally.ts` already
  exists for tribe-union plays; the new file is `displayTally.ts`.)
- **The bar** (`LiveTheater.tsx` `GameSoFarPanel`, pure derivation in `live/gameSoFar.ts`): identity left; the fight
  strip centre (the newest pips that fit, `barPipsFit`, the round being played pulsing by opacity); the record and
  streak under it; 8 stat tiles right; watchers and Leave at the end. Values pop once on change (`lvt-bump`; the
  first name tried, `lvt-pop`, is the pop-up card's class and hid the value). Derived with `useMemo` over the run fields
  it reads (the spectator keeps unchanged references), never per frame.
- Skipped: nothing the brief listed; "Health lost" is shown as damage taken (the lobby's charged damage, Armor first).

## Round 5: the rail goes to the left, faded hero art (R-SPECTATE-THEATER-01/03, R-SPECTATE-LIVERAIL-01)

Owner: "spectator stuff looks great", then "i wonder if the game browser being on the left side is cleaner since it
kinda competes with the lobby rail".

- **The anchor is the top-RIGHT.** `#stage` takes `scale: k` about its top-left plus `translate: --lvt-ox 0`, with
  `ox = W(1 - k)` (`stage.ts` `theaterOriginX`). Both are linear in the same eased progress, so the game's right edge
  stays on the window's at every frame and its left edge is the rail's right edge. `StageFit.ox` mirrors `oy`:
  `xToStage` / `xToScreen` are the X POSITION converters, `toStage` / `toScreen` are lengths only now, and
  `pointToStage` / `rectToStage` / `gameBoxOf` apply `ox`. Every x position that was converted with `toStage` beside a
  `yToStage` moved to `xToStage` (FX floats, pings, emotes, the scout card, draggable panels, Ancients, Dice, the
  Wipe preview, Rune lock-in), plus the theater-visible sites that never had a `yToStage` (the spectator's cursor, the
  rebirth pillar, the strike solver, the Duos pass and hat throw). Deltas and lengths keep `toStage`.
- The `.pixi-screen` inverse scale is about the top-RIGHT corner (`transform-origin: 100% 0`): canvas point c lands at
  `ox + k(W + (c - W)/k) = c`, so it cancels both the scale and the translate.
- The rail is `left: 0` and shuts with `translateX(-100%)`; its skirt fades the game's LEFT edge; the peek card opens to
  its right; the Live handle is a drawer pull on the left edge, half way down (at the top-left it covered the game's own
  plate, seen in the first shut still). The bar stays the window's full width under the rail (z 1 under z 2),
  so no gap can open mid-glide; its content starts at `--lvt-rail`. The pop-up sits in the game's top-right corner
  with the frame open or shut (nothing is above it now).
- **Faded art.** The bar and every rail tile show the full `heroPortrait` (with the opponent-skins rule) as a strip at
  the left edge fading right (`mask-image: linear-gradient(90deg, #000 30%, transparent)`, the All games rows' look),
  with the text starting after it. In the bar it is the band's full height; in a tile it sits 2 px inside the gilt
  edge so the WATCHING ring stays whole. The round medallions are gone from both (the swap veil keeps its big one).
