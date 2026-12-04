# 2026-12-04 — Themed packs get their members (R-PROG-PACK-31)

**Owner report:** "a major group of themed card packs are not available in the shop in the latest version of ascent and
the announcer pack is avilable. that should not be the case."

## What was wrong

Read from the live `pack_shop_windows` table: all 20 shop windows since the packs launch (2026-11-29T00) had **no**
themed pack and **did** offer the Announcer pack. Two separate causes, neither a regression of the latest build:

1. **Themed packs: no item had ever been assigned to a style.** A style pack is shelved only while its pool is non-empty
   (`shelfOffers` / `progression_pack_shelf`, R-PROG-PACK-01), and the pool is the items naming the style in
   `CosmeticDef.packStyles`. The pack economy spec left membership as owner content "filled in over time"; nobody filled
   it in, so `packStyles` was absent on all 1,078 items in code and `cosmetic_catalog.pack_styles` was empty live.
2. **Announcer pack: `supabase/migrations/2026-12-14-no-announcer-pack.sql` (#2994) was never run in Supabase.** The code
   side shipped; the live `progression_pack_shelf` is still the 2026-12-01 body. Fix: run that file (idempotent).
   The neighbouring pack migrations (category prices, per-mille odds, roll v5) did run.

## The fix (this PR)

- `packages/progression/src/cosmetics.ts`: `PACK_STYLE_MEMBERS`, the member ids per style, seeded once from the
  display names (owner: "Yes, tag them"): Scribble 9, Plushie 25, 8 Bit 59, Voxel 43, Low Poly 47 ("Low Poly" and "Poly"
  names), Sketchbook 43, Encore 40, Crayon 20, Sports 3 (Volleyball Matron, the basketball and baseball attacks),
  Stained Glass 10 (incl. "Cathedral Lastlight"), Sci-Fi 42 ("Sci-Fi" and "Cyber"; 8 Bit Cyber stays 8 Bit only).
  Only active, crate-sourced items (the secret Plushie plate and the Space Cadet title are achievements, so excluded).
- `withCollections` folds the table into each def's `packStyles`; `catalogSyncPayload` already carries it to the server.
- The Edge Function copy is regenerated (`npm run progression:shared`); `cosmetics.ts` stays import-free.

## Going live

Deploy the `progression-inventory` Edge Function with the regenerated `_shared` files. Its first request after a cold
start sees a new catalog hash and writes every `pack_styles`; the themed packs appear at the next shop refresh (≤ 6 h).
