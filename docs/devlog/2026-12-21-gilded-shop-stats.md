# 2026-12-21: a Gilded Shop offer shows what its buy pays (R-GILD-SHOP-STATS-01)

A Gilded minion in the Shop (Golden Touch, Membrance's exact copy of a Gilded minion) showed `(base + every buff) * 2`,
while the buy paid `base * 2 + every buff`. A 7/6 with +3/+4 on it and a +5/+6 Shop bonus showed 30/32 and was bought as 22/22.

**Cause.** The base-only gild (#192, "goldening doubles BASE stats only") moved the buy, the Swap and `offerBuyStats` to the
new rule and missed `shopView`, which kept its own copy of the old sum. The Doc Bot derivation pair holds `offerBuyStats` to
the buy, but nothing held the shown number to either.

**Fix.** Display only: `shopView` doubles the printed base and adds every buff once. The buy is untouched.

**The holds had to follow.** Start and End of Turn amounts are `offerBuyStats` deltas and are added to the shown number once. The
Shop mist (#3273) withheld a Gilded offer's buff twice, to match the doubled view, at two places: `holdStirs` and the End of Turn
`shopBuffed` handler. With the buff shown once, a 2/2 under Staff of Guel read -1/-1 before it climbed. Both withhold the real gain now.
At End of Turn the doubled hold was already wrong, because the projection's `shopStats` were never doubled.

**Same dip, two more offers.** `shopView` ignored the End of Turn count and the Start of Turn hold for a swapped-in minion and for the
Starform, so the mist withheld a gain the number had not taken yet. Both branches read `eotBuff` now.

**Also found by the new test.** The inspect list left out the Undead Aura share a Dwarf shows under Rune of the Grim Toast,
so its lines fell short of the shown stats. It is on the "Tribe Bond" line now, as an Undead's is.

**Follow-up, same day: a type the run gave a card.** `RunState.cardTribes` (the Rune of Drakko channel) reached the buy but not
the display: `shopView` called `defIsTribe` without the run's types, and `instView` tested Undead by hand, so an Undead Drakko
would be bought with its Auras and show neither them in the Shop nor the live Undead Aura on the board. Both pass the types now.
Nothing changes for players: the rune gives Dragon and Spirit, which have no buy Aura. It keeps a future type from being wrong.

Test: `packages/ui/src/goldenOfferStats.test.ts` compares the row, `offerBuyStats`, the real buy and the inspect lines.
`packages/ui/src/shopStir/gildedStir.test.ts` samples the badge every 20 ms from the buff to the landing: it starts on the old number and never falls.
