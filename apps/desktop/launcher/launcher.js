/**
 * The launcher page's wiring: fetch the first LauncherState, follow every push, draw with render.js, and report
 * clicks to the shell. Buttons are real <button>s, so Enter and Space on a focused one fire the same click.
 * A disabled (dim) or hidden button fires nothing. No launch transition yet.
 */
(function () {
  'use strict';

  var api = window.ascentLauncher;
  var page = globalThis.ascentLauncherPage;
  var root = document.getElementById('launcher');
  if (!api || !page || !root) return;

  function draw(state) {
    if (!state || typeof state !== 'object' || !state.view) return;
    page.render(root, state);
  }

  var actions = {
    minimise: function () { api.minimise(); },
    close: function () { api.close(); },
    install: function () { api.install(); },
    enter: function () { api.enter(); },
    'try-again': function () { api.tryAgain(); },
  };

  document.addEventListener('click', function (event) {
    var target = event.target instanceof Element ? event.target.closest('button[data-action]') : null;
    if (!target || target.disabled || target.hidden) return;
    var act = actions[target.getAttribute('data-action')];
    if (act) act();
  });

  // A push that lands before the first fetch resolves is newer: the fetch result is then dropped.
  var pushed = false;
  api.onState(function (state) { pushed = true; draw(state); });
  api.getState().then(function (state) { if (!pushed) draw(state); }, function () {});
})();
