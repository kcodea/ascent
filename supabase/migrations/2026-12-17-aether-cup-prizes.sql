-- THE AETHER CUP PRIZES (owner 2026-12-03: "make the aether cup prizes -> 2000/1750/1250/750/500"). The placeholders
-- (1000 / 500 / 250 / 150 / 50) become the real prizes. A retune is an UPDATE of the one config row
-- (2026-12-12-aether-cup.sql); weeks already paid keep what they paid. Idempotent.
-- Apply with `npm run db:apply -- supabase/migrations/2026-12-17-aether-cup-prizes.sql --yes`.
update public.aether_cup_config
   set config = jsonb_set(config, '{bands}', jsonb_build_array(
         jsonb_build_object('id', 'top1',  'topPercent', 1,   'aether', 2000),
         jsonb_build_object('id', 'top10', 'topPercent', 10,  'aether', 1750),
         jsonb_build_object('id', 'top25', 'topPercent', 25,  'aether', 1250),
         jsonb_build_object('id', 'top50', 'topPercent', 50,  'aether', 750),
         jsonb_build_object('id', 'all',   'topPercent', 100, 'aether', 500))),
       updated_at = now()
 where id = 1;
