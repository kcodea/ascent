# 2026-12-22: the planner board goes into Season 1

The owner asked for the Location Builder board to be baked into `feat/season-1`. Developers only, with the rest of the season.

## What came in

- Five minions only a rune gives: Everything, Elder Shrieker, Wick, N-Gin 1, Recycler, with the Equipment Disperse and Shriek.
- The spell Engrave, eight new runes, three changed runes, and eight Cascades runes the season keeps.
- 52 pictures from the board.

## What to know

- **Wick runs before the fight exists.** `core/combat/wick.ts` swaps the body for a copy when the boards are built, the Megamimic shape, so its copy's own Start of Combat fires. The copy has no `sourceUid`, so the run keeps the 1/1.
- **Shriek refuses when there is nothing to trigger** (`needsEndOfTurn`). A new End of Turn rune armed by its own flag must be added to that check in `equipmentAim.ts`.
- **Shared art:** Buddy System, Chorus, First Round, Gild Pact, Lazarus, Playing Catch, Rallying and Recollection are also live in Cascades, so their new pictures reach players when this branch merges.
- **Gilded versions were not on the board.** They are Claude's choice and are listed in R-S6-REWARD-MINIONS-01.
- The board calls its middle location Tranquil Hills now (it was Swampland).
