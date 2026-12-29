# Tobin Tallow and Pip: a hero whose minion rolls Quests

Owner design 2026-12-25: "He will start the game with a 1/1 neutral minion that randomly rolls quests and rewards. Every
time the quest resets it's a new one out of a smallish pool of quests."

- **The rolled Quest lives on the copy** (`minionQuestRolled`, the whole goal + reward), not on the card. Every reader goes
  through `minionQuestDefOf(def, copy)`. It travels to combat, snapshots and the UI beside `minionQuestTribe`. A card opts
  in with `questPool`; Pip (`cards/heroMinions.ts`) is a token in no set.
- **Rolls** use the run cursor (`rollMinionQuest`): at run start, at each reset, and on Tagalong. Neither the last goal nor
  the last reward can come up again straight away.
- **Tagalong**: 1 Gold, once per turn. Refused with no Pip or once its Quest is complete. A reroll starts from 0.
- **Out of Mimic, Void and Power Shifter** (owner).
- **Ancients**: one primitive, `heroQuest` (`ancients.ts`), one counter counted from the pick. Five are the owner's words;
  Genesis is a placeholder. Fortune also counts Shop spells cast in combat (R-PHASE-01).

Open with the owner: all three names, the power art (hero = the Portal Knight and Pip = the treasure sack, both owner picks; the round door is assumed), whether a reroll should lose progress,
Genesis, and whether War repeats like Time does.
