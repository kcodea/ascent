# The Holiday Pack: sixty skins, two card plates and a portrait frame

Mike asked for a Christmas themed cosmetic pack: 20 random heroes, 40 random Cascades minions, 2 card plates and 1 portrait
frame. An art kit (prompts, source art, style sheets) was made outside the repo, and the finished art came back the same day.
Skins batch 36 (R-PROG-SKINS-36), card plates batch 10 (R-PROG-PLATE-09), frames batch 11 (R-PROG-FRAME-06) and the Holiday
Pack (R-PROG-PACK-45), following the 32 Bit Pack recipe (`2026-12-12-32-bit-pack.md`).

- **The skins.** The game's own painted look with a new outfit and scene, not a new medium. Minion rarity follows the tavern
  tier; heroes are 3 Common, 6 Rare, 8 Epic, 3 Legendary. New Year Inu uses the corrected painting Mike sent afterwards.
- **A style pack made with a plate and frame in the set.** The roll needed no change: card 5 draws from the pack's whole member
  pool. `packStyleMembers.test.ts` pins that all four kinds come out.
- **The wrapper.** The owner's art has its tear line higher than the template's row 100. Stretching the whole strip would have
  squashed the snowflakes, so only the plain red band between the crimp and the dashes takes the slack. The shine mask is the
  owner's, cut the same way, so `pack-shine-masks.cjs` does not list `holiday`.
- **The wreath's opening is seated by hand.** The bow reaches into the ring, so `art:frames` measured it small and high (0.7273)
  and left gaps beside the portrait. `frameSkins.data.json` holds 0.772 at 0.4935, 0.4895. Running `art:frames --apply` with
  that master present overwrites it; `portraitFrames.test.ts` fails if so.

**To go live:** run `2027-01-10-holiday-pack.sql` in Supabase and deploy `progression-inventory` (the catalog sync writes the
sixty-three items and their `pack_styles`). Until both, the shop neither names nor rolls the style. The pack has no end date.
