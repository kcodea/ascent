# The Shard Weaver's own Shop spells

- Kevin: "I also think shard weaver should get bespoke shop spells, maybe 2? That add shards to the shop or something." Picked Shardfall and
  Matching Cut from five playable concepts: "I like a and b for spells but animations should be simple and quick nothing crazy".
- They are `mintedShopSpell` cards: Shop spells in every rule, in no set, so no pool, Discover or random grant can hold one. Not `token`: a token
  spell counts as no cast at all.
- `rollCoreSpell` runs after a fresh roll and may swap the spell slot. The chance is `CORE_SPELL_ONE_IN` (6, Claude's number, not Kevin's): at Tier 5
  the ordinary pool is about 65 spells, so left in it each would be seen once in 65 Shops. Other heroes draw no RNG for it.
- No Shop in a fight, and the Shop at End of Turn is about to be replaced, so those casts are owed (`NexusState.owed`) and paid as the next turn's
  first Shop is made. Combat carries them home on the channel Discover spells already use.
- Two Shards can now hold a minion's place at once, so the top-up after buying one leaves the other's place alone (`topUpTavern` `held`).
- The picture is the Refresh deal (`useShopDeal`) plus one short light per Shard on the Core's pooled stage.
