/**
 * ONE PATCH NOTE PER FILE (2026-12-05). The shape of a file in `./patch-notes/` and its helper. Kept apart from
 * `patchNotes.ts` so a note file never pulls the 12,000-line archive into its own module graph.
 */
import type { PatchChange } from './patchNotes';

/** What a note is about, for the desktop launcher's picture: a hero, a card (minion or spell) or a rune, by its id. */
export interface PatchNoteAbout {
  type: 'hero' | 'card' | 'rune';
  id: string;
}

/**
 * How the desktop launcher's "Latest" tiles treat a note (launcherNews.ts). Never shown in the Patch Notes screen.
 *  - `kind`: 'gameplay' notes feed the top tile, 'cosmetics' notes the bottom-left tile, 'none' is never on the
 *    launcher. Left out, a `Balance` note is gameplay and a `Systems` note is none.
 *  - `about`: the hero, card or rune the note is about; the tile shows its art.
 *  - `picture`: a path inside the game's shipped files (e.g. `packs/chibi-pack.webp`), used when there is no `about`
 *    or its art is missing.
 */
export interface PatchNoteLauncher {
  kind?: 'gameplay' | 'cosmetics' | 'none';
  about?: PatchNoteAbout;
  picture?: string;
}

export interface PatchNoteFile extends PatchChange {
  /** The ship date, YYYY-MM-DD: the date block this change shows under. */
  date: string;
  launcher?: PatchNoteLauncher;
}

/** Identity, typed: `export default patchNote({ date, category, text, details })`. */
export function patchNote(n: PatchNoteFile): PatchNoteFile {
  return n;
}
