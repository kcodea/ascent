# Hand, rank and hero effects, batch 3 of the effects overhaul

The 8 approved effects of the `hand` group (R-FX-HAND-LOOKS-01), built on batch 1's player (`packages/ui/src/moveFx/`).

- **Effects that last** (`Look.lasts`): Lucky Seat's hearts and Funeral on Loan's smoke play until their caller ends them. Every move in them is
  marked `loops`. They remember where the card has been (`Trail`), so hearts already in the air trail behind a card that moves.
- **While a card is dragged it is held above the effects canvas.** The front layer of a lasting effect goes up to the canvas above it
  (`FireStage.lift`) for the drag, or the card hides its own hearts.
- **The post-game rank screen covers the board's canvases**, so its two effects play on the canvas above it. A glow meant for behind the medal
  would land on its face there, so the medal is drawn again between the two layers (`faces.ts`), wearing what GSAP gives the real one.
- The rank swap moved to the effect's own burst (340 ms up, 220 ms down; the beat is still 900 ms).
- The Duos stream is pearl with a blue closing ring, no longer teal. Its colour dials and its pre-warm are gone.
- The hand buff spawns no particles now, so its share-out over a wide fan is gone.
