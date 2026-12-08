/**
 * The launcher page's bootstrap: hand the bridge, the page root and the launch light to launch.js, which fetches the
 * first LauncherState, follows every push, draws with render.js, reports clicks to the shell and plays the Enter
 * Ascent launch. Buttons are real <button>s, so Enter and Space on a focused one fire the same click. A disabled
 * (dim) or hidden button fires nothing.
 */
(function () {
  'use strict';

  var api = window.ascentLauncher;
  var page = globalThis.ascentLauncherPage;
  var root = document.getElementById('launcher');
  var light = document.getElementById('launch-light');
  if (!api || !page || !page.render || !page.wireLauncher || !root || !light) return;

  page.wireLauncher({ doc: document, root: root, light: light, api: api, render: page.render });
})();
