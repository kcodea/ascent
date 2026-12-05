# The Pack Shop had no tab for the style packs (2026-12-05)

Owner: "why dont i see all of the themed packs in the store still?", then "Still missing", then "Yes we need to fix."
Rule: R-PROG-PACK-36 (`packages/rules/src/registry/approved/foundation.ts`). Branch `fix/pack-shop-themed-tab`.

## What was found

The eleven style packs (Scribble, Plushie, 8 Bit, Voxel, Low Poly, Sketchbook, Encore, Crayon, Sports, Stained Glass,
Sci-Fi) were on sale and on no screen.

- The live data was right. 341 of 1,078 catalog items name a style, and the shop windows `2026-12-04T18` and
  `2026-12-05T06` each held all eleven style packs at 400 Aether, filed on shelf `themed`.
- The shop read `pack_shop_json` (2026-12-01-packs.sql) answered three tabs: `featured` "Daily Featured", `category`
  "Themed Packs", `rarity` "Rarity Packs". No tab had the id `themed`.
- The game draws the tabs the server sends and shows an offer under the tab whose id is its shelf
  (`PackShopEntry.tsx`, `shelfOffers` in `shopModel.ts`). So the style packs had nowhere to stand, and the tab that read
  "Themed Packs" showed the Category packs (Emote, Minion, Hero and so on). A style pack was visible only when it came
  up as a Featured deal.

## Why it was missed twice

- The owner asked on 2026-11-28 for Category Packs as its own tab next to Themed Packs. The window builder
  (`progression_pack_shelf`, `shelfOffers` in `packShop.ts`) and the dev Pack Shop lab (`SHOP_LAB_SHELVES`) were split
  into two shelves. The server's tab list was not, and `packs.db.test.ts` pinned the three-tab list, so CI agreed with
  the bug.
- R-PROG-PACK-31 (2026-12-04) fixed the other half: no item named a style, so the `themed` shelf was empty. Its check
  was that every window offers all eleven packs. It never asked whether a tab shows them.

## What changed

- `supabase/migrations/2026-12-25-pack-shop-themed-tab.sql` replaces `pack_shop_json` with the same body and four tabs,
  in the order of the shop spec: Daily Featured, Themed Packs (`themed`), Category Packs (`category`), Rarity Packs.
  Nothing else in the read moves.
- `packs.db.test.ts` now checks the rule, not a list: every shelf an offer is filed on (the server's window and the
  code's `windowOffers`) is a tab the read answers. It also runs the migration over the old three-tab function and
  checks that only the tabs moved and the function is still the service role's alone.
- A patch note.

## Rollout

Nothing reaches players until an owner applies the migration:

    npm run db:apply -- supabase/migrations/2026-12-25-pack-shop-themed-tab.sql --yes

No build, no Edge Function deploy and no release: installed games draw whatever tabs the server sends, and the
four-tab bar already fits (`.pks-tab-name`, 2026-11-28). It takes effect on each player's next shop read.

## Verified

`npx vitest run packages/progression/src/packs.db.test.ts` (PGlite, real Postgres). Not checked on the live shop: that
needs the migration applied first.
