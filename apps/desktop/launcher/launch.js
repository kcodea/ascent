/**
 * The Enter Ascent launch (owner 2026-12-08: "i want the whole screen to fade to black, not just the launcher, then
 * fade from black to the menu"). On a click this page locks its buttons, plays the End Turn cue and tells the shell;
 * the SHELL fades the whole screen to black (launcherShell.cjs beginFade), so this page draws nothing over itself. The
 * game then fades its own cover away onto the main menu. A refused Enter comes back as abort-launch and unlocks.
 *
 * The page's own cover (`.launch-cover`, playLaunch) is now only the dev Replay's stand-in for that screen fade.
 *
 * Only `opacity` moves, through the Web Animations API, so the browser runs it on its own even while the main thread
 * is busy. Every duration and the cover colour come from `state.timing` (launchTiming.cjs). Reduced motion: the same
 * fade over `timing.reducedFadeMs`.
 *
 * Sound (sound.js): Enter Ascent plays the End Turn cue as its launch starts; every other control plays the standard
 * click thock on press, as in the game.
 *
 * A plain script like render.js: it adds its functions to `globalThis.ascentLauncherPage`, and to `module.exports`
 * when `module` exists so the jsdom test can load it. Load it after render.js.
 */
(function () {
  'use strict';

  /** How long a Replay holds the full cover before clearing it (ms). Dev only. */
  var REPLAY_HOLD_MS = 400;

  function defaultAnimate(el, keyframes, options) {
    return el.animate(keyframes, options);
  }

  /** true when the animation ran to its end, false when it was cancelled. */
  function settle(anim) {
    if (!anim || !anim.finished) return Promise.resolve(true);
    return anim.finished.then(function () { return true; }, function () { return false; });
  }

  /** Per cover layer: a generation (bumped by every play and every clear, so a stale step does nothing) and the
   *  animations it has running. */
  var runs = new WeakMap();
  function runOf(light) {
    var r = runs.get(light);
    if (!r) {
      r = { gen: 0, anims: [] };
      runs.set(light, r);
    }
    return r;
  }
  function cancelAll(r) {
    var list = r.anims;
    r.anims = [];
    list.forEach(function (a) { if (a && typeof a.cancel === 'function') a.cancel(); });
  }

  function coverOf(els) {
    return els.light.querySelector('.launch-cover');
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

  /** The cover colour from state.timing, only when it is a plain #rrggbb (it is written into CSS); otherwise null. */
  function coverColour(v) {
    return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : null;
  }

  /**
   * Play the launch into `els.light` (the fixed layer holding `.launch-cover`): the cover fades in over the page.
   * Resolves true at full cover (it is solid and stays), or false if a clear cancelled it first.
   * @param {{ button: HTMLElement, light: HTMLElement }} els
   * @param {{ fadeMs: number, reducedFadeMs: number, light: string }} timing
   * @param {{ reducedMotion?: boolean, animate?: Function }} [opts]
   * @returns {Promise<boolean>}
   */
  function playLaunch(els, timing, opts) {
    var r = runOf(els.light);
    cancelAll(r);
    var gen = ++r.gen;
    var cover = coverOf(els);
    var animate = pickAnimate(els, opts);
    var colour = coverColour(timing.light);

    els.button.disabled = true;
    if (colour) cover.style.background = colour;
    function full() {
      if (r.gen !== gen) return false;
      cover.style.opacity = '1';
      return true;
    }

    if (!animate) return Promise.resolve(full());

    var duration = ms(opts && opts.reducedMotion ? timing.reducedFadeMs : timing.fadeMs);
    var anim = animate(cover, [{ opacity: 0 }, { opacity: 1 }], { duration: duration, easing: 'ease-in-out', fill: 'forwards' });
    if (anim) r.anims.push(anim);
    return settle(anim).then(function (ok) { return ok && full(); });
  }

  /**
   * Fade the cover away (over `timing.reducedFadeMs`), then put everything back at rest and re-enable the button.
   * A launch still running stops where it is and never reaches full cover.
   * @returns {Promise<void>} resolves when the page is back at rest (or a newer play/clear took over)
   */
  function clearLaunch(els, timing, opts) {
    var r = runOf(els.light);
    var gen = ++r.gen;
    var cover = coverOf(els);
    var animate = pickAnimate(els, opts);

    function finish() {
      if (r.gen !== gen) return;
      cancelAll(r);
      cover.style.opacity = '';
      els.button.disabled = false;
    }

    // Freeze the fade where it is (cancelling it would blink the cover off at once), then fade the whole layer out.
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
   *           animate?: Function, matchMedia?: Function, playSound?: Function }} o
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
      if (launching) return; // the cover is up: nothing under it changes, and Enter stays disabled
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
      var opts = { reducedMotion: reducedMotion(), animate: anim.animate };
      playSound('enter');
      if (real) return; // the shell fades the whole screen; this page stays locked until the window goes or an abort
      playLaunch({ button: button, light: light }, latest.timing, opts).then(function (full) {
        if (!full || id !== launchId || disposed) return;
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
      'open-major': function () { if (!launching && api.openMajor) api.openMajor(); },
      'replay-launch': function () { launch(false); },
      'open-note': function (target) {
        if (!launching && shared.openNote) shared.openNote(root, Number(target.getAttribute('data-note')));
      },
      'close-note': function () { if (shared.closeNote) shared.closeNote(root); },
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
      if (act) act(target);
    }
    // A click on the dark area around an open note closes it; Escape does too.
    function onBackdrop(event) {
      if (event.target && event.target.getAttribute && event.target.getAttribute('data-action-backdrop') === 'close-note') actions['close-note']();
    }
    function onKey(event) {
      if (event.key === 'Escape') actions['close-note']();
    }
    doc.addEventListener('click', onBackdrop);
    doc.addEventListener('keydown', onKey);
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
        doc.removeEventListener('click', onBackdrop);
        doc.removeEventListener('keydown', onKey);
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
