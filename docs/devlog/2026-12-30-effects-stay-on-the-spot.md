# A played minion's effects stay where it came down (2026-12-30)

Mike: "is it possible to have the effect that lands play on the spot it landed? even if the sell window happened earlier than the landing?"

- `landingSpot.ts` keeps the slot of a minion as its drop starts, for its on-play moment plus 1.5 s. While that minion is in the hand again (or sold), whatever draws
  on it uses that spot: `CardFollow` stops following (`planted`), a `moveFx` look lets go of the card, and the cues' `measure` answers it.
- A look the card WEARS (`lasts`) sets `worn` on its follow and still goes with the card.
- The landing dust, skipped on an early grab until now, rises on the spot.
- Effects that start from the minion (buff trails, Shout chains, given beams, the horn, Thane, fel fire) read its box. The emptied slot slides as the row closes
  up, so those reads go through `standingRect` / `offSpot` / `restingCenterOf`, which answer the spot. New code that measures a giver in the Shop should too.
