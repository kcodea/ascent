# Patch notes, one file each

Every player-facing gameplay change ships with one file here, in the same PR. Name it `YYYY-MM-DD-short-slug.ts`
(the ship date, then a few words), so two PRs never touch the same file:

```ts
import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-06',
  category: 'Balance', // or 'Systems'; see PatchCategory in ../patchNotes.ts
  text: 'One plain sentence the player reads.',
  details: ['Optional specifics for the Detailed toggle.'],
});
```

A **Balance** note that changes a card, rune, Equipment or hero power also needs its old and new values. Commit your change,
then run `npm run patch:cards` and commit the file it writes in `cards/`. The screen then shows each card's row and the old
and new card on hover. The script finds a card by its name, so name every changed card in the note (`text` or `details`); it
lists any it could not place. Start a `details` line with the card's name when the row already says all of it: that line is
left out. Never edit a `cards/` file by hand.

`../patchNotes.ts` collects every file and merges it into its date's block. The rules for the text are in that file's
header: plain English, spoiler-light, no em dashes, never "Oath" or "climb". Build, test, docs and tooling work gets no
note.

The desktop launcher's "Latest" tiles read these files too (`../launcherNews.ts`). Its top tile is the latest gameplay
note and its bottom-left tile the latest cosmetics note; nothing else is shown there. An optional `launcher` field says
how, and never appears in the Patch Notes screen:

```ts
launcher: { about: { type: 'hero', id: 'rossler' } },                 // a Balance note is gameplay already: add what it is about
launcher: { kind: 'cosmetics', picture: 'packs/chibi-pack.webp' },   // new skins, emotes, packs
launcher: { kind: 'gameplay' },                                       // a Systems note that changes how the game plays
```

Each release also brings its own picture for both tiles, and names the note each tile reads from: `../launcherArt.ts`,
written by `npm run launcher:art` before every Ship Ascent (CLAUDE.md, "Releasing: Ship Ascent"; R-LAUNCHER-11). A
release picture wins over a note's own art, and the named note wins over "latest", so a note's `launcher` field is what
the tiles fall back to.

`about` is a hero, card or rune id (`type: 'hero' | 'card' | 'rune'`); the tile shows its art. `picture` is a path
inside the game's shipped files, for a note with no single subject. A Systems note with no `launcher` field is not on
the launcher.
