# 2026-12-23: the enlarged card shows the cards it names on touch

Owner: "there are a lot of rune rewards and minions on mobile that provide other cards or spells, and it does not show the
preview of that card, minion, or spell". A sweep of every card found one root cause: linked cards lived only in the hover
pop-up, and touch opens Inspect instead of hovering (85 cards in the live set).

- `refViews.ts` builds the views for Inspect, RuneInspect and the rune hover. WHICH cards stays in `cardRefs.ts`; this file
  decides the numbers: yours print the run's live values, anyone else's print the printed card.
- `inspectCard(view, { refs, mine })`: a card that already has hover previews (Shop, board, hand, Compendium) hands them
  over; a fight unit or a Discover option passes `mine`. Kept outside the CardView so replays record nothing new.
- A mouse keeps its old Inspect: it reads these cards on hover.
- Gaps filled on every device: four cards (`referencedCardIds`), the Ale runes (`pickOnePoolFor`, one random Ale per open)
  and three runes that talk about Rubies. `refViews.test.tsx` sweeps every rune for both.
- Not done: owned runes still open their text tip, and hero powers on hero select still name cards without showing them.
