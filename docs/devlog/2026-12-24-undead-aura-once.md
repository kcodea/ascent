# The Undead Aura counts once on a triple, and shows in BUFFS (2026-12-24)

Player report, then the owner and Mike: a 2 Attack minion under a +10 Aura triples into 4 + 10.

- The Aura has two stores: a fold over the card (`undeadAttackBonus`: Lantern of Souls, the runes) and a part written into each
  copy (`undeadBuyAtk`: Forsaken Mage, Deathswarmer, Gulaag). A triple summed the written part from all three copies (34, not 14).
  `goldenStatsFromCopies` now lifts it off each copy and adds it back once.
- A Gilded token summoned in the SHOP doubled everything it had landed with, auras included. It now adds the printed base once
  more, as combat does. This also reaches Gilded Manasaber cubs and the like.
- BUFFS: one "Undead Aura" row (`UNDEAD_AURA_ROW`) replaces the per-source names, "Undead Bond" and the Undead share of "Tribe
  Bond". `withAuraRow` works the written part out from the stats, because a copy made after a rise carries no row of its own.
- Gilded Keeper Rodrick summons one Gilded Spear Warden (Season 1 fork only).
- Not changed: Beast, Imp and Attachment Auras still add up per copy on a triple. Owner: "They're all a bit unique so no keep as is".
