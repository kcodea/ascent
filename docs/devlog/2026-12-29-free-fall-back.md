# 2026-12-29: the free fall drop is back on

Mike asked for the drop he made (R-PLAY-FREE-FALL-01, off since 2026-12-23) in his test build, with "exactly the settings i had saved for it".

- **The switch:** `FREE_FALL_ON` in `packages/ui/src/freeFall.ts` is `true` again. `freeFallMotion.ts`, `coalesceDrift.ts` and `dragFeel.ts` were not
  touched while it was off, so the numbers are the ones he signed off: hang 180 ms, fall 120 ms, height 4%, tilt 29, slot pull 135%.
  The "Free fall drop" page opens on older numbers (hang 250, fall 150, height 17%); he tuned them again in the game after it.
- **One fix.** Since R-MEDALLION-ORDER-01 a card can be lifted to layers 5 to 11 for its medallion, over a falling card's 4. A minion fell
  behind neighbours with big stats. The falling card is now on 14 and its shadow and plate on 13 until it
  lands (`data-down` puts them back on 3), or the shadow would fade out over the minion.
- **A flick fell from too high.** Picking a card up eases it down from its hover size over 360 ms (`.dragshrink`). A flick lets go before that
  ends, so the drop started up to 1.37 times too big and swelled to twice board size. The shrink now finishes during the hang (`grip`).
