/**
 * The INNER SHADOW of a card frame, traced from the frame's own opening (owner 2026-12-01: "trace the inside of the
 * frame and add a black gradient towards the inside"; "Let's stay consistent. Let's use darker").
 *
 * Black, darkest against the frame's inner edge and fading toward the middle, lighter at the top of the opening than
 * at the bottom. HOW dark at each distance is a table (minionFrames.json `shadow`) measured once from the owner's
 * painted oval shadow; `strength` and `depth` are the "darker" setting he chose. One recipe for every frame and
 * metal, so silver and gold match by construction. Images are raw RGBA, `{ data, w, h }`.
 */
import { SOLID } from './lib.mjs';

/**
 * The opening (transparent pixels reachable from the middle of the image) and, for each of its pixels, the distance
 * to the frame in pixels (two-pass 3-4 chamfer, close to true distance). `dist` is 0 outside the opening.
 */
export function openingOf(img) {
  const { data, w, h } = img;
  const open = new Uint8Array(w * h);
  const stack = [Math.round(h * 0.52) * w + Math.round(w / 2)];
  if (data[stack[0] * 4 + 3] > SOLID) throw new Error('openingOf: the middle of the image is not transparent');
  open[stack[0]] = 1;
  let x0 = w, x1 = 0, y0 = h, y1 = 0;
  while (stack.length) {
    const p = stack.pop();
    const x = p % w, y = (p - x) / w;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) {
      if (q >= 0 && !open[q] && data[q * 4 + 3] <= SOLID) { open[q] = 1; stack.push(q); }
    }
  }
  const INF = 1e9;
  const d = new Float32Array(w * h);
  for (let p = 0; p < w * h; p++) d[p] = open[p] ? INF : 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const p = y * w + x;
    if (d[p]) d[p] = Math.min(d[p], d[p - 1] + 3, d[p - w] + 3, d[p - w - 1] + 4, d[p - w + 1] + 4);
  }
  for (let y = h - 2; y > 0; y--) for (let x = w - 2; x > 0; x--) {
    const p = y * w + x;
    if (d[p]) d[p] = Math.min(d[p], d[p + 1] + 3, d[p + w] + 3, d[p + w + 1] + 4, d[p + w - 1] + 4);
  }
  for (let p = 0; p < w * h; p++) d[p] /= 3;
  return { open, dist: d, x0, x1, y0, y1 };
}

/** The table's darkness (0-255) for a zone at `d` ring pixels from the metal: linear between columns, the first
 *  column's value closer than it, 0 beyond the last. */
export function darknessAt(shadowCfg, zone, d) {
  const px = shadowCfg.px, v = shadowCfg[zone];
  if (d <= px[0]) return v[0];
  for (let i = 1; i < px.length; i++) {
    if (d <= px[i]) return v[i - 1] + (v[i] - v[i - 1]) * (d - px[i - 1]) / (px[i] - px[i - 1]);
  }
  return 0;
}

/**
 * The shadow for one frame, as a black image the size of `img` (the caller blurs it by `shadowCfg.blur`).
 * Distances are converted to "ring pixels" (`ringWidth / this frame's solid width`) and divided by `depth`, so the
 * shadow is the same depth on a card for every frame. Under the frame's own metal it stays at full strength, so no
 * gap shows at the edge; outside the frame altogether there is nothing.
 */
export function tracedShadow(img, shadowCfg) {
  const { data, w, h } = img;
  const o = openingOf(img);
  let fx0 = w, fx1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3] > SOLID) { if (x < fx0) fx0 = x; if (x > fx1) fx1 = x; }
  const k = shadowCfg.ringWidth / (fx1 - fx0 + 1) / shadowCfg.depth;
  const last = shadowCfg.px[shadowCfg.px.length - 1];
  const out = { data: Buffer.alloc(w * h * 4), w, h };
  const span = Math.max(1, o.y1 - o.y0);
  for (let p = 0; p < w * h; p++) {
    const solid = data[p * 4 + 3] > SOLID;
    if (!o.open[p] && !solid) continue;
    const d = o.open[p] ? o.dist[p] * k : 1;
    if (d > last) continue;
    const y = (p - (p % w)) / w;
    const fy = Math.max(0, Math.min(1, (y - o.y0) / span));
    const top = darknessAt(shadowCfg, 'top', d), side = darknessAt(shadowCfg, 'side', d), bottom = darknessAt(shadowCfg, 'bottom', d);
    const a = fy < 0.5 ? top + (side - top) * (fy / 0.5) : side + (bottom - side) * ((fy - 0.5) / 0.5);
    out.data[p * 4 + 3] = Math.min(255, Math.round(a * shadowCfg.strength));
  }
  return out;
}

/**
 * The EMBOSS for one frame (thin-ring trial, 2026-12-08: "the minion looks embossed ... almost like bubbling up
 * around those edges"), in place of the inner shadow: the art reads as a low dome swelling up to the ring instead of
 * sitting behind it. Within `width` ring pixels of the metal the surface curves away, so the side facing the light
 * (above, a little to the left) takes a white highlight and the far side a dark shade, both fading to nothing where
 * the dome flattens; a thin dark `contact` line sits right against the metal all the way round, where the dome meets
 * the ring. A black-and-white image the size of `img` (the caller blurs it by `cfg.blur`).
 */
export function tracedEmboss(img, cfg) {
  const { data, w, h } = img;
  const o = openingOf(img);
  let fx0 = w, fx1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3] > SOLID) { if (x < fx0) fx0 = x; if (x > fx1) fx1 = x; }
  const k = cfg.ringWidth / (fx1 - fx0 + 1);
  const cx = (o.x0 + o.x1) / 2, cy = (o.y0 + o.y1) / 2, rx = (o.x1 - o.x0) / 2, ry = (o.y1 - o.y0) / 2;
  const [lx, ly] = cfg.light; // unit-ish vector the light comes FROM, in image axes (y down)
  const ll = Math.hypot(lx, ly);
  const out = { data: Buffer.alloc(w * h * 4), w, h };
  for (let p = 0; p < w * h; p++) {
    if (!o.open[p]) continue;
    const d = o.dist[p] * k;
    if (d > cfg.width) continue;
    const x = p % w, y = (p - x) / w;
    // the dome's outward slope direction here: the ellipse's normal
    let nx = (x - cx) / (rx * rx), ny = (y - cy) / (ry * ry);
    const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
    const facing = (nx * lx + ny * ly) / ll;             // +1 facing the light, -1 facing away
    const slope = (1 - d / cfg.width) ** cfg.falloff;    // steepest at the metal, flat at `width`
    const lit = facing * slope;
    let white = lit > 0 ? lit * cfg.highlight : 0, black = lit < 0 ? -lit * cfg.shade : 0;
    if (d < cfg.contactPx) black = Math.max(black, cfg.contact * (1 - d / cfg.contactPx));
    const a = white > black ? white : black, v = white > black ? 255 : 0;
    out.data[p * 4] = out.data[p * 4 + 1] = out.data[p * 4 + 2] = v;
    out.data[p * 4 + 3] = Math.min(255, Math.round(a));
  }
  return out;
}

/**
 * The BUBBLE for one frame (thin-ring trial, 2026-12-08: "more like a bubble refraction"; "top left and bottom left
 * have the sheen, its pretty sharp but theres some fade to it, between the sheen and the frame is also a shadow"), in
 * place of the inner shadow. Two things, both following the opening's edge:
 *   - the SHADOW against the metal: black, full at the metal and fading out by `shadow.to` ring pixels, all the way
 *     round, so the art reads as a dome meeting the ring;
 *   - each SHEEN (`sheens`): a white crescent on the side `dir` points to. Its outer edge, `at` ring pixels in from
 *     the metal, is crisp (`edge` px); from there it fades toward the middle over `depth` px. It tapers to a point at
 *     both ends (`from`..`full` on how squarely the edge faces `dir`). The shadow shows between it and the metal.
 * It is paint over the art, not real refraction: the picture underneath is not bent.
 */
export function tracedBubble(img, cfg) {
  const { data, w, h } = img;
  const o = openingOf(img);
  let fx0 = w, fx1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3] > SOLID) { if (x < fx0) fx0 = x; if (x > fx1) fx1 = x; }
  const k = cfg.ringWidth / (fx1 - fx0 + 1);
  const cx = (o.x0 + o.x1) / 2, cy = (o.y0 + o.y1) / 2, rx = (o.x1 - o.x0) / 2, ry = (o.y1 - o.y0) / 2;
  const sstep = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const sheens = cfg.sheens.map((s) => ({ ...s, len: Math.hypot(s.dir[0], s.dir[1]) }));
  const Sh = cfg.shadow;
  const reach = Math.max(Sh.to, ...sheens.map((s) => s.at + s.depth)) + 2;
  const out = { data: Buffer.alloc(w * h * 4), w, h };
  for (let p = 0; p < w * h; p++) {
    if (!o.open[p]) continue;
    const d = o.dist[p] * k;
    if (d > reach && !lunes.length && !spots.length) continue;
    const x = p % w, y = (p - x) / w;
    let nx = (x - cx) / (rx * rx), ny = (y - cy) / (ry * ry);
    const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
    let white = 0;
    for (const s of sheens) {
      const wgt = sstep(s.from, s.full, (nx * s.dir[0] + ny * s.dir[1]) / s.len);
      if (wgt <= 0 || d < s.at - s.edge) continue;
      const outer = Math.min(1, (d - (s.at - s.edge)) / s.edge);                 // the crisp edge toward the metal
      const inner = Math.max(0, 1 - (d - s.at) / (s.depth * wgt)) ** s.fade;     // the fade toward the middle
      white = Math.max(white, s.alpha * wgt * outer * (d > s.at ? inner : 1));
    }
    const black = d < Sh.to ? Sh.alpha * (1 - d / Sh.to) ** Sh.falloff : 0;
    // one pixel is either sheen or shadow: over the sheen the shadow has already faded most of the way out
    const a = white > black ? white : black, v = white > black ? 255 : 0;
    out.data[p * 4] = out.data[p * 4 + 1] = out.data[p * 4 + 2] = v;
    out.data[p * 4 + 3] = Math.min(255, Math.round(a));
  }
  return out;
}

/**
 * GLASS for one frame (thin-ring trial, 2026-12-08: the art under a low glass dome set in the ring), in place of the
 * inner shadow. Layered the way a glass cabochon reads, all following the opening's edge (`d` = ring pixels in from
 * the metal, `facing` = how squarely the edge here faces a direction):
 *   black  `contact`   the dark line where the glass meets the metal, all the way round
 *          `vignette`  the soft darkening where the dome curves away, heavier on the side away from the light
 *   white  `bands`     hard-edged crescents: crisp on BOTH sides, a set thickness, tapering to points (the caustic
 *                      on the far rim, glints)
 *          `washes`    crescents with a crisp OUTER edge that fade toward the middle (the caustic's glow, the faint
 *                      gloss across the face that gives the dome its volume)
 *          `lunes`     the reflections themselves: the sliver between two offset ovals, so it is fattest in the
 *                      middle, pinches to a point at each end and does NOT run parallel to the ring. Crisp outer
 *                      edge, inner edge fading over `fade` of its thickness; `shade` puts a thin dark line along
 *                      the inner side so it holds on bright art
 *          `spots`     hot glints: a small soft-cornered window, `in` of the way from the edge to the centre
 *                      along `dir`, lying along the edge's own direction there
 * Whites screen together, then sit over the blacks, so nothing cuts hard where two layers meet. It is paint over the
 * art, not real refraction: the picture underneath is not bent. Not blurred: every edge is its own ramp.
 *
 * `part` splits it for a sheen that MOVES (the dragged card slides the sheen image as it tilts: `.csheen`, Recruit.tsx):
 * 'dark' = the contact line and vignette only (stays put); 'sheen' = the whites, with each lune's own shade line
 * (moves). Omitted = everything in one image.
 */
export function tracedGlass(img, cfg, part) {
  const { data, w, h } = img;
  const o = openingOf(img);
  let fx0 = w, fx1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3] > SOLID) { if (x < fx0) fx0 = x; if (x > fx1) fx1 = x; }
  const k = cfg.ringWidth / (fx1 - fx0 + 1);
  const cx = (o.x0 + o.x1) / 2, cy = (o.y0 + o.y1) / 2, rx = (o.x1 - o.x0) / 2, ry = (o.y1 - o.y0) / 2;
  const sstep = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const unit = (v) => { const l = Math.hypot(v[0], v[1]); return [v[0] / l, v[1] / l]; };
  const light = unit(cfg.light);
  const bands = (cfg.bands ?? []).map((b) => ({ ...b, dir: unit(b.dir) }));
  const washes = (cfg.washes ?? []).map((s) => ({ ...s, dir: unit(s.dir) }));
  const rm = (rx + ry) / 2;
  // a lune in the opening's own unit space (the opening = the unit circle): inside circle 1 (radius k1, pushed `tight`
  // toward `dir`), outside circle 2 (radius r2, pushed `dl` away from `dir`), solved from its thickness and half-angle
  const lunes = (cfg.lunes ?? []).map((l) => {
    const a = unit(l.dir), tight = l.tight ?? 0, k1 = 1 - l.inset / rm - tight, t = l.thick / rm;
    const c = Math.cos(l.halfAngle * Math.PI / 180);
    const dl = (2 * k1 * t - t * t) / (2 * k1 * (1 - c) - 2 * t);
    if (!(dl > 0)) throw new Error('tracedGlass: a lune is too thick for its half-angle');
    return { ...l, k1, r2: k1 + dl - t, c1: [a[0] * tight, a[1] * tight], c2: [a[0] * (tight - dl), a[1] * (tight - dl)] };
  });
  const spots = (cfg.spots ?? []).map((sp) => {
    const a = unit(sp.dir), tx = -rx * a[1], ty = ry * a[0], tl = Math.hypot(tx, ty);
    return { ...sp, px: cx + a[0] * rx * (1 - sp.in), py: cy + a[1] * ry * (1 - sp.in), tx: tx / tl, ty: ty / tl };
  });
  const C = cfg.contact, V = cfg.vignette, tint = cfg.tint ?? [255, 255, 255];
  const reach = Math.max(C.to, V.to, ...bands.map((b) => b.at + b.thick + b.edge), ...washes.map((s) => s.at + s.depth)) + 2;
  const out = { data: Buffer.alloc(w * h * 4), w, h };
  for (let p = 0; p < w * h; p++) {
    if (!o.open[p]) continue;
    const d = o.dist[p] * k;
    if (d > reach) continue;
    const x = p % w, y = (p - x) / w;
    let nx = (x - cx) / (rx * rx), ny = (y - cy) / (ry * ry);
    const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
    const lit = nx * light[0] + ny * light[1];
    // blacks
    let kb = d < C.to ? C.alpha * (1 - d / C.to) ** C.falloff : 0;
    if (d < V.to) kb = 1 - (1 - kb) * (1 - Math.min(1, V.alpha * (1 + V.bias * -lit)) * (1 - d / V.to) ** V.falloff);
    const kbStill = kb; // contact + vignette: the part that never moves
    if (part === 'sheen') kb = 0;
    // whites, screened together
    let keep = 1, tr = 0, tg = 0, tb = 0, tw = 0;
    const add = (al, t = tint) => { keep *= 1 - al; tr += al * t[0]; tg += al * t[1]; tb += al * t[2]; tw += al; };
    for (const b of bands) {
      const wgt = sstep(b.from, b.full, nx * b.dir[0] + ny * b.dir[1]);
      if (wgt <= 0) continue;
      // `taper: false` keeps the full thickness to its ends (a glint cut off by `from`..`full`), else it thins to points
      const half = b.thick * (b.taper === false ? 1 : wgt) / 2, mid = b.at + b.thick / 2;
      const a = Math.max(0, Math.min(1, (half - Math.abs(d - mid)) / b.edge + 0.5));
      add(b.alpha * a * (b.taper === false ? wgt : Math.min(1, wgt * 3)), b.tint);
    }
    for (const s of washes) {
      const wgt = sstep(s.from, s.full, nx * s.dir[0] + ny * s.dir[1]);
      if (wgt <= 0 || d < s.at - s.edge) continue;
      const outer = Math.min(1, (d - (s.at - s.edge)) / s.edge);
      const inner = d > s.at ? Math.max(0, 1 - (d - s.at) / (s.depth * (s.taper ? wgt : 1))) ** s.fade : 1;
      add(s.alpha * wgt * outer * inner, s.tint);
    }
    if (lunes.length) {
      const u = (x - cx) / rx, v = (y - cy) / ry;
      for (const l of lunes) {
        const f1 = (l.k1 - Math.hypot(u - l.c1[0], v - l.c1[1])) * rm; // px inside the outer edge
        if (f1 <= 0) continue;
        const f2 = (Math.hypot(u - l.c2[0], v - l.c2[1]) - l.r2) * rm;  // px outside the inner edge
        if (f2 > 0) add(l.alpha * Math.min(1, f1 / l.edge) * Math.min(1, f2 / (l.thick * l.fade)) ** (l.gamma ?? 1), l.tint);
        else if (l.shade && f2 > -l.shadePx) kb = 1 - (1 - kb) * (1 - l.shade * (1 + f2 / l.shadePx) * Math.min(1, f1 / l.edge));
      }
    }
    for (const sp of spots) {
      const ex = x - sp.px, ey = y - sp.py;
      const along = (ex * sp.tx + ey * sp.ty) / sp.len, across = (-ex * sp.ty + ey * sp.tx) / sp.wid;
      const q = Math.abs(along) ** (sp.power ?? 4) + Math.abs(across) ** (sp.power ?? 4); // power 4 = a soft-cornered window, 2 = an oval
      if (q < 1) add(sp.alpha * Math.min(1, (1 - q ** (1 / (sp.power ?? 4))) * Math.min(sp.len, sp.wid) / sp.edge), sp.tint);
    }
    if (part === 'dark') { keep = 1; kb = kbStill; }
    const kw = 1 - keep;
    const a = kw + kb * (1 - kw);
    if (a <= 0) continue;
    const f = kw / a; // share of the pixel that is white
    const q = tw > 0 ? f / tw : 0; // each white layer's own tint, weighted by how much of the white it is
    out.data[p * 4] = Math.round(tr * q); out.data[p * 4 + 1] = Math.round(tg * q); out.data[p * 4 + 2] = Math.round(tb * q);
    out.data[p * 4 + 3] = Math.min(255, Math.round(a * 255));
  }
  return out;
}
