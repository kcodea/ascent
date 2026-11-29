# 2026-11-28 — Versus rounds +20%, and a Versus audit

Owner ask: "add 20% more time to versus game mode rounds across the board, and make sure all versus modes work
perfectly and are wired correctly with cloudflare etc."

## The clock (R-VERSUS-TURN-TIME-03)

`versusTurnSeconds` (packages/sim/src/versus/constants.ts) was already the one source: the Worker stamps every shop
deadline with it (`roomCore.turnSeconds` for 1v1, `groupMatch.openShop` / `startClock` for Group, Duos and Ranked Duos)
and the HUD uses it only for the face before a deadline exists. It now multiplies the whole existing round (mode
percent, then the round 6 / 9 bonus) by `VERSUS_TURN_UPLIFT_PERCENT` = 120, rounded half up in integer math.

| Round | 1v1 / Group old -> new | Duos / Ranked Duos old -> new |
|---|---|---|
| 1 | 24 -> 29 | 27 -> 32 |
| 2 | 25 -> 30 | 29 -> 35 |
| 3 | 30 -> 36 | 34 -> 41 |
| 4 | 35 -> 42 | 39 -> 47 |
| 5 | 39 -> 47 | 44 -> 53 |
| 6 | 76 -> 91 | 82 -> 98 |
| 9 | 89 -> 107 | 98 -> 118 |
| 15+ (cap) | 106 -> 127 | 120 -> 144 |

Not stretched (none of them is derived from the round length): Hero Select 20 s, the location reveal 12 s, the intro cap
45 s, the combat-view cap 90 s, pause grace 30 s, the socket grace 3 s, the Ranked Duos away grace 12 s and its 30 s
overtime, the 250 ms shop grace, the 10 minute abandon. Lobby, Practice and the solo modes read `standardTurnSeconds`
and are unchanged (pinned in versusTurnSeconds.test.ts).

**Rollout.** The client never decides a lock from the local number: the 0:00 lock reads the server deadline
(`versusShopRemainingMs`). So a client and Worker on different versions only differ on the face shown before a round's
deadline arrives (it jumps to the server's value). `contentRevision` hashes cards, runes and quests only, so this change
keeps the Worker name: deploying it replaces the code under the Worker the current builds use. Rooms mid-match keep
their stamped deadline and get the longer clock from their next shop.

## Audit fixes

- **R-VERSUS-PAUSE-HERO-01** (1v1, Group, Duos): `pickHero` / re-roll / `maybeStart` compared the wall clock with the
  unshifted `hero_deadline`, so a pick sent during a pause after the original deadline was refused and every unpicked
  seat was auto-picked. They now read the clock frozen at `paused_at`.
- **R-RANKED-DUOS-ALARM-01** (Ranked Duos): with both live seats on auto, the shop opened at the end of a combat view
  had a close time already in the past, so no alarm was ever set for it and the match sat in that shop forever (the
  abandon backstop had no alarm either). The combat branch of `reconcile` now closes that shop in the same wake, and the
  abandon backstop has its own alarm.

Open items found but not built are listed in the PR description.
