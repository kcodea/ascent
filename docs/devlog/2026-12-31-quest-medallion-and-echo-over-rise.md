# Quest medallion, and Echo over Rise (2026-12-31)

Owner: "harry should have the echo medallion over rise", then "do we have a quest medallion?" and the pick "A", the
scroll and quill, from four finished gold icons.

- `MEDALLION_OUTRANKS` (mechIcon.ts) gained `echo` over `rise`, listed before `watcher` over `echo` so Rise's place
  passes on to the eye. Harry was the ask; Noggin and Keeper Rodrick have the same text shape and moved with it.
  R-MEDAL-ECHO-RISE-01.
- `quest` is a mechanic in `mechanics.ts`, detected with core's `isQuestMinion`, so Evolve minions stay out.
  R-MEDAL-QUEST-01. Its art is `menu/patchnotes.webp` enlarged to the medallions' 256 px canvas (the menu file is 128 px and
  no larger original is in the repo).
- The registry needs a glossary entry, so the Compendium has a Quest row. It raises no hover pill and leaves the word's
  colour on cards alone (`coloured: false`).
