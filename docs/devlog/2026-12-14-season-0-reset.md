# 2026-12-14 — Season 0 - Pre Alpha: the ladder reset that ships with Cascades

**Owner ask:** "we're going to reset mmr with cascades going live, as well. and we'll name this Season 0 - Pre Alpha
which should show in the leaderboard area." Three follow-up picks: reset Solo + Ranked Duos; ranked games on a build
from before the reset do not count; the name shows on the Leaderboard and the Career page.

## What changed

- **The season counter moves 3 → 4.** The ladder already had a season number in three places (`RANK_SEASON` in
  `packages/sim/src/rank.ts`, the Edge Function copy in `supabase/functions/_shared/lobbyRating.ts`, and a literal `3`
  inside six SQL functions). Every reader already treated "a profile from another season" as a fresh Bronze I start and
  the server already refused a request naming another season, so bumping the number IS the reset and IS the old-build
  gate. No new mechanism was needed.
- **SQL keeps the season in ONE place now.** `supabase/migrations/2027-01-06-season-0.sql` adds `rank_season()` and
  re-issues the six functions to read it. The next season is a one-line change there plus the two TS constants.
- **The name is a separate constant**, `RANK_SEASON_NAME = 'Season 0 - Pre Alpha'`. The counter (4) is never shown.
- **Old standings are archived, not deleted.** `archive_rank_season(3)` copies every season-3 solo and Duos standing
  into `rank_season_archive`, then zeroes the solo rows it copied. It refuses the live season, and a second run changes
  nothing. It is run by hand at go-live; the migration does not call it.
- **The Leaderboard lists this season only** (`rank_season = RANK_SEASON`), so nobody sits on the new board at 0 MMR
  without playing. That made a truly empty board possible for the first time, so `fetchTopPlayers` now records whether
  the read answered and the page says "No ranked players yet this season" instead of "not available right now".

- **Where the name shows.** Leaderboard: the small line above the title. The menu hides that line on every page
  (kit.css, ONE PAGE HEADER), so the Ranked boards turn theirs back on; the Aether Cup tab has none. Career: one small
  line under the MMR number in the rank cell. The older menu layout (dev only) gets it in its header and rank card too.

## Non-obvious

- **A zeroed solo row keeps `rank_season = 3`.** That stamp means "has not played Season 0 yet". Setting it to 4 in the
  archive step would put all 60 ranked players on the new board at Bronze I, 0 MMR.
- **Why zero the solo rows at all**, when every season-aware reader already ignores them: `profiles.rating` is read
  bare in a few places (the live directory, the legacy leaderboard fallback), and those would show last season's MMR.
- **A refused old-build result is dropped, not held.** `rankSubmission` treats 409 as a permanent rejection and removes
  it from the queue. "Don't count" is literal.
- **Release order matters both ways.** New build + old server is refused exactly like old build + new server. Do the
  server steps and release the build in one sitting (runbook 6f).
- The six function bodies were compared with the live database (read-only, 2026-12-14): all six match the repo, so the
  re-issue changes only the season.

## Verified

`seasonZero.db.test.ts` (PGlite, 18 tests): the database, client and name agree; an old-season request is refused and
moves nothing; the first Season 0 game starts from Bronze I, 0 MMR; the archive copies every standing, zeroes what it
copied, bumps each revision once, skips a player already in Season 0, is idempotent and refuses the live season; no
client role can read the archive or run the step; each re-issued function equals the newest earlier definition with only
the season changed. `lobbyRatingParity.test.ts` now reads the season from `rank_season()`.

The Leaderboard header was looked at on screen at desktop, laptop and phone sizes (local build, no backend). The Career
line is covered by a render test only: it has NOT been seen on screen with a real profile.

## Not done here

- Nothing was run against production. The go-live steps are runbook 6f.
- The Edge Functions were not run locally (Deno); the change in each is the shared constant.
- Achievements and titles earned from last season's rank are untouched.
