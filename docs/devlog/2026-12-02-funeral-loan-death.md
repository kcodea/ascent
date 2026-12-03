# 2026-12-02 — Funeral on Loan's death is a friendly death (R-LOAN-DEATH-01)

Owner report: "i played funeral on loan and it didnt buff huntsman". `settlePendingDeath` fired the borrowed body's Echo
but called `fireOnFriendDeath` only for a `destroy`, leaving the loan case as an "open design question" (2026-08-28).
The owner's report settles it: the loan death now notifies every death watcher (Huntsman, Avenge counts, Ruby Dust, ...).
Rune of Last Rites (`afterShopDestroy`) still pays only on a destroy. Test: `packages/sim/src/loanDeathWatchers.test.ts`.
