# A minion that buffs its allies and itself plays one effect

After Sailsey, Michael: "Yes to removing self buff from others like salesy". The stock self-buff rings now stand down when the
minion plays its tribe effect for an ally in the same action (Shop), beat (End of Turn) or moment (fight). The three checks are in
`packages/ui/src/tribeBuff/tribeGift.ts`; the Sailsey-only list is gone. Rule R-FX-SALE-GIVER-01, widened.

Kept: the rings on a minion with no ally to give to, a card's own self-buff effect (Embermouth), and Kobolds and Celestials, because
their ribbon shows nothing on the giver.

Dragons (Uncoil) and Undead (Soul Dive) also draw nothing on the giver, so with the rings gone only its number moved. Such a giver now
lands its own look on itself (`TribeArt.land`, asked for by `lightGiver` and `tribeHoldOwn` in `tribeFx.ts`), and its number waits for it.
This was picked as the default while Michael was away; it is his to change after trying it.
