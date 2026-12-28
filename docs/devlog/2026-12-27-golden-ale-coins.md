# Golden Ale: The Sign Pays Out

The owner picked concept E ("i love E for gold"). Rule: R-FX-GOLDEN-ALE-01. Code: `packages/ui/src/aleSigns/`.

- **One way in.** `playDef('coin-ale')` hands every play to `payCoins`, so your cast, an Equipment's, a rune's, a minion's, an End of Turn
  cast and a fight's (Aleus) all look the same. The authored `coin-ale` def stays as the fallback (reduced motion, a Skip, no canvas).
- **How many coins** is what the cast paid: `CoinPay.gold`. A repeat rune's cast inside your own hand cast carries Edward's x2 / x3, so
  `CastFx.mag` now records it. Presentation only, and written only above 1. In a fight the Gold is banked for the next Shop, so the coins
  fly to the counter but its number does not move. An enemy's coins melt where they are.
- **The number** (`goldHold.ts`) waits for the coins only on a cast from your hand. It is the real Gold less what is in the air, dropped the
  moment the real Gold moves for any other reason, and not held at all under rapid input. Every other source changes it at once.
- **The crystal signs** are reusable for the other Ales: `scripts/bake-ale-signs.mjs` paints a flat symbol and gives it the treatment, and
  `signMesh.ts` draws any of them. Baked because Safari has no canvas blur filter.
- **A 90 ms stall that was not the drawing.** Animating `.goldpill` for the first time, with its `backdrop-filter`, froze one frame. Its glass is
  off while it jumps. On a production build the first cast now has a worst frame of 3.3 ms, the same as an idle Shop.
