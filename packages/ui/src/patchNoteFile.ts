/**
 * ONE PATCH NOTE PER FILE (2026-12-05). The shape of a file in `./patch-notes/` and its helper. Kept apart from
 * `patchNotes.ts` so a note file never pulls the 12,000-line archive into its own module graph.
 */
import type { PatchChange } from './patchNotes';

export interface PatchNoteFile extends PatchChange {
  /** The ship date, YYYY-MM-DD: the date block this change shows under. */
  date: string;
}

/** Identity, typed: `export default patchNote({ date, category, text, details })`. */
export function patchNote(n: PatchNoteFile): PatchNoteFile {
  return n;
}
