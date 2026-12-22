// RISE, the standing look (owner 2026-12-22: "today amplified soft is great. let's build that"). THE AUTHORED SOURCE of the
// `rise*` pictures: mist drifting through the painting, a steady ring round it, soft mist seeping out past the frame. A pure
// function of loop time, in CONCEPT PIXELS from the card's centre (a minion frame is 190 wide), at the picked strength (soft).
// `rise-bake.mjs` paints one loop of it. The death and the return that go with it are packages/ui/src/riseReturn/.
//
// THE LOOP CLOSES because every period below divides LOOP: a puff that takes 4 s crosses three times, one that takes 6 s twice.
// Nothing here pulses: the ring's light moves by a twentieth either way, once every 6 s.
export const LOOP = 12000; // ms
/** The approved strength. */
export const SOFT = 0.62;
/** Five steps, dark to hot. The return's own copies are in packages/ui/src/riseReturn/riseDraw.ts (kwfx.test.ts compares them). */
export const RISE_RAMPS = {
  rise: ['#01181c', '#06706c', '#1fd6b4', '#8dffe6', '#f2fffb'],
  'rise-blue': ['#040f33', '#0c4fc8', '#2f9dff', '#a8dcff', '#f6fbff'],
  'rise-red': ['#260305', '#981016', '#ff3a34', '#ffa88e', '#fff1ea'],
};

const TAU = Math.PI * 2, PI = Math.PI;
const clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), lerp = (a, b, t) => a + (b - a) * t;
const sst = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const rnd = (n) => { let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967296; };
const R = (a, b) => rnd(a * 7919 + b * 104729 + 17);
const phase = (t, L, at) => { const p = (t / L + at) % 1; return p < 0 ? p + 1 : p; };

/** Slow noise for the light running along a ribbon: tiling, already soft. */
const NN = 64;
const NOISE = (() => {
  const g = [8, 16].map((per, k) => ({ per, v: Float32Array.from({ length: per * per }, (_, i) => R(i, k + 1)) }));
  const out = new Float32Array(NN * NN); let lo = 9, hi = -9;
  for (let y = 0; y < NN; y++) for (let x = 0; x < NN; x++) {
    let s = 0;
    g.forEach(({ per, v }, k) => {
      const gx = (x * per) / NN, gy = (y * per) / NN, xi = gx | 0, yi = gy | 0, fx = sst(0, 1, gx - xi), fy = sst(0, 1, gy - yi);
      const at = (i, j) => v[((yi + j) % per) * per + ((xi + i) % per)];
      s += lerp(lerp(at(0, 0), at(1, 0), fx), lerp(at(0, 1), at(1, 1), fx), fy) * (k ? 0.22 : 0.55);
    });
    out[y * NN + x] = s; lo = Math.min(lo, s); hi = Math.max(hi, s);
  }
  return out.map((v) => lerp(0.08, 0.92, (v - lo) / (hi - lo)));
})();
const noise = (u, v) => {
  const x = (u - Math.floor(u)) * NN, y = (v - Math.floor(v)) * NN, xi = x | 0, yi = y | 0, fx = x - xi, fy = y - yi;
  const at = (i, j) => NOISE[((yi + j) % NN) * NN + ((xi + i) % NN)];
  return lerp(lerp(at(0, 0), at(1, 0), fx), lerp(at(0, 1), at(1, 1), fx), fy);
};

/** A painter for one colour. `px` = picture pixels per concept pixel; the picture is w x h with the card's centre in its middle. */
export function risePainter(ramp, w, h, px, cardMask) {
  const C = ramp.map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255));
  const LUT = new Float32Array(1024 * 3);
  for (let i = 0; i < 1024; i++) { const v = (i / 1023) * 4, k = Math.min(3, v | 0), f = sst(0, 1, v - k); for (let j = 0; j < 3; j++) LUT[i * 3 + j] = lerp(C[k][j], C[k + 1][j], f); }
  const under = new Float32Array(w * h * 4), over = new Float32Array(w * h * 4);
  const put = (L, o, heat, a, add) => {
    const l = Math.round(clamp(heat) * 1023) * 3, keep = 1 - a * (1 - add);
    L[o] = LUT[l] * a + L[o] * keep; L[o + 1] = LUT[l + 1] * a + L[o + 1] * keep; L[o + 2] = LUT[l + 2] * a + L[o + 2] * keep; L[o + 3] = a * (1 - add) + L[o + 3] * keep;
  };
  const glow = (L, x, y, rx, ry, heat, al, add) => {
    if (al <= 0.002) return;
    const cx = w / 2 + x * px, cy = h / 2 + y * px, RX = rx * px, RY = ry * px;
    for (let j = Math.max(0, Math.floor(cy - RY)); j < Math.min(h, cy + RY); j++) for (let i = Math.max(0, Math.floor(cx - RX)); i < Math.min(w, cx + RX); i++) {
      const d2 = ((i + 0.5 - cx) / RX) ** 2 + ((j + 0.5 - cy) / RY) ** 2;
      if (d2 >= 1) continue;
      put(L, (j * w + i) * 4, heat, Math.exp(-d2 * 4.2) * (1 - sst(0.7, 1, Math.sqrt(d2))) * al, add);
    }
  };
  /** A soft band of light through `pts` ([x, y, half width, along]), with a slow shimmer running along it. */
  const silk = (L, pts, al, heat, add, seed, run) => {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const p of pts) { x0 = Math.min(x0, p[0] - p[2]); x1 = Math.max(x1, p[0] + p[2]); y0 = Math.min(y0, p[1] - p[2]); y1 = Math.max(y1, p[1] + p[2]); }
    const s1 = (seed * 7.13) % 1, s2 = (seed * 3.71) % 1;
    for (let j = Math.max(0, Math.floor(h / 2 + y0 * px)); j < Math.min(h, h / 2 + y1 * px); j++) for (let i = Math.max(0, Math.floor(w / 2 + x0 * px)); i < Math.min(w, w / 2 + x1 * px); i++) {
      const X = (i + 0.5 - w / 2) / px, Y = (j + 0.5 - h / 2) / px;
      let best = 9, along = 0, across = 0;
      for (let k = 1; k < pts.length; k++) {
        const a = pts[k - 1], b = pts[k], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1, u = clamp(((X - a[0]) * dx + (Y - a[1]) * dy) / l2);
        const half = lerp(a[2], b[2], u), q = Math.hypot(X - a[0] - dx * u, Y - a[1] - dy * u) / Math.max(half, 0.01);
        if (q < best) { best = q; along = lerp(a[3], b[3], u); across = q * Math.sign((X - a[0]) * dy - (Y - a[1]) * dx || 1); }
      }
      if (best >= 1) continue;
      const n = noise(along * 0.48 - run, across * 0.11 + s1), m = noise(along * 0.75 - run, across * 0.17 + s2), ca = clamp(1 - Math.abs(n + m - 1) * 1.3) ** 2.6;
      const I = Math.exp(-best * best * 3.2) * (1 - sst(0.55, 1, best)) * (0.46 + 0.5 * ca);
      // it thins out before the ring by fading, never by narrowing: a pinched ribbon ends in a hard point
      const inside = 1 - sst(0.6, 1, Math.hypot(X / 76, (Y - 4) / 99));
      put(L, (j * w + i) * 4, 0.3 + 0.25 * heat + 0.5 * I, clamp(I * 1.15) * sst(0, 0.4, along) * (1 - sst(0.6, 1, along)) * inside * al, add);
    }
  };
  // The ring never moves, so its shape is worked out once.
  const ring = new Float32Array(w * h * 2);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const X = (i + 0.5 - w / 2) / px - 1.3, Y = (j + 0.5 - h / 2) / px - 4.7, r = Math.hypot(X / 75.7, Y / 98.4), o = (j * w + i) * 2;
    ring[o] = r > 1.6 ? 0 : r < 1 ? sst(0.45, 1, r) ** 1.7 * 0.9 + 0.05 : Math.exp(-(((r - 1) / 0.13) ** 2)) * 0.95;
    ring[o + 1] = Math.exp(-(((r - 1) / 0.045) ** 2));
  }

  /** The look at `t` ms, as straight (not premultiplied) RGBA bytes. */
  return (t) => {
    under.fill(0); over.fill(0);
    const q = SOFT;
    // under the card: a halo, and mist seeping out past the frame, flat on the table
    glow(under, 0, 0, 90 * 1.42 * 1.25, 108 * 1.42 * 1.25, 0.46, 0.72 * q, 0.6);
    for (let z = 0; z < 22; z++) {
      const p = phase(t, z % 3 ? 4000 : 6000, R(z, 21)), a = ((z + 0.7 * R(z, 22)) / 22) * TAU + 0.35 * p, far = 1 + 0.2 * p, r = (26 + 18 * R(z, 24)) * (1 + 0.5 * p);
      glow(under, Math.cos(a) * 92 * far, 4 + Math.sin(a) * 112 * far, r, r, 0.5, 0.3 * q * Math.sin(PI * p), 0.3);
    }
    // over the painting: mist drifting through it, thin over the middle of the ring's edge so no puff is cut
    for (let z = 0; z < 24; z++) {
      const p = phase(t, R(z, 3) < 0.45 ? 4000 : 6000, R(z, 1)), x = (R(z, 2) - 0.5) * 150 + 14 * Math.sin(p * 5 + z * 2.1), y = lerp(108, -112, p), r = 20 + 22 * R(z, 5);
      const v = (1 - sst(0.66, 1.05, Math.hypot(x / 76, y / 99))) * Math.sin(PI * p) ** 0.6;
      glow(over, x, 4 + y, r, r * 1.3, 0.5 + 0.2 * R(z, 7), q * v * 0.66, 0.25);
    }
    for (let z = 0; z < 5; z++) {
      const p = phase(t, 6000, (z + R(z, 11) * 0.5) / 5), x0 = ((z % 3) - 1) * 40 + (R(z, 12) - 0.5) * 26, pts = [];
      for (let i = 0; i <= 18; i++) {
        const v = i / 18, y = lerp(120, -120, p) + (v - 0.5) * 120, x = x0 + 17 * Math.sin(v * 4.2 + p * 6 + z * 1.9);
        pts.push([x, 4 + y, 24 * Math.sin(PI * v) + 0.6, v]);
      }
      silk(over, pts, 0.8 * q * Math.sin(PI * p) ** 0.5, 0.72, 0.45, z * 0.17, t / LOOP);
    }
    const br = 0.88 * q * (0.95 + 0.05 * Math.sin((t / 6000) * TAU));
    const out = new Uint8Array(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      const o = i * 4, a = ring[i * 2] * br, k = ring[i * 2 + 1], keep = 1 - a;
      for (let c = 0; c < 3; c++) over[o + c] = lerp(C[2][c], C[3][c], k) * a + over[o + c] * keep;
      over[o + 3] = a + over[o + 3] * keep;
      // one picture: what lies under the card shows only where the card is not
      const see = (1 - over[o + 3]) * (1 - cardMask[i]);
      const r = over[o] + under[o] * see, g = over[o + 1] + under[o + 1] * see, b = over[o + 2] + under[o + 2] * see;
      const al = Math.min(1, Math.max(over[o + 3] + under[o + 3] * see, r, g, b)); // added light needs enough alpha to carry it
      if (al > 0) { out[o] = Math.min(255, (r / al) * 255 + 0.5); out[o + 1] = Math.min(255, (g / al) * 255 + 0.5); out[o + 2] = Math.min(255, (b / al) * 255 + 0.5); }
      out[o + 3] = al * 255 + 0.5;
    }
    return out;
  };
}
