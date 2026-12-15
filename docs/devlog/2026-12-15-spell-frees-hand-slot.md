# A spell cast from a full hand lost the card it gives (2026-12-15)

**Report (in-game chat):** "Played the spell to copy my guy and it didnt copy. The spell was my 10th card."

**Cause:** in the reducer's `play` case the spell was spliced out of `s.hand` AFTER its effect ran, on three paths
(Reward spells, Gifts, Shop spells). With the hand at `handCap`, every "add a card to hand" check inside the effect saw
a full hand, because the spell itself still held the slot. Minions already left the hand before their Shout.

**Fix:** the splice moved ahead of the effect on all three paths. Refusals still return the untouched state, so a refused
cast keeps the spell. Hand order is unchanged (a given card was already appended after the spell).

**Rule:** R-SPELL-FREES-SLOT-01. **Test:** `packages/sim/src/spellFreesHandSlot.test.ts` (fails 3 of 4 without the fix).
