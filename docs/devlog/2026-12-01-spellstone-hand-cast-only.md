# 2026-12-01 — Spellstone counts only hand-cast Rubies

**Player report:** with Spellstone and an Earthbreaker, Blazer "applies for every unit", Mountainbond "applies once",
Assembler "doesn't proc it at all".

**What was happening (reproduced on `main`, 4-minion board):**

| Ruby source | Phase | Shop-spell casts counted |
|---|---|---|
| Ruby from hand | Shop | 1 per resolved cast |
| Blazer Rally | Combat | 1 per minion hit (a Gilded Blazer's 8 Rubies still counted 4) |
| Mountainbond payout | Shop | 0 |
| Assembler | End of Turn | 0 |

The count was wired in two places only: the reducer's hand-Ruby branch (`countRubyAsShopSpell`) and the combat Ruby
primitive (`playRubyOn` in `factories.ts`, which called `ctx.castSpell` for a Spellstone holder). No Shop-side
card-cast path counted. Mountainbond's "once" was most likely the Ruby itself landing on the Dragons.

**Owner ruling (R-SPELLSTONE-01):** "but it says 'you cast' blazer is not the player, none are" and then "make it
hand-cast only, blazer stops counting". So the fix removes the combat count instead of adding a Shop one. This
reverses the 2026-07-31 ask that made combat Rubies count.

**Change:**

- `playRubyOn` no longer fires `castSpell` or the Wizened Gems tick for a Spellstone holder. The `spellstoneFor` and
  `onSpellstoneRuby` context hooks are gone. Petah's combat count drops its "minus one under the Spellstone" correction.
- The rune's text is now "Rubies you cast from hand count as Shop spells. Your Rubies gain your Shop spell bonuses."
  The bonuses half got its own sentence because it covers every Ruby, not only hand-cast ones.
- `QuestCombatMods.runeSpellstone` stays: old snapshots recompute their Ruby strength from it (R-SNAPSHOT-RUBY-01).

**What stops working, on purpose:** Attacking Gems or Blazer with Spellstone feeding Enchantment, Earthbreaker,
Groveweaver and Wizened Gems mid-fight. Spellstone's Shop-spell half is Shop-only in practice now.

**Not changed:** "you cast" keeps its any-caster meaning on Goldilox (R-SHOPSPELL-01) and Rosey. A hand-cast Ruby that
repeats still counts once per resolved cast.

**Verified:** `packages/sim/src/spellstoneCardCastRubies.test.ts` (new; 4 combat cases failed before the fix), plus the
rewritten cases in `combatImprove.test.ts`, `wizenedRunes1123.test.ts` and `runeReworks0923A.test.ts`.
