# A played minion's effects stay where it came down (2026-12-30)

Mike: "is it possible to have the effect that lands play on the spot it landed? even if the sell window happened earlier than the landing?"

- `landingSpot.ts` keeps the slot of a minion as its drop starts, for its on-play moment plus 1.5 s. While that minion is in the hand again (or sold), whatever draws
  on it uses that spot: `CardFollow` stops following (`planted`), a `moveFx` look lets go of the card, and the cues' `measure` answers it.
- A look the card WEARS (`lasts`) sets `worn` on its follow and still goes with the card.
- The landing dust, skipped on an early grab until now, rises on the spot.
- Effects that start from the minion (buff trails, Shout chains, given beams, the horn, Thane, fel fire) read its box. The emptied slot slides as the row closes
  up, so those reads go through `standingRect` / `offSpot` / `restingCenterOf`, which answer the spot. The same helpers answer it for a minion still in the air: the on-play effect (40 ms) starts before the landing (80 ms), so the Warhorn's ring was drawn where
  the card was let go. New code that measures a giver in the Shop should too.
- Selling (R-SELL-HOLD-01): the warband no longer closes up behind a lifted minion. `warbandSlide` keeps every slot until the sale commits, and the drop's own FLIP closes the row from there.
- Sold (R-FX-SOLD-PLAYS-ON-01), Mike: "i think we'd want everythign to continue playing out". What cut effects off at a sale: a late step looked its giver up by uid and
  found nothing; buy, play, sell is three actions in a second, so the rapid tidying dropped the steps to come; and three cue effects cleared their timers on the next action.
  Now `noteSoldSpot` keeps the place for 8 s (`giverRect`, `leftAt`, `leftSpotOf` answer it) and `saleLeavesPlaying()` spares the play before a sale. Compared in the running game by
  logging every effect a kept and a sold minion starts (Broodfire, Warhorn, Spinetail, Contract Butcher, Oathshield Orin): the lists match.
