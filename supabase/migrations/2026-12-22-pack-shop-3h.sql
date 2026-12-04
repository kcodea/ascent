-- THE SHOP TURNS OVER EVERY 3 HOURS, ON THE LIVE ROW (owner 2026-12-04: "lets reduce the featured shop rotation window to 3
-- hours"; was 6). The window is the whole shop's: its free Rare pack, its four Featured deals (with their per-player stock)
-- and the shelves all turn over with it, now at 12am, 3am, 6am, 9am, 12pm, 3pm, 6pm and 9pm Eastern. So a player can claim
-- up to 8 free packs a day (was 4) and see 8 sets of deals (was 4).
--
-- Merges ONLY `refreshHours` into the row. Mirrors `DEFAULT_PACK_ECONOMY.refreshHours` (packages/progression/src/
-- packEconomy.ts). IDEMPOTENT. Run AFTER 2026-12-21-pack-prices-double.sql. Takes effect at once: `pack_window_id` and
-- `pack_next_refresh_at` read it live. A window id is the Eastern date and the hour its block starts ("YYYY-MM-DDTHH"),
-- so the 12am / 6am / 12pm / 6pm windows keep their ids and their stored offers; the window open when this runs simply
-- ends at the next 3-hour mark instead of the next 6-hour one. A free pack or deal already claimed in it stays claimed.
update public.pack_config
   set economy = economy || jsonb_build_object('refreshHours', 3)
 where id = 1;
