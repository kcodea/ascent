# 2026-12-30: the card drop has its own on-play moment

Mike asked for a tuner "that determines how long after letting go the "on-play" effect occurs, like shout as an example" (R-PLAY-FREE-FALL-01).

- `playMs` in `freeFallMotion.ts` ("On-play effect" in the Free Fall tuner, 0 to 1500 ms). It starts at 130 ms, the landing at today's hang and fall, so nothing
  changes until it is moved.
- What the play sets off now has its own clock in `freeFall.ts` (`plays`), apart from the fall: `fallLeadMs`, `afterFall`, `useFallHold` and the new
  `onPlayed` read it. The thump, the card's voice and the dust still use `onTouchdown`.
- It counts from release (the frame the drop is first seen), so changing the hang or the fall does not move it.
- "Drop it again" repeats the Shout's burst too, so the timing can be judged without playing a new card.
