# An aimed card dissolves into its arrow

- Owner ask (Michael, 2027-01-02): an aimed spell or Ruby simply vanished as its arrow appeared. He picked "Smoke drawn in" from the page "Spell into arrow"
  and locked its numbers ("these are perfect"). They are `ARROW` in `packages/ui/src/cardForm/arrowDraw.ts`.
- It starts in the drag's `publish`, just before `castingSpell` reaches React, because the floating card unmounts on that flip: the copy is made from it. A flick that
  crosses the line before the card was ever lifted copies the card in the hand instead.
- The burn is a mask on a FRAME larger than the copy, not a mask box image on the card (`formMask.ts`): the frame slides to where the burn closes, so one set of
  pictures serves any press point.
- It replaces the `aimed` build, which burned the card in its hand slot after the cast. Playing both would have burned the same card twice.
- The arrow's 40 ms growth is for cards only. Shouts, hero powers and Equipment keep their start.
- Not built: a spectator or a replay viewer sees the watched player's arrow without the dissolve. Not measured: speed on a real graphics card.
- Rule: R-FX-ARROW-DISSOLVE-01.
