# The hero strike at the end of a fight can no longer be skipped

- Michael: a win and a loss let you leave the fight at different moments. The End Combat gate (`endCombatGate.ts`) held a loss until the hero strike
  had played out, and opened on a win as soon as the minions' fight ended, so a win could be left before your hero swung.
- Now both wait for the strike to finish. The Summary gem reads the same gate, because the recap covers the blow.
- Unchanged: Skip Combat still races the minions' fight; a draw, and a fight reopened after its damage landed, open at once (there is no blow to show).
- Left alone: in Versus the table's clock can still open the next shop over a strike and take everyone with it (owner 2026-10-14).
- Checked in a browser on a win, a win with Skip and a loss with Skip, pressing the gem every frame: End Combat and Summary opened only after the hit had
  landed and the animation had ended.
