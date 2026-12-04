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
