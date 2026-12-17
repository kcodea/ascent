# Cascades boards get strength scores (2026-12-17)

Kevin: "our snapshot scoring seems to not be working for cascades, why is that?", then "fix cascades scoring, only score
cascades boards against cascades boards, though." (R-STRENGTH-SET-01)

**Why it was broken.** A board is scored by fighting a frozen group of real boards, and the scorer refuses a board from
another set. The only groups were The Outskirts' (set2), so every Cascades (set5) board was left unscored and no Cascades
game fitted any medal's limits.

**What changed**
- `STRENGTH_SETS` (`packages/sim/src/lobby/boardStrength.ts`) names a strength reference and round sets per set. Loaders,
  the sim worker, the percentile histogram and uploads all ask by the board's own set.
- Two new frozen files for set5, drawn from 74 recorded games.
- `repeatTo`: a round with too few boards fights them again with new dice and swapped sides, so scores stay out of 160
  and out of 100.
- `npm run strength -- refs --set set5` draws the files. `rescore --set set5` scores one set; without `--set` it does all
  of them, which is what Ship Ascent runs.
- SQL: `strength_ref_current(set)` and `rounds_ref_current(set)`, and five functions that now use them.

**Known weak spot.** 7 players made those 74 games and one of them made about half. Round 14 has 36 boards and round 15
has 19. Redraw under new version names (`set5-v2`, `set5-rounds-v2`) when there are more games.

**Result on the recorded pool** (games inside each medal's limits, before: 0 for all): Bronze 22, Silver 33, Gold 44,
Platinum 59, Diamond 68, Ascendant 74.

**Owner steps, in this order**
1. `npm run db:apply -- supabase/migrations/2027-01-09-strength-per-set.sql --yes`
2. `npm run db:apply -- supabase/backfill/2026-12-17-cascades-scores.sql --yes`
