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

`../patchNotes.ts` collects every file and merges it into its date's block. The rules for the text are in that file's
header: plain English, spoiler-light, no em dashes, never "Oath" or "climb". Build, test, docs and tooling work gets no
note.

Optional `launcher: { picture?: 'art/board/x.webp' }` marks a note for a desktop launcher news tile (the picture is a path
inside the game's shipped files); it never appears in the Patch Notes screen.
