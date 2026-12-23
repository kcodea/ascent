# Season 1 goes live: three locations at once

- **The switch.** `set7`, `set8` and `set9` are enabled and Season 0's Cascades (`set5`) is off, in one change. `set6` stays
  off for good: it is the card list the three share.
- **New.** This is the first release with more than one live set. Anything that asks "where is a new game played" must use
  `liveSetFor(seed)`. `activeSet()` now only means "the first live one" (Season 1 Cascades).
- **The ladder** moves to season 5, "Season 1" (`2027-01-11-season-1.sql`, `RANK_SEASON`). The old one is archived by hand at
  the release: `docs/rank-season-runbook.md`, 6g.
- **The wipe deletes from `boards`, not `pool_runs`.** `pool_runs` is an index that triggers rebuild from `boards`.
- **Owner rulings 2026-12-22:** opponents are generated at first (no Outskirts games are borrowed), Ranked Duos resets too,
  this goes to the playtest group.
- **Tests.** Tests that meant "a Cascades game" but left the set to the switch now name it. Tests that flip the sets restore
  the new live state.
