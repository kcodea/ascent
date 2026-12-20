# 2026-12-19: Sylus's Echo Again (R-SYLUS-ECHO-AGAIN-01)

Owner, after several rounds on the private concept page: "build Echo Again for Sylus into the game with Wraith sound" (concept E).

## What shipped

Until now the repeats a Sylus adds were folded into the Echo itself, and he never reacted. Each repeat is now its own moment: his
smoke runs to the fallen minion, its purple skull pops up again over a faint green ghost, a smoke ring closes, and as it closes
(580 ms) the minion's own Echo effect plays again with its own numbers, summons and hits.

- **Signal.** Combat logs one `echoAgain` event per repeat, inside the repeat loop. The Shop, End of Turn and Start of Turn record
  `RunState.echoAgainFx` (what each repeat gave) and run each repeat in its own nested trigger. Read-only: no order, result or
  random number changes.
- `sylusEcho/echoTiming.ts`: the times every clock reserves. `echoDraw.ts`: the picture, a pure function of `t`. `echoFx.ts`: the
  pooled play. `ghostCard.ts`: the ghost, painted from the card that was on the board, so no new art for any minion.
- `choreo/echoAgainShop.ts`: a Shop action commits everything at once, so this plans which numbers and cards wait for which ring.
- `compileTimeline.ts`: End of Turn repeats run one after another, and whatever the Echo's own trigger does later waits for them.
- `sfx.echoAgain`: the Wraith pair (the rise at half the sketch's first level, and the Undead aura swell peaking on the burst).
  Both gains x0.70 after the owner found the new effects "a bit loud": -23.1 to -26.2 dB, beside the game's other special effects (about -20 to -27).

## The non-obvious parts

- **Only Sylus's repeats are marked.** Echo extras from runes and quests share the same loop but have no Sylus to breathe, so they
  play as they did. `echoRepeatSources` says which repeats are whose.
- **A dead minion's slot stays open until its last repeat** (`holdslot` in combat, `slotOpenMs` in the Shop), unless the Echo's own
  summon has taken it. Holding it open anyway squeezed the row in the Shop, which is how that was found.
- **Pups that make a triple go to hand at once**, so a Shop summon can look like it gave fewer minions than the repeats recorded.

## Not covered

- Nobody has heard the mix in the game yet; levels come from the sketch.
- In the Shop, numbers a repeat gives through Rubies follow the Ruby effect's own timing.
- The sketch's slight board dimming and its two soft dark patches (under Sylus and the fallen minion's place) are left out on purpose
  (R-FX-NO-DARKEN-01; owner, 2026-12-19: "let's remove all darkening").
