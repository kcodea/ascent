# 2026-12-29: the free fall drop is back on

Mike asked for the drop he made (R-PLAY-FREE-FALL-01, off since 2026-12-23) in his test build, with "exactly the settings i had saved for it".

- **The switch:** `FREE_FALL_ON` in `packages/ui/src/freeFall.ts` is `true` again. `freeFallMotion.ts`, `coalesceDrift.ts` and `dragFeel.ts` were not
  touched while it was off, so the numbers are the ones he signed off: hang 180 ms, fall 120 ms, height 4%, tilt 29, slot pull 135%.
  The "Free fall drop" page opens on older numbers (hang 250, fall 150, height 17%); he tuned them again in the game after it.
- **One fix.** Since R-MEDALLION-ORDER-01 a card can be lifted to layers 5 to 11 for its medallion, over a falling card's 4. A minion fell
  behind neighbours with big stats. The falling card is now on 14 and its shadow and plate on 13 until it
  lands (`data-down` puts them back on 3), or the shadow would fade out over the minion.
- **No big flicks** (Mike: "we need this removed completely"). Three things made a flick drop "from really far away", all fixed in `freeFallMotion.ts`:
  - It was let go before its 360 ms pick-up shrink (`.dragshrink`) ended, so it was up to 1.37 times too big. It is back at the held size in 60 ms (`grip`).
  - The throw carried it on, up to 170 px further from the slot. The throw now only helps it toward the slot.
  - The third play inside a second drops with no hang in 120 ms, however far off it was. A far one now takes up to 220 ms.
- **The fast drop is switched off** (Mike: "can we remove the "fast drop" functionality for now? just toggle it off?"). `FAST_DROP_ON` in `freeFall.ts` is
  `false`: the third play inside a second hangs and falls like any other, and what it does waits for its landing.
- **The random far drop** (Mike: "it would just randomly glitch it seemed"; his clip showed it). A sold minion leaves a copy of itself on screen for a
  moment while it turns to light (`holdSold`), in the class `.dragcard`. A minion played in that time was measured on the copy, so it fell from where
  the other one was sold. A spell cast with no target leaves one too (`holdSpent`). Copies now carry `data-copy`, and everything that reads the held card uses `LIVE_DRAG` (R-DRAG-LIVE-01).
- **A frame at rest before the fall.** 2 of 80 logged drops on Mike's PC reported the minion in its slot for one frame, then back at the start of the fall. The likely
  cause is an animation whose start time lands a frame ahead with no backwards fill; the fall has one now. Not reproduced in the cloud (0 of 10).
- **New numbers** (Mike, after playing it: "here are the drop speed values"): hang 180 to 70 ms, fall 120 to 60 ms, throw 100% to 55%, slot pull 135% to 165%,
  fast play drop 120 to 60 ms (still switched off). The rest is unchanged. A drop now takes 0.13 s in all, down from 0.3 s. The preview page has them too.
