/// <reference types="vite/client" />
import { Texture } from 'pixi.js';
import { LITE_ART } from '../phoneArt';
import { isValidSlug, saveImage, slugify } from './defStore';
import { commonStem, naturalCompare, planCell, planGrid } from './sheetPack';

/**
 * The registry behind the `image` param: full-colour, display-resolution images for the `custom` primitive.
 *
 * Deliberately SEPARATE from `shapeLibrary.ts`. That module bakes imports to a 128 px square silhouette for
 * particles (alpha = mask, RGB discarded or cel-quantised) — right for a burst, wrong for a picture. This one
 * keeps the image as the author drew it: true RGBA, fitted within `IMAGE_MAX_PX` on its longest side, never
 * upscaled. The owner chose isolation over generalising the particle pipeline, so nothing there changes.
 *
 * ── Where the bytes live: ON DISK, from the moment of import. `importImageFromFile` posts the PNG to the
 * dev plugin (`/__fx/image` → `defs/images/<slug>.png`) and the id is `image:<slug>` immediately. There is no
 * local-only tier and no promote-on-Save step: a 1024 px PNG can't fit localStorage's ~5 MB budget, and a
 * def should reference the committed file it will ship with. Committed images are bundled by the glob below,
 * exactly like `defs/art/` — so ONLY COMMIT AN IMAGE MEANT TO SHIP.
 *
 * ── The glob is a Vite TRANSFORM (frozen when this module was last transformed), so a PNG written seconds
 * ago is invisible to it — and, measured 2026-09-12, a new glob-matched file makes Vite force a PAGE RELOAD,
 * which for an import (written mid-edit, not by Save) would yank the page away and could even race the
 * Inspector's state update. So `fxDefsPlugin` hides `defs/images/` from the watcher altogether, and three
 * belts cover the frozen glob instead: (1) `registerSavedImage` overlays the just-imported data URL for this
 * session; (2) the imported SLUGS (never bytes) persist in localStorage so the picker still lists them after a
 * reload; (3) a DEV-only `import.meta.url`-relative URL resolves any slug the frozen glob can't — the file is
 * still served, only the watcher is silenced. A dev-server restart lets the glob catch up and the persisted
 * list dedupes against it. Every path lands in one texture cache; the render-path lookup is SYNCHRONOUS and
 * returns `null` until a decode lands, so a primitive can always construct and simply appears when ready.
 *
 * Nothing touches the DOM at module scope, so this stays importable in the headless (node) test environment.
 */

/** The one id namespace: `image:<slug>` ⇔ `defs/images/<slug>.png`. */
export const IMAGE_ID_PREFIX = 'image:';
/** "No image picked" — a legal `image` param value (a fresh layer has nothing chosen yet). */
export const IMAGE_NONE = '';
/** Longest side an import is fitted within. Sized for the biggest case (a screen-scale splash). */
export const IMAGE_MAX_PX = 1024;

export interface ImageOption {
  id: string;
  label: string;
}

export function imageId(slug: string): string {
  return `${IMAGE_ID_PREFIX}${slug}`;
}

export function isImageId(id: string): boolean {
  return id.startsWith(IMAGE_ID_PREFIX) && id.length > IMAGE_ID_PREFIX.length;
}

/** `image:coin` → `coin`; anything else → `''`. */
export function imageSlugOf(id: string): string {
  return isImageId(id) ? id.slice(IMAGE_ID_PREFIX.length) : '';
}

/** Fit `iw × ih` within `max` on the longest side, aspect preserved, NEVER upscaling. Degenerate input is
 *  clamped to 1 px so a caller can always allocate a canvas. */
export function fitWithin(iw: number, ih: number, max: number): { w: number; h: number } {
  const w = Math.max(1, Math.round(iw));
  const h = Math.max(1, Math.round(ih));
  const longest = Math.max(w, h);
  if (longest <= max) return { w, h };
  const k = max / longest;
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

/** `Coin Flip.png` → `Coin Flip` (the extension only — the slug is derived from this). */
export function labelFromFilename(name: string): string {
  const stem = name.replace(/\.[^.]+$/, '');
  return stem === '' ? name : stem;
}

// ─── committed images (`fx/defs/images/*.png`, resolved by an `image:<slug>` id) ───────────────────────

/** slug → bundled URL for every committed PNG. SHIPS: a committed `defs/images/<slug>.png` is bundled for
 *  players. `import.meta.glob` is a transform-time expansion, so its options must be an inline literal; the
 *  `try` covers a loader that never transforms it (a plain node import), where it degrades to "no images". */
function imageModules(): Record<string, string> {
  try {
    return import.meta.glob('./defs/images/*.png', { eager: true, query: '?url', import: 'default' }) as Record<
      string,
      string
    >;
  } catch {
    return {};
  }
}

let indexCache: Map<string, string> | null = null;

function globIndex(): Map<string, string> {
  if (indexCache) return indexCache;
  const out = new Map<string, string>();
  for (const [p, url] of Object.entries(imageModules())) {
    const slug = p.split('/').pop()?.replace(/\.png$/, '') ?? '';
    if (slug !== '') out.set(slug, url);
  }
  indexCache = out;
  return out;
}

/** This session's imports (slug → PNG data URL), covering the window before the glob has been re-expanded. */
const overlay = new Map<string, string>();

/** Slugs imported on this machine that the frozen glob may not list yet — persisted so a reload keeps them
 *  in the picker. Slugs only, never bytes (those are on disk); a stale one simply resolves to nothing. */
const STORE_KEY = 'fx.images.v1';
let persisted: string[] | null = null;

function readPersisted(): string[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(STORE_KEY);
    const v: unknown = raw === null ? [] : JSON.parse(raw);
    return Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string' && s !== '') : [];
  } catch {
    return [];
  }
}

function persistedSlugs(): string[] {
  if (persisted === null) persisted = readPersisted();
  return persisted;
}

function rememberSlug(slug: string): void {
  if (persistedSlugs().includes(slug)) return;
  persisted = [...persistedSlugs(), slug];
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(STORE_KEY, JSON.stringify(persisted));
  } catch {
    // A blocked/full store costs the post-reload listing, never the import itself.
  }
}

/** DEV only: a URL the dev server can serve for a file the frozen glob can't see (a just-imported image whose
 *  bytes are on disk but not yet in the transform-time glob). Served by `fxDefsPlugin`'s `GET /__fx/image/
 *  <slug>.png` route, which reads straight off `defs/images/` — a plain module-relative URL does NOT work here,
 *  because the app is rooted at `apps/web` so these PNGs live OUTSIDE the Vite root and are only otherwise
 *  reachable via Vite's internal `/@fs/` path (owner report 2026-09-14). Production bundles resolve through the
 *  glob alone — there is no dev route, an unknown id is genuinely absent, and this must stay `null`. */
function devUrl(slug: string): string | null {
  if (!import.meta.env?.DEV) return null;
  return `/__fx/image/${slug}.png`;
}

/** The URL (or data URL) an `image:` id decodes from, or `null` for anything unresolvable. Also what the
 *  workbench thumbnails. */
export function imageUrlFor(id: string): string | null {
  const slug = imageSlugOf(id);
  if (slug === '') return null;
  return overlay.get(slug) ?? globIndex().get(slug) ?? devUrl(slug);
}

/** Every slug the build can see, plus this session's imports, plus this machine's remembered imports —
 *  sorted, de-duplicated. */
export function listCommittedImages(): string[] {
  return [...new Set([...globIndex().keys(), ...overlay.keys(), ...persistedSlugs()])].sort();
}

/** Every selectable image right now, as picker rows. */
export function listImageOptions(): ImageOption[] {
  return listCommittedImages().map((slug) => ({ id: imageId(slug), label: slug }));
}

// ─── decoding ─────────────────────────────────────────────────────────────────────────────────────────

const textureCache = new Map<string, Texture>();
const decoding = new Map<string, Promise<Texture | null>>();

/** Decode a URL or data URL into an `<img>`. Works for PNG and SVG alike — an `<img>` rasterises SVG
 *  natively, which is why there is no SVG-specific branch anywhere in this module. */
async function loadImage(src: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}

/** Build (and cache) the Texture for an id. Idempotent + de-duplicated; resolves to `null` headless, on an
 *  unresolvable id, or on a decode failure — the render path just keeps waiting / drawing nothing. */
export function ensureImageTexture(id: string): Promise<Texture | null> {
  const cached = textureCache.get(id);
  if (cached) return Promise.resolve(cached);
  const inFlight = decoding.get(id);
  if (inFlight) return inFlight;
  const job = (async (): Promise<Texture | null> => {
    if (typeof document === 'undefined') return null;
    const src = imageUrlFor(id);
    if (src === null) return null;
    const img = await loadImage(src);
    return Texture.from(img);
  })()
    .then((tex) => {
      if (tex) textureCache.set(id, tex);
      decoding.delete(id);
      return tex;
    })
    .catch(() => {
      decoding.delete(id);
      return null;
    });
  decoding.set(id, job);
  return job;
}

let hydrated = false;

/** Kick off decodes for every committed image so a def referencing one doesn't draw a blank first frame. */
export function initImageLibrary(): void {
  if (hydrated) return;
  hydrated = true; // set BEFORE the decodes so a re-entrant lookup can't loop
  // A phone decodes each FX image on its first use instead (`getImageTexture` asks for exactly that id): the
  // sheets are 1024 px squares, 4 MB each decoded, and most sessions never play most of them (owner 2026-10-18).
  if (LITE_ART) return;
  for (const slug of globIndex().keys()) void ensureImageTexture(imageId(slug));
}

/**
 * SYNCHRONOUS lookup for the render path. `null` until the decode lands (or forever, for an id nothing can
 * resolve) — never a throw, so a primitive can always construct and simply appears when the texture is ready.
 * The returned texture is SHARED across every instance using that image: a caller must never destroy it.
 */
export function getImageTexture(id: string): Texture | null {
  if (!isImageId(id)) return null;
  initImageLibrary();
  const cached = textureCache.get(id);
  if (cached) return cached;
  void ensureImageTexture(id);
  return null;
}

/** Record that `defs/images/<slug>.png` was just written from `dataUrl`, so `image:<slug>` resolves NOW
 *  (the glob is frozen — see the module header) and any stale texture for a re-imported slug is dropped. */
export function registerSavedImage(slug: string, dataUrl: string): void {
  if (slug === '' || dataUrl === '') return;
  overlay.set(slug, dataUrl);
  rememberSlug(slug);
  textureCache.delete(imageId(slug));
  void ensureImageTexture(imageId(slug));
}

// ─── import ───────────────────────────────────────────────────────────────────────────────────────────

const PNG_DATA_URL_PREFIX = 'data:image/png;base64,';

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read the file.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Import a PNG or SVG as a selectable image: decode → fit within `IMAGE_MAX_PX` (aspect preserved, never
 * upscaled) → write it to `defs/images/<slug>.png` through the dev plugin → overlay it for this session.
 * A PNG that already fits is sent BYTE-FOR-BYTE (no canvas re-encode, which can inflate a well-optimised
 * file); anything resized, and every SVG, is rasterised through a canvas. Resolves with the picker row (its
 * `id` is what to write into the `image` param); rejects with a readable Error the caller should surface.
 */
export async function importImageFromFile(file: File): Promise<ImageOption> {
  if (typeof document === 'undefined') throw new Error('Importing an image needs a browser environment.');
  const name = file.name;
  const isSvg = file.type === 'image/svg+xml' || /\.svg$/i.test(name);
  const isPng = file.type === 'image/png' || /\.png$/i.test(name);
  if (!isSvg && !isPng) throw new Error('Only PNG or SVG files can be imported.');
  const slug = slugify(labelFromFilename(name));
  if (!isValidSlug(slug)) throw new Error(`'${name}' doesn't make a usable name (letters, digits and dashes).`);

  const raw = await readAsDataUrl(file);
  const img = await loadImage(raw);
  let iw = img.naturalWidth;
  let ih = img.naturalHeight;
  // An SVG with no intrinsic size decodes as 0×0 — give it the full square so it still rasterises.
  if (!(iw > 0 && ih > 0)) { iw = IMAGE_MAX_PX; ih = IMAGE_MAX_PX; }
  const { w, h } = fitWithin(iw, ih, IMAGE_MAX_PX);

  let dataUrl: string;
  if (isPng && w === iw && h === ih && raw.startsWith(PNG_DATA_URL_PREFIX)) {
    dataUrl = raw;
  } else {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('No 2D canvas available to rasterise the image.');
    ctx.drawImage(img, 0, 0, w, h);
    dataUrl = canvas.toDataURL('image/png');
  }

  const saved = await saveImage(slug, dataUrl);
  if (!saved.ok) throw new Error(saved.error);
  registerSavedImage(slug, dataUrl);
  return { id: imageId(slug), label: slug };
}

/** What `importFramesFromFiles` produced: the sheet's id plus the grid the layer should be set to. */
export interface ImportedSheet extends ImageOption {
  cols: number;
  rows: number;
  frames: number;
}

/**
 * Import N INDIVIDUAL frame files as ONE sprite sheet. Frames are sorted by natural filename order, the
 * largest frame sets the cell size (shrunk only as far as the whole sheet needs to fit `IMAGE_MAX_PX` — see
 * `planCell`), each frame is fitted into its cell aspect-preserved and centred, and the packed PNG is
 * written like any other import under the frames' common stem. `framesPerRow` (> 0) fixes the column
 * count — name your files so takes sort together and pack "4 per row" to get variant rows. The caller
 * sets the layer's Columns / Rows / Frame count from the result so the sheet plays immediately.
 */
export async function importFramesFromFiles(files: File[], framesPerRow = 0): Promise<ImportedSheet> {
  if (typeof document === 'undefined') throw new Error('Importing frames needs a browser environment.');
  if (files.length === 0) throw new Error('No frames selected.');
  const bad = files.find((f) => !(f.type === 'image/png' || f.type === 'image/svg+xml' || /\.(png|svg)$/i.test(f.name)));
  if (bad) throw new Error(`'${bad.name}' is not a PNG or SVG.`);
  const sorted = [...files].sort((a, b) => naturalCompare(a.name, b.name));
  const slug = slugify(commonStem(sorted.map((f) => f.name)));
  if (!isValidSlug(slug)) throw new Error('These filenames don\'t make a usable sheet name (letters, digits and dashes).');

  const imgs = await Promise.all(sorted.map(async (f) => loadImage(await readAsDataUrl(f))));
  let maxW = 1;
  let maxH = 1;
  for (const img of imgs) {
    const w = img.naturalWidth > 0 ? img.naturalWidth : IMAGE_MAX_PX;
    const h = img.naturalHeight > 0 ? img.naturalHeight : IMAGE_MAX_PX;
    if (w > maxW) maxW = w;
    if (h > maxH) maxH = h;
  }
  const { cols, rows } = planGrid(imgs.length, framesPerRow);
  const cell = planCell(maxW, maxH, cols, rows, IMAGE_MAX_PX);

  const canvas = document.createElement('canvas');
  canvas.width = cell.w * cols;
  canvas.height = cell.h * rows;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No 2D canvas available to pack the sheet.');
  imgs.forEach((img, i) => {
    const iw = img.naturalWidth > 0 ? img.naturalWidth : cell.w;
    const ih = img.naturalHeight > 0 ? img.naturalHeight : cell.h;
    // fit into the cell aspect-preserved, centred
    const k = Math.min(cell.w / iw, cell.h / ih);
    const w = Math.max(1, Math.round(iw * k));
    const h = Math.max(1, Math.round(ih * k));
    const x = (i % cols) * cell.w + Math.floor((cell.w - w) / 2);
    const y = Math.floor(i / cols) * cell.h + Math.floor((cell.h - h) / 2);
    ctx.drawImage(img, x, y, w, h);
  });
  const dataUrl = canvas.toDataURL('image/png');
  const saved = await saveImage(slug, dataUrl);
  if (!saved.ok) throw new Error(saved.error);
  registerSavedImage(slug, dataUrl);
  return { id: imageId(slug), label: slug, cols, rows, frames: imgs.length };
}
