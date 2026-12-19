/**
 * SKIN FINISH: which finishes exist and which skin wears which. The committed truth is `finishes.json` (the Finish
 * Studio's Save writes it through the dev server's /__finishes/save; it ships once committed). On top of it sits the
 * Studio's unsaved working copy, so a card on screen shows an edit the moment a slider moves.
 *
 * `Card` asks one question, by the art url it already holds: `finishForArt(url)`. For nearly every card the answer is
 * undefined after one `Map.get`.
 */
import { COSMETICS, cosmeticOf, type CosmeticDef } from '@game/progression';
import { skinArtOf } from '../skins/skinArt';
import saved from './finishes.json';
import { completeLook, type FinishLook } from './skinFinishConfig';

export interface FinishDef { name: string; look: FinishLook }
export interface FinishBook {
  /** Finish id -> the finish. */
  finishes: Record<string, FinishDef>;
  /** Skin (cosmetic) id -> the finish id it wears. */
  skins: Record<string, string>;
}

interface RawBook { version?: number; finishes?: Record<string, { name?: unknown; look?: unknown }>; skins?: Record<string, unknown> }

/** A raw file as a book: every look completed against the base, and a skin pointing at a missing finish dropped. */
export function readBook(raw: unknown): FinishBook {
  const r = (raw && typeof raw === 'object' ? raw : {}) as RawBook;
  const finishes: Record<string, FinishDef> = {};
  for (const [id, f] of Object.entries(r.finishes ?? {})) {
    finishes[id] = { name: typeof f?.name === 'string' && f.name ? f.name : id, look: completeLook(f?.look as Partial<FinishLook>) };
  }
  const skins: Record<string, string> = {};
  for (const [skinId, fid] of Object.entries(r.skins ?? {})) if (typeof fid === 'string' && finishes[fid]) skins[skinId] = fid;
  return { finishes, skins };
}

/** A book as the file's contents: ids sorted, and each look only where it differs from the base (small, clean diffs). */
export function writeBook(book: FinishBook): { version: 1; finishes: Record<string, { name: string; look: FinishLook }>; skins: Record<string, string> } {
  const sorted = <T>(o: Record<string, T>): Record<string, T> => Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]!]));
  return { version: 1, finishes: sorted(book.finishes), skins: sorted(book.skins) };
}

let book: FinishBook = readBook(saved);
/** The Studio's live preview: this skin wears this look right now, whatever the book says (null = no preview). */
let preview: { skinId: string; look: FinishLook | null } | null = null;
let epoch = 0;
const listeners = new Set<() => void>();
const changed = (): void => { epoch++; for (const l of listeners) l(); };

export const subscribeFinishes = (l: () => void): (() => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
/** Bumps on every change to the book or the preview (a `useSyncExternalStore` snapshot). */
export const finishEpoch = (): number => epoch;
export const getFinishBook = (): FinishBook => book;
export function setFinishBook(next: FinishBook): void { book = next; changed(); }
export function setFinishPreview(next: { skinId: string; look: FinishLook | null } | null): void { preview = next; changed(); }

/** Every minion skin, by its art url. Built once: the catalog and the bundled art do not change in a session. */
let skinByArt: Map<string, string> | null = null;
function artIndex(): Map<string, string> {
  if (skinByArt) return skinByArt;
  const m = new Map<string, string>();
  for (const c of COSMETICS) {
    if (c.category !== 'minion_skin') continue;
    const art = skinArtOf(c);
    if (art) m.set(art, c.id);
  }
  return (skinByArt = m);
}

export interface ArtFinish { skinId: string; look: FinishLook }

/** The finish a piece of card art wears right now, or undefined (nearly always). */
export function finishForArt(artUrl: string | undefined): ArtFinish | undefined {
  if (!artUrl) return undefined;
  const skinId = artIndex().get(artUrl);
  if (!skinId) return undefined;
  if (preview && preview.skinId === skinId) return preview.look ? { skinId, look: preview.look } : undefined;
  const fid = book.skins[skinId];
  const def = fid ? book.finishes[fid] : undefined;
  return def ? { skinId, look: def.look } : undefined;
}

/** Every minion skin the Studio can pick, with its art. */
export function finishableSkins(): { def: CosmeticDef; art: string }[] {
  const out: { def: CosmeticDef; art: string }[] = [];
  for (const [art, id] of artIndex()) { const def = cosmeticOf(id); if (def?.target) out.push({ def, art }); }
  return out.sort((a, b) => a.def.name.localeCompare(b.def.name));
}
