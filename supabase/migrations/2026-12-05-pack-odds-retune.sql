-- THE PACK ODDS RETUNE, ON THE LIVE ROW (owner 2026-11-29: the odds were "too high right now for good stuff"; "lets do
-- common 45, rare 32, epic 15, legendary 6, ancient 2"). R-PROG-PACK-16.
--
-- The 2026-12-01-packs.sql seed is `on conflict (id) do nothing`, so a database that already ran it keeps the old
-- 35 / 31 / 22 / 9 / 3 until this runs. Merges ONLY `standardOdds` into the row (every other number stays as it is).
-- Mirrors `DEFAULT_PACK_ECONOMY.standardOdds` (packages/progression/src/packEconomy.ts). IDEMPOTENT. Run AFTER
-- 2026-12-01-packs.sql. Takes effect at once: the roll (`progression_pack_roll`) and the shop tag (`pack_shop_json`)
-- both read `standardOdds` live; card 5 of a Rarity pack follows (the same odds, renormalized above its floor).
update public.pack_config
   set economy = economy || jsonb_build_object('standardOdds',
     jsonb_build_object('common', 45, 'rare', 32, 'epic', 15, 'legendary', 6, 'ancient', 2))
 where id = 1;
