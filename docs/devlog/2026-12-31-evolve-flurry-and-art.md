# Evolve: between a Flurry's attacks, and the right art at the right time

Owner, 2026-12-31: "also some evolve weirdness when a minion evoles in combat with their art showing early sometimes,
then in shop showing old art til mouseover, also evolve should happen mid-flurry attack and effects should take hold then
as well, not after a flurry's double attack."

**Mid-Flurry (R-EVOLVE-FLURRY-01).** `flushAscensions` ran only between whole attacks. `performAttack` now also runs it
between the two swings, after the first swing's reactions and any "attacks immediately" summon. Only for the outermost
attack: a nested Flurry would otherwise transform a minion whose own swing is still under way. Tara and Spirit Pup share
the queue, so they follow. The replay already stages the completion right before the `ascend`, so no beat work was needed.

**New art early (R-EVOLVE-ART-01).** `questEvolveSource` knew ONE card per evolved form, the first in the content. Season 1
forks Silverback, Sparky and Smolder share their form with the shipped card, so `Unit` did not see an evolve and drew
the new face at the start of the beat. The index now lists every card behind a form, and callers pass the card it was.

**Old art in the Shop.** Leaving a fight before its settle (Skip, or End Combat during the hero strike) commits the
settle and the next Shop together. The settle stamped `minionQuestFx`, so the Shop held the old card for a Quest beat
that had already played in the fight: about 2.5 s, or 8 s with other Start of Turn beats. A fight's evolve is no longer stamped.
