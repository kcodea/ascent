# Orchestral row in the Buffs panel

Owner, 2026-12-30: "orchestral buff counts should show here as well, as orchestral xY". Rule R-ORCHESTRAL-BUFFS-01.

- The number is `orchestralImproves`: each minion improves by its own amount (owner, same day), so a count is the one number true for all.
- In combat it ticks from the `improve` events through `combatBuffDelta`, not the replay's preview fields, so the portrait's buff flash
  (Shop only) stays quiet mid-fight.
