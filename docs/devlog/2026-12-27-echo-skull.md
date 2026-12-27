# Echo: The Same Skull, Cleaner

The owner picked concept A ("lock in A for echo"). Rule: R-FX-ECHO-SKULL-01. Code: `packages/ui/src/echoSkull/`. It replaces the skull
burst that lived in `pixiFx.ts`; `pixiFx.deathrattle` is still the one way in, so every caller kept its timing and its sounds.

- **Two clocks.** The skull always bursts 450 ms after it appears, at any combat speed, because the sound and what follows are timed to it.
  The dying card goes in at the fight's own pace, so it is gone when a dying card always was.
- **The card leaves once.** The card is copied while it stands, the real one is hidden from the pull on (`data-echopull`), and the copy is
  bent into the skull by a shader. A body leaving another way (cut, blown up, executed, about to Rise, Grim's burn) keeps that exit.
- **Layers.** The card, the ring, the curls and the embers are under the cards, so they never cross a neighbour's numbers. A layer holds a
  fixed number of pictures and drops the rest without a word, so the test counts them (`UNDER_MAX`).
- **The killing number** stands in front of the skull. On an Echo death it now leaves at about 300 ms, in combat and in the Shop.
- **First use.** Copying a card straight off the page cost one 17.7 ms frame, the picture's decode. The copy now waits for
  `tribeBuff/frameShape.ts` to decode it on another thread while the skull holds: 1.5 ms. Steady frames are about 0.1 ms, with no layout read.
