# 2026-12-30: the card drop has its own on-play moment

Mike asked for a tuner "that determines how long after letting go the "on-play" effect occurs, like shout as an example" (R-PLAY-FREE-FALL-01).

- `playMs` in `freeFallMotion.ts` ("On-play effect" in the Free Fall tuner, 0 to 1500 ms). It starts at 130 ms, the landing at today's hang and fall, so nothing
  changes until it is moved.
- What the play sets off now has its own clock in `freeFall.ts` (`plays`), apart from the fall: `fallLeadMs`, `afterFall`, `useFallHold` and the new
  `onPlayed` read it. The thump, the card's voice and the dust still use `onTouchdown`.
- It counts from release (the frame the drop is first seen), so changing the hang or the fall does not move it.
- "Drop it again" repeats the Shout's burst too, so the timing can be judged without playing a new card.
- **The sell window** (Mike: "we need to be able to change that separate from when it hits the ground"): `grabMs`, "Sell window opens" in the tuner, also 130 ms to
  start. Hover and pick-up are locked by `data-nograb` / `isGrabLocked` until then, no longer by `data-falling`. Picked up in the air, the
  minion is simply in the hand again: no dust at the empty slot.
- **Grabbed early, it goes off early** (Mike: "the effects should go off the moment it is grabbed"): `grabbed()` lands it, runs what waited and calls
  `hurryShop` (`fx/shopHurry.ts`), which takes the rest of the wait off everything that action scheduled. The wait is baked into each delay at the
  commit, so a NEW timer that includes `fallLeadMs()` must be a `shopTimeout` / `shopFxLater`, and a new clock of its own must ask with `onShopHurry`.
- **Ships with** (Mike, 2026-12-30): hang 40, fall 40 (so it lands at 80), on-play effect 40, sell window 60; everything else as it was.
