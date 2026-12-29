# Patch Notes show the old and new card

Kevin, Mike and Suulomade, 2026-12-29. Under each Balance note the changed cards are rows, and a hover (tap on a phone) shows
the old card beside the new one. Rule: R-PATCHNOTES-CARDS-01.

- **The values are generated.** `npm run patch:cards` unpacks `packages/{core,content,sim}` at two commits, dumps every card,
  rune, Equipment and hero power, and writes what differs for the cards the note names to
  `packages/ui/src/patch-notes/cards/<note>.json`. Filled in for the Balance notes from 2026-12-23 on. The 2026-12-22 season
  notes are left out: that change forked cards under new ids, so there is no old card to compare with.
- **A snapshot, not a lookup.** Each file holds the card as it was that day, so later balance changes never rewrite an old note.
- **`Card` and `RuneCard` take `textBefore`**, which bolds the words that differ. It uses `patchTextDiff.ts` alone, so the notes'
  data stays in the Patch Notes chunk.
- The page players see is `PhPatchNotes`; the old `PatchNotesBody` has the same rows.
- Equipment and hero powers have a row and no card on hover.
