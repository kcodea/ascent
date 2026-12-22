# 2026-12-22: Smart Refreshes, a Season 1 Epic rune

"Your **Refreshes** are occasionally helpful." The owner picked this over fixed-count versions and set the outcomes. Developers only, with the rest of Season 1.

## What to know

- **Where it runs:** `sim/src/helpfulRefresh.ts`, called from the reducer's `roll` after the ordinary draw and before the slot enchants and refresh watchers. Only a Refresh the player presses counts.
- **It swaps cards inside the offers already drawn**, so Apples, Veinstorm and price cuts stay on them. The old card goes back to the pool and the new one comes out.
- **Odds:** 1 in 4, certain by the 6th. In play that is about one every 3.3 Refreshes. All numbers are `SMART_REFRESH` in `core/src/season1Runes.ts`.
- **Minions only runes give** are read from the reward data of the runes the set offers, so a new reward minion joins by itself.
- **Owner's numbers and Claude's:** the 1 in 4, the 6th and the outcomes are the owner's. The Tier 7 (15%), rune minion (5%) and Gift (25%) chances are first guesses to tune.
