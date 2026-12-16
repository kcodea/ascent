# 2026-12-16: a Funeral on Loan minion counts as played

Player report, forwarded by the owner: a borrowed minion did not advance "play X minions" Quests.

`landBorrowed` has its own landing route (it must hold a slot, then die) and never reached `playCard`, where those counts live.
The counting half of `playCard` is now two shared functions, `countMinionPlay` and `fireMinionPlayWatchers`, called by both
routes. The borrowed play is counted when it lands, before its death. Orbit and `onSummon` are unchanged. Rule R-LOAN-PLAY-01.
