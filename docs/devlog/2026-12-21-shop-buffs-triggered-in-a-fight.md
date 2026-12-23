# 2026-12-21: Shop buffs triggered in a fight all show (R-SHOP-STIR-01, R-SHOP-STIR-02)

Owner: "yes market tormentor should get the new single target effect", then "they have the ability to trigger their effect in combat
from cards like dawnclaw, so lets make sure the combat shop buff effects are also wired to them, etc".

- **Market Tormentor** lost its two `shop-buff-shout` rows. Shopping, only the mist plays (the ordinary Shout glow on the card).
- **The pop-up reads the engine's `sc` note**, so a source shows only if its note gives an amount. Four did not:
  - Market Tormentor is a Shop-only Shout (it lands at settle), and logged "enchants the Shop when it opens". `SHOP_ONLY_SHOUTS` entries
    can now carry `gives`, which says the real amount instead. When the Shop gets it is unchanged.
  - Rocket Power and The Great Attractor say "next Shop" (Rocket Power with a count). `shopNoteOf` reads both and multiplies the count in.
  - A Shop spell cast in a fight (Soul Defiler's Staff of Guel, triggered by Roomworks) banked its buff with no note at all.
- `fightSources.test.ts` runs a real fight for each of them, and fails when a new minion can buff the Shop in a fight without a row
  there and its sounds in `CARD_FX_CLIPS`.
- **Known gap**: with Rune of the Display Case, Market Tormentor's pop-up shows the right-most minion only.
