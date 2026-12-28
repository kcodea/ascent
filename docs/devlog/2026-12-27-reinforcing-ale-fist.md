# Reinforcing Ale: Fist on the Table

The owner picked concept E, "Fist on the Table". Rule: R-FX-REINFORCING-ALE-01. Code: `packages/ui/src/aleFist/`.

- **Which card is the Ale's.** The Shop had no way to tell: `RunState.aleRecruitFx` now names the hand cards each cast gave and who cast it
  (cleared per action). In a fight `toHand` carries the `spellId` that gave the card. End of Turn needs nothing new: the card is granted on the
  Ale's own beat (`castsInTurn`).
- **The flight** (`handFlight.ts`) is a copy of the real card. The real one is only out of sight in its slot and keeps the pointer, so the first
  touch ends the flight. The copy wears the hand's own dress (`.zone` / `.row.hand`), so it ends exactly on the card at rest.
- **The gauntlet** is drawn by the Ales' shared crystal signs (`aleSigns/signMesh.ts`, with `signSheet` for a picture of one's own). Its picture is
  baked by `scripts/bake-ale-fist.mjs`.
- **Nothing waits for it**, except that End of Turn holds the board until the last card is in the hand, as it does for Picky Dragon.
- **Sound** is unchanged. The owner has not picked one.
