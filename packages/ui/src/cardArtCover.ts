/**
 * Does a card's portrait cover the whole opening of its frame? (R-MINION-ART-FILL-01)
 *
 * A card's art is a SQUARE picture drawn in a frame family's art window (`.art`), sized by `object-fit`, framed
 * vertically by `--artY`, scaled by `--artZoom` (times `--artBoost` on the oval) and shifted by a Card Art entry's
 * `x` / `y` (percent of the window). If the picture's edge comes inside the frame's opening, a flat edge shows in the
 * ring. Since 2026-12-09 the oval and Taunt pictures also draw their own reflection past each edge, so a hand-framed
 * card may sit smaller than its opening (`coversMirrored`), and so may the oval family default (zoom 1 since 2026-12-09). This file models that layout in card widths, measured from the centre of the art window, so a test (and
 * `scripts/fix-card-art-cover.mjs`) can check and fix it without a browser. It must match the stylesheet.
 */

/** A Card Art entry: `x` / `y` shift the picture by that percent of the window; `zoom` replaces the family zoom. */
export interface ArtEntry { x?: number; y?: number; zoom?: number }

interface Box { l: number; t: number; r: number; b: number }

/** All lengths in card widths. `open` is the frame's opening relative to the art window's centre. */
export interface ArtFrame {
  name: 'oval' | 'spell' | 'taunt';
  winW: number;
  winH: number;
  fit: 'contain' | 'cover';
  /** `--artY` as a fraction (60% → 0.6). */
  artY: number;
  /** The family `--artZoom`. */
  zoom: number;
  /** A multiplier on the zoom (`--artBoost`; 1 where the family has none). */
  boost: number;
  open: Box;
}

const side = (f: ArtFrame) => (f.fit === 'contain' ? Math.min(f.winW, f.winH) : Math.max(f.winW, f.winH));
const zoomOf = (f: ArtFrame, e: ArtEntry) => e.zoom ?? f.zoom;

/** Where the picture lands, relative to the window centre. */
export function pictureBox(f: ArtFrame, e: ArtEntry): Box {
  const s = side(f), Z = zoomOf(f, e) * f.boost;
  const cx = ((e.x ?? 0) / 100) * f.winW;
  const cy = (f.winH - s) * (f.artY - 0.5) * Z + ((e.y ?? 0) / 100) * f.winH;
  const h = (s * Z) / 2;
  return { l: cx - h, t: cy - h, r: cx + h, b: cy + h };
}

/** The picture covers the opening with `margin` (card widths) to spare on every side. */
export function covers(f: ArtFrame, e: ArtEntry, margin = 0.01): boolean {
  const p = pictureBox(f, e), o = f.open;
  return p.l <= o.l - margin && p.r >= o.r + margin && p.t <= o.t - margin && p.b >= o.b + margin;
}

/**
 * The MIRRORED picture covers the opening (owner 2026-12-09: the picture's edges are continued by its own reflection
 * on every side and at the corners, `.artmirror` in styles.css). Picture plus reflections make a block three pictures
 * wide and three tall, so the opening's box must fall inside that block.
 */
export function coversMirrored(f: ArtFrame, e: ArtEntry, margin = 0.01): boolean {
  const p = pictureBox(f, e), o = f.open, w = p.r - p.l, h = p.b - p.t;
  return p.l - w <= o.l - margin && p.r + w >= o.r + margin && p.t - h <= o.t - margin && p.b + h >= o.b + margin;
}

/** The smallest zoom whose picture is big enough to cover the opening plus margins. */
function neededZoom(f: ArtFrame, margin: number): number {
  const o = f.open;
  return Math.max(o.r - o.l + 2 * margin, o.b - o.t + 2 * margin) / side(f) / f.boost;
}

/** The range of `x` (axis 'x') or `y` (axis 'y'), in percent, where the picture covers this frame at `zoom`. */
function range(f: ArtFrame, zoom: number, margin: number, axis: 'x' | 'y'): [number, number] {
  const p = pictureBox(f, { zoom }), o = f.open;
  const win = axis === 'x' ? f.winW : f.winH;
  // shift d (card widths) must satisfy p.lo + d <= o.lo - m and p.hi + d >= o.hi + m
  const [plo, phi, olo, ohi] = axis === 'x' ? [p.l, p.r, o.l, o.r] : [p.t, p.b, o.t, o.b];
  return [((ohi + margin - phi) / win) * 100, ((olo - margin - plo) / win) * 100];
}

const r4 = (n: number) => Math.round(n * 1e4) / 1e4;
/** Keep `v` if it is inside [lo, hi]; else the nearest point a hair inside, so rounding can't push it back out. */
function clampIn(v: number, lo: number, hi: number): number {
  if (v >= lo && v <= hi) return v;
  const eps = Math.min(1e-3, (hi - lo) / 2);
  return r4(Math.min(Math.max(v, lo + eps), hi - eps));
}

/**
 * The smallest change to `e` that covers every frame: raise the zoom if the picture is too small (to at least the
 * family zoom), then pull `y`, then
 * `x`, back into range; if the frames' ranges do not overlap, raise the zoom 1% at a time (to 2) and try again. Every
 * other field is kept, and an entry that already covers is returned as it is.
 */
export function coverFix(frames: readonly ArtFrame[], e: ArtEntry, margin = 0.01): ArtEntry {
  if (frames.every((f) => covers(f, e, margin))) return e;
  const out: ArtEntry = { ...e };
  // A raised zoom goes at least to the family's own zoom: at the bare minimum the picture only just covers the
  // opening, which leaves a single `y` that works and would wipe out the card's own shift.
  if (frames.some((f) => zoomOf(f, e) < neededZoom(f, margin))) {
    out.zoom = Math.ceil(Math.max(...frames.map((f) => Math.max(neededZoom(f, margin), f.zoom))) * 1e4) / 1e4;
  }
  for (;;) {
    const z = (f: ArtFrame) => zoomOf(f, out);
    const span = (axis: 'x' | 'y'): [number, number] => {
      const rs = frames.map((f) => range(f, z(f), margin, axis));
      return [Math.max(...rs.map((r) => r[0])), Math.min(...rs.map((r) => r[1]))];
    };
    const [ylo, yhi] = span('y'), [xlo, xhi] = span('x');
    if (ylo <= yhi && xlo <= xhi) {
      const y = clampIn(e.y ?? 0, ylo, yhi), x = clampIn(e.x ?? 0, xlo, xhi);
      if (y !== (e.y ?? 0)) out.y = y;
      if (x !== (e.x ?? 0)) out.x = x;
      return out;
    }
    const next = Math.ceil(Math.max(...frames.map(z)) * 1.01 * 1e4) / 1e4;
    if (next > 2) return out;
    out.zoom = next;
  }
}

/** The bodies of every rule whose selector is exactly `sel`, joined. */
function rule(css: string, sel: string): string {
  const esc = sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const all = [...css.matchAll(new RegExp(`^${esc}\\s*\\{([^}]*)\\}`, 'gm'))];
  if (!all.length) throw new Error(`no rule for selector: ${sel}`);
  return all.map((m) => m[1]).join('\n');
}

function num(body: string, name: string): number {
  const m = new RegExp(`--${name}:\\s*(-?[\\d.]+)`).exec(body);
  if (!m) throw new Error(`no --${name}`);
  return Number(m[1]);
}

/** The spell arch family (`cover` fit, no boost), read from the stylesheet text and the arch's measured opening. */
export function spellArtFrame(css: string, measured: { openW: number; openH: number; openCy: number; winCy: number }): ArtFrame {
  const vars = rule(css, '.card.compact.spellframe');
  const sh = num(vars, 'sh'), fill = num(vars, 'fill');
  const winW = num(vars, 'artW') * sh * fill, winH = num(vars, 'artAR') * sh * fill;
  // the window is centred on the measured window centre, so the opening sits (openCy - winCy) below it
  const oc = (measured.openCy - measured.winCy) * sh;
  const hw = (measured.openW * sh) / 2, hh = (measured.openH * sh) / 2;
  return {
    name: 'spell', winW, winH, fit: 'cover',
    artY: num(vars, 'artY') / 100, zoom: num(vars, 'artZoom'), boost: 1,
    open: { l: -hw, t: oc - hh, r: hw, b: oc + hh },
  };
}

/** The Taunt shield family (`cover` fit, no boost): its window is the measured one, and it has no family framing or
 *  framing of its own (`--artY` centre); its `--artZoom` is the family zoom. */
export function tauntArtFrame(css: string, measured: { openW: number; openH: number; openCy: number; winW: number; winH: number; winCy: number }): ArtFrame {
  const vars = rule(css, '.card.compact.taunt');
  const sh = num(vars, 'sh');
  const oc = (measured.openCy - measured.winCy) * sh;
  const hw = (measured.openW * sh) / 2, hh = (measured.openH * sh) / 2;
  return {
    name: 'taunt', winW: measured.winW * sh, winH: measured.winH * sh, fit: 'cover',
    artY: 0.5, zoom: num(vars, 'artZoom'), boost: 1,
    open: { l: -hw, t: oc - hh, r: hw, b: oc + hh },
  };
}

/** The oval minion family, read from the stylesheet text and the frame's measured opening. */
export function ovalArtFrame(css: string, measured: { openW: number; openH: number; openCy: number }): ArtFrame {
  const vars = rule(css, '.card.compact.stdframe');
  const sh = num(vars, 'sh'), fill = num(vars, 'fill'), frameY = num(vars, 'frameY');
  const ratioM = /height: calc\(var\(--ccw\) \* ([\d.]+) \* var\(--sh\) \* var\(--fill\)\)/.exec(rule(css, '.card.compact.stdframe .art'));
  if (!ratioM) throw new Error('no .art height ratio');
  const winW = sh * fill, winH = Number(ratioM[1]) * sh * fill;
  // the window is centred on the card's anchor (+ --dy); the opening is measured on the frame (+ --dy + --frameY)
  const oc = measured.openCy * sh + frameY;
  const hw = (measured.openW * sh) / 2, hh = (measured.openH * sh) / 2;
  return {
    name: 'oval', winW, winH, fit: 'contain',
    artY: num(vars, 'artY') / 100, zoom: num(vars, 'artZoom'), boost: num(vars, 'artBoost'),
    open: { l: -hw, t: oc - hh, r: hw, b: oc + hh },
  };
}
