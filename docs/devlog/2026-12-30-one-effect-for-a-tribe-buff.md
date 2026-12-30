# A minion that buffs its allies and itself plays one effect

After Sailsey, Michael: "Yes to removing self buff from others like salesy". The stock self-buff rings now stand down when the
minion plays its tribe effect for an ally in the same action (Shop), beat (End of Turn) or moment (fight). The three checks are in
`packages/ui/src/tribeBuff/tribeGift.ts`; the Sailsey-only list is gone. Rule R-FX-SALE-GIVER-01, widened.

Kept: the rings on a minion with no ally to give to, a card's own self-buff effect (Embermouth), and Kobolds and Celestials, because
their ribbon shows nothing on the giver.
