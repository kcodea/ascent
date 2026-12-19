# 2026-12-14: A Cascades table picks its own games by rank, then by closest

Follows `2026-12-12-cascades-snapshot-fallback.md`, on the same branch before it merged. Rule R-LOBBY-FALLBACK-01.

## The ask

Owner: Cascades "backfills with outskirts snapshots until it has enough of its own. it should then start filtering the
snapshots the same way outskirts does with rank/strength etc but use \"closest snapshot\" if it cannot perfectly fit".

The first version seated EVERY Cascades game with no band, for ever. Fine with five games recorded. Wrong with five
hundred: a Bronze player would meet any Cascades game at all.

## What changed

`seatRunLobby` (`packages/sim/src/lobby/runLobby.ts`) now walks three groups for a set with a snapshot fallback:

1. Its own games inside the player's band and its widenings. The same walk as a set without a fallback.
2. Its other own games, the one that misses the band by least first (`bandDistanceOf`, `strengthBands.ts`). Unscored
   games last. Ties keep the seeded shuffle's order, so the draw is still a pure function of the seed.
3. The fallback set's games inside the named medal's band (Bronze Outskirts), never widened. Then generated seats.

There is no threshold and no switch. With few Cascades games, walk 2 seats all of them, which is the old behaviour.
With enough games of the player's rank, walk 1 fills the table and walks 2 and 3 seat nothing. `snapshotFallback` can
stay on the set; it stops mattering by itself.

`poolAtStart.band` is recorded for a fallback set's table now (it was skipped).

## Judgement calls

- "Closest" is the largest miss against the limits that judge the game (round score caps for a game that has them,
  otherwise the overall cap, the peak cap and min..max). Not a blend.
- The fill stays Bronze Outskirts for every rank (the 2026-12-12 ruling), whatever the player's rank.
- A closest pick still obeys the hard table rules: two strong games per tier, the seat cap per player, unique heroes.
- "Recently faced" exclusions stay off for a Cascades table, as on 2026-12-12.

## Not done

- The app fetches Cascades' own games as one unbanded sample. That is right while the pool is small (closest needs
  the whole pool). Once the pool is far larger than a sample, fetch by band like The Outskirts.
