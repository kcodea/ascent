# 2026-12-06: the Snapshot Viewer (dev tool)

Owner ask: "build a snapshot viewer tool that allows us to see all snapshots visually. we will use this to modify/remove
snapshots by making adjustments and sharing them with you", then "it needs to look clean and be easy to use. we need
search functionality too". Later the same day: a window rather than full screen, the game's own menu look (the Ph kit,
no native dropdowns, the gauntlet cursor everywhere), "Active"/"Inactive" for seat state, strength range filters, one
round at a time with the spectator's round pips, and the hero power with its Ancient plus the runes.

## What it is

DEV MENU → Snapshot Viewer. A dev window over the dimmed game (dev builds only, like the Bug Board) over the lobby's snapshot
pool: every `pool_runs` row (1,084 runs, about 14,170 boards on the day) on the left, and the picked run on the right.
The run opens on its FINAL round; a strip of round pips (the spectator's green win / red loss / grey draw boxes) picks
any other. A pip shows a dot when its round has edits and is underlined teal when it holds the searched card. Each round draws the board with the real `Card` (the ladder pages'
`.lb-team` tiles), and under it that round's hero power with its Ancient (`SeatPower`, the post-game plate with
its hover tip; before the Ancient pick it is the plain power) and its runes (`LbRunes`, live rune values).

- **Search:** player, hero name or seed in one box. A second box, "Has card…", finds every run that played a card in
  any round (an exact card name, or any card whose name contains the text). Matching runs show how many rounds had
  it, and the card is outlined in the run.
- **Strength columns:** every run shows three 1-100 numbers under titled columns: Game (the run ranked among active
  runs on all the rounds it played, the `strength` column), Early (rounds 1-9) and Late (rounds 10+). Click a column
  title to sort by it, strongest first, again for weakest first; unrated runs sort last both ways.
- **Filters and sort:** hero, set, patch, a strength range (quick 1-25 / 26-50 / 51-75 / 76-100 chips or typed
  From/To, on the whole run, its early rounds or its late rounds; unrated runs drop out once a bound is set), Active or Inactive (whether the lobby can seat the run), only runs I edited; newest, oldest,
  strongest, weakest, most rounds, most edits. ↑ and ↓ walk the list.
- **Edits:** remove a whole run (the only removal: the owner unlists whole games, never single rounds, 2026-12-06),
  click a minion to set its Attack/Health or remove it, add a
  note to a run or a round. An edited minion shows its new stats with "was 2/2" under it. A removed run is greyed. "Review edits" lists every pending edit as a plain sentence, each one undoable. The draft survives a reload
  (localStorage).
- **Send to Claude:** writes the edits to `.local/snapshot-edits/edits.json` (plus a timestamped copy in
  `.local/snapshot-edits/history/`). Falls back to the clipboard when the dev endpoint is missing.

## What it never does

It never writes to the database. A Claude session reads `edits.json`, shows the owner every SQL statement and a
read-only preview, and applies it after a yes. The owner's word for removing a run is UNLIST (2026-12-06): how an
unlisted run is kept out of the draw (a reversible block list, or a delete with a backup) is still the owner's call.

## Code

- `packages/ui/src/snapshotViewer/snapshotViewerModel.ts`: the pure half (edit keys, put/drop, filters, sort, the
  work-order file, plain-sentence descriptions, the saved draft). Tested.
- `packages/ui/src/snapshotViewer/SnapshotViewer.tsx` + `snapshotViewer.css`: the overlay. Reads `pool_runs` and
  `boards` with the public client (both are public reads); one run's boards are fetched on pick and cached.
- `apps/web/snapshotEditsPlugin.ts` (`apply: 'serve'`): `POST /__snapedits/save` (the file write, fixed path) and
  `GET /__snapedits/card-search?ids=` (a JSON containment scan of every board's minions, about 5 s, longer than the
  anon role may run a query, so it uses the service-role key from the untracked repo-root `.env`, read-only, as the
  Bug Board does). Tested.

## Checked

Headless Chromium on a dev server against the live pool: the list, a run's 16 rounds, a stat edit, a run removal,
the review list, a card search ("chip" found 70 runs with Chipper), and the save endpoint writing the file. After the
round strip: the run opens on its last round, a pip click switches rounds, the power tip shows the Ancient's text,
every control reports the gauntlet cursor, the board stays on one line at 1920 and at 1280 (the seven tiles scale to
the panel width through a ResizeObserver, never per frame), and no page errors. Opening the viewer now closes the DEV menu, which
otherwise sat over the run list.

## Not done

- No apply script yet: the first apply will be by hand, with the preview. If edits become routine, a
  `snapshots:apply --dry-run` tool is the next step.
- Phone layout: it is a desktop dev tool.
