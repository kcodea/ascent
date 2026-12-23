# The quick Compendium names its location and stays on top (2026-12-23)

- Header: `.qb-where` above the title, `locationName(scope.location)` (a set with no location art falls back to its place name). It does not re-animate when the page turns.
- Every card popup portals to the stage at one z-index, and the book lifted all of them (`html[data-qb] .cardref`). A popup now knows whether its card is inside a Compendium (`offBook` in `useFitRefPopup.ts`); one from the game gets `.offbook` and is not lifted. The full Compendium follows the same rule.
- Rule: R-COMPENDIUM-QUICK-01.
