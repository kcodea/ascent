# Orchestral minions (Season 1)

Conductor (now a season fork, `s6_n2_conductor`), Symphony and the new Phil (T2 4/2) are one group with ONE run-wide improvement. The new Chamber
(T5 5/7) gets a random one at End of Turn. Owner text from the planner, 2026-12-29; rule R-S6-ORCHESTRAL-01.

- The shared number is the old `conductorBuff`, because combat, snapshots, carry-back and live text already carried it. Symphony's own
  `s6_n_symphony_played` tally is gone, so a run saved mid-game loses what its Symphonies had built up.
- `improve` on a grant raises the number after paying, on EVERY trigger. The base Conductor (older sets) has no `improve` and still grows per
  Conductor played.
- Assumed, not asked: the amount is the improving card's own printed one, and Gilded doubles it.
- Membership is `orchestral: true` on the card. `**Orchestral**` in any rules text wears the `.orch` glow (white to light violet, static).
