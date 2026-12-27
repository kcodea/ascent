# Picky Dragon: Same Again (2026-12-25)

Owner, on the concept page: "Same again for picky is good but doesn't need the like swirl, make that part simpler", then "picky looks fine
for the animation". Rule: R-PICKY-SAME-AGAIN-01. Code: `packages/ui/src/pickyChoice/`.

- The card he gives you is a real card of the hand from the first frame. `expectPick` hides it and `flyIn` brings it out of the type card,
  so there is no second copy to keep in step. If nothing is drawn, or a play is cut short, it is simply shown.
- It rides his swing the way Gallows' axe does (hit at 1140 ms). A swing too short for it, or no swing (Rallying, a rune, an Echo), and
  it plays on its own clock.
- The type cards are the ones painted for the Tribes Choice concept (`types.webp`, ten in a row).
- `OpponentHand`: the first card an EMPTY enemy hand was given just appeared. It now arrives like any other, whoever gave it.
- Assumed, to be corrected by the owner: the sound mix ("Magic").
