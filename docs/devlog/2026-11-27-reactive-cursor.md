# 2026-11-27 — Reactive Cursor: the cursor wears your board's main tribe (plumbing; art pending)

Owner (Mike): *"lets make it a toggle-able setting called "Reactive Cursor" where the cursor automatically changes to the
theme of whatever tribe you have the most of on your board. A tie is broken by whichever of the tied tribes unit is
furthest left on the board"*. It started as a tribe-cursor cosmetic idea and became a setting instead ("For now, lets
not make it a drop"). Oracle rule `R-CURSOR-REACTIVE-01`.

## What shipped

- **One cursor source.** All 160 cursor rules in `packages/ui/src/**/*.css` now read `var(--cursor-default)`,
  `var(--cursor-open)` or `var(--cursor-closed)` instead of a raw `url('/cursors/…') x y`. The three properties live
  once on `:root` in `styles.css` and are the gauntlet, so nothing looks different. `reactiveCursor.test.ts` fails on any
  new raw `cursor: url(` in a CSS file. A hand-written cursor is now `cursor: var(--cursor-open), pointer;`.
- **The pick** (`packages/ui/src/reactiveCursor/reactiveCursor.ts`, `dominantTribe`): count each tribe on `run.board`
  (tribe, tribe2, spell-added tribes; an All-types minion counts toward every tribe; Neutral never). Most wins; a tie
  goes to the tied tribe of the leftmost minion that holds one (printed order within a minion; an All-types minion
  settles nothing). The recruit board is not edited by combat, so the cursor holds still through a fight.
- **Applying it** (`ReactiveCursorDriver.tsx`, mounted in `Game.tsx` beside `FpsCounter`): the store selector returns the
  tribe as a string, so it re-renders only when the tribe changes, and then writes the three properties inline on
  `<html>`. Off, in menus, at game over / victory, replaying, spectating or live-watching: the properties are removed
  (the gauntlet).
- **The switch**: "Reactive Cursor" (default off, `localStorage` `ascent.reactiveCursorOn`) in both settings panels
  (EscMenu Cosmetics section; shell Settings, Cosmetics tab, "Cursor" section). **Hidden until some tribe has art**
  (`reactiveCursorReady()`), because until then it would do nothing.

## The art (2026-11-28, feat/tribe-cursor-art)

The owner painted one pointer per tribe (`Reference Art/<tribe> pointer.png`, 1254 px, full colour), not the three white
vector states first planned, so **one image paints all three cursor states**. `node scripts/build-tribe-cursors.mjs`
builds them: clears the near-transparent fringe the background removal left (`--alpha 48`), trims, fits a 46 px square
(`--size`; the owner asked for 15% over the first 40 px) and its 2x, bakes a soft glow round it in the tribe's
colour (its `--t-<tribe>` token in styles.css; `--glow` strength (default 2.5, owner: "make the glow stronger"), `--blur` sigma (2.5), `--glow 0` for none; the owner's
pick over a black drop shadow, since a CSS cursor cannot take a `filter`) on a 60 px canvas, and places each hotspot: the owner's own click points (`OWNER_HOTSPOTS`, marked on a preview 2026-11-28, as fractions of the art so a resize keeps them), else the opaque pixel nearest the top-left corner.
It writes `apps/web/public/cursors/tribes/<tribe>.png` + `@2x.png` and `packages/ui/src/reactiveCursor/tribeCursorArt.json`
(tribe → hotspot), which is the list of tribes with art. The cursor is an `image-set()` of the two, so it is crisp on a
high-DPI screen (checked: Chromium accepts it in `cursor`; Electron 44). To change one: replace its PNG and run the script
with `--only <tribe>`; to resize all: `--size <px>`.

## Not done / calls to check

- Spectator and replay ghost cursors (`SpectatorCursor.tsx`, `ReplayCursorGhost.tsx`, `ReplayDragGhost.tsx`) stay the
  gauntlet: only your own mouse changes.
- `apps/dash` (the separate dashboard app) still has its own raw cursor urls; it is not the game.
