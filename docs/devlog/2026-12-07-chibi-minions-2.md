# 2026-12-07: Chibi minions batch 2 (skins batch 33)

Owner: "add these to the chibi pack" (with `ASCENT-Chibi-Minions-Batch-2.zip`, the 20 Set 2 minions picked for the
second Chibi batch in the same session).

- **Twenty minion skins**, skins batch 33 in `cosmetics.ts`, each continuing its card's own id numbering
  (`skin_orivax_11`, `skin_nimbus_7`, ...). Named "Chibi <name>"; Contract Butcher becomes **Chibi Butcher** to stay
  within 20 characters.
- **Rarity** repeats batch 32's minion spread (the owner's "Scaled spread"): 8 Common, 6 Rare, 4 Epic, 2 Legendary,
  the busiest paintings higher. Legendary: Hydraskus, Karwind. Epic: Echohorn, Geode Guardian, Orivax, Tauntbreaker.
  Rare: Broodfire, Contract Butcher, Enigma, Nimbus, Storm Chaser, Tunneller Rik. The picks are a Claude call for the
  owner to confirm.
- **The pack**: all twenty join `PACK_STYLE_MEMBERS['themed-chibi']` (now 60: 20 hero skins, 40 minion skins). No SQL:
  the style already exists server-side; the catalog sync carries the items and their `pack_styles`.
- `finishes.json` gets the twenty at `classic-holo`. Masters are in `Skins\Minion Skins\<Rarity>\`.

**To go live:** deploy `progression-inventory` (catalog sync), then a desktop release for the art.
