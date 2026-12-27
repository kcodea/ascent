# A Gilded Quest minion takes the best unfinished copy (2026-12-25)

Report from Mike, agreed by the owner: he tripled Chelsea Grin with one copy complete and one 1 away. The Gilded one read
"Quest: complete", so the near-finished progress was lost until the next Start of Turn, and then it restarted from 0.

- `minionQuestGildCarry` skips copies that already paid and takes the furthest of the rest. It is complete only when every
  copy had paid.
- Assumption: a copy that never stood on the board counts as unfinished at 0. So two complete copies and a fresh one make a
  Gilded one at 0 that can be completed this turn.
- Evolve minions are not affected: they never carry the paid mark.
- Rule: R-MINIONQUEST-GILD-01 (updated).
