# Echo: The Same Skull, Cleaner

The owner picked concept A ("lock in A for echo"). Rule: R-FX-ECHO-SKULL-01. Code: `packages/ui/src/echoSkull/`. It replaces the skull
burst that lived in `pixiFx.ts`; `pixiFx.deathrattle` is still the one way in, so every caller kept its timing and its sounds.

- **Two clocks.** The skull always bursts 450 ms after it appears, at any combat speed, because the sound and what follows are timed to it.
  The dying card goes in at the fight's own pace, so it is gone when a dying card always was.
- **The card leaves once.** The card is copied while it stands, the real one is hidden from its first hole on (`data-echopull`), and the copy
  is what comes apart and is bent into the skull, by one shader. It follows the card (`CardFollow`) through its recoil and its row closing up. A body leaving another way (cut, blown up, executed, about to Rise, Grim's burn) keeps that exit.
- **Dissolve and pull are one motion.** The owner asked for the dissolve back after seeing the pull alone. Holes open from about 60 ms and
  what is left goes in from 272. The holes are looked up where the card's colour is, not where it is drawn, so they travel in with it. It
  hardly grows during the pull, or there would be nothing left to take in. A picture that was late opens its holes from there and catches up.
- **Layers.** The card, the ring, the curls and the embers are under the cards, so they never cross a neighbour's numbers. A layer holds a
  fixed number of pictures and drops the rest without a word, so the test counts them (`UNDER_MAX`).
- **The numbers' places.** The light in front of the cards leaves two round places clear for the Attack and Health. They were kept open
  for the whole burst whenever the fight ran faster than 1.1x (it speeds itself up in a long one), for a minion that might have been summoned
  there. With none there the owner saw "a slight shadow of the attack and health medallions". Now each place closes exactly as the numbers in
  it fade (the fourth number of `FireLayer.holes`), and opens again only for a minion that has really come to stand there, on its own numbers.
- **The killing number** stands in front of the skull. On an Echo death it now leaves at about 300 ms, in combat and in the Shop.
- **First use.** Copying a card straight off the page cost one 17.7 ms frame, the picture's decode. The copy now waits for
  `tribeBuff/frameShape.ts` to decode it on another thread, up to 110 ms, with the real card standing: under 2 ms. Steady frames are about 0.1 ms, with no layout read.
