// REBIRTH, the standing look: "Held ember" (owner 2026-12-31: "change the blue effect thing too, make it fit the animation we built", then
// "C held ember"). THE AUTHORED SOURCE of `rebirth.avif` and `rebirth-shield.avif`. The ember the minion comes back from is already lit at
// the foot of its card: it breathes, white fire licks up both lower sides from it, and the rim carries its light. The same white fire as
// its death and return (packages/ui/src/rebirthReturn/rebirthDraw.ts), drawn with the same three shapes (felFire/fireMesh.ts GLOW, TONGUE and
// THREAD), worked out here in plain numbers so a bake is the same on any machine. A pure function of loop time, in CONCEPT PIXELS from
// the card's centre (a minion frame is 190 wide). `rise-bake.mjs` paints one loop of it.
//
// THE LOOP CLOSES because everything makes whole turns in LOOP ms: the breath, the sway, the noise that scrolls through the flames (it
// tiles, and moves a whole number of tiles) and each spark's lives.
export const LOOP = 6000;
/** Five steps, dark to hot: `REBIRTH_FUEL` in rebirthDraw.ts (kwfx.test.ts compares them). */
export const REBIRTH_RAMP = ['#0d1433', '#3d55bd', '#9fb8ff', '#ecf2ff', '#ffffff'];
/** What the picture usually lies on, for the light that is ADDED: the board outside the card, a middling painting inside (as riseLook.mjs). */
const TABLE = [0.735, 0.59, 0.51], PAINTING = [0.5, 0.42, 0.39];

/** The Taunt shield's window (styles.css `--heater`), from its point up the left side, over the top and down the right. */
export const HEATER = [[50.1, 99.9], [42.9, 97], [29.9, 89.5], [20.8, 82.8], [11.8, 74], [7.7, 68.4], [3.8, 60.4], [1.4, 52.2], [0, 39.7], [0.3, 25.4], [1.9, 12.7], [34.1, 4.7], [50.1, 0.1], [66.5, 4.9], [97.9, 12.7], [99.2, 20.9], [100, 34.4], [99.7, 43.7], [98, 54.3], [95.2, 62.7], [90.4, 71.2], [84, 78.4], [74.8, 86.3], [61.5, 94.7]];
const WINDOW = { x: 1.3, y: -2.2, w: 122.1, h: 169.3 };
/** The window's points in concept px. */
export const SHIELD_WINDOW = HEATER.map(([x, y]) => [WINDOW.x + ((x - 50) / 100) * WINDOW.w, WINDOW.y + ((y - 50) / 100) * WINDOW.h]);

const TAU = Math.PI * 2, clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), lerp = (a, b, t) => a + (b - a) * t, frac = (x) => x - Math.floor(x);
const sst = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const rnd = (n) => { let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967296; };
const R = (a, b) => rnd(a * 7919 + b * 104729 + 17);

/** The fire's own noise (`paintNoise` in fireMesh.ts): two tiling channels, 256 px. */
const NN = 256;
const NOISE = [0, 1].map((ch) => {
  const f = new Float32Array(NN * NN); let amp = 0.55, lo = 9, hi = -9;
  for (let k = 0; k < 4; k++) {
    const per = (ch ? 16 : 8) << k, g = Float32Array.from({ length: per * per }, (_, i) => R(i, ch * 10 + k + 1));
    for (let y = 0; y < NN; y++) for (let x = 0; x < NN; x++) {
      const gx = (x * per) / NN, gy = (y * per) / NN, xi = gx | 0, yi = gy | 0, fx = sst(0, 1, gx - xi), fy = sst(0, 1, gy - yi), a = yi * per, b = ((yi + 1) % per) * per, j = (xi + 1) % per;
      f[y * NN + x] += lerp(lerp(g[a + xi], g[a + j], fx), lerp(g[b + xi], g[b + j], fx), fy) * amp;
    }
    amp *= 0.4;
  }
  for (const v of f) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  return f.map((v) => clamp(((v - lo) / (hi - lo)) * 1.12 - 0.06));
});
const noise = (ch, u, v) => {
  const N = NOISE[ch], x = frac(u) * NN - 0.5 + NN, y = frac(v) * NN - 0.5 + NN, xi = x | 0, yi = y | 0, fx = x - xi, fy = y - yi, a = (yi % NN) * NN, b = ((yi + 1) % NN) * NN, i = xi % NN, j = (xi + 1) % NN;
  return lerp(lerp(N[a + i], N[a + j], fx), lerp(N[b + i], N[b + j], fx), fy);
};

/** The rim in even steps from the foot, up the left side and round: x, y and the way out. */
const STEPS = 192;
function buildRim(shield) {
  const raw = [];
  if (shield) for (const [x, y] of SHIELD_WINDOW) { const X = (x - WINDOW.x) / (WINDOW.w / 2), Y = (y - WINDOW.y) / (WINDOW.h / 2), l = Math.hypot(X, Y) || 1; raw.push([x + (10.5 * X) / l, y + (11 * Y) / l]); }
  else for (let i = 0; i < 720; i++) { const a = Math.PI / 2 + (i / 720) * TAU; raw.push([1.3 + 80 * Math.cos(a), 4.9 + 100 * Math.sin(a)]); }
  const n = raw.length, len = [0], out = [], w = shield ? 5 : 1;
  for (let i = 1; i <= n; i++) len.push(len[i - 1] + Math.hypot(raw[i % n][0] - raw[i - 1][0], raw[i % n][1] - raw[i - 1][1]));
  for (let i = 0, j = 0; i < STEPS; i++) { const d = (i / STEPS) * len[n]; while (len[j + 1] < d) j++; const u = (d - len[j]) / (len[j + 1] - len[j] || 1), a = raw[j], b = raw[(j + 1) % n]; out.push([lerp(a[0], b[0], u), lerp(a[1], b[1], u), 0, 0]); }
  for (let i = 0; i < STEPS; i++) { const a = out[(i - w + STEPS) % STEPS], b = out[(i + w) % STEPS], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; out[i][2] = dy / l; out[i][3] = -dx / l; }
  return (u, off = 0) => { const f = frac(u) * STEPS, i = Math.floor(f) % STEPS, k = f - Math.floor(f), a = out[i], b = out[(i + 1) % STEPS], nx = lerp(a[2], b[2], k), ny = lerp(a[3], b[3], k); return [lerp(a[0], b[0], k) + nx * off, lerp(a[1], b[1], k) + ny * off, nx, ny]; };
}

/** A painter. `px` = picture pixels per concept pixel; the picture is w x h with the card's centre in its middle; `cardMask`: where the card is. */
export function rebirthPainter(ramp, w, h, px, cardMask, shield = false) {
  const rim = buildRim(shield), C = ramp.map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255));
  const LUT = new Float32Array(1024 * 3);
  for (let i = 0; i < 1024; i++) { const v = (i / 1023) * 4, k = Math.min(3, v | 0), f = sst(0, 1, v - k); for (let j = 0; j < 3; j++) LUT[i * 3 + j] = lerp(C[k][j], C[k + 1][j], f); }
  const under = new Float32Array(w * h * 4), over = new Float32Array(w * h * 4);
  /** `add` 0 covers what is below it, 1 only adds to it. */
  const put = (L, o, heat, a, add) => { const l = Math.round(clamp(heat) * 1023) * 3, keep = 1 - a * (1 - add); for (let c = 0; c < 3; c++) L[o + c] = LUT[l + c] * a + L[o + c] * keep; L[o + 3] = 1 - (1 - L[o + 3]) * keep; };
  const glow = (L, x, y, rx, ry, heat, al, add) => {
    if (al <= 0.004) return;
    const cx = w / 2 + x * px, cy = h / 2 + y * px, RX = rx * px, RY = ry * px;
    for (let j = Math.max(0, Math.floor(cy - RY)); j < Math.min(h, cy + RY); j++) for (let i = Math.max(0, Math.floor(cx - RX)); i < Math.min(w, cx + RX); i++) {
      const d2 = ((i + 0.5 - cx) / RX) ** 2 + ((j + 0.5 - cy) / RY) ** 2;
      if (d2 < 1) put(L, (j * w + i) * 4, heat, Math.exp(-d2 * 4.2) * (1 - sst(0.7, 1, Math.sqrt(d2))) * al, add);
    }
  };
  /** One lick of fire, tip up its own axis. `run`: how far the noise has moved through it, in tiles. */
  const tongue = (L, x, y, hw, hh, rot, heat, al, add, seed, thin, long, run) => {
    const c = Math.cos(rot), s = Math.sin(rot), cx = w / 2 + x * px, cy = h / 2 + y * px, bx = (Math.abs(hw * c) + Math.abs(hh * s)) * px, by = (Math.abs(hw * s) + Math.abs(hh * c)) * px, s1 = frac(seed * 7.13), s2 = frac(seed * 3.71);
    for (let j = Math.max(0, Math.floor(cy - by)); j < Math.min(h, cy + by); j++) for (let i = Math.max(0, Math.floor(cx - bx)); i < Math.min(w, cx + bx); i++) {
      const X = (i + 0.5 - cx) / px, Y = (j + 0.5 - cy) / px, u = (X * c + Y * s) / hw, q = (Y * c - X * s) / hh;
      if (Math.abs(u) >= 1 || Math.abs(q) >= 1) continue;
      const t = 0.5 - q * 0.5, n = noise(0, u * 0.18 + s1, t * 0.32 * long - run + s2), f = noise(1, u * 0.4 + s1 * 1.3, t * 0.8 - run * 2 + s2 * 1.3);
      const X2 = u + (n - 0.5) * 1.5 * t * t + (f - 0.5) * 0.5 * t, wide = 0.62 * Math.max(0, 1 - t) ** 0.75 * Math.sqrt(sst(-0.02, 0.2, t)) + 0.02, v = (1 - Math.abs(X2) / wide) * (1 - t * 0.35) + (n - 0.5) * 0.6 - thin * 1.4;
      const a = sst(0, 0.32, v) * (1 - sst(0.9, 1, Math.abs(u))) * (1 - sst(0.93, 1, t)) * sst(0, 0.2, t) * al;
      if (a > 0.002) put(L, (j * w + i) * 4, Math.min(0.6, Math.max(0, v * 0.62)) + heat * 0.54 - 0.06 - 0.2 * t, a, add);
    }
  };
  /** How strongly the ember lights the rim at `u`: full at the foot, a third at the top. */
  const lit = (u) => 0.3 + 0.7 * (1 - sst(0.06, 0.4, Math.abs(frac(u + 0.5) - 0.5)));
  /** Lines of light round the whole rim never move, only the shimmer along them, so where each pixel lies on one is worked out once. */
  const thread = (off, half, heat, al, add, seed, shimmer) => {
    const P = Array.from({ length: STEPS }, (_, i) => rim(i / STEPS, off)), at = [];
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const X = (i + 0.5 - w / 2) / px, Y = (j + 0.5 - h / 2) / px; let d = 1e9, u = 0;
      for (let k = 0; k < STEPS; k++) {
        const a = P[k], b = P[(k + 1) % STEPS], ex = b[0] - a[0], ey = b[1] - a[1], q = clamp(((X - a[0]) * ex + (Y - a[1]) * ey) / (ex * ex + ey * ey)), D = Math.hypot(X - a[0] - ex * q, Y - a[1] - ey * q);
        if (D < d) { d = D; u = (k + q) / STEPS; }
      }
      const y = d / half(u);
      if (y < 1) at.push([(j * w + i) * 4, u, Math.exp(-y * y * 26), Math.exp(-y * y * 4.5) * (1 - sst(0.6, 1, y)), heat * (0.9 + 0.1 * lit(u)), al(u)]);
    }
    return (L, turn) => { for (const [o, u, core, halo, ht, A] of at) { const run = 0.55 + 0.75 * sst(0.45, 0.75, noise(0, u * shimmer - turn, seed * 0.37)); put(L, o, ht * 0.55 + 0.45 * core * run, Math.min((core + halo * 0.42) * run, 1) * A, add); } };
  };
  const outer = thread(4, () => 28.6, 0.62, (u) => 0.9025 * (0.5 + 0.5 * lit(u)), 0.35, 3, 2), inner = thread(1, (u) => 11 * (0.8 + 0.4 * lit(u)), 1.05, (u) => 0.95 * (0.35 + 0.65 * lit(u)), 0.3, 5, 3);
  const [fx, fy] = rim(0, -2);

  /** The look at `t` ms, as straight (not premultiplied) RGBA bytes. */
  return (t0) => {
    const T = frac(t0 / LOOP), turn = (n) => T * TAU * n, breath = 0.5 + 0.5 * Math.sin(turn(2)), beat = 0.9 + 0.18 * breath;
    under.fill(0); over.fill(0);
    glow(under, 1, 4, 172, 200, 0.42, 0.33, 0.5);
    glow(under, fx, fy - 8, 150 * beat, 92 * beat, 0.46, 0.85, 0.45); glow(under, fx, fy - 4, 84 * beat, 46 * beat, 0.68, 0.8, 0.4);
    outer(under, T); inner(over, T);
    for (const sd of [1, -1]) for (const back of [1, 0]) for (let i = 0; i < 6; i++) {
      const v = (i + (back ? 0.9 : 0.4)) / 6.5, [x, y, nx, ny] = rim(sd * lerp(0.015, 0.29, v), -3), a = Math.atan2(nx * 0.5, -(ny * 0.5 - 0.45)) + 0.1 * Math.sin(turn(1) + i * 2 + sd + back);
      const hh = ((back ? 34 : 25) - 11 * v) * (0.9 + 0.12 * Math.sin(turn(2) + i * 1.9 + sd + back));
      tongue(under, x + Math.sin(a) * hh * 0.8, y - Math.cos(a) * hh * 0.8, (back ? 25 : 18) - 5 * v, hh, a, (back ? 0.72 : 1.05) - 0.15 * v, 0.9 * (1 - 0.4 * v), back ? 0.45 : 0.2, i * 1.9 + sd * 3 + back * 5 + 9, 0.03, 0.6, T * 3 + i * 0.17);
    }
    glow(over, fx, fy, 56 * beat, 24 * beat, 0.66, 0.75, 0.45); glow(over, fx, fy + 1, 30 * beat, 14 * beat, 1, 0.95, 0.25);
    // sparks leave the lower rim, each living a whole number of lives a loop
    for (let k = 0; k < 7; k++) {
      const lives = Math.round(LOOP / (900 + 900 * R(k, 80))), q = T * lives + R(k, 81), g = Math.floor(q) % lives, u = frac(q), [x, y, nx, ny] = rim(-0.2 + 0.4 * R(k + g * 31, 82), 5), d = 34 * (0.5 + R(k + g, 83)) * (1 - (1 - u) ** 2), r = 5.6 * (0.6 + 0.7 * R(k + g, 84)) * (1 - 0.45 * u);
      glow(under, x + nx * d, y + ny * d, r, r, 0.9, sst(0, 0.12, u) * (1 - sst(0.45, 1, u)), 0.3);
    }
    const out = new Uint8Array(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      const o = i * 4, see = (1 - over[o + 3]) * (1 - cardMask[i]), low = over[o + 3] + under[o + 3] * see; // what lies under the card shows only where the card is not
      const L = [0, 1, 2].map((c) => over[o + c] + under[o + c] * see), B = [0, 1, 2].map((c) => lerp(TABLE[c], PAINTING[c], cardMask[i]));
      let al = low;
      for (let c = 0; c < 3; c++) al = Math.max(al, (L[c] - B[c] * low) / (1 - B[c]));
      al = Math.min(1, al);
      if (al > 0) for (let c = 0; c < 3; c++) out[o + c] = Math.round(255 * clamp((L[c] + B[c] * (al - low)) / al));
      out[o + 3] = Math.round(al * 255);
    }
    return out;
  };
}
