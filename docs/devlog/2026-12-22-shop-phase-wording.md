# 2026-12-22: "Shop phase" on main (R-TEXT-RECRUIT-PHASE-01)

Owner, 2026-12-21: "reword "recruit phase" to "shop phase" in our minions/runes/etc". Owner, 2026-12-22: "make sure shop phase is the
standard". The change was made on `feat/season-1` first; this brings the wording alone to the live game.

- Cards, runes, hero powers, quest text, the glossary, the help pages and the tutorial say "Shop phase". "The Shop" on its own still
  means only the row of offers.
- Code names (`recruit.ts`, `phase === 'recruit'`) are unchanged: saves and replays read them.
- `recruitPhaseWording.test.ts` fails if a card, rune or Ancient pairing says "Recruit phase" again.
