/**
 * SKIN FINISH: the maps a finish reads, made FROM THE ART in the browser, once per piece of art, the first time a card
 * wearing a finish shows it. No baked files, so any skin can wear any finish and the bundle does not grow.
 *
 *   emboss      grey, 128 = flat: lighter where the surface faces the light (top left), darker where it faces away
 *   edges       white, alpha = how sharp an edge is there (the gloss band shows through it)
 *   shine       white, alpha = how bright the paint is (a foil set to "highlights" shows through it)
 *   subject     white, alpha = the subject; `background` is its opposite
 *
 * THE SUBJECT CUT IS A GUESS: the picture's border is taken to be background, and whatever is unlike the border's colours
 * and near the middle is taken to be the subject. It is right for a figure on a plain or busy-but-different ground and
 * wrong for a figure that shares its ground's colours. A hand-painted cut wins: drop `<art key>-subject.webp` (white,
 * alpha = subject, the art's own layout) into ./maps.
 *
 * Cost: one 256 x 256 pass, a few milliseconds, off the first paint (the finish simply appears a frame or two later).
 * Returns null where there is no canvas (tests, a very old browser): the card then shows its plain art.
 */
export interface ArtMaps { emboss: string; edges: string; shine: string; subject: string; background: string }

const N = 256;
const SUBJECT_FILES = import.meta.glob('./maps/*-subject.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

const smooth = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** A separable box blur, `r` pixels each side, run `passes` times (three passes is close to a Gaussian). */
function blur(src: Float32Array, r: number, passes = 2): Float32Array {
  let a: Float32Array = src, b: Float32Array = new Float32Array(src.length);
  for (let p = 0; p < passes * 2; p++) {
    const horizontal = p % 2 === 0;
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        let sum = 0, n = 0;
        for (let k = -r; k <= r; k++) {
          const xx = horizontal ? x + k : x, yy = horizontal ? y : y + k;
          if (xx < 0 || yy < 0 || xx >= N || yy >= N) continue;
          sum += a[yy * N + xx]!; n++;
        }
        b[y * N + x] = sum / n;
      }
    }
    [a, b] = [b, a];
  }
  return a;
}

function toUrl(make: (px: Uint8ClampedArray) => void): Promise<string | null> {
  const c = document.createElement('canvas');
  c.width = N; c.height = N;
  const ctx = c.getContext('2d');
  if (!ctx) return Promise.resolve(null);
  const img = ctx.createImageData(N, N);
  make(img.data);
  ctx.putImageData(img, 0, 0);
  return new Promise((resolve) => c.toBlob((blob) => resolve(blob ? URL.createObjectURL(blob) : null), 'image/png'));
}
const alphaMap = (a: Float32Array): Promise<string | null> => toUrl((px) => {
  for (let i = 0; i < N * N; i++) { px[i * 4] = 255; px[i * 4 + 1] = 255; px[i * 4 + 2] = 255; px[i * 4 + 3] = Math.round(255 * Math.min(1, Math.max(0, a[i]!))); }
});

/** The subject, 0..1 per pixel: unlike the border's colours, and toward the middle. */
function guessSubject(rgb: Uint8ClampedArray): Float32Array {
  // the border ring's colours, in coarse buckets; the commonest ones are "the background's palette"
  const ring = Math.round(N * 0.07);
  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (x >= ring && x < N - ring && y >= ring && y < N - ring) continue;
    const i = (y * N + x) * 4, r = rgb[i]!, g = rgb[i + 1]!, b = rgb[i + 2]!;
    const key = (r >> 5) << 6 | (g >> 5) << 3 | (b >> 5);
    const e = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    e.n++; e.r += r; e.g += g; e.b += b;
    buckets.set(key, e);
  }
  const palette = [...buckets.values()].sort((p, q) => q.n - p.n).slice(0, 8).map((e) => [e.r / e.n, e.g / e.n, e.b / e.n] as const);
  const raw = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4, r = rgb[i]!, g = rgb[i + 1]!, b = rgb[i + 2]!;
    let near = Infinity;
    for (const [pr, pg, pb] of palette) near = Math.min(near, Math.hypot(r - pr, g - pg, b - pb));
    const dx = (x / N - 0.5) / 0.62, dy = (y / N - 0.5) / 0.66;
    const middle = Math.exp(-(dx * dx + dy * dy) * 1.4);
    raw[y * N + x] = smooth(38, 105, near) * (0.35 + 0.65 * middle);
  }
  // close the gaps (outlines, shading), drop the specks, soften the edge
  const closed = blur(raw, 4);
  const cut = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) cut[i] = closed[i]! > 0.34 ? 1 : 0;
  return blur(cut, 1, 1);
}

async function loadAlpha(url: string): Promise<Float32Array | null> {
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = N; c.height = N;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, N, N);
    const d = ctx.getImageData(0, 0, N, N).data;
    const a = new Float32Array(N * N);
    for (let i = 0; i < N * N; i++) a[i] = d[i * 4 + 3]! / 255;
    return a;
  } catch { return null; }
}

async function build(artUrl: string, artKey: string | undefined): Promise<ArtMaps | null> {
  if (typeof document === 'undefined') return null;
  const img = new Image();
  img.decoding = 'async';
  img.src = artUrl;
  try { await img.decode(); } catch { return null; }
  const c = document.createElement('canvas');
  c.width = N; c.height = N;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, N, N);
  const rgb = ctx.getImageData(0, 0, N, N).data;

  const L = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) L[i] = (0.299 * rgb[i * 4]! + 0.587 * rgb[i * 4 + 1]! + 0.114 * rgb[i * 4 + 2]!) / 255;
  const fine = blur(L, 1, 1), broad = blur(L, 3);
  const H = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) H[i] = 0.62 * fine[i]! + 0.38 * broad[i]!;
  const at = (x: number, y: number): number => H[Math.min(N - 1, Math.max(0, y)) * N + Math.min(N - 1, Math.max(0, x))]!;

  const lit = new Float32Array(N * N), edge = new Float32Array(N * N), shine = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x;
    // the light sits top left: a slope that rises toward the bottom right faces it
    lit[i] = (at(x + 1, y + 1) - at(x - 1, y - 1)) * 0.7 + (at(x + 2, y + 2) - at(x - 2, y - 2)) * 0.3;
    edge[i] = smooth(0.05, 0.26, Math.hypot(at(x + 1, y) - at(x - 1, y), at(x, y + 1) - at(x, y - 1)));
    shine[i] = smooth(0.38, 0.8, L[i]!);
  }
  const painted = artKey ? SUBJECT_FILES[`./maps/${artKey}-subject.webp`] : undefined;
  const subject = (painted && await loadAlpha(painted)) || guessSubject(rgb);
  const background = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) background[i] = 1 - subject[i]!;

  const [emboss, edges, shineUrl, subjectUrl, backgroundUrl] = await Promise.all([
    toUrl((px) => { for (let i = 0; i < N * N; i++) { const v = Math.max(0, Math.min(255, Math.round(128 + lit[i]! * 380))); px[i * 4] = v; px[i * 4 + 1] = v; px[i * 4 + 2] = v; px[i * 4 + 3] = 255; } }),
    alphaMap(edge), alphaMap(shine), alphaMap(subject), alphaMap(background),
  ]);
  if (!emboss || !edges || !shineUrl || !subjectUrl || !backgroundUrl) return null;
  return { emboss, edges, shine: shineUrl, subject: subjectUrl, background: backgroundUrl };
}

const cache = new Map<string, Promise<ArtMaps | null>>();
const ready = new Map<string, ArtMaps | null>();

/** The maps for a piece of art if they are already made (a card that mounts later paints its finish at once). */
export const artMapsNow = (artUrl: string): ArtMaps | null | undefined => ready.get(artUrl);

/** The maps for a piece of art, made once and kept for the session. */
export function artMaps(artUrl: string, artKey?: string): Promise<ArtMaps | null> {
  let p = cache.get(artUrl);
  if (!p) {
    p = build(artUrl, artKey).catch(() => null).then((m) => { ready.set(artUrl, m); return m; });
    cache.set(artUrl, p);
  }
  return p;
}
