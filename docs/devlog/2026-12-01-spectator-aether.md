# 2026-12-01: Watching a Ranked game to the end pays Aether

Owner (verbatim): "lets make spectating a game award the spectator with 100 aether. 100 aether bonus if the player comes
in first". Asked what a watched Versus match should pay (a 1v1 always has a winner, and a Group or Duos spectator can
change seats, so "the player" has no clear owner there): "Ranked only".

Rule: R-PROG-SPECTATE-AETHER-01 (new). R-PROG-SPECTATE-XP-01 and R-PROG-AETHER-01 reworded to point at it. Branch
`feat/spectate-aether`.

## What shipped

- **A watched live Ranked game pays 100 Aether, +100 when that player finishes 1st.** It rides on the existing watch
  settlement (mode `spectate`, run id `watch:lobby:<game>`), so the evidence is unchanged: the game over, the player's
  accepted rank row present, the spectator there at the end and for at least half the game (5 minutes always enough),
  never their own game. Once per game per spectator.
- **Versus watching is unchanged**: 50 XP, no Aether (1v1, Group and Duos).
- **The amounts are in the server's economy row**: `spectateWatch` 100 and `spectateFirst` 100 in
  `aether_config.economy`, version 3 (`DEFAULT_AETHER_ECONOMY` mirrors it). A retune is a row update. They are not part
  of the "Aether from playing x5" payouts.
- **1st is read on the server** from the watched player's `rank_results` row, the same row the settlement already
  waits for. The client sends nothing new.
- **The Aether ledger** learns the reason `spectate` (source = the watch run id).
- **The spectator's end notice** shows the Aether block with "Watched to the end +100" and, for a 1st, "Player
  finished 1st +100" (`aetherLines` in `progressionFormat.ts`; Ranked and Versus lines read as before).
- `parseAetherEconomy` reads a row without the two keys as 0 for both (what a server from before this migration pays),
  so a new client against an old row still gets its shop prices.

## Readings for the owner (judgement calls)

1. **No daily cap**, like the watch XP. Someone could leave Live Games open and collect 100 to 200 a game. The watch
   record still needs them present at the end and for half the game, one game at a time.
2. **The end notice label** "Player finished 1st" is generic (the notice above it already names the player).
3. **Old watch settlements are not back-paid**: a game settled before the migration keeps what it paid.

## Apply / deploy (in order)

1. SQL: `npm run db:apply -- supabase/migrations/2026-12-10-spectate-aether.sql --yes` (after
   2026-12-03-mmr-ladder-achievements.sql and 2026-12-02-aether-play-5x.sql). Watching starts paying at once.
2. `npx supabase functions deploy submit-progression` (the `_shared/progressionAether.ts` / `progressionServer.ts`
   copies are regenerated in this PR). Between 1 and 2 the old function still pays and only flags the watch
   settlement's parity false in its logs.
3. The client build whenever: an old client is paid too, it just shows the Aether lines as "Played".

## Verified

`spectateAether.db.test.ts` runs the real migration chain in PGlite and settles watched games: 100 for 2nd, 4th and
8th, 200 for 1st, once per game, two spectators each paid, nothing without the watch XP, a Versus watch 0, a retuned
row, an unreadable row (XP kept, no Aether) and the Aether switch off. `sqlParity.test.ts` proves the new
`settle_progression` is the 2026-12-03 body with only the spectate arm added. Not checked in a running game.
