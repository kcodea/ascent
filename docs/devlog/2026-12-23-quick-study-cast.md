# Quick Study: Pass It On

The owner picked the violet "Pass It On" for Quick Study, and approved its Rally and End of Turn versions. Rule: `R-FX-QUICK-STUDY-01`.

- **It is an opening for Edge Fire, not a second effect.** `playSpellEdge` takes `study`. The card's picture (`studyCast/studyDraw.ts`) is
  drawn on Edge Fire's own surface, on its clock, so it costs no extra draw call. Violet is a second colour set in `SPELL_FIRE`.
  In the Shop and at End of Turn Edge Fire's own comets are left out and the card's fire arrives when they would have, 85 ms later.
- **Knowing it was Quick Study.** A spell power gain names no spell. `studySource.ts` reads the records beside it: the dropped card's uid or
  `castFx` in the Shop, the next log line in a fight. At End of Turn the gain belongs to the spell's own beat, which has no body, so the
  caster is remembered from the `spellResolved` just before it. Without that the card burned over the Shop row.
- **The card is real.** `StudyCardStock` keeps one drawn and unseen, and a cast copies it. It is a separate file from `studyCard.ts` because
  it imports `Recruit`, and Edge Fire must not.
- Voxus has its own Rally moment that holds the gain back; the burning card is that moment here, so it starts at once.

No live card casts it at End of Turn today. That path was filmed by pointing Soul Defiler at Quick Study in the test page only.
Sound: the owner picked the "Magic" mix (`studyMix.ts`). It replaces the usual cast sound for this one spell, and only while the card is drawn.
