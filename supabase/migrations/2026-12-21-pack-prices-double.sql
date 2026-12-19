-- PACK PRICES DOUBLED, COMMON AND RARE DUPLICATES CUT, ON THE LIVE ROW (owner 2026-12-04: "i want to double across the
-- board" and "reduce the return on common and rare card duplicates. commons should return 10 and rare 20";
-- R-PROG-PACK-30). A pack of nothing but duplicates returned more Aether than it cost: with every item owned, a Common
-- pack (100) paid back about 154 and a Rare pack (175) about 163, plus about 13 a purchase from the free Epic reward pack
-- every 15 buys. A full collection farmed Aether (found live 2026-12-04: one account's 303 Common packs paid 30,300 and
-- returned 40,240). After this, the most a pack of duplicates returns is about 55 per 100 spent (Common).
--
-- Rarity packs 200 / 350 / 600 / 1000 / 1700 (were 100 / 175 / 300 / 500 / 850); Themed and Category packs 400 (were
-- 200); Card Plate 700 (350); Attack Animation 1600 (800). A duplicate pays Common 10 (was 20) and Rare 20 (was 35);
-- Epic 60, Legendary 100 and Ancient 170 are unchanged.
--
-- Merges ONLY `rarityPackPrice`, `themedPackPrice`, `categoryPackPrice` and `duplicateAether` into the row (every other
-- number, the odds and the deals included, stays as it is). Mirrors `DEFAULT_PACK_ECONOMY`
-- (packages/progression/src/packEconomy.ts). IDEMPOTENT. Run AFTER 2026-12-15-pack-odds-permille.sql. Takes effect at
-- once for the duplicate refund (`open_pack` reads it live) and for the shelf prices of the next shop window; a window
-- already made keeps its prices until the next refresh (at most 6 hours). Packs already bought keep the price they paid.
update public.pack_config
   set economy = economy || jsonb_build_object(
     'rarityPackPrice', jsonb_build_object('common', 200, 'rare', 350, 'epic', 600, 'legendary', 1000, 'ancient', 1700),
     'themedPackPrice', 400,
     'categoryPackPrice', jsonb_build_object('card_plate', 700, 'hero_attack', 1600),
     'duplicateAether', jsonb_build_object('common', 10, 'rare', 20, 'epic', 60, 'legendary', 100, 'ancient', 170))
 where id = 1;
