/**
 * The desktop launcher's news tiles, taken from the game's own patch notes (Boot sends them behind the launcher).
 * Notes marked `launcher` in their file come first (newest first); the rest of the tiles are the first note, in file
 * order, of each most recent date not already shown. A note file holds one note, so its `text` is the tile text.
 */
import type { LauncherNews } from './desktop';
import { PATCH_NOTE_FILES } from './patchNoteFiles';
import type { PatchNoteFile } from './patchNoteFile';

const SAFE_PICTURE = /^[A-Za-z0-9._/-]+$/;

// The app is the authority on which pictures it accepts; this only avoids sending an obviously unsafe path.
function picture(f: PatchNoteFile): string | null {
  const p = f.launcher?.picture;
  return p && SAFE_PICTURE.test(p) && !p.includes('..') && !p.startsWith('/') ? p : null;
}

function entry(f: PatchNoteFile): LauncherNews {
  return { date: f.date, tag: 'Patch notes', text: f.text, category: f.category, picture: picture(f) };
}

export function pickLauncherNews(files: PatchNoteFile[], max = 3): LauncherNews[] {
  const newestFirst = (a: PatchNoteFile, b: PatchNoteFile) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
  const marked = files.filter((f) => f.launcher).sort(newestFirst).slice(0, max); // stable: file order within a date
  const shown = new Set(marked.map((f) => f.date));
  const out = marked.map(entry);
  for (const f of [...files].sort(newestFirst)) {
    if (out.length >= max) break;
    if (f.launcher || shown.has(f.date)) continue;
    shown.add(f.date);
    out.push(entry(f));
  }
  return out;
}

export function launcherNews(): LauncherNews[] {
  return pickLauncherNews(PATCH_NOTE_FILES);
}
