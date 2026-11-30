# 2026-11-30: Right Hand Hank's buff on a frozen Shop

Discord report: a player froze the Shop with 2 minions left, Right Hand Hank died in combat, and the new Shop had no
buff on its right-most minion. A tester agreed it was a bug. Owner: "branch off and fix this - the minion that fills
the empty slot on right-most should have the buff" (R-SHOP-FREEZE-SLOT-01).

## Root cause

Hank's combat Echo only grows the run's `rightmostSlotBuff` total (the slot accumulator Market Tormentor, Picnic and
Showcase share). The total is landed on a Shop by `applyShopRefreshed` (every fresh roll) or as an increment at the
moment an in-Shop effect fires. The frozen carry-over in `advanceCombat` calls `topUpTavern` instead, and deliberately
skipped `applyShopRefreshed` ("it wasn't re-rolled, so there's no new right-most to buff"). `topUpTavern` stamped its
gap fillers without `inPlace`, so the slot enchants never landed. Net effect: the buff was not applied anywhere in
the new Shop. The total was correct, and showed up on the next Refresh or unfrozen turn.

## Fix

`topUpTavern(state, { slotGain })` (`packages/sim/src/shop.ts`) now lands the slot enchants after the row is fully
assembled:

- a gap filler in the right-most (or left-most, Display Case) slot takes the slot's full total (the `inPlace` stamp,
  same as a replaced offer);
- a frozen offer still in the right-most slot (full frozen row, or a dry pool) takes only `slotGain`, the combat's
  `playerRightmostSlotBuff`, because it already wore the earlier total. A frozen offer that is no longer right-most is
  never paid.

Both frozen branches of `advanceCombat` (the normal one and the archived quest-turn one) pass
`s.lastCombat?.playerRightmostSlotBuff`. Nothing is keyed on Hank's id.

Not changed: Rune of the Embers ("When you refresh") and the refresh watchers (Hellrider) still do not fire on a
frozen carry-over, which is not a refresh. Mid-turn appends into a free slot (`addCardToShop`, Muster, Shop Madness
refills) still do not take the right-most enchant; that is a separate question.

Tests: `packages/sim/src/hankFrozenShop.test.ts` (13 cases, 10 fail without the fix);
`shopOfferStamp.test.ts`'s frozen top-up row now expects the enchanted right-most.
