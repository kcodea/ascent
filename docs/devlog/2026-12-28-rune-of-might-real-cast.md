# Rune of Might casts a real spell (2026-12-28)

Owner report: with Rune of Might, Cavern Fiend did not count the Might of Aeon, Small Print did not move, and Rubies
never woke the rune although it says "a spell".

- The rune ran the spell's effect bare (`applyCastEffects`), so no counter or watcher heard it. It now calls
  `castSpell`, moved out of `fireShopSpellCastRunes` into its own `runeMightOnCast`.
- Small Print was not a second bug. Every Shop meal already ticks it in `consumeShopOffer`; Cavern Fiend just never got
  its third cast, so there was no meal.
- Rubies reach the rune once per cast: from hand in the reducer's Ruby branch, from anyone else in `fireOnRubyPlayed`.
- `runeMightCasting` stays on for the whole nested cast, so spells or Rubies cast in answer to it never wake it again.
- Like any other spell not cast from hand, the Might of Aeon can be the turn's last spell (Recaller, Steward of Spells).

Rule: R-RUNE-MIGHT-REAL-CAST-01. Combat casts still do not wake it (open cross-phase item).
