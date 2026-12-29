# The Shard Weaver's Shards and The Storyteller's legends, from the owner's answers

Both heroes rebuilt to the answers on the Hero questions page. Still a branch, not live.

- **Shards**: a Shard's number comes from your Shop Tier and is fixed when bought (`content/nexus.ts` `shardNumber`; what was given is kept per kind in `CoreState.given`). Five for everyone, one more from your Awakening. First Shop of a turn always has one (the Awakening's own, once awake), refreshes 50% (was 25%), half of those the Awakening's own. Coin, Ward, Inferno and Soul are gone.
- **The Core** is a 0/2 giving +1 to each side. It no longer improves every 2 turns: only Shards raise it, and every Awakening that uses its number follows.
- **The Core can't be destroyed, sold, returned or transformed in the Shop** (`takesTargetAway`, one refusal for every aim; `targetNotCore` on Equipment). Devour Soul copied its stats and `keepCore` then put it back.
- **Battle Shard** gives ALL your minions its stats on Rally, the Core included (owner 2026-12-27; it was the two beside it).
- **Awakenings**: nine, once a game. Crossed Core replaced Grave Core, Giant Core is new. Ales now trigger the Frothing Core's gift; the Spellbound Core gives every 2nd Shop spell, across turns.
- **Fable** grows +1/+1 each End of Turn until he Evolves. New legends: Gem Baron, Innkeeper, World Eater. The Archmage repeats spells cast on him, through `targetExtraCasts`, the one place that already did it for Suulomades.
- **Goals** have new counts, aimed at half of all players finishing by the end of turn 9 whatever the goal is. `buff` and `damage` have no player record: both were read off bot runs, where Fable's own growth alone gives 9 buffs by turn 9.
- The Storyteller's Ancient of Death is per TURN: a Shop Echo spends it (`storyEchoWave`), the fight then has none.
- A Core saved before this has no `given` or `bought`; `whole()` in `nexusCore.ts` fills them so the run plays on.
- Found while registering the cards: `spellProgress` split a swing in two (now absorbed in `choreo/compile.ts`), and Bard did nothing when a Start of Combat was replayed in the Shop.
