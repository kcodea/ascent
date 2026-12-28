# Board and Gold effects, batch 1 of the effects overhaul

Mike reviewed every live workbench effect on a page of moving sketches and approved 79 replacements. This is the first
batch: the 12 on the board itself (R-FX-BOARD-LOOKS-01).

- **`packages/ui/src/moveFx/`** is the shared player for the rest of the batches. `moves.ts` holds small pieces of motion,
  each a pure function of time. `looks.ts` is the list of moves that makes up each approved effect. `moveFx.ts` plays one
  on a button, a card or a place, on the two effect canvases. A new effect is one entry in `looks.ts`.
- `playDef` sends those ids to it, so every caller (bindings, spectators, Duos) got the new effect without a change.
  The old defs stay in the library, and are the fallback when a look cannot be drawn.
- **Bending the board behind a button** is the existing glass lens (`glassLens.ts`), one round piece stretched to shape,
  so an effect needs two filters in all, made at boot.
- **The sale**: the card is gone from the page by the time the sale is presented, so a copy is taken while it is still in
  the hand (`holdSold`). The `sell` def now only supplies its sound.
- **Smart Refresh**: React replaces the card elements when the offers swap, which ended everything playing on them. A play
  now finds the card with the same uid once and goes on.
- Removed: the Refresh blast and dust, the End Turn dust, bolts and flash, their tuner dials, and `pixiFx.refreshBlast`.
