# 2026-11-28 — The MMR ladder: no promotion games, 1000 MMR a medal

Owner ask (Mike): *"There will no longer be promotion games, and instead we will have every rank be equivalent to 1000
MMR."* Rules version 1 → 2, season stays 3.

## What changed

- **One MMR number.** Six medals of 1000 MMR, four divisions of 250 each (24 divisions, index 0–23; Ascendant IV is
  open-ended). The division is always MMR / 250, so crossing a line promotes or demotes at once. No promotion games,
  no demotion games, no 10-point landing, no padding; MMR floors at 0.
- **The award is set by the medal the game starts in.** 1st / 8th: Bronze +100 / −60, Silver +90 / −70, Gold +80 /
  −80, Platinum +70 / −90, Diamond +60 / −100, Ascendant +50 / −110. 2nd–7th keep the old curve (0.7 / 0.4 / 0.15 of
  the 1st, 0.15 / 0.4 / 0.7 of the 8th, rounded half away from zero).
- **Lobby-strength bonus removed.** Strength is still computed and stamped; `strength_bonus` is 0.
- **Ranked Duos** uses the same brackets. Its team-place table (the mean of the two solo places each team place spans)
  is an implementation choice the owner has not ruled on.
- **Converted in place**, history included: MMR = round((100 × old index + old points) × 10 / 3), the same fraction of
  the same medal. Profiles, `rank_results`, `run_history` rank stamps, Duos teams and results. Gate flags cleared,
  promoted / demoted re-derived.
- **Achievements:** the promotion achievements now count ranking up a division, "Held the Line" is retired, and the
  Reach set is rebuilt on the 23 new divisions (earned ones are kept).

## Where

`packages/sim/src/rank.ts` (`RANK_RULES` v2, `DUOS_RANK_RULES`, `positionFromMmr`, `convertV1Position`),
`supabase/functions/_shared/lobbyRating.ts` (the Edge Function + Versus Worker mirror),
`supabase/migrations/2026-12-02-mmr-ladder.sql` + `-duos.sql` (`settle_rank`, `settle_duos_rank`, the conversion).

## Proven

`packages/sim/src/mmrLadder.db.test.ts` builds the old schema in PGlite, plays real v1 games through the old
`settle_rank`, applies both migrations twice, checks every row against `convertV1Position`, then walks 400 games
across every medal through the new SQL and compares each one with `resolveRank`. `lobbyRatingParity.test.ts` keeps
the SQL constants and the Deno mirror equal to the sim.

## Deploy order

SQL first (both files), then the Edge Function and Worker, then the client. See `docs/rank-season-runbook.md` §6d.
