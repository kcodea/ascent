# 2026-12-23: a Discover option that completes a triple says so

Owner, with two Spear Wardens held and a third in the Discover: "it should show that in the discover window with the same
triple animation we have". Rule: R-TRIPLE-HINT-DISCOVER-01.

- **`packages/ui/src/tripleHint.ts`** is now the one answer to "would taking this card complete a Gild?". The Shop's hint moved
  into it, and the Discover asks the same function. A Shop offer that is already Gilded, or can't be Gilded, no longer lights up.
- An option that lands Gilded, locked, or in the Shop shows no hint, because its pick completes nothing.
- On a phone the options are whole plated cards, so the gold goes on the plate's own glow layer instead of a box.
