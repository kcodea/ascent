# 2026-12-27: the dashboard's Balance tab says Season 1, and its pack table sorts

Owner asks: "this says set 2, should it say season 1?", "move the shop tier piece below the balance columns", "add sort
capabilities here" (Packs by look).

- **Why it said Set 2.** The Set list is built from the game when the dashboard is built, and it was last deployed before
  Season 1. A plain redeploy would have said "Season 1" three times: the season is three sets (`set7`, `set8`, `set9`).
- **Now.** `scripts/sync-game.mts` writes one "Season 1" choice (its id is the three ids joined), the default, then each
  place alone, then the older sets by name. The dev-only season list `set6` is left out.
- **SQL.** `supabase/migrations/2027-01-14-analytics-season-sets.sql`: the three Balance reads take a list of sets.
  One id, or none, answers as before. **Apply it before deploying the page**: the old functions read a list as "every set".
- **Order.** Balance first, "Shop tier by round" under it.
- **Packs by look.** Every heading sorts; numbers start high to low, words A to Z, a second press turns it round.
- **Pictures.** 73 of Season 1's 306 cards and 22 runes showed none: a Season 1 version (`s6_<id>`) wears the picture of the
  card it was made from, and `sync-game.mts` only looked for its own file. It now follows the game's lookup, and warns
  about any live card left without one.
