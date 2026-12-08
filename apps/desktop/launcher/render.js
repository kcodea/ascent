/**
 * The launcher page's "view to DOM" function. The page is dumb: the shell pushes a LauncherState and this draws it.
 *
 * A plain script, not a module: the launcher window is sandboxed (no `require`) and its CSP allows only same-origin
 * script files. It assigns its functions to `globalThis.ascentLauncherPage`, and to `module.exports` when `module`
 * exists so the jsdom test can load it.
 *
 * Every string from the state is written with `textContent`, never parsed as markup. Nothing here sets a `title`
 * attribute or an inline cursor (the stylesheet owns the gauntlet cursor).
 */
(function () {
  'use strict';

  /** The picture a tile gets when its patch note names none, by category. The owner will swap these. */
  var DEFAULT_PICTURES = { Balance: 'art/tile-balance.webp', Systems: 'art/tile-systems.webp' };
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var DOT = ' \u00b7 ';

  /** One built page per root: the skeleton is made once, then only its contents change. */
  var built = new WeakMap();

  /** '2026-12-07' reads 'Dec 7'. Anything else reads as given. */
  function shortDate(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso));
    if (!m) return String(iso);
    var month = MONTHS[Number(m[2]) - 1];
    return month ? month + ' ' + Number(m[3]) : String(iso);
  }

  function el(doc, tag, className, role) {
    var node = doc.createElement(tag);
    if (className) node.className = className;
    if (role) node.setAttribute('data-role', role);
    return node;
  }

  function button(doc, className, role, action, label) {
    var b = el(doc, 'button', className, role);
    b.type = 'button';
    b.setAttribute('data-action', action);
    b.textContent = label;
    return b;
  }

  /** A label + percent + thin bar. */
  function barRow(doc, prefix, fillClass) {
    var bar = el(doc, 'div', 'bar');
    var lbl = el(doc, 'div', 'bar-label');
    var left = el(doc, 'span', 'bar-label-left');
    var text = el(doc, 'span', 'bar-label-text', prefix + '-label');
    left.appendChild(text);
    var pct = el(doc, 'span', 'bar-percent', prefix + '-percent');
    lbl.appendChild(left);
    lbl.appendChild(pct);
    var track = el(doc, 'div', 'bar-track');
    var fill = el(doc, 'div', 'bar-fill ' + fillClass, prefix + '-fill');
    track.appendChild(fill);
    bar.appendChild(lbl);
    bar.appendChild(track);
    return { bar: bar, left: left, text: text, pct: pct, fill: fill };
  }

  function build(root) {
    var doc = root.ownerDocument;

    var col = el(doc, 'section', 'col');
    var brand = el(doc, 'div', 'brand');
    brand.appendChild(el(doc, 'span', 'brand-icon'));
    var word = el(doc, 'span', 'brand-word');
    word.textContent = 'ASCENT';
    brand.appendChild(word);
    var version = el(doc, 'div', 'version', 'version');
    var news = el(doc, 'div', 'news', 'news');
    var heading = el(doc, 'h2', 'news-heading');
    heading.textContent = 'Latest';
    var tiles = el(doc, 'div', 'tiles', 'tiles');
    news.appendChild(heading);
    news.appendChild(tiles);
    col.appendChild(brand);
    col.appendChild(version);
    col.appendChild(news);

    var dock = el(doc, 'section', 'dock');

    var loadRow = el(doc, 'div', 'dock-row', 'load-row');
    var load = barRow(doc, 'load', 'is-gold');
    var tryAgain = button(doc, 'try-again', 'try-again', 'try-again', 'Try again');
    load.left.appendChild(tryAgain);
    var enterWrap = el(doc, 'div', 'glow');
    var enter = button(doc, 'btn btn-enter', 'enter', 'enter', 'Enter Ascent');
    enterWrap.appendChild(enter);
    loadRow.appendChild(load.bar);
    loadRow.appendChild(enterWrap);

    var updateRow = el(doc, 'div', 'dock-row', 'update-row');
    var update = barRow(doc, 'update', 'is-blue');
    var installWrap = el(doc, 'div', 'glow');
    var install = button(doc, 'btn btn-install', 'install', 'install', 'Install Update');
    installWrap.appendChild(install);
    updateRow.appendChild(update.bar);
    updateRow.appendChild(installWrap);

    dock.appendChild(loadRow);
    dock.appendChild(updateRow);

    root.appendChild(col);
    root.appendChild(dock);

    return {
      version: version, news: news, tiles: tiles, newsKey: null,
      load: load, tryAgain: tryAgain, enter: enter, enterWrap: enterWrap,
      updateRow: updateRow, update: update, install: install, installWrap: installWrap,
    };
  }

  function setPercent(parts, percent) {
    var p = Math.max(0, Math.min(100, Math.round(Number(percent) || 0)));
    parts.pct.textContent = p + '%';
    parts.fill.style.transform = 'scaleX(' + p / 100 + ')';
  }

  /** lit: enabled. dim: shown, disabled, aria-disabled. hidden: not shown, not focusable. */
  function setButton(btn, wrap, mode) {
    var lit = mode === 'lit';
    btn.hidden = mode === 'hidden';
    btn.disabled = !lit;
    btn.tabIndex = mode === 'hidden' ? -1 : 0;
    if (mode === 'dim') btn.setAttribute('aria-disabled', 'true');
    else btn.removeAttribute('aria-disabled');
    btn.classList.toggle('is-lit', lit);
    wrap.classList.toggle('is-lit', lit);
  }

  function drawTiles(page, news) {
    var list = Array.isArray(news) ? news.slice(0, 3) : [];
    var key = JSON.stringify(list);
    if (key === page.newsKey) return;
    page.newsKey = key;
    var doc = page.tiles.ownerDocument;
    while (page.tiles.firstChild) page.tiles.removeChild(page.tiles.firstChild);
    page.news.hidden = list.length === 0;
    list.forEach(function (t, i) {
      var tile = el(doc, 'article', i === 0 ? 'tile is-lead' : 'tile');
      var pic = el(doc, 'div', 'tile-pic');
      var img = el(doc, 'img');
      img.alt = '';
      img.decoding = 'async';
      img.src = t.pictureUrl || DEFAULT_PICTURES[t.category] || DEFAULT_PICTURES.Balance;
      pic.appendChild(img);
      var body = el(doc, 'div', 'tile-body');
      var tag = el(doc, 'p', 'tile-tag', 'tile-tag');
      tag.textContent = String(t.tag) + DOT + shortDate(t.date);
      var text = el(doc, 'p', 'tile-text', 'tile-text');
      text.textContent = String(t.text);
      body.appendChild(tag);
      body.appendChild(text);
      tile.appendChild(pic);
      tile.appendChild(body);
      page.tiles.appendChild(tile);
    });
  }

  /**
   * Draw `state` into `root`. Safe to call on every push: the skeleton is built once.
   * @param {HTMLElement} root
   * @param {{ version: string, view: object, news: object[] }} state
   */
  function render(root, state) {
    var page = built.get(root);
    if (!page) {
      page = build(root);
      built.set(root, page);
    }
    var view = state.view;

    page.version.textContent = state.version ? 'V' + state.version : '';

    page.load.text.textContent = String(view.load.label);
    setPercent(page.load, view.load.percent);
    page.tryAgain.hidden = !view.load.tryAgain;

    var upd = view.update;
    page.updateRow.hidden = !upd;
    if (upd) {
      page.update.text.textContent = String(upd.label);
      var running = upd.percent === null || upd.percent === undefined;
      page.updateRow.classList.toggle('is-running', running);
      if (running) {
        page.update.pct.textContent = '';
        page.update.fill.style.transform = '';
      } else {
        setPercent(page.update, upd.percent);
      }
    } else {
      page.updateRow.classList.remove('is-running');
    }
    root.classList.toggle('has-update', !!upd);

    setButton(page.enter, page.enterWrap, view.enter === 'lit' ? 'lit' : 'dim');
    setButton(page.install, page.installWrap, view.install === 'lit' || view.install === 'dim' ? view.install : 'hidden');

    drawTiles(page, state.news);
  }

  var api = { render: render, shortDate: shortDate, DEFAULT_PICTURES: DEFAULT_PICTURES };
  globalThis.ascentLauncherPage = api;
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})();
