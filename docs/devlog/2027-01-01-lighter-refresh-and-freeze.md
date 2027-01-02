# Refresh and Freeze draw the same picture for much less

- A player: "when I reroll or hit the freeze button it lags the game a lot. I'm on my laptop that never had issues running it before". It started after the update before, and it is every Refresh, not only the first.
- **Freeze** (new in v0.2.45): the ice mist laid many soft pictures over the whole board at full size. Mist now goes to its own layer, drawn at a
  third of each side and laid over once (`moveFx/lookStage.ts`). Shards, sparks and rings stay full size.
- **Every Refresh**: nearly all of it was the dust under each dealt card (`landing-dust`): three blurred layers a card, ten passes each. A wide blur
  on a particle layer is now drawn at a half or a third of the size with six passes (`fx/filterStack.ts`). This rule covers every particle layer whose
  only filter is the blur. The dust was as heavy in v0.2.44, so it does not explain why the lag began with the update.
- **First Refresh of a session**: the new button effects were compiled at boot but never drawn, so the first press paid for it.
  `drawLooksOnce` draws one dot of each behind the loading screen.
- Measured in the cloud with software graphics, which is a stand-in for a weak chip, not a laptop: Freeze about 520 to 110 ms a frame (55 in v0.2.44),
  a Refresh about 3,350 to 1,040 ms in all, 70 with no dust. Nothing was timed on a real graphics chip.
- Trap: with the effects clock stepped by hand, the canvas is only drawn while an updater is registered with the real clock. Without one, a
  screenshot can show an empty board.
