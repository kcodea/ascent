# Career by season: it never worked, now it is the default

Owner: split career stats by season, then location, with a Lifetime view, opening on the current season.

- The picks shipped on 2026-12-22 (R-SEASON-06) but showed for nobody. They read `entry.board.setId`, and `snapshotBoard`
  never stamps the set: only pool uploads did. All 1,423 `run_history` rows had none, and the reader called a missing one
  Set 1. `buildRunHistoryEntry` and `practiceGameOf` stamp it now, and a missing set is unknown, never a guess.
- Old games: `run_telemetry.set_id` has it for 1,401 of them (same player, same seed). The career read joins it as a
  fallback, and `supabase/backfill/2026-12-24-career-locations.sql` writes it onto the rows. The other 22
  count only under Lifetime.
- A game opened from Recent Games that is not from this season opens Lifetime, so it is on the page.
