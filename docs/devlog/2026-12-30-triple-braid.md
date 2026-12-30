# 2026-12-30: a triple braids into the Gilded card (R-FX-TRIPLE-BRAID-01)

Michael picked the look on the page "The triple" and locked its settings; they are `BRAID` in `gildBraid/braidDraw.ts`,
and the speed and gaps are in `gildBraid/braidConfig.ts`. After trying it he raised the speed from 190% to 205%. The DEV Triple panel moves it.

- `braidDraw.ts` is pure (timing and picture), `braidFx.ts` runs it in one instanced draw plus a copy of each card, `braidSound.ts` times the original
  whoosh and impact: a whoosh as each copy leaves, the impact as the card turns gold (658 ms). The `sfx.triple()` chime still plays when the triple happens.
- Two gaps closed: a Discover pick, a bought card or a summon no longer starts mid-screen, and every set one action finishes plays, 390 ms apart.
- The rows hold until the copies have left (`holdSlides`, and a delayed `--hand-glide`).
- A copy is laid out at its row's size and then scaled. Stretching the box instead put the glow off the card, because a card's art is sized by `--ccw`.
- The old `gild-trail` def stays: the Ancients use it.
- Not measured: frame rate on a real graphics card.
- The copies are all built, then all measured, then all placed: one layout for a triple. Doing each in turn made the first frame of it long (12 ms to 5 ms here).
