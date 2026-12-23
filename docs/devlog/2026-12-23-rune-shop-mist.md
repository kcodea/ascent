# Runes that buff the Shop send the mist (2026-12-23)

- Owner: Merchant's Chorus did not play the new Shop buff effect. R-SHOP-STIR-01 had left runes out on purpose; a "this turn" Shop buff had no effect at all.
- `captureRuneStir` (`shopStir.ts`) records a rune's own Shop buff. Used by every threshold rune that buffs the Shop (Merchant's Chorus, Showcase, Infernal Ink), Collections, Drunk Shopkeeper, Open Market and the Wheel's growth. The mist leaves the rune's badge (`runeNodeCentre`, already used for a spell a rune casts).
- The mist a hand play sets off now waits for touchdown (R-PLAY-FREE-FALL-01); a Shout's mist used to start while its minion was still falling.
- Not covered: a Shop buff paid at the forge itself, a Quest reward, an Ancient, Equipment. They keep their own look.
