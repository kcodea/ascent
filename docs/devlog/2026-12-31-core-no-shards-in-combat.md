# No Shard sockets under the Core in combat

Owner: "the core in combat probably doesnt need to show its cores below it cause it looks kinda funky."

- `Unit` passes `inFight` to `Card`, which then leaves out `CoreShards`. Both sides, before and after the Awakening. The Shop row is unchanged.
- The foe-only offset for the row in styles.css had no reader left, so it is gone. Rule R-CORE-SHEET-01 amended.
