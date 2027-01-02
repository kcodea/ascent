# Launch waits for less, and no game starts without its pictures (2027-01-02)

Michael: "we need to ensure theres never any pop in before someones first game", then "Yes, build it".

- **Launch gate**: 3,161 pictures before, 2,414 now. Out of it: other players' minion skins (about 700 files, 64 MB) and
  the backdrops not on the table. Both still load, in the `idle` lane. Hero skins stay in the gate: they are faces all
  over the menus and only 19 MB.
- **Game hold** (`gameArt.ts`): a lobby's seats carry their skins from creation, so a game's exact pictures are known
  before its first frame. They go to the `now` lane and `Recruit` does not mount until they settle. The launch curtain
  waits under its own cover and begins the lobby reveal after; Continue, replays and watched games use `GameArtCover`.
  The wait is capped at 30 s. Versus tells the server its intro is over only after the hold.
- **Menus** (`useArtHeld.ts`): stored boards and the Collection's grid appear whole; packs and chests wait for the found
  skin; a new backdrop is fetched before it replaces the old one; small faces use `FadeImg`.
- **Phones** are unchanged: they stream their art and never had the full gate.

Measured in cloud Chromium, empty cache, 60 Mbps, one run each: gate 35.6 s before, 24.1 s after. With seat 5's skins
slowed to 8 s each, the Shop appeared only after the last one, with no picture pending.
