# Phone app: the owner's seven notes (keyboard, late rounds, Auto Advance)

- **Typing made the game jump.** The keyboard shrinks the visible viewport step by step, and the page scale was fitted to every
  step (measured: 0.372 down to 0.045, then back). `stage.ts` now keeps the size it had while a field has focus and for 0.9 s
  after. A different WIDTH is a rotation and still fits. The field is seated once, at the top of the page.
- **Late rounds.** Keyword looks are many endless animations each, every one its own graphics layer: a board with six keyword
  minions ran 154 loops on 212 layers, shop and fight alike. Still on a phone now: 6 loops, 43 layers. One-shot effects got two new
  phone limits, `maxStarts` (per 200 ms) and `maxPlays` (at once); a dropped burst keeps its sound, and an effect something waits on
  is never dropped.
- **Ancients crash.** No further change to the scene. The owner's phone was on v0.2.38, which predates the lighter one.
- **The thin bright line** under a dimmed screen: overlays ended at the browser's rounded window while the board was drawn to the
  exact height. The phone's stage now contains them and runs 2 px past the edge.
- **Auto Advance** presses the diamond itself, after the hero's strike has landed. Phones only.

Measured in desktop Chrome at 874 x 402, not on an iPhone.
