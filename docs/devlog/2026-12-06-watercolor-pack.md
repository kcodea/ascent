# The Watercolor Pack and its thirty skins

Mike asked for the 30 Set 2 shop minions with the fewest minion skins, had them repainted in watercolor, and made a
wrapper for a new Themed Pack. Skins batch 31 (R-PROG-SKINS-31) and the Watercolor Pack (R-PROG-PACK-39).

- **The skins.** Thirty `minion_skin` items, masters `Watercolor <Card Name>.png` in the rarity folders under
  `Skins/Minion Skins/`, wired with `art:wire --only=skins --ids=...` (512px WebPs). Rarity is an owner-picked spread
  (8 Common, 9 Rare, 9 Epic, 4 Legendary), NOT the tavern-tier rule of the nine earlier style sets. Frank and Indy are
  also heroes whose hero skins hold `skin_frank_*` / `skin_indy_*`, so their minion skins are `skin_e3frank_1` and
  `skin_n3indy_1`. Names over 20 characters use "Aqua <minion>" (Reflektion, Roarcollector, Voicekeeper).
- **The pack.** `themed-watercolor` joins `STYLE_PACK_IDS` / `STYLE_PACK_NAMES` (last) and the UI's `STYLE_PACKS`.
  The wrapper is the owner's PNG cut onto the 600x900 template (it already matched the template box exactly), with a
  relief map at a paper finish like Crayon.
- **No shine.** Mike: "this doesnt need a shine". `NO_SHINE_WRAPPERS` in `packArt.ts` makes `packShineFor` answer null,
  so the holo mesh never builds for it; the pack ships no `-shine.webp`, and `pack-shine-masks.cjs` skips it.
- **The server.** `c_styles` is hand-copied into three SQL functions. `2026-12-26-watercolor-pack.sql` re-creates each
  from its LATEST body, byte-identical except the appended id (and `'Watercolor Pack'` in the look's names):
  `progression_pack_look_json` (12-01), `progression_pack_shelf` (12-14), `progression_pack_roll_holo` (12-23). The
  parity test in `packRoll.db.test.ts` now checks the latest body of each function, not the 12-01 file.
- **A test assumption fixed.** The holographic block of `packRoll.db.test.ts` asserted a holographic card was owned
  BEFORE the pack. `rollPack` adds each card to the owned set as it goes, so a skin drawn twice in one pack is a
  duplicate the second time and can come holographic; the thirty new items shifted the seeded draws onto that case.
  SQL and TS agreed card for card; only the assertion was too narrow.

**To go live:** run `2026-12-26-watercolor-pack.sql` in Supabase and deploy `progression-inventory` (the catalog sync
writes the thirty items and their `pack_styles`). Until both, the shop neither names nor rolls the style.
