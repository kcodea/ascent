# 2026-12-12: Cascades fills its table with Bronze Outskirts games (snapshot fallback)

Owner, on how to test Cascades before it has recorded games of its own: "use the outskirts snapshots from bronze and
favor all cascades snapshots > them so it quickly phases out". The other option (generated Cascades boards matched to
Bronze strength bands) was dropped: the strength reference is built from Outskirts boards only, and the boards would be
thrown away once real games exist.

## What it does (R-LOBBY-FALLBACK-01)

- `SetDef.snapshotFallback` (`packages/content/src/sets.ts`). Cascades carries `{ setId: 'set2', rank: 'Bronze' }`.
- `seatRunLobby` walks two lists. First every recorded game of the table's own set, with no band and no `excludeRuns`.
  Then the fallback set's games inside the named medal's band, never widened. Then generated seats, as before. Caps per
  player, strength tiers, unique heroes and the queue rule count across both walks. The fallback shuffle has its own RNG
  tag, so the own-set draw is the one of before.
- `heldPlayerRuns` / `playerRunByKey` look a seated run up in the set and then in its fallback set, so the driver, the
  saved seats, the stand-in report and a spectator all resolve an Outskirts run seated at a Cascades table.
- The app fetches the fill games (`ensureSnapshotFallbackPool`): with the live set's own sample, and under the launch
  curtain for a Practice or trial game on a set that is not live. The live set's own sample asks for no band while the
  set has a fallback.
- Practice's DEV set picker now seats recorded games for a set with a fallback. Sets without one keep generated seats only.

## Things to know

- Nothing changes for The Outskirts or any set without a fallback. An Outskirts table is never served a Cascades game.
- A Practice game on a set that is not live records no boards. Cascades games only build up once Cascades is the live
  location (or a mode that records is opened for it).
- An Outskirts board can hold the fifteen minions Cascades does not have. They resolve through `CARD_INDEX`.
- Bronze boards are soft for a strong player. Do not read Cascades balance from win rates while the fill is in use.
- To end the fallback, delete the `snapshotFallback` line on set 5.
