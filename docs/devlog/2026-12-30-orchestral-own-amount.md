# Orchestral minions improve by their own amount (Season 1)

Owner ask, 2026-12-30: Phil Harmonic sold should improve Conductor and Symphony by +2/+2 (their amount, not his +1/+1), and a Conductor
played should improve Phil Harmonic by +1/+1. Rule R-S6-ORCHESTRAL-01, amended.

- The run now stores a COUNT, `orchestralImproves`. Each card gives its printed amount plus its own `improve` for each one. A Gilded one
  counts 2 (it doubled the improve before too).
- It is a new field on purpose. v0.2.45 shipped with the old stats value in `conductorBuff`; giving that field a new unit would have doubled
  the numbers of every saved game and recorded board from that version. The old value is still added as plain stats.
- Orchestral minions no longer write `conductorBuff`, which is the older sets' Conductor's alone. In combat nothing grows it any more;
  the settle and replay reads stay for fights saved before this.
