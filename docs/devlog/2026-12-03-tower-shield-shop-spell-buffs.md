# Tower Shield and Clue take Shop spell buffs (2026-12-03)

Owner bug: "looks like tower shields are not getting shop spell buffs". On 2026-12-02 the owner had ruled Tower Shield
stays a Shop spell ("keep it as a shop spell but give it the shop spell name and icon"), but only its label changed.

**Root cause.** Both card-minted hand spells (`SET3_HAND_SPELLS`: Tower Shield, Clue) still carried `gift: true`, the
2026-09-09 Gift design. That flag routed their cast down the reducer's Gift branch (`applyCastEffects` + `noteSpellCast`,
no `castSpell`, only `giftCastCount`'s Yazzus/Comet repeats), lifted Sugarnova's `nextSpellBonus` out of the cast, and made
`isShopPoolSpell` refuse them (so Goldilox, Cinderchef, Rubywire, Wizened Gems and the Runic Hoard never heard them).
Tower Shield's `spellBuffTarget` also had `flat: true` (no spell power), and `clueBuffTarget` never read spell power.

**Fix.** A data flag, `CardDef.mintedShopSpell`, replaces `gift`/`giftMulticast`/`flat` on both. The cards stay out of
every set manifest (never sold or Discovered), and `isShopPoolSpell` accepts the flag without pool membership. Everything
else is the ordinary Shop-spell path: spell power, Sugarnova (read and spent), every multiplier (`spellCasts`), copy
memory, Lorekeeping, "spell cast on this" reactors. Clue folds spell power into its grant, not its +1/+1 improve, and its
live text prints the folded number. `clueBuffTarget` joined `isStatSpellFactory`.

Consequences to know: Steward / Recaller / Recurrence can now copy them (Shop spells are copy food), and Kindness x Bonds'
Gift-adjacent cast no longer applies to them (they are not Gifts). Rule: R-HANDSPELL-SHOPBUFF-01.
