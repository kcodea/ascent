/**
 * The code `npm run perf:gauntlet` (scripts/perf-gauntlet.mjs, R-PERF-GAUNTLET-01) runs INSIDE the game's page, as
 * source strings: Chrome evaluates them, so they are plain browser JS with no imports. Kept here, apart from the Chrome
 * driving, so perfGauntletPage.test.ts can run them against the real sim and a fake frame clock.
 */

/** Frame intervals the recorder can hold: ~12 minutes of MEASURED play at 360 Hz (the fast-forward is not recorded). */
export const FRAME_CAP = 1 << 18;

/** Scenes that are never judged: their frames are not recorded, and neither is their GPU work. */
export const UNMEASURED_SCENES = ['ff', 'end'] as const;

/**
 * Installed before any page script: a rAF frame recorder, scene marks, a LoAF observer and the WebGL counters.
 *
 * FRAMES. The fast-forward to round 10 alone overflows the buffer at 370 Hz, which used to leave the measured rounds
 * with no frame intervals at all. So nothing is recorded while an unmeasured scene is on, except the two timestamps
 * that keep the reader (framesByScene) honest: the first frame AFTER the pause (it closes the last measured interval)
 * and the last frame BEFORE the resume (the whole gap then starts inside the unmeasured scene, which is ignored).
 *
 * WEBGL. Draw calls and framebuffer binds over every context (Pixi FX, the gate, the wipe), folded per scene in the
 * page into a count histogram. Only the folded numbers leave it: a multi-MB `dump()` hangs the final Runtime.evaluate.
 * Each filter pass binds its own framebuffer and switching back binds again, so binds are a measure of filter work, not a
 * filter count; a frame drawn straight to the canvas binds none.
 */
export const PROBE = `(() => {
  const cap = ${FRAME_CAP}; const unmeasured = ${JSON.stringify(UNMEASURED_SCENES)};
  const t = new Float64Array(cap); let n = 0; let last = 0; let dropped = 0;
  let pausedAt = 0; let scene = null; let frameScene = null; // pausedAt: when the unmeasured scene began (0 = recording)
  let draws = 0; let binds = 0; let seenDraws = 0; let seenBinds = 0;
  const gl = new Map(); // scene -> { n, draws, binds, hd, hb }: totals and "count -> frames" histograms
  const push = (x) => { if (n < cap) t[n++] = x; else dropped++; };
  const tick = (now) => {
    if (!pausedAt || (n && t[n - 1] <= pausedAt)) push(now);
    if (frameScene) {
      let g = gl.get(frameScene); if (!g) gl.set(frameScene, g = { n: 0, draws: 0, binds: 0, hd: new Map(), hb: new Map() });
      const d = draws - seenDraws; const b = binds - seenBinds;
      g.n++; g.draws += d; g.binds += b; g.hd.set(d, (g.hd.get(d) || 0) + 1); g.hb.set(b, (g.hb.get(b) || 0) + 1);
    }
    seenDraws = draws; seenBinds = binds; frameScene = pausedAt ? null : scene; // a frame belongs to the scene it starts in
    last = now; requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  const marks = [];
  const loaf = [];
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) loaf.push([e.startTime, e.duration, e.blockingDuration || 0, (e.scripts || []).slice().sort((a, b) => b.duration - a.duration).slice(0, 3).map((x) => [Math.round(x.duration), x.invokerType, x.invoker, x.sourceFunctionName, x.sourceURL, x.sourceCharPosition])]); }).observe({ type: 'long-animation-frame', buffered: true }); } catch {}
  const hidden = []; // [from, to] spans the page was hidden: their frames are dropped, not judged
  document.addEventListener('visibilitychange', () => { if (document.hidden) hidden.push([performance.now(), Infinity]); else if (hidden.length) hidden[hidden.length - 1][1] = performance.now(); });
  try { for (const C of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) { if (!C) continue;
    for (const m of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const o = C.prototype[m]; if (o) C.prototype[m] = function (...a) { draws++; return o.apply(this, a); }; }
    const bf = C.prototype.bindFramebuffer; if (bf) C.prototype.bindFramebuffer = function (target, fb) { binds++; return bf.call(this, target, fb); };
  } } catch {}
  /** The 95th percentile of a "count -> frames" histogram (nearest rank, as perfGauntletStats.quantile). */
  const p95 = (h, total) => { let seen = 0; const at = Math.min(total - 1, Math.floor(0.95 * total)); for (const [v, k] of [...h.entries()].sort((a, b) => a[0] - b[0])) { seen += k; if (seen > at) return v; } return 0; };
  window.__pg = {
    draws: () => draws,
    mark: (s) => {
      const now = performance.now();
      const off = unmeasured.includes(s);
      if (off && !pausedAt) pausedAt = now;
      else if (!off && pausedAt) { if (n && last > t[n - 1]) push(last); pausedAt = 0; }
      scene = s; marks.push([now, s, draws]);
    },
    dump: () => ({
      t: Array.from(t.subarray(0, n)), dropped, marks, loaf, hidden: hidden.map(([a, b]) => [a, b === Infinity ? 1e15 : b]),
      gl: Object.fromEntries([...gl].map(([s, g]) => [s, { frames: g.n, draws: g.draws / g.n, drawsP95: p95(g.hd, g.n), binds: g.binds / g.n, bindsP95: p95(g.hb, g.n) }])),
    }),
  };
})();`;

/**
 * Installs `window.__pgResolve(sim, S)`: answers every open choice, one at a time, and returns how many it answered. A
 * DISCOVER takes the MIDDLE option and sells the card it gave (owner 2026-10-27); any other choice gets the balance
 * bot's greedy pick. THE ANCIENT AWAKENING is its own gate, not a `modalOpen` member (reducer.ts), and it refuses End
 * Turn all the same, so it is asked for by name (`window.__pgChoiceOpen`): the first of the three offered, a seeded
 * draw, so both builds pick the same one. It is tried first because it leads the Runeforge (R-ANCIENT-ORDER-01); while
 * another choice goes before it the reducer refuses it, and that choice is answered instead.
 */
export const RESOLVE_CHOICES = `(() => {
  const ancientOffer = (run) => (run.ancientsEnabled && run.ancients && run.ancients.offer) || [];
  window.__pgChoiceOpen = (sim, run) => sim.modalOpen(run) || ancientOffer(run).length > 0;
  window.__pgResolveWith = async (sim, S, wait) => {
    let n = 0;
    for (; n < 20 && window.__pgChoiceOpen(sim, S().run); n++) {
      const run = S().run;
      const ancient = ancientOffer(run)[0];
      if (ancient) S().dispatch({ type: 'pickAncient', id: ancient });
      if (S().run !== run) { await wait(400); continue; }
      if (run.discover) {
        const opts = Array.isArray(run.discover) ? run.discover : (run.discover.options || run.discover.cards || []);
        const before = new Set(run.hand.map((h) => h.uid));
        S().dispatch({ type: 'discover', index: Math.floor(Math.max(1, opts.length) / 2) });
        if (S().run === run) break;
        const got = S().run.hand.find((h) => !before.has(h.uid));
        if (got) S().dispatch({ type: 'sell', uid: got.uid });
      } else {
        const a = sim.DEFAULT_BOT.act(run);
        if (!a || a.type === 'faceOmen') break;
        S().dispatch(a);
        if (S().run === run) break;
      }
      await wait(150);
    }
    return n;
  };
})();`;
