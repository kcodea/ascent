# 2026-12-23: A combat Ruby is a spell cast for everyone who counts Rubies (R-RUBY-CAST-COMBAT-01)

Player report: Boulderdash's combat Rubies did not trigger Forsaken Mage.

In the Shop, `fireSpellCastWatchersForRuby` fires every `spellCast` watcher with `includeRubies`. In combat,
`runeRubyCastCombat` named two effects by hand (Matriarch's and Petah's), so any other card with the flag was silent.
It now reads the flag, like the Shop, and runs the watcher's own combat body once per Ruby.

This is a real strength gain: the Undead Aura is permanent, so one Boulderdash attack beside a Forsaken Mage is +12 Attack
(3 Rubies x 4), and Boulderdash swings twice.
