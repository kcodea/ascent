/**
 * Every note file in `./patch-notes/`, collected at build time. Kept apart from `patchNotes.ts` (the 12,000-line
 * archive) so the desktop launcher's news chunk never carries the archive.
 */
import type { PatchNoteFile } from './patchNoteFile';

/** (The options must be an inline literal: Vite reads the call statically.) */
export const PATCH_NOTE_MODULES = import.meta.glob<{ default: PatchNoteFile }>('./patch-notes/*.ts', { eager: true });

/** Every note file, in file name order (the order `mergePatchNotes` uses). */
export const PATCH_NOTE_FILES: PatchNoteFile[] = Object.entries(PATCH_NOTE_MODULES)
  .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  .map(([, mod]) => mod.default)
  .filter((f): f is PatchNoteFile => !!f && typeof f.date === 'string');
