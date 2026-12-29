# The Awakening: the Calling of the Ancients on one canvas

**Owner picks (Mike, 2026-12-29).** From the concept page: Three locks charge, Dark gate wipe, Three thrones choice, Six voices names with the
original lettering on the descriptions, title "Choose an Ancient" in white with a tight dark shadow and no stroke. Look dials are in `LOOK`
(`awakening/show.ts`); his sound mix is `AWAKEN_SCORE` (`awakening/awakeningSound.ts`).

- **Rings.** He asked for wispy over runic (same spin and timing) and picked silk. `RING_STYLE` (`show.ts`) still holds smoke, tendrils and aura; the carved runes are gone.
- **Shape.** `drawAwakening(e, input, t, pick)` is a pure function of time on a transparent WebGL 2 canvas (`awakening/`). The Shop stays live
  underneath, so it dims and shakes but is not bent. `AncientGate` keeps its beats (omen, eruption, title, reveal), so the Runeforge gate, spectating and
  the pick are untouched. `AncientOffer` in `thrones` mode lays only words and buttons over the canvas.
- **Memory.** About 150 MB of GPU pictures, built at idle once the meter is half full, and released when the pick closes.
- **Fallbacks.** No WebGL 2, a lost context, or a canvas not ready in 1.5 s: the older six panels. Phones and reduced motion keep their short versions.
- **Colours** are each hero's own theme (R-ANCIENT-COLOUR-01), made richer by `vivid`, because light added over the bright board washed the pastels out.
- **The jagged panel line** was an un-antialiased quad. Any hard-edged shape in these shaders needs an `fwidth` edge (FX kind 13).
- **The mix is the owner's own, clip for clip.** The ring's grind and the eyes' ding are the owner's own files (`ancient-ring-grind`, `ancient-eyes-ding`).
- **Not measured:** speed on a real graphics card. The cloud machine draws in software.
- **The names are pictures** (`awakening/names-art/`), not live text: a browser's first blurred glow is slow, and this is built during the Shop.
- **Two CSS gradients froze a frame for 160 ms each on their first draw in a fresh browser** (traced on an RTX 4090: the plate's rim, and the line under each name). Both are pictures now, baked by `scripts/ancient-light-art.py` (R-ANCIENT-FIRST-DRAW-01). A blend with five or more stops is the suspect if a first-use freeze shows up elsewhere.
- **The choice after Mike tried it:** the paintings ripple at 30%, the ones not pointed at darken and lose colour, and the one pointed at gets light behind it. All of it is `CHOICE_LOOK` in `show.ts`.
- **The offer comes in any order; the canvas keeps the six in theirs.** Until this fix the words, the light and the click could belong to a different Ancient than the picture (demo offers are sorted, so filming never showed it). The canvas now takes ids and the buttons follow `castOrder` (R-ANCIENT-TARGET-01).

A pick had the same cost once more (74 to 89 ms, 0.1 s after the click): the core it gathers into was a four-stop radial
gradient drawn for the first time. The core and the hero power's bloom are pictures now (`scripts/ancient-light-art.py`).
