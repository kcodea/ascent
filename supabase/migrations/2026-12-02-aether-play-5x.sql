-- AETHER FROM PLAYING x5 (owner 2026-11-28: "payout only means from playing ascent, keep the refund the same", after
-- "lets increase the aether reward payouts by 5x"). A RETUNE of the live `aether_config` row: every number a game pays is
-- five times what it was, and nothing else changes (crate prices, focus fees, the milestone cadence, every pack price and
-- the pack duplicate refund stay as they are).
--
--   Ranked     base 50 -> 250; placement bonus 140/80/45/35/25/15/10/0 -> 700/400/225/175/125/75/50/0
--   Versus     a completed match 25 -> 125; the winner's bonus 45 -> 225
--   Gauntlet   a stage's first clear 200 -> 1000
--
-- Mirrors `DEFAULT_AETHER_ECONOMY` (packages/progression/src/aether.ts, version 2). The settlement reads the row when a
-- game settles, so games settled before this runs keep what they paid and every game after pays the new numbers.
-- IDEMPOTENT: it SETS the six values (it never multiplies), so running it twice is the same as once. Run AFTER
-- 2026-10-18-aether.sql (which creates the row).
update public.aether_config
   set economy = economy
     || jsonb_build_object(
          'version', 2,
          'rankedBase', 250,
          'rankedPlacementBonus', jsonb_build_array(700, 400, 225, 175, 125, 75, 50, 0),
          'versusComplete', 125,
          'versusWin', 225,
          'gauntletFirstClear', 1000)
 where id = 1;
