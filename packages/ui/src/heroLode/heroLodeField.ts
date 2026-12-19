/**
 * THE LODESTONE'S MAGNET FIELD (pure): the two heroes are the poles of a magnet, and this is the real field between
 * them, computed from the real portrait positions in either direction and on any screen.
 *
 * The field is the classic dipole picture (the iron-filings-on-paper one): a source at the striker and a sink at the
 * struck hero, each falling off with the square of the distance (`(p - pole) / |p - pole|^3`, softened near the
 * centre). Every line leaves the striker and bends round into the struck hero.
 *
 * Built ONCE per attack (during the damage formation), never per frame:
 *  - `buildFilings`: about two thousand filings scattered over the board on a jittered grid, each with its field
 *    angle, its starting (random) angle, the shortest swing between them, its brightness (the field's strength on a
 *    log scale: bright and dense near the poles, faint across the middle), and where the waves reach it.
 *  - `buildLines`: the true field lines from the striker's rim to the struck hero's (integrated along the field), with
 *    their arc lengths, for the pulses and streaks of light that run down them.
 *
 * Seeded: the same fight scatters the same filings. Presentation only.
 */
import { seededRng, type Pt } from '../heroAttack/easing';

/** The sketch was tuned on a 54 px portrait radius: every length here is in those units times the real radius / 54. */
export const SKETCH_RADIUS = 54;
/** Hard cap on filings (one batched draw holds them all). */
export const MAX_FILINGS = 2200;
/** Candidate points before the density thinning (bounds the build's cost on a huge screen). */
const MAX_CANDIDATES = 4200;

export interface FieldGeo {
  /** The striker (the source pole) and the struck hero (the sink). */
  a: Pt;
  d: Pt;
  /** Their portrait radii. */
  ar: number;
  dr: number;
  /** One sketch px in screen px (`dr / 54`). */
  unit: number;
  /** The distance between the poles. */
  dist: number;
}

export interface FieldBox { x0: number; y0: number; x1: number; y1: number }

export function fieldGeo(a: Pt, d: Pt, ar: number, dr: number): FieldGeo {
  const r = Number.isFinite(dr) && dr > 0 ? dr : 60;
  const rA = Number.isFinite(ar) && ar > 0 ? ar : r;
  return { a: { x: a.x, y: a.y }, d: { x: d.x, y: d.y }, ar: rA, dr: r, unit: r / SKETCH_RADIUS, dist: Math.max(1, Math.hypot(d.x - a.x, d.y - a.y)) };
}

const scratch = { x: 0, y: 0 };

/** The field at (x, y), written into `out` (no allocation). Points from the striker toward the struck hero. */
export function fieldAt(g: FieldGeo, x: number, y: number, out: { x: number; y: number } = scratch): { x: number; y: number } {
  const soft = (20 * g.unit) ** 2;
  const ax = x - g.a.x, ay = y - g.a.y, tx = x - g.d.x, ty = y - g.d.y;
  const ra = Math.pow(ax * ax + ay * ay + soft, 1.5), rt = Math.pow(tx * tx + ty * ty + soft, 1.5);
  out.x = ax / ra - tx / rt;
  out.y = ay / ra - ty / rt;
  return out;
}

/** The filings, as flat typed arrays (one entry per filing). */
export interface Filings {
  n: number;
  x: Float32Array;
  y: Float32Array;
  /** The field's angle there. */
  fa: Float32Array;
  /** The filing's resting angle before the field takes it (scattered at random). */
  a0: Float32Array;
  /** The shortest swing from `a0` onto the field line (a filing has no head: within half a turn). */
  d: Float32Array;
  /** Brightness 0..1: the field's strength on a log scale. */
  s: Float32Array;
  /** 1 if it sits on a CHAIN (end to end along a traced field line, the classic picture), 0 if in the scatter. */
  c: Float32Array;
  /** Distance from the striker over the poles' distance (when a wave from the striker reaches it). */
  w: Float32Array;
  /** Distance from the line between the poles, in struck radii. */
  perp: Float32Array;
  /** A per-filing jitter, 0..1. */
  j: Float32Array;
  /** Length in screen px. */
  len: Float32Array;
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/**
 * Lay the filings on `box`. Most of them (`chains`, a share) sit end to end ON traced field lines, so the curved arcs
 * from pole to pole read at a glance, like real filings on paper; the rest are a thin scatter between the chains,
 * kept more often where the field is strong. `chainGap` is the angle between the chains where they leave a pole
 * (radians). Bright and dense by the poles, faint across the middle. `cap` bounds the count.
 */
export function buildFilings(g: FieldGeo, box: FieldBox, seed: number, cap = MAX_FILINGS, density = 1, chains = 0.7, chainGap = 0.26): Filings {
  const r = seededRng(seed);
  const W = Math.max(1, box.x1 - box.x0), H = Math.max(1, box.y1 - box.y0);
  let sp = 11 * g.unit / Math.sqrt(Math.max(0.2, density));
  if ((W * H) / (sp * sp) > MAX_CANDIDATES) sp = Math.sqrt((W * H) / MAX_CANDIDATES);
  const keepR = g.unit * 10;
  const inside = (px: number, py: number): boolean =>
    Math.hypot(px - g.a.x, py - g.a.y) < g.ar + keepR || Math.hypot(px - g.d.x, py - g.d.y) < g.dr + keepR;
  const cx: number[] = [], cy: number[] = [], cm: number[] = [];
  const f = { x: 0, y: 0 };
  for (let y = box.y0 + sp / 2; y < box.y1; y += sp) {
    for (let x = box.x0 + sp / 2; x < box.x1; x += sp) {
      const px = x + (r() - 0.5) * sp * 0.85, py = y + (r() - 0.5) * sp * 0.85;
      if (inside(px, py)) continue;
      fieldAt(g, px, py, f);
      const m = Math.hypot(f.x, f.y);
      if (!(m > 0)) continue;
      cx.push(px); cy.push(py); cm.push(Math.log(m));
    }
  }
  const sorted = Float64Array.from(cm).sort();
  const lo = sorted[Math.floor(sorted.length * 0.08)] ?? 0, hi = sorted[Math.floor(sorted.length * 0.97)] ?? 1;
  const span = hi - lo || 1;
  const strength = (px: number, py: number): number => {
    fieldAt(g, px, py, f);
    return Math.pow(clamp01((Math.log(Math.hypot(f.x, f.y) || 1e-12) - lo) / span), 0.85);
  };
  const ux = (g.d.x - g.a.x) / g.dist, uy = (g.d.y - g.a.y) / g.dist;
  const out: Filings = {
    n: 0, x: new Float32Array(cap), y: new Float32Array(cap), fa: new Float32Array(cap), a0: new Float32Array(cap), d: new Float32Array(cap),
    s: new Float32Array(cap), c: new Float32Array(cap), w: new Float32Array(cap), perp: new Float32Array(cap), j: new Float32Array(cap), len: new Float32Array(cap),
  };
  const put = (px: number, py: number, chain: number, len: number): void => {
    const n = out.n++;
    const s = strength(px, py);
    const fa = Math.atan2(f.y, f.x);
    const a0 = r() * Math.PI;
    let dd = fa - a0;
    dd = ((dd % Math.PI) + Math.PI * 1.5) % Math.PI - Math.PI / 2;
    out.x[n] = px; out.y[n] = py; out.fa[n] = fa; out.a0[n] = a0; out.d[n] = dd; out.s[n] = s; out.c[n] = chain;
    out.w[n] = Math.hypot(px - g.a.x, py - g.a.y) / g.dist;
    out.perp[n] = Math.abs((px - g.a.x) * -uy + (py - g.a.y) * ux) / g.dr;
    out.j[n] = r();
    out.len[n] = len;
  };

  // THE CHAINS: field lines traced off both poles (the target's only where the striker's line left the board first).
  const share = clamp01(chains);
  const wantChain = Math.round(cap * share);
  const traced: { xs: number[]; ys: number[]; len: number }[] = [];
  if (wantChain > 0) {
    const step = 4 * g.unit;
    const gap = Math.max(0.05, chainGap);
    const lines = Math.max(4, Math.min(120, Math.round((2 * Math.PI) / gap)));
    const base = Math.atan2(uy, ux) + gap / 2;
    const maxSteps = Math.min(3000, Math.ceil(((W + H) * 2) / step));
    const trace = (from: Pt, fr: number, to: Pt, tr: number, sign: number, th: number): { xs: number[]; ys: number[]; len: number; reached: boolean } => {
      const xs = [from.x + Math.cos(th) * (fr + keepR)], ys = [from.y + Math.sin(th) * (fr + keepR)];
      let len = 0, reached = false;
      for (let i = 0; i < maxSteps; i++) {
        const px = xs[xs.length - 1]!, py = ys[ys.length - 1]!;
        fieldAt(g, px, py, f);
        const m = Math.hypot(f.x, f.y) || 1;
        const nx = px + (sign * f.x / m) * step, ny = py + (sign * f.y / m) * step;
        if (Math.hypot(nx - to.x, ny - to.y) < tr + keepR) { reached = true; break; }
        if (nx < box.x0 || nx > box.x1 || ny < box.y0 || ny > box.y1) break;
        xs.push(nx); ys.push(ny); len += step;
      }
      return { xs, ys, len, reached };
    };
    for (let k = 0; k < lines; k++) traced.push(trace(g.a, g.ar, g.d, g.dr, 1, base + k * gap));
    for (let k = 0; k < lines; k++) {
      const L = trace(g.d, g.dr, g.a, g.ar, -1, base + Math.PI + k * gap);
      if (!L.reached) traced.push(L);
    }
    const total = traced.reduce((p, q) => p + q.len, 0);
    // Filings end to end along each chain: the spacing fills the share, and each filing is nearly as long as it.
    const gapPx = Math.max(10 * g.unit, total / Math.max(1, wantChain));
    const lenPx = Math.min(gapPx * 0.86, 24 * g.unit);
    for (const L of traced) {
      if (out.n >= wantChain) break;
      for (let s = r() * gapPx; s < L.len && out.n < wantChain; s += gapPx * (0.9 + 0.2 * r())) {
        const i = Math.min(L.xs.length - 1, Math.floor(s / step));
        const px = L.xs[i]! + (r() - 0.5) * 2 * g.unit, py = L.ys[i]! + (r() - 0.5) * 2 * g.unit;
        if (inside(px, py)) continue;
        put(px, py, 1, lenPx * (0.85 + 0.3 * r()));
      }
    }
  }

  // The scatter between the chains: kept with a chance that rises with the field's strength, scaled to what is left.
  const left = cap - out.n;
  if (left > 0 && cx.length) {
    const str = cm.map((v) => Math.pow(clamp01((v - lo) / span), 0.85));
    const keep = str.map((s) => 0.14 + 0.86 * Math.pow(s, 1.1));
    const expected = keep.reduce((p, q) => p + q, 0);
    const k = expected > 0 ? left / expected : 1;
    for (let i = 0; i < cx.length && out.n < cap; i++) {
      if (r() > keep[i]! * k) continue;
      put(cx[i]!, cy[i]!, 0, (8 + r() * 5) * g.unit * (0.7 + 0.5 * str[i]!));
    }
  }
  return out;
}

/** One field line from the striker's rim to the struck hero's, as a polyline with its arc length. */
export interface FieldLine {
  /** Its launch angle's index off the line between the poles (0 = the central line). */
  k: number;
  xs: Float32Array;
  ys: Float32Array;
  /** Arc length to each point. */
  cum: Float32Array;
  len: number;
}

/**
 * The true field lines that reach the struck hero: launched off the striker's rim at `spread` radians apart either
 * side of the line between the poles, integrated along the field in steps of 5 sketch px, kept only if they land.
 * Sorted centre first.
 */
export function buildLines(g: FieldGeo, box: FieldBox, half = 9, spread = 0.24): FieldLine[] {
  const ang = Math.atan2(g.d.y - g.a.y, g.d.x - g.a.x);
  const step = 5 * g.unit;
  const pad = 80 * g.unit;
  const maxSteps = Math.min(4000, Math.ceil((g.dist * 6) / step));
  const out: FieldLine[] = [];
  const f = { x: 0, y: 0 };
  for (let k = -half; k <= half; k++) {
    const th = ang + k * spread;
    const xs: number[] = [g.a.x + Math.cos(th) * (g.ar + 6 * g.unit)], ys: number[] = [g.a.y + Math.sin(th) * (g.ar + 6 * g.unit)];
    let ok = false;
    for (let i = 0; i < maxSteps; i++) {
      const px = xs[xs.length - 1]!, py = ys[ys.length - 1]!;
      fieldAt(g, px, py, f);
      const m = Math.hypot(f.x, f.y) || 1;
      const nx = px + (f.x / m) * step, ny = py + (f.y / m) * step;
      xs.push(nx); ys.push(ny);
      if (Math.hypot(nx - g.d.x, ny - g.d.y) < g.dr + 4 * g.unit) { ok = true; break; }
      if (nx < box.x0 - pad || nx > box.x1 + pad || ny < box.y0 - pad || ny > box.y1 + pad) break;
    }
    if (!ok) continue;
    const cum = new Float32Array(xs.length);
    for (let i = 1; i < xs.length; i++) cum[i] = cum[i - 1]! + Math.hypot(xs[i]! - xs[i - 1]!, ys[i]! - ys[i - 1]!);
    out.push({ k, xs: Float32Array.from(xs), ys: Float32Array.from(ys), cum, len: cum[cum.length - 1]! });
  }
  return out.sort((p, q) => Math.abs(p.k) - Math.abs(q.k) || p.k - q.k);
}

/** The point `s` px along a line (clamped to its ends), written into `out`. Binary search, no allocation. */
export function lineAt(L: FieldLine, s: number, out: { x: number; y: number }): { x: number; y: number } {
  const n = L.cum.length;
  if (n < 2 || !(s > 0)) { out.x = L.xs[0]!; out.y = L.ys[0]!; return out; }
  if (s >= L.len) { out.x = L.xs[n - 1]!; out.y = L.ys[n - 1]!; return out; }
  let lo = 1, hi = n - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (L.cum[m]! < s) lo = m + 1; else hi = m; }
  const a = lo - 1, seg = L.cum[lo]! - L.cum[a]! || 1, u = (s - L.cum[a]!) / seg;
  out.x = L.xs[a]! + (L.xs[lo]! - L.xs[a]!) * u;
  out.y = L.ys[a]! + (L.ys[lo]! - L.ys[a]!) * u;
  return out;
}

/**
 * The board the filings cover: the viewport (screen space) or the host box (a local sandbox), always widened to hold
 * both portraits with a margin, so the field fills the screen whichever way the blow goes.
 */
export function fieldBox(a: Pt, d: Pt, r: number, view: { w: number; h: number } | null): FieldBox {
  const m = r * 2.2;
  const bx0 = Math.min(a.x, d.x) - m, by0 = Math.min(a.y, d.y) - m, bx1 = Math.max(a.x, d.x) + m, by1 = Math.max(a.y, d.y) + m;
  if (!view || !(view.w > 0) || !(view.h > 0)) return { x0: bx0, y0: by0, x1: bx1, y1: by1 };
  return { x0: Math.min(0, bx0), y0: Math.min(0, by0), x1: Math.max(view.w, bx1), y1: Math.max(view.h, by1) };
}
