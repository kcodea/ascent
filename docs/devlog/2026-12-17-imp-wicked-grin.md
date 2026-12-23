# The Wicked Grin: the Imp buff animation (2026-12-17)

Kevin and Mike picked concept E, in purple: *"We like the grin, go ahead and build that."* Rule: `R-IMP-GRIN-01`.

**What plays.** An ember skims from the giver to each Imp, two burning eyes and a grin open on the card, it snickers, and the
face sinks into the card as the number goes up (520 ms at 1x). It replaces the purple ribbon for these buffs, in the Shop, at
End of Turn and in combat, on both sides.

**What counts.** A buff that raised the run's Imp Aura (same step, effect and card as a `tribeAura` of `imp`), plus Rouge
Rogue, whose buff is for this combat only and raises none. "Give your minions" that happens to land on an Imp keeps its
ribbon, so Chef Raag shows both.

**Things that would be easy to break:**

- The fel fire's drawing surface now takes a palette (`Fuel`), and `fireStage.ts` is shared by both. Same shader, purple fuel.
- All Imps buffed in one moment are one play (two draw calls). A buff that comes while the face is up joins it: one more
  ring, at least 110 ms after the last. `grinStep` gives that answer to the picture AND to the numbers, so Impossible Todd's
  fast chain can't split them.
- The face follows its card. The first build aimed at the settled slot and the faces sat half a card off while a played or
  summoned minion opened a gap. Cards are read together, once a frame, for the first quarter second, then every 80 ms unless
  the row still moves, and never after the face has sunk.
- With no Imp on the board the grin shows beside the giver, toward the middle of the board.
- In combat a beat with an Imp buff holds at least 640 ms at 1x, or the next beat would cover the landing.
