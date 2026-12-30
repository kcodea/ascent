# Rallying Wraith and Haunted in, Corporal Krane and Deathsayer out (R-S6-WRAITH-01)

The last Undead changes from the season planner, already promised on the Shards & Stories page. Undead stay at 32 minions.

- Rallying Wraith is Deathswarmer's Aura channel on a Rally (`rallyBuffUndeadAttack`), in the Shop and in combat. `choreo/undeadAura.ts` knows
  it, so its buff shows the Soul Edge.
- Haunted reuses Wick Mortis's `avengeCastTribeAttack`, at +5. Wick Mortis, Watcher and Anubis still carry `amount: 3` from before Lantern of
  Souls went to +5 on 2026-09-14, so their casts give less than the spell prints. They are in no live set; left alone here.
- Krane and Season 1's Deathsayer moved to `cards/archive.ts`, because `CARD_INDEX` is built from the pools: a card only filtered out of its set
  stops resolving, and an old save or recorded board that holds one would break.
- The planner has no Gilded text. Assumed: Gilded doubles each effect.
- Found on the way: the Shop showed Subject 1 with Shop buffs its buy never pays. `shopView` now leaves them out (R-GILD-SHOP-STATS-01). The new
  card list reshuffled `goldenOfferStats.test.ts`'s 200 seeded offers onto it.
- The archived Deathsayer has no picture of its own, it wears the base card's. `splitCardArt` only followed forks that are in a pool, so that
  picture would have popped in on an old board. It now follows archived forks too.
