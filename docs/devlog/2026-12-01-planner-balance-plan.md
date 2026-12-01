# Planner balance plan (2026-12-01)

The owner's first plan exported from the location planner ("Copy plan"), implemented as one PR. Every line's
"before" value was checked against main first; all 15 matched.

- **Cinderchef** (note): the REPEAT form (R-REPEAT-01). `rallyBuffSelf` gained `repeatPerShopSpell`: a Rally grants
  +1/+1 once, then once more per Shop spell this turn, each its own grant (both phases, one body in arena.ts). Gilded
  doubles the step (+2/+2), the pattern Cinderchef already had. Live text folds `(×N)` into the Repeat sentence
  (`shopSpellRallyText`). The old `perShopSpell` path stays for any other user. R-CINDERCHEF-01 updated.
- **Candle Conduit**: 8/7; `rubyGainedCast` gained `targets` (2 other Kobolds); Gilded now casts 2 Rubies on each
  target (it used to reach 2 Kobolds with 1 each). Without `targets` the old shape holds. R-CONDUIT-01 updated. The
  plan's Gilded wording said "friendly **Kobold**" for two targets; shipped as "**Kobolds**".
- **High King Mykel**: every 5 Shop spells (param only; the countdown text reads it).
- **Great Pot**: `buffOnePerTribe` gained `spellPowerMult`; Great Pot sets 2, so spell power folds twice into each
  grant, and `spellDisplayText` prints the doubled live value. R-SPELLPOWER-MULT-01.
- **Call of the Wild**: equipment `baseCost` 1 -> 3; Beastmaster's "Equip Call of the Wild (3)" text follows.
- **Summoning Bulwark, Pre-emptive Assault**: moved verbatim to `cards/archive.ts` (resolvable by id, in no set).
- **Runic Hoard**: Shop spells only (R-SHOPSPELL-01) at +3/+3. The Ruby path no longer pays it; a Spellstone Ruby
  still does (it counts as a Shop spell, `countRubyAsShopSpell`).
- **Compounding Wages** (note): buff target `tribe` -> `tribeBoard` (board Dwarves only; still improves).
  R-WAGES-BOARD-01.
- **Returning Pack** 6 Beasts, **War Drum** +1 extra and cost 3, **Blart** 4, **Coffers** 2, **Guiding Candle** 4,
  **Jungle** 3.

Doc Bot: contracts regenerated (`npm run docbot:sync`; 1328 objects after the two archives). The unresolved-parse
pin moved 275 -> 276 for Great Pot's new sentence, which has no grammar yet.
