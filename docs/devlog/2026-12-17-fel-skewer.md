# The fel spike is now a skewer

The owner picked S1 from five concepts ("i like skewer, branch off and build that too"). Fel Spikes, Hellfire, Wildfire,
Pitchforks, Imp Legion and Mirror Sheen throw it (`fx/defs/fel-skewer.json`). Backdraft and Gasket have their own new attacks.

How it works:

- `fx/skewerDraw.ts` is the whole picture as arithmetic on the effect's own clock. `primitives/skewer.ts` draws it: the shaft
  on the normal FX canvas, the tip on the canvas under the cards that the ground slam already uses. The card hides the
  middle, so the tip really comes out behind it.
- `primitives/knock.ts` moves the card: the struck one is shoved along the shot and held, the thrower kicks once per volley.
- Each half is one mesh. All shots on a canvas share one shader, and the vertex buffers are pooled and built at load.
- A volley at more than two targets throws crystals at 72% size.

Timing, which is easy to get wrong:

- The hit is at 230 ms (it was 270). The beat clock reads it from the target-anchored `knock` layer, so the holds and the
  landing sound follow it. The 80 ms read buffer is off for this def: its number lands with the hit.
- The crystal plays at the combat speed, since the wait for its number is divided by it.
- Two old faults were fixed on the way. A sprayer that died on its own swing launches after its 340 ms pull home, but the
  damage did not wait for it, so the numbers came before the spikes had left. And a Hellfire swing waits for its whole 540 ms
  wind-up, so its number came late; the volley now launches later and connects as the wind-up ends.
