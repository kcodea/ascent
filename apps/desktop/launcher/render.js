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

  // Guarded writers: render runs on every progress tick, so a value that has not changed is never written again
  // (no DOM mutation, no style invalidation).
  function setText(node, value) {
    if (node.textContent !== value) node.textContent = value;
  }
  function setTransform(node, value) {
    if (node.style.transform !== value) node.style.transform = value;
  }
  function setClass(node, name, on) {
    if (node.classList.contains(name) !== on) node.classList.toggle(name, on);
  }
  function setHidden(node, on) {
    if (node.hidden !== on) node.hidden = on;
  }
  function setAttr(node, name, value) {
    if (value === null) {
      if (node.hasAttribute(name)) node.removeAttribute(name);
    } else if (node.getAttribute(name) !== value) {
      node.setAttribute(name, value);
    }
  }

  /** A label + percent + thin bar. The label text alone ellipsises; anything beside it (Try again) never shrinks. */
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
    load.left.appendChild(tryAgain); // a sibling of the label text, not inside it: the text clips, the button never does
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

    // The full note a news tile opens: a panel over the page, closed by its button, a click outside it, or Escape.
    var note = el(doc, 'div', 'note', 'note');
    note.hidden = true;
    note.setAttribute('data-action-backdrop', 'close-note');
    var card = el(doc, 'section', 'note-card', 'note-card');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-label', 'Patch notes');
    var noteTag = el(doc, 'h2', 'note-title', 'note-tag');
    noteTag.textContent = 'Patch notes';
    var noteBody = el(doc, 'div', 'note-body', 'note-body');
    noteBody.tabIndex = 0;
    var noteClose = button(doc, 'try-again note-close', 'note-close', 'close-note', 'Close');
    card.appendChild(noteTag);
    card.appendChild(noteBody);
    card.appendChild(noteClose);
    note.appendChild(card);

    root.appendChild(col);
    root.appendChild(dock);
    root.appendChild(note);

    return {
      version: version, news: news, tiles: tiles, newsKey: null, newsList: [], openNote: null, friendsKey: null, friendsTile: null,
      major: null, majorName: '',
      note: note, noteBody: noteBody, noteClose: noteClose, notes: [], notesKey: null,
      load: load, tryAgain: tryAgain, enter: enter, enterWrap: enterWrap,
      updateRow: updateRow, update: update, install: install, installWrap: installWrap,
    };
  }

  function setPercent(parts, percent) {
    var p = Math.max(0, Math.min(100, Math.round(Number(percent) || 0)));
    setText(parts.pct, p + '%');
    setTransform(parts.fill, 'scaleX(' + p / 100 + ')');
  }

  /** lit: enabled. dim: shown, disabled, aria-disabled. hidden: not shown, not focusable. */
  function setButton(btn, wrap, mode) {
    var lit = mode === 'lit';
    setHidden(btn, mode === 'hidden');
    if (btn.disabled !== !lit) btn.disabled = !lit;
    var tab = mode === 'hidden' ? -1 : 0;
    if (btn.tabIndex !== tab || !btn.hasAttribute('tabindex')) btn.tabIndex = tab;
    setAttr(btn, 'aria-disabled', mode === 'dim' ? 'true' : null);
    setClass(btn, 'is-lit', lit);
    setClass(wrap, 'is-lit', lit);
  }

  function newsTile(doc, t, index, lead) {
    var tile = button(doc, lead ? 'tile is-lead' : 'tile', 'tile-' + t.kind, 'open-note', '');
    tile.setAttribute('data-note', String(index));
    var pic = el(doc, 'span', 'tile-pic');
    var img = el(doc, 'img');
    img.alt = '';
    img.decoding = 'async';
    img.src = t.pictureUrl || DEFAULT_PICTURES[t.kind === 'cosmetics' ? 'Systems' : t.category] || DEFAULT_PICTURES.Balance;
    pic.appendChild(img);
    var body = el(doc, 'span', 'tile-body');
    var tag = el(doc, 'span', 'tile-tag', 'tile-tag');
    tag.textContent = String(t.tag) + DOT + shortDate(t.date);
    var text = el(doc, 'span', 'tile-text', 'tile-text');
    text.textContent = String(t.text);
    body.appendChild(tag);
    body.appendChild(text);
    tile.appendChild(pic);
    tile.appendChild(body);
    return tile;
  }

  /** The parchment pinned by a sword: the major update's page. Drawn once per name, and gone when there is none. */
  function drawMajor(page, root, major) {
    var name = major && typeof major === 'object' && major.name ? String(major.name) : '';
    if (name === page.majorName) return;
    page.majorName = name;
    if (page.major && page.major.parentNode) page.major.parentNode.removeChild(page.major);
    page.major = null;
    if (!name) return;
    var doc = root.ownerDocument;
    var btn = button(doc, 'major', 'major', 'open-major', '');
    btn.setAttribute('aria-label', name + ', major update. Opens in your browser.');
    ['major-paper', 'major-sword'].forEach(function (cls) {
      var part = el(doc, 'span', cls);
      part.setAttribute('aria-hidden', 'true');
      btn.appendChild(part);
    });
    var paper = btn.firstChild;
    [['major-tag', 'Major update'], ['major-name', name], ['major-go', 'Read it']].forEach(function (t) {
      var line = el(doc, 'span', t[0]);
      line.textContent = t[1];
      paper.appendChild(line);
    });
    page.major = btn;
    root.insertBefore(btn, page.note); // under the patch notes panel
  }

  function plural(n, one, many) {
    return n + ' ' + (n === 1 ? one : many);
  }

  /** The friends tile's last row: who is not shown by name. Null when every friend is. */
  function othersLine(f) {
    var top = Array.isArray(f.top) ? f.top : [];
    if (f.friends <= top.length) return null;
    var shownOnline = top.filter(function (t) { return t.status !== 'offline'; }).length;
    var others = Math.max(0, f.online - shownOnline);
    var offline = Math.max(0, f.friends - f.online);
    return [plural(others, 'other', 'others') + ' online', offline + ' offline'];
  }

  function friendRow(doc, t) {
    var row = el(doc, 'div', 'friend is-' + t.status, 'friend');
    var face = el(doc, 'span', 'friend-face');
    if (t.pictureUrl) {
      var img = el(doc, 'img');
      img.alt = '';
      img.decoding = 'async';
      img.src = t.pictureUrl;
      face.appendChild(img);
    } else {
      face.textContent = String(t.name).slice(0, 1).toUpperCase();
    }
    var dot = el(doc, 'span', 'friend-dot');
    var who = el(doc, 'span', 'friend-who');
    var name = el(doc, 'span', 'friend-name', 'friend-name');
    name.textContent = String(t.name);
    var doing = el(doc, 'span', 'friend-doing', 'friend-doing');
    doing.textContent = String(t.doing);
    who.appendChild(name);
    who.appendChild(doing);
    row.appendChild(face);
    row.appendChild(dot);
    row.appendChild(who);
    return row;
  }

  /** Fill the friends tile. With `f` null (the numbers have not arrived yet) it holds its place with only its label. */
  function fillFriends(doc, tile, f) {
    while (tile.firstChild) tile.removeChild(tile.firstChild);
    var tag = el(doc, 'p', 'tile-tag');
    tag.textContent = 'Friends';
    tile.appendChild(tag);
    if (!f) return;
    var only = f.state === 'signedOut' ? 'Sign in after you enter to see your friends.'
      : f.friends === 0 ? 'Add friends in the game to see them here.' : null;
    if (only === null) {
      var rows = el(doc, 'div', 'friend-rows');
      (Array.isArray(f.top) ? f.top : []).forEach(function (t) { rows.appendChild(friendRow(doc, t)); });
      tile.appendChild(rows);
      only = othersLine(f);
      if (only === null) return;
      // Two counts set apart, with a dot between them.
      var rest = el(doc, 'p', 'friend-line friend-rest', 'friends-line');
      [only[0], DOT.trim(), only[1]].forEach(function (text, i) {
        var part = el(doc, 'span', i === 1 ? 'friend-sep' : 'friend-part');
        part.textContent = text;
        rest.appendChild(part);
      });
      tile.appendChild(rest);
      return;
    }
    var line = el(doc, 'p', 'friend-line is-only', 'friends-line');
    line.textContent = only;
    tile.appendChild(line);
  }

  /**
   * The "Latest" tiles: the gameplay note on top, then the cosmetics note and the friends tile side by side. The news
   * and the friends numbers arrive at different moments, so the friends tile holds its place from the first tile on
   * (nothing resizes when the numbers land) and each part is redrawn only when its own data changes.
   */
  function drawTiles(page, news, friends) {
    var list = Array.isArray(news) ? news.filter(function (t) { return t && (t.kind === 'gameplay' || t.kind === 'cosmetics'); }) : [];
    var f = friends && typeof friends === 'object' && (friends.state === 'signedOut' || friends.state === 'ok') ? friends : null;
    var doc = page.tiles.ownerDocument;
    var shown = list.length > 0 || !!f;
    var newsKey = JSON.stringify([list, shown]);
    if (newsKey !== page.newsKey) {
      page.newsKey = newsKey;
      page.newsList = list;
      while (page.tiles.firstChild) page.tiles.removeChild(page.tiles.firstChild);
      setHidden(page.news, !shown);
      page.friendsKey = null;
      if (shown) {
        if (!page.friendsTile) page.friendsTile = el(doc, 'article', 'tile tile-friends', 'tile-friends');
        var lone = true;
        list.forEach(function (t, i) {
          if (t.kind === 'cosmetics') lone = false;
          page.tiles.appendChild(newsTile(doc, t, i, t.kind === 'gameplay'));
        });
        page.friendsTile.classList.toggle('is-wide', lone);
        page.tiles.appendChild(page.friendsTile);
      }
      if (page.openNote !== null && !list[page.openNote]) closeNote(page);
    }
    var friendsKey = JSON.stringify(f);
    if (shown && friendsKey !== page.friendsKey) {
      page.friendsKey = friendsKey;
      fillFriends(doc, page.friendsTile, f);
    }
  }

  /** One change of the patch notes: its line, then its detail lines under it. */
  function changeItem(doc, c) {
    var li = el(doc, 'li', 'note-change');
    var line = el(doc, 'p', 'note-line');
    line.textContent = String(c.text);
    li.appendChild(line);
    var details = Array.isArray(c.details) ? c.details : [];
    if (details.length > 0) {
      var ul = el(doc, 'ul', 'note-details');
      details.forEach(function (d) {
        var item = el(doc, 'li');
        item.textContent = String(d);
        ul.appendChild(item);
      });
      li.appendChild(ul);
    }
    return li;
  }

  /** Draw the full patch notes into the panel: a heading per day, newest first. */
  function drawNotes(page, days) {
    var doc = page.note.ownerDocument;
    while (page.noteBody.firstChild) page.noteBody.removeChild(page.noteBody.firstChild);
    days.forEach(function (day) {
      var section = el(doc, 'section', 'note-day', 'note-day');
      var head = el(doc, 'h3', 'note-date');
      head.textContent = shortDate(day.date);
      var list = el(doc, 'ul', 'note-changes');
      (Array.isArray(day.changes) ? day.changes : []).forEach(function (c) { list.appendChild(changeItem(doc, c)); });
      section.appendChild(head);
      section.appendChild(list);
      page.noteBody.appendChild(section);
    });
  }

  /** A news tile opens the FULL patch notes in the panel over the page (its own line alone until the notes arrive). */
  function openNote(page, index) {
    var t = page.newsList && page.newsList[index];
    if (!t) return false;
    page.openNote = index;
    var days = Array.isArray(page.notes) && page.notes.length > 0 ? page.notes : [{ date: t.date, changes: [{ text: t.text, details: [] }] }];
    drawNotes(page, days);
    page.noteBody.scrollTop = 0;
    setHidden(page.note, false);
    if (typeof page.noteClose.focus === 'function') page.noteClose.focus();
    return true;
  }

  function closeNote(page) {
    if (page.openNote === null) return false;
    var index = page.openNote;
    page.openNote = null;
    setHidden(page.note, true);
    var back = page.tiles.querySelector('[data-note="' + index + '"]');
    if (back && typeof back.focus === 'function') back.focus();
    return true;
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

    setText(page.version, state.version ? 'V' + state.version : '');

    setText(page.load.text, String(view.load.label));
    setPercent(page.load, view.load.percent);
    setHidden(page.tryAgain, !view.load.tryAgain);

    var upd = view.update;
    setHidden(page.updateRow, !upd);
    if (upd) {
      setText(page.update.text, String(upd.label));
      var running = upd.percent === null || upd.percent === undefined;
      setClass(page.updateRow, 'is-running', running);
      if (running) {
        setText(page.update.pct, '');
        setTransform(page.update.fill, '');
      } else {
        setPercent(page.update, upd.percent);
      }
    } else {
      setClass(page.updateRow, 'is-running', false);
    }
    setClass(root, 'has-update', !!upd);

    setButton(page.enter, page.enterWrap, view.enter === 'lit' ? 'lit' : 'dim');
    setButton(page.install, page.installWrap, view.install === 'lit' || view.install === 'dim' ? view.install : 'hidden');

    drawTiles(page, state.news, state.friends);
    drawMajor(page, root, state.major);
    // The full notes arrive a moment after the tiles; a panel that is already open is filled in place.
    var notesKey = JSON.stringify(state.notes || []);
    if (notesKey !== page.notesKey) {
      page.notesKey = notesKey;
      page.notes = Array.isArray(state.notes) ? state.notes : [];
      if (page.openNote !== null) openNote(page, page.openNote);
    }
  }

  /** The page parts render() built in `root` (null before the first render). */
  function pageOf(root) {
    return built.get(root) || null;
  }

  var api = {
    render: render, shortDate: shortDate, DEFAULT_PICTURES: DEFAULT_PICTURES,
    openNote: function (root, index) { var pg = pageOf(root); return pg ? openNote(pg, index) : false; },
    closeNote: function (root) { var pg = pageOf(root); return pg ? closeNote(pg) : false; },
  };
  globalThis.ascentLauncherPage = api;
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})();
