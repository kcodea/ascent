# The Holiday Pack is marked New

Mike, the morning after the Holiday Pack went live: "its not in the game". It was: the live window offered it, v0.2.39 has the
art, all sixty-three items were in the catalog. It was off screen. The Themed Packs shelf is a ring that shows five of its
fifteen packs and opens on the middle one, so a pack added at the end starts as far out of sight as possible.

- **The fix is a badge the client already had.** `startIndex` opens a shelf on its first 'new' offer and the placard draws a New
  ribbon, but no server offer had ever carried it. `NEW_STYLE_PACK_IDS` (packs.ts) and its SQL twin `c_new_styles` set it.
- **A deal drops the badge**, or Daily Featured would open on a Holiday deal instead of its middle.
- **For the next style pack:** swap its id into both lists, or it will hide the same way.

**To go live:** run `2027-01-12-holiday-pack-new.sql` in Supabase. No function deploy, no release. It shows from the next shop
refresh, because a window's offers are saved when it is first read.
