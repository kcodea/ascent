# Mode bar: Ranked, Unranked, Versus, Gauntlet, Learn (2026-12-02)

Owner (part 1 of the new mode structure): "move the current practice mode & settings into the learn category so players can
do their testing there", plus an Unranked tab for limited-time modes and Location Trials, and the Ranked line under the
tabs removed ("not important"; the space is kept for the weekly leaderboard panel).

- `partyHome/partyModes.ts`: the families are now Ranked, Unranked, Versus, Gauntlet, Learn. Practice is Learn's third
  sub-mode (Ascent, Ancients, Practice). Practice keeps its id, its options panel (`PracticePanel`) and its start path
  (`startPracticeThroughGate`), so nothing about creating a Practice run changed.
- Unranked is a placeholder sub-mode: no rating, START off with "Coming soon.", a side plate saying what lands there.
  It wears the Practice medallion for now (no Unranked art exists).
- No migration needed: arriving at Play always opens Ranked (R-PH-TAB-DEFAULT-01), and a remembered Practice sub-mode
  is stored under its family, which is now Learn, so Learn reopens on Practice.
- Only the party home's bar changed. The older title mode cards (`Title.tsx`, shown only with the party home switched
  off) still list Practice as their own card.

What exists for "unrated" today: only OFFLINE = UNRATED (2026-09-28). A lobby is stamped `unrated: 'all-generated'` when
every opponent seat is generated (`lobbyIsUnrated`, runLobby.ts); it moves no rank, and telemetry carries the flag. There is
no opt-in unrated queue yet, so the Unranked tab cannot start one; that is the next PR.
