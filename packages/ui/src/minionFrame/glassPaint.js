/**
 * The GLASS paint for the oval minion ring (highlights and shadow following the ring's opening). Pure JavaScript with
 * no Node or DOM calls, because TWO callers run it: the frame build (scripts/frames/shadow.mjs `tracedGlass`, which
 * bakes shadow-<metal>.webp) and the DEV Glass Edge tuner (glassEdge.ts), which repaints it live in the browser.
 * The recipe's layers are documented on `tracedGlass`.
 */

/** Distance in pixels from each open pixel to the nearest closed one (two-pass 3-4 chamfer); 0 outside the opening. */
export function distOf(open, w, h) {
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
  return d;
}

/**
 * Paint the recipe `cfg` (minionFrames.json `minionGlass`) for an opening. `o` = { open, dist, x0, x1, y0, y1 } as
 * `openingOf` returns it; `k` = ring pixels per image pixel. Returns raw RGBA, { data, w, h }.
 */
export function paintGlass(o, w, h, k, cfg) {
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
  const out = { data: new Uint8ClampedArray(w * h * 4), w, h };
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
    // whites, screened together
    let keep = 1, tr = 0, tg = 0, tb = 0, tw = 0;
    const add = (al, t = tint) => { keep *= 1 - al; tr += al * t[0]; tg += al * t[1]; tb += al * t[2]; tw += al; };
    for (const b of bands) {
      const wgt = sstep(b.from, b.full, nx * b.dir[0] + ny * b.dir[1]);
      if (wgt <= 0) continue;
      // `taper: false` keeps the full thickness to its ends (a glint cut off by `from`..`full`), else it thins to points
      const half = b.thick * (b.taper === false ? 1 : wgt) / 2, mid = b.at + b.thick / 2;
      // eased, not a straight ramp: a straight ramp's two corners read as faint hard lines (owner 2026-12-09)
      const lin = Math.max(0, Math.min(1, (half - Math.abs(d - mid)) / b.edge + 0.5));
      const a = lin * lin * (3 - 2 * lin);
      const al = b.alpha * a * (b.taper === false ? wgt : Math.min(1, wgt * 3));
      // `dark: true` = a shade band (the far side of a bevel) instead of a highlight
      if (b.dark) kb = 1 - (1 - kb) * (1 - al); else add(al, b.tint);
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

/**
 * The tuner's four plain controls applied to a recipe, returning a new recipe:
 *   angle      where the light comes from, degrees from straight up (negative = from the left). The hard highlights
 *              sit on the rim facing the light and on the rim opposite it.
 *   intensity  multiplies every highlight's strength
 *   darkness   multiplies every shadow layer's strength
 *   reach      how far in from the ring the soft shadow runs, ring pixels
 */
export function applyGlassLook(cfg, look) {
  const a = look.angle * Math.PI / 180, lx = Math.sin(a), ly = -Math.cos(a);
  const cap = (v) => Math.max(0, Math.min(1, v));
  return {
    ...cfg,
    light: [lx, ly],
    contact: { ...cfg.contact, alpha: cap(cfg.contact.alpha * look.darkness) },
    vignette: { ...cfg.vignette, alpha: cap(cfg.vignette.alpha * look.darkness), to: look.reach },
    bands: (cfg.bands ?? []).map((b) => {
      if (b.dark) return { ...b, alpha: cap(b.alpha * look.darkness) };
      const lit = { ...b, alpha: cap(b.alpha * look.intensity) };
      // a band limited to one side of the ring (`from` >= 0) is a directional highlight: turn it with the light
      if (b.from >= 0) { const s = b.dir[0] * cfg.light[0] + b.dir[1] * cfg.light[1] >= 0 ? 1 : -1; lit.dir = [s * lx, s * ly]; }
      return lit;
    }),
  };
}
