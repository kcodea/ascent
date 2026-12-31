# Shards for sale show it when the Shop Tier raises them

- Kevin: "when upgrading the shop, the shards should pulse / animate to show that they were upgraded in shop". Picked "Fed by the Shop" from four
  playable concepts: light from the Upgrade button into each Shard, which fills with its colour and shows its new number.
- Read as the Shard cards for sale. Shards in the Core have fixed numbers, so they stay still, and so does a Shard whose number did not change.
- `Recruit.tsx` watches the Tier itself, so a Tier from a reward plays it too. Only Shards that were already in the Shop count.
- The light on the table is `drawFeed` on the Core's pooled stage (no new surface or shader). What is inside the card's window is DOM, so it stays
  under the frame, the Tier badge and the price. `CRYSTAL_AT` was measured by fitting each cut-out crystal to its picture.
