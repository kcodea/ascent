-- THE CATEGORY PACK PRICES, ON THE LIVE ROW (owner 2026-11-28: "i want them all to be 200, except card plate pack should
-- be 350 and attack animation pack should be 800"). #2906 added `categoryPackPrice` to the `pack_config` seed in
-- 2026-12-01-packs.sql, but that seed is `on conflict (id) do nothing`: a database that ran the file before #2906 kept
-- its old row, so the shelf priced every Category pack at `themedPackPrice` (200). Found live 2026-11-29.
--
-- Merges ONLY `categoryPackPrice` into the row (every other number stays as it is). Mirrors
-- `DEFAULT_PACK_ECONOMY.categoryPackPrice` (packages/progression/src/packEconomy.ts). IDEMPOTENT. Run AFTER
-- 2026-12-01-packs.sql. A shop window already made keeps its prices until the next refresh (at most 6 hours).
update public.pack_config
   set economy = economy || jsonb_build_object('categoryPackPrice', jsonb_build_object('card_plate', 350, 'hero_attack', 800))
 where id = 1;
