# 2026-12-03 — Evolve Quest text trimmed + the Evolve keyword pill (R-EVOLVE-TEXT-01)

Owner: "all evolve minions should just say Reward: Evolve into X. and then the reference is the evolution. Evolve
should be a keyword that says 'The minion permanently changes into the referenced evolution.'"

- The seven evolve Quest minions (all Cascades / Set 5, dev-only) now print `**Reward:** **Evolve** into **<Name>**.`
  on plain and Gilded, with no restatement of the evolved form: Silverback, Sparky, Town Crier, Smolder, Young Thane,
  Vault Guard, Pocket Watch. The evolved card is already the hover reference (`referencedCardIds` reads the evolve
  reward), so no reference wiring changed.
- New glossary pill `evolve` (Build & shop), owner's wording verbatim; rules wiki answer in `kwBuild.ts`.
- Vault Guard's docbot pin (its text described Vault Lord's Gold-spent effect) went stale and was removed; it joins
  the other Quest minions in the unresolved-parse bucket (cap 276 -> 277).
- No patch note: every affected card is Cascades (not live).
