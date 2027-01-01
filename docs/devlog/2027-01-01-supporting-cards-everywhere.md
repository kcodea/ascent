# Supporting cards everywhere (2027-01-01)

Mike: hovering an Equip unit in a Discover did not show its Equipment; "sweep the game" for every such moment.

**Why it kept happening.** Each screen had to hand `Card` a list of what to preview, and any screen that forgot showed
nothing. Which cards were related was also partly a hand list, and no Equipment card existed at all.

**Now.**
- `Card` finds its own supporting cards when a surface passes no `refCards`, as the hover opens. A new screen gets them free.
- `cardRefs.ts` reads names out of rules text (a regex over every printed name) on top of effects and the old manual map.
  `NOT_A_CARD_NAME` lists the cards whose name is an everyday word in rules text (Consume, Pass, ...): a new card with such a
  name must be added there.
- `refViews.ts` draws an Equipment as a card (`equipmentView`), first beside its Equip minion, and adds what a granted card
  itself names while there is room (three at most).
- Text-tip spots (owned runes, quests, hero powers, the Equipment slot, rails, leaderboards) carry `data-refs="rune:<id>"` and
  one `NamedCardsLayer` floats the cards beside the tip. `data-refs-mine` prints the run's live numbers.
- A preview too wide for either side is drawn slightly smaller (down to 0.7) instead of over the hovered card.

Rule R-REFS-EVERYWHERE-01; `refsEverywhere.test.tsx` fails when a component prints a rule without carrying its cards.
