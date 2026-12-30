// THE UPDATE PAGES: /patch-notes and /patch-notes/<slug>. Each major update is one folder, updates/<slug>/update.json: a
// name, a cover and a list of sections. A section's `type` picks one of the layouts in SECTIONS below. README.md
// ("Patch notes") says how to add one. Balance numbers are never typed in: a `changes` or `cards` section names the
// game's own before-and-after files (packages/ui/src/patch-notes/cards, written by `npm run patch:cards`).
//
// Text may use **bold** and ==flagged== words. Everything is HTML-escaped first.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { escapeHtml } from './legal.mjs';

const SITE = fileURLToPath(new URL('..', import.meta.url));
const UPDATES = resolve(SITE, 'updates');
const NOTES = resolve(SITE, '../../packages/ui/src/patch-notes/cards');
const ORIGIN = 'https://projectascent.app';
const json = (path) => JSON.parse(readFileSync(path, 'utf8'));

export const rich = (text) =>
  escapeHtml(text).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/==([^=]+)==/g, '<span class="flagged">$1</span>');
export const cardsOf = (note) => json(resolve(NOTES, `${note}.json`));

/** Every update, newest first (`order` counts up). Drafts (`live: false`) only when asked for. */
export function updatesFor({ drafts }) {
  if (!existsSync(UPDATES)) return [];
  return readdirSync(UPDATES, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => ({ slug: e.name, ...json(resolve(UPDATES, e.name, 'update.json')) }))
    .filter((u) => u.live || drafts)
    .sort((a, b) => b.order - a.order);
}

/* -- Small parts -------------------------------------------------------------------------------------------------- */

const img = (src, size, { alt = '', cls = '', eager = false, attrs = '' } = {}) =>
  `<img${cls ? ` class="${cls}"` : ''}${attrs ? ` ${attrs}` : ''} src="${src}" alt="${escapeHtml(alt)}" width="${size[0]}" height="${size[1]}"${eager ? '' : ' loading="lazy" decoding="async"'} />`;
const SQ = [512, 512];

/** How an element moves against the page. shift: how far it lags (or, below 0, leads) the scroll, in screen heights.
 *  depth: how many pixels it slides against the mouse. zoom: how much it grows on the way past. The stylesheet runs the
 *  scroll part where the browser can; src/scroll.ts runs it everywhere else, and the mouse part. */
const move = (shift, depth = 0, zoom = 1) => `data-shift="${shift}" data-depth="${depth}" style="--shift:${shift};--zoom:${zoom}"`;

/** A location's four painted layers, far to near. A phone gets the strip of each that it shows: a whole one is 8 MB of
 *  memory, and a page of them made iPhones reload it. */
const LAYERS = [[0.46, 8, 1.02], [0.3, 18, 1.06], [0.1, 32, 1.14], [-0.16, 54, 1.3]];
const scenery = (place, eager = false) =>
  `<div class="scene__art scene__art--${place}" aria-hidden="true">${LAYERS.map((m, i) => `<picture><source media="(max-width: 480px)" srcset="/art/patch/${place}-${i}-phone.webp" />${img(`/art/patch/${place}-${i}.webp`, [2200, 933], { eager, cls: `layer layer--${i}`, attrs: move(...m) })}</picture>`).join('')}</div>`;

const heading = (s) => `<header class="head" data-reveal>${s.flag ? `<p class="flag">${escapeHtml(s.flag)}</p>` : ''}${s.kicker ? `<p class="head__kicker">${escapeHtml(s.kicker)}</p>` : ''}<h2>${rich(s.title)}</h2>${s.lede ? `<p class="head__lede">${rich(s.lede)}</p>` : ''}</header>`;
const open = (s, cls, attrs = '') => `<section${s.id ? ` id="${s.id}"` : ''} class="sec tone-${s.tone} ${cls}"${attrs ? ` ${attrs}` : ''}>`;
const hint = (mouse, touch) => `<p class="hint"><span class="on-hover">${mouse}</span><span class="on-touch">${touch}</span></p>`;

const band = (s) => (s.scene ? `<div class="scene band" data-scene>${scenery(s.scene)}</div>\n` : '');
/** Big faint paintings drifting behind a section that has no scene of its own. */
const drift = (s) => (s.drift ? `<div class="sky" aria-hidden="true">${s.drift.map((src, i) => img(src, SQ, { cls: `drift drift--${i}`, attrs: move([0.5, -0.35][i % 2], 24, 1.15) })).join('')}</div>` : '');
/** What one or two Ancients make of a hero. */
const ancients = (list) => (list ? `<ul class="boons" role="list">${list.map((a) => `<li class="boon boon--${a.ancient}">${img(`/art/patch/ancient-${a.ancient}.webp`, [360, 360])}<div><h4>Ancient of ${cap(a.ancient)}</h4><p>${rich(a.text)}</p></div></li>`).join('')}</ul>` : '');

/* -- Balance cards ------------------------------------------------------------------------------------------------ */

/** `text` with the words that are not in `other` marked (whatever is in the longest common run of words stayed). */
export function markChanged(text, other) {
  const a = text.replace(/\*\*/g, '').split(' ');
  const b = other.replace(/\*\*/g, '').split(' ');
  const len = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--) len[i][j] = a[i] === b[j] ? len[i + 1][j + 1] + 1 : Math.max(len[i + 1][j], len[i][j + 1]);
  const out = [];
  let i = 0;
  let j = 0;
  while (i < a.length) {
    if (j < b.length && a[i] === b[j]) { out.push(escapeHtml(a[i])); i++; j++; }
    else if (j < b.length && len[i][j + 1] > len[i + 1][j]) j++;
    else { out.push(`<mark>${escapeHtml(a[i])}</mark>`); i++; }
  }
  return out.join(' ').replace(/<\/mark> <mark>/g, ' ');
}

const chip = (label, was, now) => `<span class="chip">${label} <s>${was}</s> <b>${now}</b></span>`;
/** The figures a card changed, or one plain chip where its words did. */
export function chips({ now, was = {} }) {
  const out = [];
  if (was.armor !== undefined) out.push(chip('Armor', was.armor, now.armor));
  if (was.tier !== undefined) out.push(chip('Tier', was.tier, now.tier));
  if (was.cost !== undefined) out.push(chip('Cost', was.cost, now.cost));
  if (was.a !== undefined || was.h !== undefined) out.push(chip('Stats', `${was.a ?? now.a}/${was.h ?? now.h}`, `${now.a}/${now.h}`));
  if (was.x !== undefined) out.push(`<span class="chip"><b>${now.k === 'hero' ? 'Hero power' : 'New text'}</b></span>`);
  return out;
}
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const kindOf = (now) => {
  if (now.k === 'hero') return now.power;
  if (now.k !== 'minion') return now.k === 'spell' ? `Tier ${now.tier} spell` : cap(now.k);
  return `Tier ${now.tier} ${now.all ? 'All types' : now.t && now.t !== 'neutral' ? cap(now.t) : 'minion'}`;
};
const side = (cls, label, fig, text) =>
  `<span class="side side--${cls}"><span class="side__label">${label}${fig ? `<span>${fig}</span>` : ''}</span><span class="side__text">${text}</span></span>`;
const changeTile = (card) => {
  const { now, was = {} } = card;
  const oldText = was.x ?? now.x;
  const fig = (c) => (now.armor !== undefined ? `Armor ${c.armor ?? now.armor}` : now.a === undefined ? '' : `Tier ${c.tier ?? now.tier}, ${c.a ?? now.a}/${c.h ?? now.h}`);
  return `<li><button type="button" class="change" data-change aria-expanded="false">
${img(`/art/patch/card-${now.id}.webp`, [400, 400], { cls: 'change__art' })}
<span class="change__head"><span class="change__name">${escapeHtml(now.n)}</span><span class="change__kind">${kindOf(now)}</span><span class="change__chips">${chips(card).join('')}</span></span>
<span class="change__detail"><span class="change__name">${escapeHtml(now.n)}</span>${side('was', 'Before', fig(was), markChanged(oldText, now.x))}${side('now', 'Now', fig(now), markChanged(now.x, oldText))}</span>
</button></li>`;
};

/* -- Section layouts ---------------------------------------------------------------------------------------------- */

const SECTIONS = {
  /** A hero or any one big thing: the painting breaking out of its frame, a slip for what comes with it, loose art drifting. */
  spotlight: (s) => `${band(s)}${open(s, `spot${s.scene ? ' spot--scene' : ''}`, 'data-scene')}
<div class="spot__title" data-reveal>${s.flag ? `<p class="flag">${escapeHtml(s.flag)}</p>` : ''}<p class="spot__kicker">${escapeHtml(s.kicker)}</p><h2>${rich(s.title)}</h2></div>
<div class="spot__art"><div class="spot__window">${img(s.art, SQ, { alt: s.alt, attrs: move(0.03, 0, 1.04) })}</div></div>
${(s.floats ?? []).map((src, i) => img(src, [240, 240], { cls: `float float--${i}`, attrs: move([0.45, -0.3, -0.6, 0.3][i % 4], [10, 34, 60, 18][i % 4], [1, 1.15, 1.4, 1][i % 4]) })).join('')}
<div class="spot__text" data-reveal>${s.quote ? `<p class="spot__quote">${escapeHtml(s.quote)}</p>` : ''}${s.text.map((t) => `<p>${rich(t)}</p>`).join('')}</div>
${s.slip ? `<aside class="slip"><p class="flag flag--small">${escapeHtml(s.slip.flag)}</p>${img(s.slip.art, SQ)}<div><h3>${escapeHtml(s.slip.title)}</h3><p>${rich(s.slip.text)}</p></div></aside>` : ''}
${s.ancients ? `<div class="spot__ancients" data-reveal><h3>With an Ancient at their side</h3>${ancients(s.ancients)}</div>` : ''}
</section>`,

  /** Pinned while the page scrolls: each step's piece flies into the thing in the middle. */
  core: (s) => `${open(s, 'core', `data-seq style="--steps:${s.steps.length}"`)}
<div class="core__pin">${heading(s)}
<div class="core__stage"><span class="core__glow" aria-hidden="true"></span>${img(s.art, SQ, { cls: 'core__body', alt: s.alt })}
<ul class="core__sockets" aria-hidden="true">${'<li></li>'.repeat(s.steps.length)}</ul>
${s.steps.map((st) => `<span class="piece" data-piece>${img(st.art, [240, 240])}</span>`).join('')}</div>
<ol class="core__steps" role="list">${s.steps.map((st) => `<li data-step><b>${escapeHtml(st.name)}</b> <span>${rich(st.text)}</span></li>`).join('')}</ol>
</div></section>`,

  /** A row of tiles; pointing at one, or tapping it, brings up its card. */
  picker: (s) => `${band(s)}${open(s, `picker${s.scene ? ' sec--scene' : ''}`, 'data-scene')}${drift(s)}${heading(s)}
${hint('Point at one to see what it does.', 'Tap one to see what it does.')}
<ul class="picker__tiles" role="list" data-picker="${s.key}" style="--tiles:${s.items.length}">${s.items.map((it, i) => `<li><button type="button" class="tile" data-${s.key}="${it.id}" aria-pressed="${!i}" aria-controls="${s.key}-${it.id}">${img(it.art, [240, 240])}<span>${escapeHtml(it.label)}</span></button></li>`).join('\n')}</ul>
<div class="picker__stage" aria-live="polite">${s.items.map((it, i) => `<article class="card${i ? '' : ' is-on'}" id="${s.key}-${it.id}" data-${s.key}-panel="${it.id}"${i ? ' hidden' : ''}>${img(it.art, [480, 480])}<div><p class="card__kicker">${escapeHtml(it.kicker)}</p><h3>${escapeHtml(it.name)}</h3><p>${rich(it.text)}</p>${it.note ? `<p class="card__note">${escapeHtml(it.note)}</p>` : ''}</div>${ancients(it.ancients)}</article>`).join('\n')}</div>
</section>`,

  /** One full scene for each hero: the painting, the hero power as a button you can press, and what happens when you do. */
  heroes: (s) => `${band(s)}${open(s, 'heroes sec--scene')}${heading(s)}</section>
${s.items.map((h, i) => `${open(h, `hero${i % 2 ? ' hero--flip' : ''}`, 'data-scene')}
<div class="sky" aria-hidden="true">${img(h.power.art, [640, 640], { attrs: move(0.3, 20, 1.2) })}</div>
<div class="hero__art"><div class="hero__window">${img(h.art, SQ, { alt: h.name, attrs: move(0.04, 0, 1.06) })}</div></div>
<div class="hero__body"><h2>${escapeHtml(h.name)}</h2><p class="hero__quote">${escapeHtml(h.quote)}</p>
<div class="moment moment--${h.moment.kind}" data-moment>
<div class="power"><button type="button" class="power__btn" data-cast aria-label="Play ${escapeHtml(h.power.name)}">${img(h.power.art, [640, 640])}</button>${h.power.cost ? `<span class="power__cost" aria-hidden="true">${h.power.cost}</span>` : ''}<div><h3>${escapeHtml(h.power.name)}</h3><p>${rich(h.power.text)}</p>${h.note ? `<p class="power__note">${escapeHtml(h.note)}</p>` : ''}</div></div>
<div class="moment__stage">${[h.moment.pieces, h.moment.next].filter(Boolean).map((row, r) => `<ul class="moment__row moment__row--${h.moment.next && !r ? 'old' : 'new'} is-${h.moment.shape}" role="list" style="--n:${row.length}"${h.moment.next && !r ? ' aria-hidden="true"' : ''}>${row.map((p, j) => `<li style="--i:${j}">${img(p.art, [280, 280])}<b>${escapeHtml(p.name)}</b>${p.sub ? `<span>${escapeHtml(p.sub)}</span>` : ''}${h.moment.kind === 'trio' ? '<em>+1/+1</em>' : ''}</li>`).join('')}</ul>`).join('')}</div>
<p class="moment__caption">${escapeHtml(h.moment.caption)}</p></div></div>
<div class="hero__ancients" data-reveal>${ancients(h.ancients)}</div>
</section>`).join('\n')}`,

  /** A slider over things whose number grows with the Shop Tier. `{N}` in a text is the number, `num` its value at each Tier. */
  tiers: (s) => `${open(s, 'tiers', 'data-tiers')}${heading(s)}
<div class="tiers__bar"><label for="${s.id}-tier">${escapeHtml(s.label)} <output for="${s.id}-tier" data-tier>${s.start}</output></label>
<input id="${s.id}-tier" type="range" min="1" max="6" step="1" value="${s.start}" /><span class="tiers__marks" aria-hidden="true">${[1, 2, 3, 4, 5, 6].map((n) => `<i>${n}</i>`).join('')}</span></div>
${s.groups.map((g) => `${g.title ? `<h3 class="tiers__title">${escapeHtml(g.title)}</h3>` : ''}<ul class="tiers__grid" role="list">${g.items.map((it) => {
    const now = it.num?.[s.start - 1];
    const live = (n) => `<span data-n>${n}</span>`;
    return `<li class="worth"${it.num ? ` data-num="${it.num.join(',')}"` : ''}><span class="worth__gem">${img(it.art, [240, 240])}</span><div><h4>${escapeHtml(it.name)}</h4><p class="worth__cost">${it.cost} Gold</p><p>${rich(it.text).replaceAll('{N}', live(now))}</p></div></li>`;
  }).join('\n')}</ul>${g.note ? `<p class="tiers__note">${escapeHtml(g.note)}</p>` : ''}`).join('\n')}
</section>`,

  /** Whole cards side by side, from one balance note. */
  cards: (s) => `${open(s, 'cards', 'data-scene')}${heading(s)}
<ul class="cards__row" role="list">${cardsOf(s.note).map(({ now, was }, i) => `<li class="player" ${move([0.1, -0.08, 0.05, -0.12][i % 4])}><div class="player__in" data-tilt>${img(`/art/patch/card-${now.id}.webp`, [400, 400])}${was ? '' : '<p class="flag flag--small">New</p>'}<h3>${escapeHtml(s.names?.[now.id] ?? now.n)}</h3><p class="player__meta">${kindOf(now)}, ${now.a}/${now.h}</p><p>${rich(now.x.replace(/^\*\*Orchestral\.\*\* /, ''))}</p></div></li>`).join('\n')}</ul>
</section>`,

  /** Minions that join and minions that leave. */
  roster: (s) => `${band(s)}${open(s, `roster${s.scene ? ' sec--scene' : ''}`, 'data-scene')}${heading(s)}
<ul class="roster__in" role="list">${s.arriving.map((c, i) => `<li class="player" ${move([0.09, -0.09][i % 2])}><div class="player__in" data-tilt>${img(c.art, [400, 400])}<p class="flag flag--small">New</p><h3>${escapeHtml(c.name)}</h3><p class="player__meta">${escapeHtml(c.meta)}</p><p>${rich(c.text)}</p></div></li>`).join('\n')}</ul>
<div class="roster__out"><h3>Leaving Season 1</h3><ul role="list">${s.leaving.map((c) => `<li data-reveal>${img(c.art, [400, 400])}<div><h4>${escapeHtml(c.name)}</h4><p>${escapeHtml(c.meta)}</p></div></li>`).join('')}</ul></div>
</section>`,

  /** A recording of the real Runeforge (`clip` is its name in `public/captures`), then the update's runes in full. */
  forge: (s) => `${band(s)}${open(s, 'forge sec--scene', 'data-scene')}${heading(s)}
<figure class="forge__clip" data-capture="${s.clip}" data-phone-clip><img data-poster src="/captures/${s.clip}.jpg" alt="${escapeHtml(s.clipAlt)}" width="1600" height="900" loading="lazy" /></figure>
<h3 class="forge__lead">${escapeHtml(s.runesTitle)}</h3>
<ul class="forge__runes" role="list">${s.runes.map((r) => `<li data-reveal>${img(r.art, [300, 300])}<div><h4>${escapeHtml(r.name)}</h4><p>${rich(r.text)}</p></div></li>`).join('\n')}</ul>
</section>`,

  /** Balance: every card or hero the named notes changed, before and after. `pairs`: heroes whose Ancient changed. */
  changes: (s) => `${open(s, 'changes')}${heading(s)}
${hint('Point at a card to see it before and after.', 'Tap a card to see it before and after.')}
<ul class="changes__grid" role="list">${s.notes.flatMap(cardsOf).map(changeTile).join('\n')}</ul>
${s.pairs ? `<h3 class="pairs__title">${escapeHtml(s.pairsTitle)}</h3><ul class="boons" role="list">${s.pairs.map((p) => `<li class="boon boon--${p.ancient}">${img(`/art/patch/ancient-${p.ancient}.webp`, [360, 360])}<div><h4>${escapeHtml(p.hero)}, Ancient of ${cap(p.ancient)}</h4><p>${rich(p.text)}</p><p class="boon__was">Before: ${rich(p.was)}</p></div></li>`).join('')}</ul>` : ''}</section>`,

  /** Short notes with a small picture each. `flags`: the game's tribe flags hung in a row above them. */
  tiles: (s) => `${open(s, 'tiles')}${heading(s)}${s.flags ? `<div class="flags" aria-hidden="true">${s.flags.map((t, i) => img(`/art/patch/flag-${t}.webp`, [210, 354], { attrs: `style="--i:${i}"` })).join('')}</div>` : ''}<ul class="tiles__grid" role="list">${s.items.map((t) => `<li data-reveal>${img(t.art, [128, 128])}<div><h3>${escapeHtml(t.title)}</h3><p>${rich(t.text)}</p></div></li>`).join('\n')}</ul></section>`,

  list: (s) => `${open(s, 'list')}${heading(s)}<ul class="list__items">${s.items.map((t) => `<li>${rich(t)}</li>`).join('\n')}</ul></section>`,
};
export const SECTION_TYPES = Object.keys(SECTIONS);

/* -- Pages -------------------------------------------------------------------------------------------------------- */

/** `picture` is the update whose card a pasted link shows: `public/share/<slug>.jpg`, made by `share-card.mjs`. */
const shell = ({ title, description, path, live, body, picture, nav = '' }) => `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(title)}</title>
    <link rel="canonical" href="${ORIGIN}${path}" />
    <meta name="description" content="${escapeHtml(description)}" />${live ? '' : '\n    <meta name="robots" content="noindex" />'}
    <meta property="og:type" content="website" />
    <meta property="og:url" content="${ORIGIN}${path}" />
    <meta property="og:site_name" content="ASCENT" />
    <meta property="og:title" content="${escapeHtml(title)}" />
    <meta property="og:description" content="${escapeHtml(description)}" />
    <meta property="og:image" content="${ORIGIN}/share/${picture.slug}.jpg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="${escapeHtml(`${picture.name}: ${picture.cast.map((c) => c.name).join(', ')}`)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="theme-color" content="#0d1220" />
    <link rel="icon" type="image/png" href="/icon-192.png" />
    <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
    <link rel="stylesheet" href="/fonts/fonts.css" />
    <script>document.documentElement.classList.add('js');</script>
  </head>
  <body class="patch">
    <nav class="bar" aria-label="Patch notes">
      <a class="bar__home" href="/">${img('/hero/logo.webp', [480, 492], { eager: true })}<span>ASCENT</span></a>
      ${nav}
      ${path === '/patch-notes' ? '' : '<a class="bar__all" href="/patch-notes">All updates</a>'}
    </nav>
${body}
    <footer class="get">
      <h2>Play it free</h2>
      <div class="download">
        <p class="download__platform">Windows, free to play</p>
        <a class="gem" data-download href="https://github.com/kcodea/ascent/releases/latest/download/ASCENT-Setup.exe">Download free</a>
        <button class="download__copy" type="button" data-copy-link aria-live="polite" hidden>Copy link for your PC</button>
        <p data-copy-url class="download__url" hidden></p>
      </div>
      <p class="get__legal"><a href="/">Home</a><a href="/support">Support</a><a href="/ai">AI Use: Our Promise</a><a href="/terms">Terms of Service</a><a href="/privacy">Privacy Policy</a></p>
    </footer>
    <script type="module" src="/src/patch.ts"></script>
  </body>
</html>
`;

const lockup = (u, tag) => `<${tag} class="lockup">${u.title.map((l) => `<span class="lockup__line tone-${l.tone}" data-text="${escapeHtml(l.text)}"><span class="lockup__face">${escapeHtml(l.text)}</span></span>`).join(' ')}</${tag}>`;

export function renderUpdate(u) {
  const body = `    <header class="scene cover" data-scene>${scenery(u.scene, true)}
      <div class="cover__in">
        <div class="cover__title" ${move(0.14, 10)}>${lockup(u, 'h1')}<p class="flag cover__tag">${escapeHtml(u.tag)}</p></div>
        <ul class="cast" role="list">${u.cast.map((c) => `<li${c.wide ? ' class="is-wide"' : ''}><a href="#${c.to}">${img(c.art, SQ, { eager: true })}<span>${escapeHtml(c.name)}</span></a></li>`).join('')}</ul>
        <p class="cover__summary">${escapeHtml(u.summary)}</p><p class="cover__lede">${escapeHtml(u.lede)}</p>${u.soon ? `<p class="cover__soon">${escapeHtml(u.soon)}</p>` : ''}
      </div>
    </header>
    <main>
${u.sections.map((s) => {
    if (!SECTIONS[s.type]) throw new Error(`updates/${u.slug}: no section type "${s.type}" (${SECTION_TYPES.join(', ')})`);
    return SECTIONS[s.type](s);
  }).join('\n')}
    </main>`;
  const nav = `<ul class="bar__links" role="list">${u.sections.filter((s) => s.nav).map((s) => `<li><a href="#${s.id}">${escapeHtml(s.nav)}</a></li>`).join('')}</ul>`;
  return shell({ title: `${u.name} | ASCENT patch notes`, description: u.share, path: `/patch-notes/${u.slug}`, live: u.live, body, picture: u, nav });
}

export function renderIndex(updates) {
  const body = `    <main class="shelf"><h1>Patch notes</h1><p>Every major update to ASCENT. The full list of changes is in the game, under Patch Notes.</p>
      <ul role="list">${updates.map((u, i) => `<li><a class="shelf__item" href="/patch-notes/${u.slug}" data-scene>${scenery(u.scene, i === 0)}<span class="shelf__text">${lockup(u, 'h2')}<span class="shelf__date">${escapeHtml(u.date)}</span><span>${escapeHtml(u.summary)}</span></span></a></li>`).join('')}</ul></main>`;
  return shell({ title: 'Patch notes | ASCENT', description: 'Every major update to ASCENT, a free card-based auto-battler.', path: '/patch-notes', live: updates.some((u) => u.live), body, picture: updates[0] });
}
