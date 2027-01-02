# A frozen Shop with a Shard no longer grows

- Player report with a picture, passed on by Kevin: The Shard Weaver at Tier 6, back in the Shop with 7 cards in the row and the spell slot, 8 in all.
- Cause: at Tier 6 a Shard takes the sixth minion's place. `topUpTavern`, which fills a frozen row for the next turn, left every Shard out of its count, so it
  dealt that sixth minion back in beside the Shard. Any Tier 6 freeze with a Shard did it, and so did a Tier 5 freeze followed by the upgrade to 6.
  A frozen Shardfall could reach ten.
- Two more ways to seven, same rule: a Shard rolled beside a Scroll Drake's row spell or a Starform. `placeShard` counted minions, and now counts cards;
  a Starform is lifted out of the row while it is rolled, so its place is taken off the room first.
- Below Tier 6 nothing changes: a Shard is one card more than your Tier's minions, up to six.
- Left as it is: Rune of Shop Madness always has six minions, so a Shard there is a seventh card.
- Rule: R-SHOP-01, widened. Test: `packages/sim/src/shardShopRow.test.ts`.
