# The hero strike at the end of a fight can no longer be skipped

- Michael: a win and a loss let you leave the fight at different moments. The End Combat gate (`endCombatGate.ts`) held a loss until the hero strike
  had played out, and opened on a win as soon as the minions' fight ended, so a win could be left before your hero swung.
- Now both wait for the strike to finish. The Summary gem reads the same gate, because the recap covers the blow.
- Unchanged: Skip Combat still races the minions' fight; a draw, and a fight reopened after its damage landed, open at once (there is no blow to show).
- Left alone: in Versus the table's clock can still open the next shop over a strike and take everyone with it (owner 2026-10-14).
- Checked in a browser on a win, a win with Skip and a loss with Skip, pressing the gem every frame: End Combat and Summary opened only after the hit had
  landed and the animation had ended.

## The gem's three looks (R-GEM-STATES-01)

- Holding End Combat for the strike made it matter that the locked gem and the ready gem looked the same. Now: yellow = fast forward, grey = locked, vivid
  blue with turning wisps and rising motes = back to the Shop.
- Reuses the Skip glow's recipe, the Summary gem's aura (`GemAura`, now shared) and the Rift plaque's swirl. Loops are transform / opacity only and mounted
  only while the gem is blue. Phones with the lighter graphics setting keep the wisps still.
- Grey also covers the End Turn press until the fight can be skipped (our reading). Cost on a real graphics card: not measured.
