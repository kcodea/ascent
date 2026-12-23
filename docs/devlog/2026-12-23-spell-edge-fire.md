# Edge Fire: one effect for every spell buff

The owner picked Edge Fire from round 3 of the Spell Power concepts: "Edge fire is great. This should be our generic
spell buff for any spell buff minions and runes as well." Rule: `R-SPELL-EDGE-FIRE-01`.

- **One entry.** `packages/ui/src/spellEdge/spellBuffFx.ts` (`fireSpellBuff`) is the only thing a screen calls. The Shop
  watcher, the End of Turn beats and the combat narration all go through it. With reduced motion or no canvas it falls back
  to the floating number and the hand pop.
- **Who raised it.** The sim's before/after stamp only knew the card the player acted on. `spellPowerBy(state, by)` lets a
  watching minion, a rune or an Ancient name itself. It is scratch: the reducer reads and deletes it in the same action,
  and only in the Shop. The End of Turn commit stays unnamed on purpose, because its beats have already played the effect.
- **Runes in combat.** `grantSpellPower` takes a rune id, so Spell Tempering and Appraisal narrate under the rune
  (`sc.rune`, blank `source`). They showed nothing before.
- **End of Turn numbers.** The held spells print the gain on its own beat (`eotSpells` in `Recruit.tsx`) instead of at the
  commit, so the number that stands on the card matches its text.
- **In a fight** it fires at the top of the wind-up and is off the minion before the swing (about 400 ms later).

No sound is wired: the owner has not picked one.
