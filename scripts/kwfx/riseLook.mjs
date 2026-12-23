// RISE, the standing look: "Two Souls, vapor" (owner 2026-12-22: "two souls, vapor is perfect. build that for rise"). THE AUTHORED
// SOURCE of the `rise*` pictures: two souls half a lap apart pass slowly round the rim, and each leaves small torn puffs of vapor
// that stay where they were left, spread and are gone. A faint glow lifts over the painting, and a ghost lies behind the card. A pure
// function of loop time, in CONCEPT PIXELS from the card's centre (a minion frame is 190 wide), at the picked strength (soft).
// `rise-bake.mjs` paints one loop of it. The death and the return that go with it are packages/ui/src/riseReturn/.
//
// THE LOOP CLOSES because the picture repeats every half lap: after LOOP ms each soul stands exactly where the other one was, over
// the same puffs. The lifting glow takes LOOP to cross, and the ghost's light swings out and back once. Nothing pulses.
export const LOOP = 6000; // ms, half a lap
const LAP = 2 * LOOP;
/** The approved strength. */
export const SOFT = 0.62;
/** Five steps, dark to hot. The return's own copies are in packages/ui/src/riseReturn/riseDraw.ts (kwfx.test.ts compares them). */
export const RISE_RAMPS = {
  rise: ['#01181c', '#06706c', '#1fd6b4', '#8dffe6', '#f2fffb'],
  'rise-blue': ['#040f33', '#0c4fc8', '#2f9dff', '#a8dcff', '#f6fbff'],
  'rise-red': ['#260305', '#981016', '#ff3a34', '#ffa88e', '#fff1ea'],
};
/** The two layers of vapor each soul leaves: broad breath, and finer threads inside it. */
const VAPOR = [
  { n: 110, sd: 11, life: 6000, al: 0.62, size: 19, gap: 0.22, far: 0.17, head: true },
  { n: 84, sd: 41, life: 4200, al: 0.6, size: 9, gap: 0.34, far: 0.12, head: false },
];
/** What a keyword's look may change (Execute wears the same two souls: executeLook.mjs). `path`: the souls' path in rim radii, pulled in to hug the
 *  frame; `rim`, `lift`, `ghost`, `ghostSize`: how strong the light rim, the lifting glow and the ghost behind the card are, and how large
 *  that is; `sharp`: each soul has a bright drop at its head; `line`: a still line of light on the frame, [ramp, alpha]. */
const RISE_LOOK = { vapor: VAPOR, path: 0.95 - 0.075, rim: 0.5, lift: 1, ghost: 0.36, ghostSize: [98.12, 118.19], sharp: false, line: null };
export { VAPOR as RISE_VAPOR };
/** What the picture usually lies on. Some of this light is ADDED, which a picture with plain alpha can only match over a known
 *  colour: the board outside the card, a middling painting inside it. */
const TABLE = [0.735, 0.59, 0.51], PAINTING = [0.5, 0.42, 0.39];
/** The light rim takes its shading from each painting in the concept. One picture serves every card, so it takes the average. */
const RIM_LIGHT = 0.39;

const TAU = Math.PI * 2, PI = Math.PI;
const clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), lerp = (a, b, t) => a + (b - a) * t;
const sst = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mod = (a, b) => ((a % b) + b) % b, eOut = (x) => 1 - (1 - x) ** 3;
const rnd = (n) => { let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967296; };
const R = (a, b) => rnd(a * 7919 + b * 104729 + 17);
const oval = (a, r) => [Math.cos(a) * 92 * r, 4 + Math.sin(a) * 112 * r];

/** Tiling noise, four octaves: it tears the vapor. */
const NN = 256;
const NOISE = (() => {
  const oct = [8, 16, 32, 64].map((per, k) => ({ per, v: Float32Array.from({ length: per * per }, (_, i) => R(i, k + 1)) }));
  const f = new Float32Array(NN * NN); let lo = 9, hi = -9;
  for (let y = 0; y < NN; y++) for (let x = 0; x < NN; x++) {
    let s = 0, a = 0.55;
    for (const { per, v } of oct) {
      const gx = (x * per) / NN, gy = (y * per) / NN, xi = gx | 0, yi = gy | 0, fx = sst(0, 1, gx - xi), fy = sst(0, 1, gy - yi);
      const at = (i, j) => v[((yi + j) % per) * per + ((xi + i) % per)];
      s += lerp(lerp(at(0, 0), at(1, 0), fx), lerp(at(0, 1), at(1, 1), fx), fy) * a; a *= 0.4;
    }
    f[y * NN + x] = s; lo = Math.min(lo, s); hi = Math.max(hi, s);
  }
  return f.map((v) => clamp(((v - lo) / (hi - lo)) * 1.12 - 0.06));
})();
const noise = (u, v) => {
  const x = (u - Math.floor(u)) * NN - 0.5 + NN, y = (v - Math.floor(v)) * NN - 0.5 + NN, xi = x | 0, yi = y | 0, fx = x - xi, fy = y - yi;
  const a = (yi % NN) * NN, b = ((yi + 1) % NN) * NN, i = xi % NN, j = (xi + 1) % NN;
  return lerp(lerp(NOISE[a + i], NOISE[a + j], fx), lerp(NOISE[b + i], NOISE[b + j], fx), fy);
};

/** A painter for one colour. `px` = picture pixels per concept pixel; the picture is w x h with the card's centre in its middle. */
export function risePainter(ramp, w, h, px, cardMask, look = RISE_LOOK) {
  const PATH = look.path;
  const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255), C = ramp.map(rgb);
  const LUT = new Float32Array(1024 * 3);
  for (let i = 0; i < 1024; i++) { const v = (i / 1023) * 4, k = Math.min(3, v | 0), f = sst(0, 1, v - k); for (let j = 0; j < 3; j++) LUT[i * 3 + j] = lerp(C[k][j], C[k + 1][j], f); }
  const under = new Float32Array(w * h * 4), over = new Float32Array(w * h * 4);
  const behind = new Float32Array(w * h * 3); // what each pixel lies on
  for (let i = 0; i < w * h; i++) for (let c = 0; c < 3; c++) behind[i * 3 + c] = lerp(TABLE[c], PAINTING[c], cardMask[i]);
  /** One dab of light. `add` 0 covers what is below it, 1 only adds to it. Each dab is rounded as an 8-bit screen would keep it: the
   *  faintest of the many overlapping dabs round away, which is how the approved look was seen, and without it the vapor is a fifth brighter. */
  const put = (L, o, heat, a, add) => putIn(L, o, LUT, Math.round(clamp(heat) * 1023) * 3, a, add);
  const putIn = (L, o, from, l, a, add) => {
    const keep = 1 - a * (1 - add), had = 1 - L[o + 3];
    for (let c = 0; c < 3; c++) {
      const b = behind[(o / 4) * 3 + c], was = Math.round((L[o + c] + b * had) * 255) / 255;
      L[o + c] = Math.round((from[l + c] * a + was * keep) * 255) / 255 - b * had * keep;
    }
    L[o + 3] = 1 - had * keep;
  };
  const glow = (L, x, y, rx, ry, heat, al, add) => {
    if (al <= 0.003) return;
    const cx = w / 2 + x * px, cy = h / 2 + y * px, RX = rx * px, RY = ry * px;
    for (let j = Math.max(0, Math.floor(cy - RY)); j < Math.min(h, cy + RY); j++) for (let i = Math.max(0, Math.floor(cx - RX)); i < Math.min(w, cx + RX); i++) {
      const d2 = ((i + 0.5 - cx) / RX) ** 2 + ((j + 0.5 - cy) / RY) ** 2;
      if (d2 >= 1) continue;
      put(L, (j * w + i) * 4, heat, Math.exp(-d2 * 4.2) * (1 - sst(0.7, 1, Math.sqrt(d2))) * al, add);
    }
  };
  /** One torn puff, `hw` x `hh` in half sizes, turned by `rot`; `thin` eats it away. */
  const puff = (L, x, y, hw, hh, rot, heat, al, add, seed, thin, run) => {
    if (al <= 0.003) return;
    const c = Math.cos(rot), s = Math.sin(rot), cx = w / 2 + x * px, cy = h / 2 + y * px, bx = Math.hypot(hw * c, hh * s) * px, by = Math.hypot(hw * s, hh * c) * px;
    const s1 = (seed * 7.13) % 1, s2 = (seed * 3.71) % 1;
    for (let j = Math.max(0, Math.floor(cy - by)); j < Math.min(h, cy + by); j++) for (let i = Math.max(0, Math.floor(cx - bx)); i < Math.min(w, cx + bx); i++) {
      const X = (i + 0.5 - cx) / px, Y = (j + 0.5 - cy) / px, u = (X * c + Y * s) / hw, v = (Y * c - X * s) / hh, d = Math.hypot(u, v);
      if (d >= 1) continue;
      const n = noise(u * 0.15 + s1 - run * 0.012, v * 0.15 + s2) * 0.68 + noise(u * 0.36 + s1 * 1.7 - run * 0.02, v * 0.36 + s2 * 1.7 + run * 0.006) * 0.32;
      const k = (1 - d) * 1.1 + (n - 0.5) * 1.9 - thin * 1.2;
      put(L, (j * w + i) * 4, heat * 0.5 + 0.34 * k + 0.5 * (n - 0.5), sst(0.02, 0.95, k) * (1 - sst(0.55, 1, d)) * al, add);
    }
  };
  // The light rim never moves, so it is worked out once: [heat, alpha].
  const rim = new Float32Array(w * h * 2);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const dx = ((i + 0.5 - w / 2) / px - 1.3) / 75, dy = ((j + 0.5 - h / 2) / px - 4.7) / 98, r = Math.hypot(dx, dy), an = Math.atan2(dy, dx), o = (j * w + i) * 2;
    const wob = 0.05 * Math.sin(an * 5 + 1) + 0.035 * Math.sin(an * 11 + 2);
    rim[o] = clamp(0.12 + 0.62 * RIM_LIGHT + 0.14 * sst(0.8, 1, r)); rim[o + 1] = sst(0.6 + wob, 0.9 + wob, r) * (1 - sst(0.955, 0.985, r));
  }
  /** The ghost lying behind the card: an even shape whose light drifts. `fl` = how far it has drifted. */
  const ghost = (fl, al) => {
    const [GW, GH] = look.ghostSize; // half sizes
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const X = (i + 0.5 - w / 2) / px, Y = (j + 0.5 - h / 2) / px - 4, u = X / GW / 2 + 0.5, v = Y / GH / 2 + 0.5;
      if (cardMask[j * w + i] === 1 || u < 0 || u > 1 || v < 0 || v > 1) continue;
      const qx = u + (noise(u * 0.5, v * 0.5 - fl) - 0.5) * 0.035, qy = v + (noise(u * 0.5 - fl, v * 0.5 + 0.4) - 0.5) * 0.035;
      const r = Math.hypot((qx - 0.5) / 0.4867, (qy - 0.5) / 0.4889), body = 1 - sst(0.68, 1, r), wide = 1 - sst(0.6, 1.08, r), wider = 1 - sst(0.5, 1.16, r);
      const edge = body * (1 - sst(0.35, 0.98, wide)), light = 0.158 + edge * 0.75 + (noise(u * 0.6, v * 0.6 + fl) - 0.5) * 0.35;
      const a = (body * clamp(0.2 + light * 0.95) + 0.38 * wider * (1 - body)) * al * sst(0, 0.06, u) * sst(0, 0.06, v) * sst(0, 0.06, 1 - u) * sst(0, 0.06, 1 - v);
      put(under, (j * w + i) * 4, 0.7 * 0.42 + light * 0.62, a, 0.3);
    }
  };
  /** A soul's bright head: a small drop that tapers off at once, well short of the vapor behind it. `t0`: ms along the lap. */
  const drop = (t0, al) => {
    const N = 24, on = Math.min(1, al * 2.3), P = [], r = PATH + 0.02, [hx, hy] = oval(((t0 - 150) / LAP) * TAU, r);
    for (let i = 0; i <= N; i++) { const v = i / N, [x, y] = oval(((t0 - 900 * (1 - v)) / LAP) * TAU, r); P.push([x, y, Math.max(3, 15 * v ** 1.3 * Math.sqrt(Math.max(0, 1 - (Math.max(0, v - 0.62) / 0.38) ** 2))), sst(0, 0.5, v)]); }
    glow(over, hx, hy, 27, 27, 0.62, al * 0.8, 0.7);
    const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]), run = 0.55 + 0.75 * sst(0.45, 0.75, noise(0.025, 0.074));
    for (let j = Math.max(0, Math.floor(h / 2 + (Math.min(...ys) - 16) * px)); j < Math.min(h, h / 2 + (Math.max(...ys) + 16) * px); j++) for (let i = Math.max(0, Math.floor(w / 2 + (Math.min(...xs) - 16) * px)); i < Math.min(w, w / 2 + (Math.max(...xs) + 16) * px); i++) {
      const X = (i + 0.5 - w / 2) / px, Y = (j + 0.5 - h / 2) / px;
      let y = 1, fade = 0;
      for (let k = 0; k < N; k++) {
        const [ax, ay, aw, aa] = P[k], [bx, by, bw, ba] = P[k + 1], ex = bx - ax, ey = by - ay, u = ((X - ax) * ex + (Y - ay) * ey) / (ex * ex + ey * ey);
        if (u < 0 || u > 1) continue;
        const d = Math.hypot(X - ax - ex * u, Y - ay - ey * u) / lerp(aw, bw, u);
        if (d < y) { y = d; fade = lerp(aa, ba, u); }
      }
      if (y >= 1) continue;
      const core = Math.exp(-y * y * 26), halo = Math.exp(-y * y * 4.5) * (1 - sst(0.6, 1, y));
      put(over, (j * w + i) * 4, 0.55 + 0.45 * core * run, Math.min(1, (core + halo * 0.42) * run) * on * fade, 0.25);
    }
    glow(over, hx, hy, 11, 11, 1, on, 0.1); glow(over, hx, hy, 7.5, 7.5, 1, on, 0.1);
  };
  // The still line on the frame, worked out once: its colour and alpha.
  const line = look.line && new Float32Array(w * h * 4);
  if (line) {
    const [warm, hot] = [rgb(look.line[0][2]), rgb(look.line[0][3])], near = 4; // it is thinner than a picture pixel, so each one takes the average of 16 places
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      let sum = 0, o = (j * w + i) * 4;
      for (let sy = 0; sy < near; sy++) for (let sx = 0; sx < near; sx++) {
        const r = Math.hypot(((i + (sx + 0.5) / near - w / 2) / px - 1.3) / ((150 / 420) * 212), ((j + (sy + 0.5) / near - h / 2) / px - 4.7) / ((194 / 540) * 274));
        const soft = Math.exp(-(((r - 0.985) / (r < 0.985 ? 0.115 : 0.05)) ** 2)), core = Math.exp(-(((r - 0.985) / 0.022) ** 2)), a = clamp(0.62 * soft + 0.38 * core);
        for (let c = 0; c < 3; c++) line[o + c] += lerp(warm[c], hot[c], core) * a;
        sum += a;
      }
      for (let c = 0; c < 3; c++) line[o + c] /= Math.max(1e-6, sum);
      line[o + 3] = (sum / near ** 2) * look.line[1];
    }
  }
  /** The vapor both souls have left by `t`, oldest first where two lie on one spot, so the order is the same after half a lap. */
  const vapor = (t) => {
    for (const { n, sd, life, al, size, gap, far, head } of look.vapor) {
      for (let z = 0; z < n; z++) {
        const along = (z + 0.8 * R(z, sd + 2)) / n;
        const thick = sst(gap, gap + 0.42, 0.5 + 0.26 * Math.sin((z / n) * TAU * 3 + sd) + 0.24 * Math.sin((z / n) * TAU * 7 + sd * 2.3) + 0.3 * (R(z, sd) - 0.5));
        if (thick < 0.03) continue;
        const L = life * (0.55 + 0.75 * R(z, sd + 1)), near = mod(t - along * LAP, LOOP);
        for (const age of [near + LOOP, near]) {
          if (age >= L) continue;
          const p = age / L, a = along * TAU, out = R(z, sd + 3) < 0.72 ? 1 : -0.35;
          const [x, y] = oval(a + 0.1 * (R(z, sd + 6) - 0.6) * eOut(p), PATH + 0.06 * (R(z, sd + 4) - 0.5) + far * out * eOut(p) * (0.4 + 0.9 * R(z, sd + 5)));
          const s = size * (0.7 + 0.7 * R(z, sd + 7)) * (0.55 + 0.95 * eOut(p)), tan = Math.atan2(112 * Math.cos(a), -92 * Math.sin(a));
          const v = al * SOFT * thick * (0.35 + 1.1 * R(z, sd + 10) * R(z, sd + 11)) * sst(0, 0.2, p) * (1 - p) ** 1.35;
          puff(over, x, y, s * (2.3 - 0.5 * p), s * (0.62 + 0.5 * p), tan + (R(z, sd + 8) - 0.5) * (0.7 + 1.1 * p), 0.62, v, 0.6, R(z, sd + 9), 0.1 + 0.6 * p, p * 7 + z);
          glow(over, x, y, s * 1.9, s * 1.2, 0.48, v * 0.3, 0.6);
        }
      }
      if (head) for (const at of [0, 0.5]) { const [x, y] = oval((mod(t, LOOP) / LAP + at) * TAU, PATH + 0.02); if (look.sharp) drop(mod(t, LOOP) + at * LAP, al * SOFT); glow(over, x, y, 34, 30, 0.55, 0.4 * al * SOFT, 0.7); }
    }
  };

  /** The look at `t` ms, as straight (not premultiplied) RGBA bytes. */
  return (t) => {
    under.fill(0); over.fill(0);
    glow(under, 0, 0, 90 * 1.26 * 1.25, 108 * 1.26 * 1.25, 0.36, 0.34 * SOFT * look.ghost, 0.6);
    ghost(0.06 * Math.sin((t / LOOP) * TAU), look.ghost * SOFT);
    for (let i = 0; i < w * h; i++) put(over, i * 4, rim[i * 2], rim[i * 2 + 1] * look.rim * SOFT, 0);
    // a broad, even glow lifting over the painting: overlapping, so there is never a wisp to see
    for (let z = 0; z < 18; z++) {
      const p = mod(t + (z / 18) * LOOP, LOOP) / LOOP, x = (((z * 7) % 18) / 17 - 0.5) * 122 + 9 * Math.sin(p * TAU + z * 2.1), y = lerp(104, -108, p);
      glow(over, x, 4 + y, 40 + 12 * R(z, 5), 50 + 14 * R(z, 6), 0.56, look.lift * SOFT * 0.38 * (0.35 + 1.3 * R(z, 8)) * (1 - sst(0.55, 1.02, Math.hypot(x / 76, y / 99))) * Math.sin(PI * p) ** 0.8, 0.45);
    }
    if (line) for (let i = 0; i < w * h; i++) if (line[i * 4 + 3] > 0.003) putIn(over, i * 4, line, i * 4, line[i * 4 + 3], 0);
    vapor(t);
    const out = new Uint8Array(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      const o = i * 4, see = (1 - over[o + 3]) * (1 - cardMask[i]); // one picture: what lies under the card shows only where the card is not
      const low = over[o + 3] + under[o + 3] * see, L = [0, 1, 2].map((c) => over[o + c] + under[o + c] * see), B = behind.subarray(i * 3, i * 3 + 3);
      let al = low;
      for (let c = 0; c < 3; c++) al = Math.max(al, (L[c] - B[c] * low) / (1 - B[c]));
      al = Math.min(1, al);
      if (al > 0) for (let c = 0; c < 3; c++) out[o + c] = Math.round(255 * clamp((L[c] + B[c] * (al - low)) / al));
      out[o + 3] = Math.round(al * 255);
    }
    return out;
  };
}
