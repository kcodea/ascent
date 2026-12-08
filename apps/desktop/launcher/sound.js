/**
 * The launcher's two sounds, both the game's own clips (copies in audio/, pinned byte for byte by
 * launcherPackaging.test.ts): `click` is the standard click thock every control plays on press, and `enter` is the
 * End Turn / Start Combat cue, played by Enter Ascent in place of the thock.
 *
 * Levels are the game's default mix (packages/ui/src/audio/config.ts): the clip's gain times the 0.5 master. The
 * launcher cannot read the player's saved mix (the game page owns it), so a player who changed it still hears these
 * at the default level.
 *
 * A plain script like render.js: it adds `playSound` to `globalThis.ascentLauncherPage`, and to `module.exports` when
 * `module` exists so the test can load it. Load it before launch.js.
 */
(function () {
  'use strict';

  var MASTER = 0.5;
  var SOUNDS = {
    click: { src: 'audio/clickthock.mp3', volume: 0.39 * MASTER },
    enter: { src: 'audio/combatStart.mp3', volume: 0.64 * MASTER },
  };

  /**
   * @param {{ Audio?: Function }} [o] the Audio constructor to use (tests); the page's own by default
   * @returns {(name: string) => void} plays a sound by name; an unknown name or a failed play does nothing
   */
  function createSounds(o) {
    var Ctor = (o && o.Audio) || (typeof Audio === 'function' ? Audio : null);
    var loaded = {};
    function element(name) {
      if (loaded[name]) return loaded[name];
      var def = SOUNDS[name];
      if (!def || !Ctor) return null;
      var a = new Ctor(def.src);
      a.preload = 'auto';
      a.volume = def.volume;
      loaded[name] = a;
      return a;
    }
    // Fetched and decoded up front, so the first press is not late.
    Object.keys(SOUNDS).forEach(element);

    return function playSound(name) {
      var a = element(name);
      if (!a) return;
      try {
        a.currentTime = 0; // a second press restarts the clip instead of waiting for the first to end
        var p = a.play();
        if (p && typeof p.catch === 'function') p.catch(function () {});
      } catch {
        // no sound is never a reason to break a click
      }
    };
  }

  var page = globalThis.ascentLauncherPage || (globalThis.ascentLauncherPage = {});
  if (typeof document !== 'undefined' && typeof Audio === 'function' && typeof module !== 'object') page.playSound = createSounds();
  var api = { createSounds: createSounds, SOUNDS: SOUNDS };
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})();
