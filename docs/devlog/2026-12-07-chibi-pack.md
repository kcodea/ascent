# The Chibi Pack and its forty skins

Mike asked to replicate the Watercolor Pack for a chibi style: 20 random playable heroes and 20 random Set 2 shop
minions, redrawn as chibi, plus a wrapper for a new Themed Pack. Skins batch 32 (R-PROG-SKINS-32) and the Chibi Pack
(R-PROG-PACK-40). The art kit (prompts, style sheet, source art) lives outside the repo on Mike's desktop.

- **The skins.** Twenty `hero_skin` and twenty `minion_skin` items, masters `Chibi <Name>.png` in the rarity folders
  under `Skins/Hero Skins/` and `Skins/Minion Skins/`, wired with `art:wire --only=skins --ids=...` (512px WebPs).
  Rarity is an owner-picked scaled spread across both halves (11 Common, 12 Rare, 12 Epic, 5 Legendary), the busiest
  paintings higher. Ids continue each target's numbering. Five names over 20 characters drop words: Chibi Risen, Chibi
  Big Billy, Chibi Tormentor, Chibi Salvatore, Chibi Steward.
- **The finish book is minion-only.** `finishes.json` gets the twenty minion skins at `classic-holo`; hero skins have
  no finish entry (`finishBook.test.ts` rejects any non-minion id).
- **The first style pack with hero skins.** Nothing in the roll needed changing: a style pack's own card 5 draws its
  whole member pool at the Standard odds and ignores the minion-skin cap, so hero and minion skins come out alike
  within a rarity (TS `packPool` filters by `packStyles` only; the SQL by `pack_styles` only). Only minion skins have a
  holographic version, so a duplicate Chibi hero skin always refunds Aether. `packStyleMembers.test.ts` pins that the
  fifth card yields both categories.
- **The pack.** `themed-chibi` joins `STYLE_PACK_IDS` / `STYLE_PACK_NAMES` (last) and the UI's `STYLE_PACKS`. The
  wrapper is the owner's PNG resized onto the 600x900 template, with the owner's own shine mask (resized to 300x450)
  and a generated relief map at a glossy print finish like Emote (`chibi` in `pack-relief-maps.cjs`). The shine mask is
  hand-made, so `pack-shine-masks.cjs` does not list `chibi` and never overwrites it.
- **The server.** `2026-12-28-chibi-pack.sql` re-creates the three functions holding `c_styles` from the Watercolor
  file's bodies with `'themed-chibi'` appended (and `'Chibi Pack'` in the look's names). The db tests run it after the
  Watercolor file everywhere that file runs.

**To go live:** run `2026-12-28-chibi-pack.sql` in Supabase and deploy `progression-inventory` (the catalog sync
writes the forty items and their `pack_styles`). Until both, the shop neither names nor rolls the style.
