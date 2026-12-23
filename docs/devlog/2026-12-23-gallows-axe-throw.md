# Gallows throws his axe

The owner picked Axe Throw from the Gallows concepts: "gallows is perfect , build that". Rule: `R-GALLOWS-AXE-01`.

- **One blow, not two.** The log puts the Rally's damage before his own strike, and `swingOpeners` gave that strike a beat of its
  own about 700 ms later. `strikeJoinsAxe` keeps them on one beat when nothing but the axe lies between them. The engine is untouched.
- **It rides his swing.** Until contact its clock is the lunge's own timeline, counted back from the hit, so anything that holds
  the swing holds the axe. After contact it follows the struck card.
- **The numbers** are moved apart only on this card's hits: a fifth of a card for the axe's, a third each way when one enemy takes both.
- **The stock burst** for damage from an effect stays away from a minion with an axe in it (`axeStruck`).
- **Sound:** the owner's "Axe throw 1", at 0.35 so it sits with the game's other effects.

Measured on two axes at once, real clock: 2.07 ms of main-thread work a frame without, 2.14 with.
