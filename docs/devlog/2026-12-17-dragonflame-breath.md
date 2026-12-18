# Dragonflame's breath (2026-12-17)

Kevin picked concept L from the Dragonflame concept page, in the white gold he had locked: *"Use breath for dragon flame, go
ahead and build that."* Rule: `R-DRAGONFLAME-BREATH-01`. Stacked on the Wicked Grin branch, because both use `fireStage.ts`.

**What plays.** One short breath of fire washes over each buffed minion, from its own side of the table to the far side. The
stats go up as it passes (200 ms at 1x), one ring leaves the card and both numbers ring.

**One hook.** Every phase already played Dragonflame through `playDef('dragonflame', …)` (the player's cast, a rune's, a
minion's, End of Turn, the combat wind-up, the combat wave). `playDef` now hands that id to `dragonBreath/breathFx.ts`, so no
caller changed and none can be missed. The `dragonflame` def file stays: the bindings still name it, and the FX workbench
still plays the old particles.

**Things that would be easy to break:**

- All breaths asked for in one task are one play (two draw calls). Two on the same minion follow each other 90 ms apart; a
  minion with more than about half a second of breath waiting takes no more.
- The numbers wait for the fire. Combat: `authoredRollMs` (200 ms for Dragonflame, 140 for the rest). Shop: a hold placed in
  `fireSpellCastFx` for the player's own cast (its records carry no spell tag) and in the buff-wave layout effect for a rune's
  or a minion's. End of Turn: `castFanOutGain` now gets the gain.
- The sound is the same clip. It swells in over its first 130 ms, so it now starts past that with a 20 ms fade-in, a touch
  faster (1.1x), as on the concept page. Combat's `cardEffect('sp_dragonflame')` goes through the same call.
- Side: a minion in the top row (`data-zone="tavern"`) is breathed on from the top.
