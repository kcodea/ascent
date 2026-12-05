# Holographic minion skins: the Finish Studio, the 1% pack drop, the Collection switch

Owner asks, 2026-12-04: "build the finish studio"; "a new 1% chance upon drawing a duplicate card to get its holographic
version instead. once its found once, it cannot be found again. then it unlocks as a toggle in the collection"; and, on the
three open choices, "packs only, it replaces it, server rolls and records". Rule: R-PROG-PACK-35.

## What shipped

**Finishes** (`packages/ui/src/skinFinish/`). A finish is a named look: rainbow foil, glitter, glare, gloss, edge catch,
emboss, sparkles, a soft foil wash, and where the foil shows (everything, bright paint, subject, background). The layers
are CSS only, direct paint children of the card's `.art` (inside one `display: contents` element), moving only
`transform` and `opacity`. The art maps a look needs (emboss, edges, shine, subject, background) are made at runtime from
the art on a 256 px canvas, so a new skin needs no baked file. `maps/<art key>-subject.webp` overrides the automatic
subject cut.

**The Finish Studio** (dev menu, Finish Studio). Three columns: every minion skin, the picked skin on the real card,
and the finishes with their sliders. It can put a finish on every listed skin at once. Save posts to the dev server
(`apps/web/finishStudioPlugin.ts`) which writes `skinFinish/finishes.json`; it ships when that file is committed.
`finishBook.test.ts` fails if a pack minion skin has no finish.

**The drop** (`packages/progression/src/packRoll.ts`, `supabase/migrations/2026-12-23-holo-skins.sql`). Roll version 6:
one extra draw per card. A card that is a duplicate minion skin, whose holographic version the account has not found,
comes as that version when its draw is under `holoPermille` (10 = 1%, in `pack_config`), and pays no duplicate Aether.
`progression_pack_roll_holo` is the SQL twin (parity in `packRoll.db.test.ts`); `progression_pack_roll` now calls it
with no holographic draws, so the fifteen-draw roll is unchanged. `open_pack` records a found version in
`player_cosmetic_holos`.

**The switch.** The profile carries `holos` and `holosOn`. The Collection's skin detail shows a Holographic row under
How to get: a switch once found, a one-line hint before. `set_holo` (inventory function) calls `set_cosmetic_holo`,
which refuses a version the account has not found.

**Where the finish shows** (`skinFinish/holoScope.ts`). A finish paints only inside a scope that says this skin's
version is on. `OwnSkins` and `RunSkins` provide the live account's switched-on versions; nothing else does.

**Added the same day (owner 2026-12-05).** A Collection tile wears a mark once its holographic version is found (on or
off): the owner's painted medallion (`public/medallions/holographic.webp`) over a static white, pink and blue glow. The
Holographic row is the kit's sliding switch (`PhSwitch`), and the big preview paints the finish while it is on. A
dragged card takes no pointer, so its foil's glare, gloss and colour shift never ran: the drag's own tilt now stands in
for the pointer (the drag rAF in `Recruit.tsx` writes `--hx` / `--hy` on the finish's host, only when the tilt changed
and only for a card that has a finish).

**Aurora, and more glitter (owner 2026-12-05).** A fifth wash foil, `aurora`: the sheet is seen only through a tileable
map of soft cloud wisps (`maps/aurora.webp`, made by `scripts/make-aurora-map.mjs`, deterministic), and a wide pastel
colour field behind the wisps slides the other way as the card tilts, so each wisp changes colour. Knobs: wisp size
(the band knob), colour direction (the angle knob) and `holoShift`. Glitter now runs 0..3 (past 1 the flecks are also
brightened) and has a colour (`glitterColor`: rainbow, white, gold, pink, ice, aurora). A starter `aurora` finish is in
the book. Owner rule: a new style always lands with its Studio controls.

## Decisions worth knowing

- **A separate SQL function, not a default argument.** Adding a sixth argument with a default to
  `progression_pack_roll` would have left two overloads the moment an older migration is re-run, and every pack open
  would fail as ambiguous. The new name cannot clash.
- **`variant` is in the table's key** ('holo' on every row). Mike wants several holographic versions per skin later
  ("add multiple holo drops, so the player can equip whichever version they want"); the key will not need to change.
- **The card key `holo` is present only when true.** Every existing card object and test stays byte-identical.
- **The packs database tests run with the chance at 0.** They open packs with random draws and count duplicates; at 1%
  they would fail about one run in fifty.

## Not done

- Other players do not see your holographic skins (an opponent's board, a replay, a spectator): a run's recorded
  cosmetics do not carry the switch.
- No performance measurement of a board full of finished cards.
- The automatic subject cut is rough; only 8 Bit Sylus has a hand-made one.
- The older Collection detail panel (party home off, development only) has no switch.
- The pack reveal labels a holographic card but does not paint its finish on the reveal face.

## To go live

1. Run `supabase/migrations/2026-12-23-holo-skins.sql` in Supabase (after `2026-12-22-pack-shop-3h.sql`).
2. Redeploy the `progression-inventory` Edge Function (it carries the `set_holo` action).
