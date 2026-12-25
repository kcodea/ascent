# 2026-12-23: evolved forms now match the planner

The owner found Vault Lord still on its old text. The planner had new versions of three evolved forms (Vault Lord, Kong, Pit
Lord). The earlier planner batches listed them as differences and left them out. All three are now built.

- Vault Lord uses a new marker, `whenAttackedGiveAttackAdjacent`, run by the attack resolver after a Decoy has had its say and
  after the attacker's Rally, before the hit (R-VAULT-LORD-01). Combat only.
- Kong uses the shared `rallyBuff` with `tribe: 'beast', self: true`. `rallyBuffRightmostTribe` stays in the engine, unused.
- An evolve keeps the body's stats, so Pit Lord's 7 Health is what a preview shows.
- Every evolved form is one shared card across sets, so this changes it wherever it appears.
