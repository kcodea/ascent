# Every release brings the launcher's two pictures (2026-12-09)

Owner: "i need an image for the new update for the cosmetics section of the launcher, as well as for the patch notes
section of the launcher. whenever we ship ascent, this shoudl be baked in going forward. if none are provided, you
should make the judgement calls, and generate them yourself."
Rule: R-LAUNCHER-11 (`packages/rules/src/registry/approved/foundation.ts`). Branch `feat/launcher-update-art`.

## What was there

The launcher's Latest column has a wide Patch notes tile and a small Cosmetics tile (`apps/desktop/launcher/render.js`).
The game filled both from its patch notes (`launcherNews.ts`): the newest gameplay note with the art of its hero, card
or rune, and the newest cosmetics note with a pack wrapper. Two things followed:

- A 600x900 pack wrapper in a 163x90 tile is a strip from the middle of the wrapper.
- A `Systems` note is not on the launcher unless it says so. The update after v0.2.30 is the thin minion ring frames,
  the shop landing dust and the Refresh cooldown, all `Systems`, so its launcher would have said "Rossler starts with 22
  Armor" under a picture of Rossler: the previous update's news.

## What changed

- `npm run launcher:art` (`scripts/launcher-art.mjs`) draws the two pictures from `scripts/launcher-art.json` and writes
  them to `apps/web/public/launcher/<label>-patch-notes.webp` and `<label>-cosmetics.webp`, at three times the tile
  size (1014x426 and 489x270). It composes the game's own art in headless Chrome. Three layouts: `image` (a picture an
  owner handed over, cropped to the tile), `panels` (art side by side on a slant, optional pack wrappers on top) and
  `minions` (minions in their real ring frames from `apps/web/public/frames/minion`).
- The spec also names the patch note each tile reads from. The script writes both into the generated
  `packages/ui/src/launcherArt.ts`; `pickLauncherNews` shows a release picture in place of the note's art and reads from
  the named note in place of the newest one, so the picture and the line under it are about the same thing.
- The pictures carry their label in the file name. The app serves files outside `assets/` with a long cache life, and a
  game pack can replace them without a new exe, so a fixed name could show the old picture.
- `npm run ship` refuses a commit where `launcherArt.ts` is the same as in the previous release
  (`launcherArtProblem`). `--keep-launcher-art` ships with the old pictures on purpose. A first release and a diff git
  cannot read never block.
- CLAUDE.md, "Releasing: Ship Ascent", now tells the shipping session to make the pictures first, and to make the calls
  itself when no image was handed over.

## The first set

- Patch notes: a silverback, a gilded dragon and a pit lord in the new rings, reading from
  `2026-12-09-thin-minion-frames`.
- Cosmetics: stained glass, 8 Bit and crayon hero skins, reading from `2026-12-07-style-pack-hero-skins`. The update has
  no new cosmetics, so the tile keeps the newest cosmetics note and gets a picture that shows what it says.

## Limits

- "Generate" means compose from art the game already has. Nothing here paints a new illustration.
- The ship check proves the pictures were made again. It cannot tell whether they are good or on topic.
- The launcher itself was not opened to look at the tiles: the pictures were checked as files, at the tile's shape.
