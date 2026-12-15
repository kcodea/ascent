# 2026-12-15: the Gold plate (Gold spend counters)

**Owner ask:** "come up with a new way to show gold spent mechanics like we have for tally etc, but it should be its own
way." Two rounds of concepts; round 1 (coin badge, frame rim, Gold bar marks) was rejected. The pick from round 2: "i
like the meter and the coins should count down ... the filling plate one".

**What shipped (R-TEXT-GOLD-PLATE-01):** every Gold spend counter under a Shop minion is `GoldPlate`: the `.cplate`
the Avenge tally and cadence gem use, filling with gold from the left, and ONE number,
the Gold still to spend (counting down). It replaces the plain "13/15" text for:

- the `goldSpent` "every N" meters (`goldTick`), and
- Rope Wrangler's "repeat per N Gold spent this turn" readout.

**States:** ready (the Gold in hand finishes it: gold rim, static glow), fired (the spend that fills it shows the plate
full for 380 ms, then the reset), rest.

**Wiring:** `stepProgress` flags both Gold branches `gold: true`; `Card` draws the plate for that flag in the counter
seat. The Shop board passes `goldHeld: run.embers` (Recruit `boardViews`, and `liveBoardView`) and `instView` copies
it onto the step. `cardViewEqual` compares both new fields. The old "hide a fresh 0/N" rule still applies.

**Perf:** the fill is one layer with `transform: scaleX` and a 220 ms one-shot transition. No loop, no animated paint
property. `run.embers` joined the board view memo's deps; the views were already rebuilt on every spend (`live` carries
the turn's Gold spent), so the only new rebuild is on a Gold gain.

**No coin on the plate** (owner, same day: "The spend coin in the bar is redundant"): the Spend medallion on the card
above already says Gold.

**Not done:** the rune
rack and hero power counters are unchanged.
