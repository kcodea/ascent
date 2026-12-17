# 2026-12-15: Time Capsule has to survive the combat

Owner report: "it needs to NOT die the combat before. it is currently just triggering next turn no matter what".

The `turns` Quest goal counted every Start of Turn on the board, and combat deaths do not remove a board card, so it could not
fail. The engine already drops a Quest body from `minionQuestLive` when it dies, so the carry-home entry now says `died`
(`playerMinionQuests[].died`), the settle stamps `minionQuestDied`, and the Start of Turn tick skips and clears it. A Rise or
Rebirth still counts as dying (builder reading). Rule R-MINIONQUEST-SURVIVE-01.

The old tests passed because of the bug: their 400-Health Sandbag gains Attack when hit and kills the Capsule in the end.
