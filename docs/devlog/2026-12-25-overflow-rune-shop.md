# Rune of Overflow pays in the Shop phase

A player completed a Gilded Chelsea Grin with one free spot and got no Overflow in the Shop phase.

The summon path did fire the Overflow for each Skeleton with no room. Rune of Overflow only armed the `runeOverflow`
combat flag, so `fireSummonOverflow` had nothing to pay for it. It now pays the flag's amount in the Shop, less the share
Crowded Crypt arms (that rune has its own Shop half). The records name the held rune, so the Squatimus effect plays from
the badge with no new presentation code.

The report did not say which Overflow card or rune was held. Squatimus already paid in this exact case (pinned in tests).

Same player, same rune: after a fight the permanent bonus was also added to the hand. "Your minions" means the board only
(standing owner rule), so the settle now buffs the board. Crowded Crypt shares that path and changes with it.
