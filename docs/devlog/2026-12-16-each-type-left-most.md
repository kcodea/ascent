# "A minion of each type" is always the left-most

A player reported Standard Bearer buffing the right-most Dwarf while the left-most one was Risen. The Rise had nothing to
do with it: `onRallyBuffOnePerTribe` (Standard Bearer, Paragon, Brackus with the Ancient of Bonds) drew a random member of
each type, while every other "each type" effect took the left-most. Owner ruling 2026-12-16: "change to left most for
those 3".

The effect now uses `oneOfEachType`, the walk Fatecarver and Furlboggen already used. It spends no random draw, so a fight
with one of these cards plays out differently from the same seed before this change. Rule R-ONE-PER-TRIBE-LEFTMOST-01.
