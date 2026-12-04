# Pack prices doubled, Common / Rare duplicates cut, shop every 3 hours (2026-12-04)

Owner: "i think he found a loop where hes making more aether than spending", then "i want to double across the board"
and "reduce the return on common and rare card duplicates. commons should return 10 and rare 20".
Rule: R-PROG-PACK-30 (`packages/rules/src/registry/approved/foundation.ts`). Branch `feat/pack-prices-double`.

## What was found

One account bought 743 packs in about three hours on 2026-12-04. The Aether ledger was clean: every
`balance_after` chains, no refund without a pack, no double charge. The loop was the published numbers:

- A pack is 5 cards. Cards 1-4 roll the Standard odds from the whole catalog, so a pack of any price is mostly Common and
  Rare cards. Only card 5 is at the pack's rarity.
- With every item owned, a Common pack (100) of duplicates paid back at least 5 x 20 = 100 and on average about 154; the
  free Epic reward pack every 15 purchases added about 13 a purchase. About 167 back per 100 spent. Rare (175) came to
  about 101 per 100. Epic and up already lost.
- His 303 Common packs cost 30,300 and returned 40,240. He was still down overall on packs that day (new items pay no
  refund), but the Common pack was a reliable printer and got better as his collection filled.
- Rare duplicates were the biggest single source (35 x 35% = 12.3 Aether a filler card), Commons next (20 x 55% = 11).

Numbers came from a simulation of 1,000 all-duplicate packs per rarity with the real `rollPack` and the live economy.

## What changed

- `DEFAULT_PACK_ECONOMY`: rarity packs 200 / 350 / 600 / 1000 / 1700, themed and category packs 400, Card Plate 700,
  Attack Animation 1600; duplicates Common 10, Rare 20 (Epic 60, Legendary 100, Ancient 170 unchanged).
- `supabase/migrations/2026-12-21-pack-prices-double.sql` merges those four keys into the live `pack_config` row. Nothing
  reaches players until it runs in the Supabase SQL editor. Refunds change at once; shelf prices at the next 6-hour window.
- The Pack Lab and Shop Lab (dev only) now read prices and refunds from the economy instead of keeping copies.

After the change, the most a pack of duplicates returns is about 55 per 100 spent (Common); Rare 34, Epic 26, Legendary
20, Ancient 15. `packEconomy.test.ts` pins it exactly from the economy (not by sampling), for every Rarity pack and, as an
upper bound, every Category and Themed pack.

## Still open

Featured Deals (20-60% off, 2-5 stock per player per window) can still price a Common pack under its duplicate return:
a 60%-off Common costs 80 and returns about 110. It is stock-capped. The owner did not ask to change the deal discount.

## The shop turns over every 3 hours

Owner, after the prices: "lets reduce the featured shop rotation window to 3 hours". `refreshHours` 6 -> 3 in
`DEFAULT_PACK_ECONOMY` and, via `supabase/migrations/2026-12-22-pack-shop-3h.sql`, on the live row. The TS clock
(`shopWindowId` / `nextShopRefresh`) and the SQL clock (`pack_window_id` / `pack_next_refresh_at`) both read it, and
`packs.db.test.ts` still checks them equal hour by hour across both DST weeks (a clock change now makes the 12am window 2
or 4 hours long). Window ids stay "YYYY-MM-DDTHH", so the switch is seamless: the open window just ends at the next
3-hour mark.

Side effect the owner should know: the free Rare pack and the Featured deals are per window, so a player can now claim up
to 8 free Rare packs a day (was 4) and sees twice as many deals, which also doubles the stock-capped deal leak above.

The rules wiki's pack answer was stale (old odds 35 / 31 / 22 / 9 / 3, old prices and refunds); it now states the
current odds, prices, refunds and the 3-hour refresh.
