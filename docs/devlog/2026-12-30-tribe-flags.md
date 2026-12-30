# 2026-12-30: Tribe flags in the top right corner

Kevin asked for "little tribe flags in the top right corner that show the tribes that are in the game", picked the party banner out of
five concepts, and asked for them smaller, with only the tribe's name on hover and a click that opens the Compendium on that tribe.

- `TribeFlags.tsx` / `tribeFlags.css`, mounted in `Recruit.tsx` beside the lobby rail. Order follows the location's parchments, so it
  matches the Compendium's tabs. The click is the same `openBookTribe` the hero select parchments use.
- Art: `apps/web/public/tribe-flags/<tribe>.webp`, one flat picture per tribe for all nine tribes. Each is the party banner's gold trim
  (`partyHome/ornaments/player-flag-trim.webp`) over cloth in a deeper version of the tribe's color, with the gold icon from
  `public/menu/tribe-<tribe>.webp`. Baked once, so the game composes nothing at run time. Only transforms move.
- In combat the opponent's hero stands in that corner, so the flags leave on `.app.staged` with the rail.
- Left out of the Tutorial and the phone layout (a build choice, noted on R-TRIBE-FLAGS-01).
