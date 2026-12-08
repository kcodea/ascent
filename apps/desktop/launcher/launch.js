/**
 * The Enter Ascent launch. On a click the button CHARGES (its glow tightens and brightens), then a gold-white light
 * RIPPLES out from the button until it fills the window, and the page tells the shell once that the light is full.
 * The shell then shows the game window (already covered in the same light) and closes this one, so the last frame
 * this page shows is the solid light, held until the window goes.
 *
 * Only `transform` and `opacity` move, through the Web Animations API, so the browser runs them on its own even while
 * the main thread is busy. Every duration comes from `state.timing` (launchTiming.cjs); the shapes and easings live
 * here. Reduced motion: no charge, no ripple, no sparks, a plain fade to the light.
 *
 * Sound (sound.js) and sparks (sparks.js): Enter Ascent plays the End Turn cue and throws sparks as its launch
 * starts; every other control plays the standard click thock on press, as in the game.
 *
 * A plain script like render.js: it adds its functions to `globalThis.ascentLauncherPage`, and to `module.exports`
 * when `module` exists so the jsdom test can load it. Load it after render.js.
 */
(function () {
  'use strict';

  /** The ripple circle's diameter at scale 1 (px). Small on purpose: scaled up, its gold rim softens into a glow. */
  var RIPPLE_SIZE = 160;
  /** The ripple grows this far past the farthest window corner, so its soft rim is off the window at the end. */
  var MARGIN = 1.1;
  /** How long a Replay holds the full light before clearing it (ms). Dev only. */
  var REPLAY_HOLD_MS = 400;

  /** The charge, on the glow layer (.glow::before): wide and soft, gathering in, then tight and bright. Ease-in
   *  throughout, so it reads as anticipation: slow to start, rushing at the end, released by the ripple. */
  var CHARGE_FRAMES = [
    { transform: 'scale(1.4)', opacity: 0.15, easing: 'cubic-bezier(0.45, 0, 0.8, 0.2)' },
    { transform: 'scale(1.16)', opacity: 0.6, offset: 0.6, easing: 'cubic-bezier(0.5, 0, 0.9, 0.5)' },
    { transform: 'scale(0.98)', opacity: 1 },
  ];
  /** The ripple: bursts out of the button fast, then settles as its edge leaves the window. */
  var RIPPLE_EASE = 'cubic-bezier(0.3, 0.55, 0.3, 1)';

  function defaultAnimate(el, keyframes, options) {
    return el.animate(keyframes, options);
  }

  /** true when the animation ran to its end, false when it was cancelled. */
  function settle(anim) {
    if (!anim || !anim.finished) return Promise.resolve(true);
    return anim.finished.then(function () { return true; }, function () { return false; });
  }

  /** Per light layer: a generation (bumped by every play and every clear, so a stale step does nothing) and the
   *  animations it has running. */
  var runs = new WeakMap();
  function runOf(light) {
    var r = runs.get(light);
    if (!r) {
      r = { gen: 0, anims: [], charge: null };
      runs.set(light, r);
    }
    return r;
  }
  function cancelAll(r) {
    var list = r.anims;
    r.anims = [];
    r.charge = null;
    list.forEach(function (a) { if (a && typeof a.cancel === 'function') a.cancel(); });
  }

  function partsOf(els) {
    return {
      glow: els.button.parentElement,
      ripple: els.light.querySelector('.launch-ripple'),
      cover: els.light.querySelector('.launch-cover'),
    };
  }

  function pickAnimate(els, opts) {
    if (opts && typeof opts.animate === 'function') return opts.animate;
    return typeof els.light.animate === 'function' ? defaultAnimate : null;
  }

  /** A duration from state.timing. The shell owns every timing value (launchTiming.cjs): the page keeps no copy, so a
   *  missing or bad one is 0 (that step ends at once), never a built-in default. */
  function ms(v) {
    var n = Number(v);
    return isFinite(n) && n >= 0 ? n : 0;
  }

  /** The light colour from state.timing, only when it is a plain #rrggbb (it is written into CSS); otherwise null. */
  function lightColour(v) {
    return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : null;
  }

  /** Write the light colour (one-time paint, nothing animated): the cover, the ripple and the charge glow's shadow. */
  function paint(p, colour) {
    p.cover.style.background = colour;
    if (p.glow) p.glow.style.setProperty('--launch-light', colour);
    // Solid light to 92% of the radius, then a thin gold rim at the very edge. At the end the farthest corner sits at
    // 1 / MARGIN (91%) of the radius, so it is in solid light before the cover goes on: the swap never shows.
    // The soft glow running ahead of the edge is a static box-shadow in the stylesheet.
    p.ripple.style.background = 'radial-gradient(circle closest-side, ' + colour + ' 0%, ' + colour + ' 92%, '
      + 'rgba(255, 222, 150, 1) 96.5%, rgba(246, 196, 98, 0.9) 100%)';
  }

  /**
   * Play the launch on `els.button` into `els.light` (the fixed layer holding `.launch-ripple` and `.launch-cover`).
   * Resolves true at full light (the cover is solid and stays), or false if a clear cancelled it first.
   * @param {{ button: HTMLElement, light: HTMLElement }} els
   * @param {{ chargeMs: number, rippleMs: number, reducedFadeMs: number, light: string }} timing
   * @param {{ reducedMotion?: boolean, animate?: Function }} [opts]
   * @returns {Promise<boolean>}
   */
  function playLaunch(els, timing, opts) {
    var r = runOf(els.light);
    cancelAll(r);
    var gen = ++r.gen;
    var p = partsOf(els);
    var animate = pickAnimate(els, opts);
    var colour = lightColour(timing.light);

    els.button.disabled = true;
    if (colour) paint(p, colour);
    function live() { return r.gen === gen; }
    function full() {
      if (!live()) return false;
      p.cover.style.opacity = '1';
      return true;
    }
    function run(el, keyframes, options) {
      var a = animate(el, keyframes, options);
      if (a) r.anims.push(a);
      return settle(a);
    }

    if (!animate) return Promise.resolve(full());

    if (opts && opts.reducedMotion) {
      return run(p.cover, [{ opacity: 0 }, { opacity: 1 }], {
        duration: ms(timing.reducedFadeMs), easing: 'ease-out', fill: 'forwards',
      }).then(function (ok) { return ok && full(); });
    }

    // Measured once, at the click: where the ripple starts and how far it must reach.
    var box = els.button.getBoundingClientRect();
    var cx = box.left + box.width / 2;
    var cy = box.top + box.height / 2;
    var win = els.light.ownerDocument.defaultView || globalThis;
    var w = win.innerWidth;
    var h = win.innerHeight;
    var far = Math.max(Math.hypot(cx, cy), Math.hypot(w - cx, cy), Math.hypot(cx, h - cy), Math.hypot(w - cx, h - cy));
    var radius = RIPPLE_SIZE / 2;
    var end = Math.ceil(((MARGIN * far) / radius) * 1e4) / 1e4; // rounded UP, so it never falls short of the corner
    p.ripple.style.left = cx - radius + 'px';
    p.ripple.style.top = cy - radius + 'px';
    p.ripple.style.width = RIPPLE_SIZE + 'px';
    p.ripple.style.height = RIPPLE_SIZE + 'px';

    var glow = p.glow;
    if (glow) glow.classList.add('is-charging');
    var charge = Promise.resolve(true);
    if (glow) {
      var chargeAnim = animate(glow, CHARGE_FRAMES, { duration: ms(timing.chargeMs), fill: 'forwards', pseudoElement: '::before' });
      if (chargeAnim) r.anims.push(chargeAnim);
      r.charge = chargeAnim;
      charge = settle(chargeAnim);
    }

    return charge.then(function (ok) {
      if (!ok || !live()) return false;
      return run(p.ripple, [
        { transform: 'scale(0.08)', opacity: 1, easing: RIPPLE_EASE },
        { transform: 'scale(' + end + ')', opacity: 1 },
      ], { duration: ms(timing.rippleMs), fill: 'forwards' }).then(function (done) {
        return done && full();
      });
    });
  }

  /**
   * Fade the light away (over `timing.reducedFadeMs`), then put everything back at rest and re-enable the button.
   * Any launch still running stops where it is and never reaches full light.
   * @returns {Promise<void>} resolves when the page is back at rest (or a newer play/clear took over)
   */
  function clearLaunch(els, timing, opts) {
    var r = runOf(els.light);
    var gen = ++r.gen;
    var p = partsOf(els);
    var animate = pickAnimate(els, opts);

    function finish() {
      if (r.gen !== gen) return;
      cancelAll(r);
      p.cover.style.opacity = '';
      if (p.glow) p.glow.classList.remove('is-charging');
      els.button.disabled = false;
    }

    // As the clear starts: let the charge go now, so the glow is back to its breathe while the light fades instead of
    // snapping back after it; and freeze the ripple where it is (cancelling it would blink the light off at once).
    if (r.charge && typeof r.charge.cancel === 'function') {
      var charging = r.charge;
      r.charge = null;
      r.anims = r.anims.filter(function (a) { return a !== charging; });
      charging.cancel();
    }
    if (p.glow) p.glow.classList.remove('is-charging');
    r.anims.forEach(function (a) { if (a && typeof a.pause === 'function') a.pause(); });

    var fadeMs = ms(timing && timing.reducedFadeMs);
    if (!animate || fadeMs === 0) {
      finish();
      return Promise.resolve();
    }
    var fade = animate(els.light, [{ opacity: 1 }, { opacity: 0 }], { duration: fadeMs, easing: 'ease-out', fill: 'forwards' });
    if (fade) r.anims.push(fade);
    return settle(fade).then(finish);
  }

  function wait(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  /**
   * Wire the launcher page: draw every state, report clicks, and run the launch. Everything launcher.js does.
   * @param {{ doc: Document, root: HTMLElement, light: HTMLElement, api: object, render: Function,
   *           animate?: Function, matchMedia?: Function, playSound?: Function, emitSparks?: Function,
 *           clearSparks?: Function }} o
   * @returns {{ dispose(): void }}
   */
  function wireLauncher(o) {
    var doc = o.doc;
    var root = o.root;
    var api = o.api;
    var light = o.light;
    var win = doc.defaultView || globalThis;
    var matchMedia = o.matchMedia || (typeof win.matchMedia === 'function' ? win.matchMedia.bind(win) : null);
    var anim = { animate: o.animate };
    var shared = globalThis.ascentLauncherPage || {};
    var playSound = o.playSound || shared.playSound || function () {};
    var emitSparks = o.emitSparks || shared.emitSparks || function () {};
    var clearSparks = o.clearSparks || shared.clearSparks || function () {};
    var sparkLayer = light.querySelector('.launch-sparks');

    var latest = null;
    var launching = false;
    var clearing = false; // a clear is under way: a second abort changes nothing
    var launchId = 0;
    var replayBtn = null;
    var disposed = false;

    function reducedMotion() {
      try {
        return !!(matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
      } catch {
        return false;
      }
    }

    /** The dev-only Replay control: in the DOM only while state.replay is true, just under the version label. */
    function syncReplay(state) {
      var want = state.replay === true;
      if (want && !replayBtn) {
        var version = root.querySelector('[data-role="version"]');
        if (!version || !version.parentNode) return;
        replayBtn = doc.createElement('button');
        replayBtn.type = 'button';
        replayBtn.className = 'try-again replay-launch';
        replayBtn.setAttribute('data-role', 'replay');
        replayBtn.setAttribute('data-action', 'replay-launch');
        replayBtn.textContent = 'Replay launch';
        version.parentNode.insertBefore(replayBtn, version.nextSibling);
      } else if (!want && replayBtn) {
        if (replayBtn.parentNode) replayBtn.parentNode.removeChild(replayBtn);
        replayBtn = null;
      }
    }

    function draw(state) {
      if (disposed || !state || typeof state !== 'object' || !state.view) return;
      latest = state;
      if (launching) return; // the light is up: nothing under it changes, and Enter stays disabled
      o.render(root, state);
      syncReplay(state);
    }

    function enterButton() {
      return root.querySelector('[data-role="enter"]');
    }

    function restore() {
      if (clearing) return Promise.resolve();
      var button = enterButton();
      var id = ++launchId;
      if (!button) {
        launching = false;
        return Promise.resolve();
      }
      clearing = true;
      return clearLaunch({ button: button, light: light }, latest && latest.timing, anim).then(function () {
        clearing = false;
        if (id !== launchId) return;
        clearSparks(sparkLayer);
        launching = false;
        if (replayBtn) replayBtn.disabled = false;
        if (latest) draw(latest);
      });
    }

    /** real: the player's Enter (tells the shell). Otherwise a dev Replay (tells it nothing). */
    function launch(real) {
      if (launching || !latest || !latest.timing) return;
      var button = enterButton();
      if (!button) return;
      if (real && (button.disabled || latest.view.enter !== 'lit')) return;
      launching = true;
      var id = ++launchId;
      if (real) api.enter();
      button.disabled = true;
      if (replayBtn) replayBtn.disabled = true;
      var sent = false;
      var opts = { reducedMotion: reducedMotion(), animate: anim.animate };
      playSound('enter');
      emitSparks({ layer: sparkLayer, button: button }, latest.timing, { reducedMotion: opts.reducedMotion });
      playLaunch({ button: button, light: light }, latest.timing, opts).then(function (full) {
        if (!full || id !== launchId || disposed) return;
        if (real) {
          if (!sent) {
            sent = true;
            api.lightFull();
          }
          return;
        }
        wait(REPLAY_HOLD_MS).then(function () {
          if (id === launchId && !disposed) restore();
        });
      });
    }

    var actions = {
      minimise: function () { api.minimise(); },
      close: function () { api.close(); },
      install: function () { if (!launching) api.install(); },
      enter: function () { launch(true); },
      'try-again': function () { if (!launching) api.tryAgain(); },
      'replay-launch': function () { launch(false); },
    };

    function pressed(event) {
      var target = event.target && typeof event.target.closest === 'function' ? event.target.closest('button[data-action]') : null;
      return !target || target.disabled || target.hidden ? null : target;
    }

    /** These play the End Turn cue as their launch starts, in place of the click thock. */
    var OWN_SOUND = { enter: true, 'replay-launch': true };
    function thock(target) {
      if (!OWN_SOUND[target.getAttribute('data-action')]) playSound('click');
    }

    // The thock plays on the PRESS, as in the game; the action still runs on the click.
    function onPointerDown(event) {
      if (event.button) return; // the main button only
      var target = pressed(event);
      if (target) thock(target);
    }

    function onClick(event) {
      var target = pressed(event);
      if (!target) return;
      if (event.detail === 0) thock(target); // Enter or Space on a focused button: there was no press to thock
      var act = actions[target.getAttribute('data-action')];
      if (act) act();
    }
    doc.addEventListener('pointerdown', onPointerDown);
    doc.addEventListener('click', onClick);

    // A push that lands before the first fetch resolves is newer: the fetch result is then dropped.
    var pushed = false;
    var offState = api.onState(function (state) { pushed = true; draw(state); });
    var offAbort = typeof api.onAbortLaunch === 'function'
      ? api.onAbortLaunch(function () { if (launching) restore(); })
      : null;
    api.getState().then(function (state) { if (!pushed) draw(state); }, function () {});

    return {
      dispose: function () {
        disposed = true;
        doc.removeEventListener('pointerdown', onPointerDown);
        doc.removeEventListener('click', onClick);
        if (typeof offState === 'function') offState();
        if (typeof offAbort === 'function') offAbort();
      },
    };
  }

  var page = globalThis.ascentLauncherPage || (globalThis.ascentLauncherPage = {});
  page.playLaunch = playLaunch;
  page.clearLaunch = clearLaunch;
  page.wireLauncher = wireLauncher;
  var api = { playLaunch: playLaunch, clearLaunch: clearLaunch, wireLauncher: wireLauncher };
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})();
