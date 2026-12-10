# 2026-12-09: the hero power tip in two sections (R-TEXT-POWER-TIP-SECTIONS-01)

**Ask** (Kevin): the power tip with an Ancient picked was one paragraph mixing the power's rule, the Ancient's rule and
several live numbers in brackets, with the footer repeating some of them. Three concepts were mocked; the owner picked
"2 sections", then approved ten real pairings in that layout.

**Design.** Head: power name + kind. Body: the power's own rule. Then the Ancient's section in its colour: name, limit
("Twice per combat"), what it adds. Footer: live readouts only; no footer when nothing is live.

**How (no content rewrite).** Every pairing already has ONE combined text (`powerText`). `ancientPowerParts`
(sim/ancients.ts) cuts it:
- A text that opens with `{base}` ADDS an effect (226 of 270): power = the base text, Ancient = the rest.
- Otherwise it REWRITES the power (44): power = the combined text, Ancient = the pairing's `offerText`.
- Brackets that hold a template value are the live readouts. They are marked with private-use characters before the
  text goes through the same resolver chain as `ancientPowerText` (new optional `template` argument), then lifted out
  for the footer. A bracket that also states a rate ("+20/+20 for every Gilded minion this game: 3 so far") stays.
- A bare "0/400" is labelled with the nearest Pummel / Avenge before it. A standalone "Twice per combat." sentence
  becomes the limit.
So a new pairing splits itself, and the tip cannot print a different number than the combined text.

**Tests.** `ancientPowerParts.test.ts` walks all 270 pairings: both sections filled, no template or marker left, no
broken punctuation, and every number in the combined text still appears in the tip.

**Not done / judgement calls.**
- The foe's power tip and the match details seat show the static power only, as before.
- A rewritten power does not colour the changed words (the mockup did). It needs a per-pairing diff.
- The footer no longer uses the medallion's counter list for the Ancient; it uses the text's own readouts, so "4 more to
  go" replaces "Avenge 0/4" there. The medallion counters are untouched.
- Checked in the dev build on Darah with War. Other pairings are covered by the tests, not by eye.
