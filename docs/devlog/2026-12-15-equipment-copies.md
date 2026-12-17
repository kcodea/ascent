# 2026-12-15: every copy of an Equip minion adds a charge

Owner rule (R-EQUIP-COPIES-01): playing an Equip minion whose Equipment is already held adds a charge. 2 Franks = 2 Bloodpot
charges, then a Gilded Frank = 3 Gilded charges. Start of Turn: 1 charge per copy on the board.

**How:** `GrantedEquipment.grants` counts in `grantEquipment`, the one write path for both the play and the Start-of-Turn rebuild,
so both halves of the rule come from one line. `equipmentCapacityOf(run, entry)` = the shared capacity + extra grants.

**The loop it opened:** self-aim (R-EQUIP-AIM-03, same day) let the Houndmaster Leash itself for 1 Gold, and replaying it would now
pay the charge back; with Grand Architect the Leash is free, so nothing but the clock would stop it. Owner pick: the Leash can't
pick its own minion. The flag (`neverItsGranter`) refuses every granting body, because two Houndmasters trading is the same loop.
