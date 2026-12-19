# 2026-12-09: the first Shop spell after a Gift (R-RUNE-FIRST-SHOP-SPELL-01)

**Report** (Kevin): Recollection read "Now: nothing cast yet this turn" after casting. "i used a gift first and it broke
it? i think it should say first shop spell, and should always grant the first shop spell that you cast that turn even
if its the 3rd spell."

**Cause.** The cast pipeline wrote `firstSpellThisTurnId` only when `spellsThisTurn === 0` and the spell was not a
Gift. A Gift counts as a cast, so a Gift cast first bumped the tally without recording anything, and no later Shop spell
could ever be recorded that turn.

**Fix.** Record when the slot is still empty and the spell is not a Gift. Once set it holds until the wave reset, so an
End of Turn recast still cannot re-record. Every reader of the record gets the fix: Recollection, Runic Refrain,
Recurrence, Spellwheel Savant, Spellvault Drake, Comet Conductor, Rossler's Intelligent.

**Text.** Recollection: "get a copy of the first **Shop spell** you cast this turn." The shared reward phrases
(`copyFirstSpell`, `recastFirstSpell`) say "Shop spell" too, and the live line reads "Now: no Shop spell cast yet this
turn". Comet Conductor and Intelligent still print "first spell"; not reworded without the owner's say.
