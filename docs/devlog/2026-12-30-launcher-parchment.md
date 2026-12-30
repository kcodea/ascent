# The major update page: hero balance, the latest changes, and a link in the launcher

Kevin, 2026-12-30: add the hero updates and the recent changes to the Shards & Stories page, and link it from the launcher as "a parchment with a
sword stabbed into" it.

- **The page** no longer says "Coming soon": the heroes went out with v0.2.46. New sections: Hero balance (eight heroes from
  `2026-12-30-hero-balance.json`, plus the seven Ancient changes typed as `pairs`, checked against `ancients.ts`) and the tribe flags.
  `changes` can now draw heroes (Armor, hero power).
- **The launcher** (R-LAUNCHER-12): `launcher/majorUpdate.cjs` holds the name and address. The page only sends a click, so it cannot choose what opens.
- **For the next major update:** change `majorUpdate.cjs` and `launcher/art/major-update.webp`. That picture is the torn outline of the Outskirts parchment
  (`locations/outskirts/sheet-dragon.webp`) filled with paper, with the update's heroes on it. `major-sword.webp` is Thane's greatsword, turned point down.
- Launcher files are part of the installed app, so the parchment reaches players with the next ship, not with the website.
