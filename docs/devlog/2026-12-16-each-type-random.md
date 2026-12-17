# "A minion of each type" is always a random one

A player reported Standard Bearer buffing the right-most Dwarf while the left-most one was Risen. The Rise had nothing to
do with it: Standard Bearer, Paragon and Brackus with the Ancient of Bonds drew a random member of each type, while every
other "each type" effect took the left-most. The same wording meant two different things.

Owner ruling 2026-12-16: "we want the 'a minion of each type' mechanic to be random, not left most". This replaces a
same-day ruling the other way, which never merged.

All four pickers (`oneOfEachType`, `unitedFrontRecipients`, `onePerTribeTargets`, `bannerRecipientsOf`) now claim type slots
in one seeded random order, `randomClaimOrder`. Who counts for which type is unchanged, and grants still land left to right.
The pick spends random draws, so a run or fight with one of these effects plays out differently from the same seed than it
did before. Rule R-ONE-PER-TRIBE-RANDOM-01.

The new draws reshuffled the fuzz fights, and one of them exposed an older replay bug (R-REALTIME-STATS-01). When a minion
gained Health mid-exchange and the hit after it took it to exactly 0 (Axeman with Ricochet), the replay measured overkill
against the Health without that gain, so its next gains showed short for the rest of the fight. Fixed in `computeFrame`.
