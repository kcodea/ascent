# Tankerchief's gold light

- Kevin, after four rounds of playable concepts: "I want a quick rush of gold from the bottom of his art to the top of his art as the animation", then "I like gold
  light". It replaces the stock self-buff rings for what Tankerchief gives himself (R-TANKERCHIEF-GOLD-01). Kneel shares the factory and was not asked for.
- The light is a small canvas INSIDE the card's `.art` window, not on the Pixi overlay: the window cuts it to the oval or the shield, the frame, badges and Ward
  stay on top with no masking, and it moves with the card for free. Three textures are painted once at boot, and a frame is three `drawImage` calls.
- In combat it hangs on `scheduleRoll` / `scheduleSteppedRoll`, the two places any number is delivered, so every path (a wave, a wind-up, a chain, a stray buff)
  gets it. The light reaches the top when the gain that set it off lands.
- At End of Turn his gain arrives inside the beat of whatever raised the other Dwarf, so a Kringle beat used to run a ribbon from Kringle to him. `statsChanged` now
  carries `own`, the part a watcher gave itself, read off its own row of its buff list (`ownLedger`).
- Sound: the concept's two clips, `evolve-whoosh-d` and `triggerpulse`, at its levels.
- Two stock effects had to step aside. In the Shop the outer `captureBuffFx` recorded his gain as a gift from the Dwarf that gained, so his grant now claims its own
  share (`SELF_SHARES`). In a fight he was an attack watcher, so the blue and gold watcher rings played first; `watcherPulseUids` skips a unit in `goldRef`,
  and so does `lightOwn` (a giver that raised itself) and the `selfBuffed` binding in `score.ts` (the stock gold ring).
- Known gap, not new: an End of Turn effect that is not dispatched per tick (Abyssal Feeder, Feasting Bogrot) sets him off at the commit, after the Shop has closed,
  so nothing is seen there.
