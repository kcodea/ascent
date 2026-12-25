# Season 1 locations are scored from 20 games

Owner, 2026-12-23: "i think we need to score boards within their location as soon as possible, maybe by 20 boards".

- The bar for giving a location its own strength reference drops from about 75 recorded games to 20 (`PLACE_MIN_GAMES`).
- `npm run strength -- places` does it in one command: it counts, draws the two frozen files, and adds the location to
  `strengthSets.ts`. `rescore` prints the counts too, so a ship says when a location is ready.
- At 20 games a late round can hold only a few boards. A round under 10 also takes the final boards of games that ended before
  it, which is what a table really meets then (a finished game keeps fielding its final board).
- The pool still draws a location's games without asking for a medal. With so few, a medal would hide most of them; the table
  already seats the ones in the medal first.
- Counts that evening: Cascades 14, The Sunken Archive 12, The Emberforge 15. None is scored yet.
