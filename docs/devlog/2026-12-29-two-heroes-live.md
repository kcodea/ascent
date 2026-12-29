# The Storyteller and The Shard Weaver go live

Owner, 2026-12-29: "yes live", to the question of whether the two heroes ship visible to players.

- Both are in the ordinary roster: no switch, no dev flag. They stay out of Mimic, Void and Power Shifter.
- Each has the five hero achievements, the Devoted tier and a title pair. The titles are placeholders: "Tall Tales" and "Piece by Piece".
  The live catalog gets them from the code's own sync at the release; `schema.sql` and the hero titles migration only carry the same rows.
- The seeded Versus deals moved, as they do for every new hero. Rooms store their deal, so running matches are unaffected.
- The first drafts of Fable's animations (`fableTurn/`) are gone. The approved ones for his legends come in their own change.
- Replaces PR 3362, the version of 2026-12-25 (Tobin Tallow and Pip).
- The phone sound budget test now prices one location at a time and two heroes, as a real game does, and five shared clips lost only the silence at their ends.

An End of Turn fired again in a fight (Dawnclaw into Roomworks) now works for both hero minions: Fable gains +1/+1 and the Core
gives its stats to each side, for that fight. The content walk in `combatEndOfTurn.test.ts` caught that they had no fight body.
