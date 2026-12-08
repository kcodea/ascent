/**
 * The sparks Enter Ascent throws off while it charges: small gold motes that leave the button's edge, fly outward,
 * arc down and fade. They live in `.launch-sparks` inside the launch light, above the ripple and under the cover, so
 * the full light always ends solid.
 *
 * Only `transform` and `opacity` move (Web Animations), each spark's glow is a static shadow in the stylesheet, and
 * the button is measured once, at the click. Every spark's delay and life is a share of `timing.chargeMs`, so the
 * page still keeps no duration of its own. Reduced motion, or a browser without Web Animations: no sparks.
 *
 * A plain script like render.js: it adds `emitSparks` / `clearSparks` to `globalThis.ascentLauncherPage`, and to
 * `module.exports` when `module` exists so the test can load it. Load it before launch.js.
 */
(function () {
  'use strict';

  var COUNT = 40;
  /** How far a spark travels (px), before its fall. */
  var REACH_MIN = 50;
  var REACH_MAX = 190;
  /** How far a spark falls by the end of its life (px). */
  var FALL_MIN = 20;
  var FALL_MAX = 80;
  /** Sparks leave over this share of the charge; each lives for LIFE_MIN..LIFE_MAX of it. */
  var EMIT_SHARE = 0.7;
  var LIFE_MIN = 0.7;
  var LIFE_MAX = 1.3;

  function between(random, a, b) {
    return a + (b - a) * random();
  }

  /** A random point on the button's edge, as offsets from its centre. */
  function edgePoint(random, w, h) {
    var along = random() * 2 * (w + h);
    if (along < w) return { x: along - w / 2, y: -h / 2 };
    along -= w;
    if (along < h) return { x: w / 2, y: along - h / 2 };
    along -= h;
    if (along < w) return { x: along - w / 2, y: h / 2 };
    along -= w;
    return { x: -w / 2, y: along - h / 2 };
  }

  function clearSparks(layer) {
    if (!layer) return;
    while (layer.firstChild) layer.removeChild(layer.firstChild);
  }

  /**
   * @param {{ layer: HTMLElement, button: HTMLElement }} els
   * @param {{ chargeMs: number }} timing
   * @param {{ reducedMotion?: boolean, random?: () => number }} [opts]
   * @returns {number} how many sparks were started
   */
  function emitSparks(els, timing, opts) {
    var layer = els && els.layer;
    var button = els && els.button;
    if (!layer || !button) return 0;
    clearSparks(layer);
    var charge = Number(timing && timing.chargeMs);
    if ((opts && opts.reducedMotion) || !isFinite(charge) || charge <= 0) return 0;
    var random = (opts && opts.random) || Math.random;
    var doc = layer.ownerDocument;
    var box = button.getBoundingClientRect();
    var cx = box.left + box.width / 2;
    var cy = box.top + box.height / 2;
    var started = 0;

    for (var i = 0; i < COUNT; i++) {
      var from = edgePoint(random, box.width, box.height);
      // Outward from the centre, with an upward lean so more of them rise than drop.
      var angle = Math.atan2(from.y - box.height * 0.6, from.x) + between(random, -0.5, 0.5);
      var reach = between(random, REACH_MIN, REACH_MAX);
      var dx = Math.cos(angle) * reach;
      var dy = Math.sin(angle) * reach;
      var fall = between(random, FALL_MIN, FALL_MAX);
      var size = between(random, 0.6, 1.5);
      var x0 = cx + from.x;
      var y0 = cy + from.y;

      var spark = doc.createElement('div');
      spark.className = 'spark';
      layer.appendChild(spark);
      if (typeof spark.animate !== 'function') continue;
      var anim = spark.animate([
        { transform: 'translate(' + x0 + 'px,' + y0 + 'px) scale(' + size + ')', opacity: 0, easing: 'cubic-bezier(0.1, 0.7, 0.3, 1)' },
        { transform: 'translate(' + (x0 + dx * 0.12) + 'px,' + (y0 + dy * 0.12) + 'px) scale(' + size + ')', opacity: 1, offset: 0.08, easing: 'cubic-bezier(0.1, 0.7, 0.3, 1)' },
        { transform: 'translate(' + (x0 + dx * 0.8) + 'px,' + (y0 + dy * 0.8 + fall * 0.25) + 'px) scale(' + size * 0.8 + ')', opacity: 0.9, offset: 0.6, easing: 'ease-in' },
        { transform: 'translate(' + (x0 + dx) + 'px,' + (y0 + dy + fall) + 'px) scale(' + size * 0.25 + ')', opacity: 0 },
      ], { duration: charge * between(random, LIFE_MIN, LIFE_MAX), delay: charge * EMIT_SHARE * random(), fill: 'both' });
      started++;
      if (anim && anim.finished && typeof anim.finished.then === 'function') {
        anim.finished.then((function (el) {
          return function () { if (el.parentNode) el.parentNode.removeChild(el); };
        })(spark), function () {});
      }
    }
    return started;
  }

  var page = globalThis.ascentLauncherPage || (globalThis.ascentLauncherPage = {});
  page.emitSparks = emitSparks;
  page.clearSparks = clearSparks;
  var api = { emitSparks: emitSparks, clearSparks: clearSparks, COUNT: COUNT };
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})();
