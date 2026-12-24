# Danny's extra Ruby counts as a cast

- Danny's additional cast landed its stats inside `fireOnRubyPlayed`, but the hand Ruby branch counted only its own landings.
  `castsMade` (reducer) now feeds every cast tally: `rubyCasts`, Cavern Fiend, Forsaken Mage, rune meters, Spellstone.
- End of Turn: `fireOnRubyCast` logs a `castTally:<uid>` counter inside a trigger, and the Shop board adds it on the beat of the
  spell that counted, the way Quest tallies already work.
- Unchanged: a Ruby cast by a minion or a rune in the Shop still does not count toward Cavern Fiend.
