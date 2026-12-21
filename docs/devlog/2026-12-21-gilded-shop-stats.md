# 2026-12-21: a Gilded Shop offer shows what its buy pays (R-GILD-SHOP-STATS-01)

A Gilded minion in the Shop (Golden Touch, Membrance's exact copy of a Gilded minion) showed `(base + every buff) * 2`,
while the buy paid `base * 2 + every buff`. A 7/6 with +3/+4 on it and a +5/+6 Shop bonus showed 30/32 and was bought as 22/22.

**Cause.** The base-only gild (#192, "goldening doubles BASE stats only") moved the buy, the Swap and `offerBuyStats` to the
new rule and missed `shopView`, which kept its own copy of the old sum. The Doc Bot derivation pair holds `offerBuyStats` to
the buy, but nothing held the shown number to either.

**Fix.** Display only: `shopView` doubles the printed base and adds every buff once. The buy is untouched. Start and End of
Turn amounts come from `offerBuyStats` deltas, so they were too small against the doubled number and are now exact.

**Also found by the new test.** The inspect list left out the Undead Aura share a Dwarf shows under Rune of the Grim Toast,
so its lines fell short of the shown stats. It is on the "Tribe Bond" line now, as an Undead's is.

**Not fixed.** A Drakko given a type by his rune (`RunState.cardTribes`) is bought with that type's buy Aura but the Shop
does not show it: `shopView` calls `defIsTribe` without the run's types. It affects plain and Gilded offers alike.

Test: `packages/ui/src/goldenOfferStats.test.ts` compares the row, `offerBuyStats`, the real buy and the inspect lines.
