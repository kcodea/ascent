# Lantern of Souls sets them free, and swaps go through portals (2026-12-24)

Owner: "Lantern of souls all looks good. Wire that up / Displacement and Sarah swap look great. Build that".

- `packages/ui/src/lanternCast/`: one soul per Undead, in the Undead teal, in the Shop, at End of Turn and in combat. The rise of the
  Undead Aura does not name its spell, so `lanternSource.ts` reads it off the records beside it (your last cast, `castFx`, and in a
  fight the `sc` line that follows the buffs). It replaces the Aura's blades, the generic cast effect and its sound for this spell only.
- `packages/ui/src/swapPortal/`: Displacement violet, Darah white and gold, landing at 400 ms. `RunState.swapFxBy` says whose swap it
  was. The run has already traded the two minions when the animation starts, so the real cards are hidden (`data-swapping`) and
  pictures of them go in and come out. A picture's Attack and Health discs are drawn by `portalCard.ts`: a milestone frame is only the
  ring, its colour is `.mstint`.
- The old swap arrows (`pixiFx.swapArc`, `swapFxConfig`, `SwapFxTuner`) are removed.
- New painting for Lantern of Souls (art B, the open door; owner 2026-12-25: "i think i like b").
- Assumed, to be corrected by the owner: the first sound mix of each ("Candle and souls", "Rift").
