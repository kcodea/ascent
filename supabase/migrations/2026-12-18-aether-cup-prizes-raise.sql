-- THE AETHER CUP PRIZES, RAISED (owner 2026-12-03: "lets do 15000 / 7500 / 4000 / 2500 / 500"). Top 1% / 10% / 25% / 50% / everyone:
-- 2000 / 1750 / 1250 / 750 / 500 become 15000 / 7500 / 4000 / 2500 / 500. A retune is an UPDATE of the one config row
-- (2026-12-12-aether-cup.sql); weeks already paid keep what they paid, and the week now running pays the new prizes when
-- it closes (the payout reads the row at settle time). Idempotent.
-- Apply with `npm run db:apply -- supabase/migrations/2026-12-18-aether-cup-prizes-raise.sql --yes`.
update public.aether_cup_config
   set config = jsonb_set(config, '{bands}', jsonb_build_array(
         jsonb_build_object('id', 'top1',  'topPercent', 1,   'aether', 15000),
         jsonb_build_object('id', 'top10', 'topPercent', 10,  'aether', 7500),
         jsonb_build_object('id', 'top25', 'topPercent', 25,  'aether', 4000),
         jsonb_build_object('id', 'top50', 'topPercent', 50,  'aether', 2500),
         jsonb_build_object('id', 'all',   'topPercent', 100, 'aether', 500))),
       updated_at = now()
 where id = 1;
