# 2026-12-22: the warble trial for a helpful Refresh

Mike's idea for Smart Refreshes: "the normal shop appears then briefly it goes SD:FIEWPEWIP as everything warbles and refracts as the new minions emerge in their place". Built beside the approved flash with sparks, which stays the default. DEV only: Dev menu, "Helpful Refresh: warble".

- **The engine records the row as drawn** (`helpfulRefresh.was`: the offers it changed, uid kept). No RNG draw or outcome changed, and nothing in the engine reads it. A save without it gets the approved look.
- **The cards hold the real offers' uids the whole time**, and the first press anywhere shows the real row first (`refreshWarble.ts`), so a click is never blocked or aimed at a card that is not there.
- **A changed offer remounts at the swap.** Reusing the card rolled its numbers from the old minion's to the new one's.

## Round 2, same day

Round 1 was one strong lens over the whole row (`openWarble`, now deleted). It smeared the cards until none could be read: "the worst thing ive ever seen ... tune this back tenfold". Mike: "reference the effects from the shop buff edge effect and the dragon tribe refraction bubble". So it is now made of those two:

- **The Shop buff's rim light** (`edgeLight.ts`), tinted pearl blue (`uCool`) so it never reads as a Shop buff, on the Shop's own board art. That board has the Refresh button where the fight board has a round corner, so the light stops short of it.
- **The Dragons' bubble alone** (`tribeBuff/looks/emerge.ts`: `ripples` and `warble` out of "Uncoil", no thread or tendrils), from the middle card outward. It is not a minion's look: nothing in `TRIBE_LOOK` or `CARD_LOOK` points at it.
- **The ordinary cards are copies over the real ones** and fade off as their bubble starts, so a card is never a blur. A press takes the copies away at once.
- **The owner kept it**, so it is the default now. The flash plays only when no changed card is on record (an older save), and the Dev menu can switch back to compare.
- Lesson: distortion strong enough to see across a whole row makes the row unreadable. Keep any bend to thin rings.
