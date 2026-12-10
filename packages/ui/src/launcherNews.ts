/**
 * The desktop launcher's two news tiles, taken from the game's own patch notes (Boot sends them behind the launcher;
 * owner 2026-12-08): the TOP tile is the latest GAMEPLAY note, pictured with the art of the hero, card or rune it is
 * about; the BOTTOM-LEFT tile is the latest COSMETICS note. Shop and interface notes are not on the launcher at all.
 * (The third tile, friends, is launcherFriends.ts.) A note file holds one note, so its `text` is the tile text.
 *
 * "Latest" = the newest date; within a date, the LAST file in file-name order that has a picture, else the last file.
 *
 * EVERY RELEASE BRINGS ITS OWN TWO PICTURES (owner 2026-12-09; R-LAUNCHER-11): `launcherArt.ts`, written by
 * `npm run launcher:art` before each Ship Ascent, names a picture for each tile and may name the note the tile reads
 * from. A release picture wins over a note's own art, and a named note wins over "latest" whatever its kind, so the
 * picture and the line under it are always about the same thing.
 */
import { artFor, heroArt, runeArt } from './art';
import type { LauncherNews, LauncherNoteDay } from './desktop';
import { LAUNCHER_ART } from './launcherArt';
import { PATCH_NOTE_FILES, PATCH_NOTE_MODULES } from './patchNoteFiles';
import type { PatchNoteAbout, PatchNoteFile } from './patchNoteFile';

export type LauncherKind = 'gameplay' | 'cosmetics';

/** One tile's release picture: a path inside the game's shipped files, and the note file (no extension) it reads from. */
export interface LauncherArtTile {
  picture: string;
  note?: string;
}
/** The release's pictures, by tile (launcherArt.ts). A tile left out keeps the art of its latest note. */
export type LauncherArt = Partial<Record<LauncherKind, LauncherArtTile>>;
/** A release picture with its note already looked up (undefined: no note named, or the named file is gone). */
export type ReleaseArt = Partial<Record<LauncherKind, { picture: string; note?: PatchNoteFile }>>;

const SAFE_PICTURE = /^[A-Za-z0-9._/-]+$/;
const MAX_DETAILS = 8;
const MAX_DAYS = 14;

/** Which tile a note feeds, or null (never on the launcher). */
export function launcherKindOf(f: PatchNoteFile): LauncherKind | null {
  const kind = f.launcher?.kind ?? (f.category === 'Balance' ? 'gameplay' : 'none');
  return kind === 'gameplay' || kind === 'cosmetics' ? kind : null;
}

/** The art url of what a note is about, as the game would draw it; undefined when there is none. */
export function aboutArt(about: PatchNoteAbout | undefined): string | undefined {
  if (!about) return undefined;
  if (about.type === 'hero') return heroArt(about.id);
  if (about.type === 'rune') return runeArt(about.id);
  return artFor(about.id);
}

/**
 * A bundled asset url (`./assets/x.webp`, `/assets/x.webp`, `app://ascent/assets/x.webp`) as a path inside the game's
 * shipped files, which is what the shell accepts. Null for anything else (another origin, a data: url).
 */
export function distPath(url: string | undefined, base = typeof location === 'undefined' ? 'app://ascent/index.html' : location.href): string | null {
  if (!url) return null;
  try {
    const at = new URL(url, base);
    const home = new URL(base);
    if (at.protocol !== home.protocol || at.host !== home.host || at.protocol === 'data:' || at.protocol === 'blob:') return null;
    const dir = home.pathname.slice(0, home.pathname.lastIndexOf('/') + 1);
    if (!at.pathname.startsWith(dir)) return null;
    return safePicture(decodeURIComponent(at.pathname.slice(dir.length)));
  } catch {
    return null;
  }
}

// The app is the authority on which pictures it accepts; this only avoids sending an obviously unsafe path.
function safePicture(p: string | undefined | null): string | null {
  return p && SAFE_PICTURE.test(p.replace(/_/g, '-')) && !p.includes('..') && !p.startsWith('/') ? p : null;
}

type ArtOf = (about: PatchNoteAbout | undefined) => string | undefined;

function pictureOf(f: PatchNoteFile, art: ArtOf, base?: string): string | null {
  return distPath(art(f.launcher?.about), base) ?? safePicture(f.launcher?.picture);
}

function entry(f: PatchNoteFile, kind: LauncherKind, picture: string | null): LauncherNews {
  return {
    kind, date: f.date, tag: kind === 'gameplay' ? 'Patch notes' : 'Cosmetics', text: f.text, category: f.category, picture,
  };
}

/**
 * The latest gameplay note, then the latest cosmetics note: at most one of each. A tile with a release picture shows
 * that picture, and reads from the note the release names when it names one.
 */
export function pickLauncherNews(files: PatchNoteFile[], art: ArtOf = aboutArt, base?: string, release: ReleaseArt = {}): LauncherNews[] {
  const out: LauncherNews[] = [];
  for (const kind of ['gameplay', 'cosmetics'] as const) {
    const mine = files.filter((f) => launcherKindOf(f) === kind);
    const made = release[kind];
    const madePicture = made ? safePicture(made.picture) : null;
    if (made?.note) {
      out.push(entry(made.note, kind, madePicture ?? pictureOf(made.note, art, base)));
      continue;
    }
    if (mine.length === 0) continue;
    const newest = mine.reduce((a, f) => (f.date > a ? f.date : a), '');
    const day = mine.filter((f) => f.date === newest).map((f) => ({ f, picture: pictureOf(f, art, base) }));
    const pick = [...day].reverse().find((x) => x.picture) ?? day[day.length - 1]!;
    out.push(entry(pick.f, kind, madePicture ?? pick.picture));
  }
  return out;
}

/**
 * The full patch notes a news tile opens: every note file, grouped by day, newest day first, a day's notes in file
 * order (the Patch Notes panel's order). Only the note FILES: the older archive stays in the game's own panel.
 */
export function pickLauncherNotes(files: PatchNoteFile[]): LauncherNoteDay[] {
  const days = new Map<string, LauncherNoteDay>();
  for (const f of files) {
    const day = days.get(f.date) ?? { date: f.date, changes: [] };
    day.changes.push({ category: f.category, text: f.text, details: (f.details ?? []).slice(0, MAX_DETAILS) });
    days.set(f.date, day);
  }
  return [...days.values()].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)).slice(0, MAX_DAYS);
}

export function launcherNotes(): LauncherNoteDay[] {
  return pickLauncherNotes(PATCH_NOTE_FILES);
}

/** The release's pictures with each named note looked up among the note files (by file name, no extension). */
export function releaseArt(art: LauncherArt, modules: Record<string, { default: PatchNoteFile }>): ReleaseArt {
  const out: ReleaseArt = {};
  for (const kind of ['gameplay', 'cosmetics'] as const) {
    const tile = art[kind];
    if (!tile) continue;
    const note = tile.note ? modules[`./patch-notes/${tile.note}.ts`]?.default : undefined;
    out[kind] = { picture: tile.picture, ...(note ? { note } : {}) };
  }
  return out;
}

export function launcherNews(): LauncherNews[] {
  return pickLauncherNews(PATCH_NOTE_FILES, aboutArt, undefined, releaseArt(LAUNCHER_ART, PATCH_NOTE_MODULES));
}
