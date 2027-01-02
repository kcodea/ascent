# The fight Summary, redrawn

- Casey (owner): "massively improve" the panel behind the Summary gem, with "loose animations when opening and closing". Eight rounds of playable concepts; the
  pick is the small dark stone panel ("This looks good"). Rule: R-SUMMARY-PANEL-01.
- What the rounds taught: bright colors, pills, medals and bounces read as "mobile gamey". What fits is dark stone, one thin gold line, Cinzel, and things that
  land and settle. A playtester found the version that took over the whole board too much and its percentages too large, so the panel is small.
- The top half (result, damage, chances) is the same whether or not you kept anything. Gains only fill the space under the bar.
- Left out on purpose, as in the concept: the foe's portrait and name, the round number, the average damage figures, and the Upset / Heartbreaker tag.
- `combatGainItems` left out gains the fight result already carried: Shop buffs, Ruby strength, warband, Attachment, Whelp and Undead aura gains, hand cards
  that grew, next-Shop buffs, bonus Gold, Rubies and the Trophy copy. They show now. Gains for the next Shop only carry `next` (blue).
- The panel hangs from the gem's measured spot (one read on open) and lives in the stage host, so its blur covers the hero panels too.
- Motion is one-shot CSS in `fightRecap/fightRecap.css`; the percentage count is the only script. The opening is done in about 1.2 s with four gains, and closing takes 0.68 s and the parent is told at the end.
- A CSS trap: giving a finished animation a new duration under the SAME keyframe name does not replay it. The way back uses its own keyframes.
- Sound: the concept's stone hits were picked ("I like the stone sounds") but in the game they were "a bit over the top ... less stone crashing and more just like ui
  sounds", and the whole thing "a bit faster". So it plays the game's own interface clips at their usual levels, a quarter-second swoosh per gain ("soft short swooshes", `fx/tiny-swoosh`, cut from Discover's swish), and the shakes went with the hits.
- The blur is a live `backdrop-filter`. With no GPU it cost 126 ms a frame while the gem's motes moved under it, and nothing once the board was still, so the panel
  pauses every endless loop on the page while it is up. The entrance then averages 42 ms a frame in software, and rests at 17.
