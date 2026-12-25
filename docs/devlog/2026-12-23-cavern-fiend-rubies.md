# Cavern Fiend counts every Ruby cast in the Shop

Owner: make minion-cast Rubies count, "if it breaks the game we'll adjust it later".

- `fireOnRubyPlayedOnce` is where every Ruby cast on a board minion lands (never a bounce), so it now feeds the cast meter.
- The hand Ruby branch passes `tallied`: it still counts its own casts once the whole play is done, so nothing counts twice and
  a hand Ruby's order is unchanged.
- Only the "every N casts" meter widened. The run's Ruby count, Forsaken Mage and Spellstone keep their rules.
