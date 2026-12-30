// @vitest-environment jsdom
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { INSTALLER_URL } from './download';

// Resolve from the path, not `new URL(...)`: under jsdom the global URL is jsdom's, which node's fileURLToPath rejects.
const INDEX = resolve(dirname(fileURLToPath(import.meta.url)), '../index.html');
const PUBLIC_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../public');

beforeAll(() => {
  const parsed = new DOMParser().parseFromString(readFileSync(INDEX, 'utf8'), 'text/html');
  document.replaceChild(document.importNode(parsed.documentElement, true), document.documentElement);
});

describe('index.html', () => {
  it('sections appear in the approved order', () => {
    expect([...document.querySelectorAll('main > section, header#top, footer#get')].map((e) => e.id)).toEqual([
      'top',
      'async',
      'runeforge',
      'ancients',
      'tracking',
      'earn',
      'modes',
      'get',
    ]);
  });

  it('has exactly two download links, both to the installer', () => {
    const links = [...document.querySelectorAll<HTMLAnchorElement>('a[data-download]')];
    expect(links).toHaveLength(2);
    for (const a of links) expect(a.getAttribute('href')).toBe(INSTALLER_URL);
    expect(document.querySelector('#top a[data-download]')).not.toBeNull();
    expect(document.querySelector('#get a[data-download]')).not.toBeNull();
  });

  it('each download link is followed by the unsigned-installer note and a hidden copy-link button', () => {
    for (const a of document.querySelectorAll('a[data-download]')) {
      expect(a.textContent!.trim()).toBe('Download free');
      const note = a.nextElementSibling!;
      expect(note.matches('p[data-download-note]')).toBe(true);
      expect(note.textContent).toMatch(/unknown publisher/i);
      expect(note.textContent).toMatch(/More info/);
      expect(note.textContent).toMatch(/Run anyway/);
      expect(note.id).toBeTruthy();
      expect(a.getAttribute('aria-describedby')).toBe(note.id);
      expect(document.querySelectorAll(`[id="${note.id}"]`)).toHaveLength(1);
      const copy = note.nextElementSibling as HTMLButtonElement;
      expect(copy.matches('button[data-copy-link]')).toBe(true);
      expect(copy.hidden).toBe(true);
      expect(copy.textContent!.trim()).toBe('Copy link for your PC');
      expect(copy.getAttribute('aria-live')).toBe('polite');
      const url = copy.nextElementSibling as HTMLElement;
      expect(url.matches('p[data-copy-url].download__url')).toBe(true);
      expect(url.hidden).toBe(true);
      expect(url.textContent).toBe('');
      expect(a.parentElement!.textContent).toMatch(/Windows, free to play/);
    }
  });

  it('the Runeforge section says a rune is taken at every forge visit', () => {
    expect(document.querySelector('#runeforge h2')!.textContent).toBe('Powerful effects that transform your run.');
    const lede = document.querySelector('#runeforge .lede')!.textContent!;
    expect(lede).toMatch(/On turns 6 and 9, the forge opens, offering four/);
    expect(lede).toMatch(/new set of runes\./);
    expect(document.querySelector('#runeforge')!.textContent).not.toMatch(/One rune for the whole run/);
  });

  it('the async points keep list semantics with their list styling removed', () => {
    expect(document.querySelector('ol.points')!.getAttribute('role')).toBe('list');
  });

  it('the top scene is a sky and four team layers, each with a depth for the mouse to slide it by, nearest last', () => {
    const scene = document.querySelector('.top .top__scene[aria-hidden="true"]')!;
    const layers = [...scene.querySelectorAll<HTMLImageElement>('img[data-depth]')];
    expect(layers.map((l) => l.getAttribute('src'))).toEqual([
      '/hero/sky.webp',
      '/hero/left-back.webp',
      '/hero/right-back.webp',
      '/hero/left-front.webp',
      '/hero/right-front.webp',
    ]);
    const depths = layers.map((l) => Number(l.dataset.depth));
    // The sky slides least, then the two far pairs, then the two near pairs.
    const [sky, backA, backB, frontA, frontB] = depths;
    expect(sky).toBeLessThan(Math.min(backA, backB));
    expect(Math.max(backA, backB)).toBeLessThan(Math.min(frontA, frontB));
    for (const l of layers) {
      expect(l.alt).toBe('');
      expect(existsSync(resolve(PUBLIC_DIR, l.getAttribute('src')!.slice(1))), l.getAttribute('src')!).toBe(true);
    }
  });

  it('the logo is the owner\'s painted mark, sized to match the file, and silent beside the ASCENT heading', () => {
    const crest = document.querySelector<HTMLImageElement>('img.top__crest')!;
    expect(crest.getAttribute('src')).toBe('/hero/logo.webp');
    expect(crest.getAttribute('width')).toBe('480');
    expect(crest.getAttribute('height')).toBe('492');
    expect(crest.alt).toBe('');
  });

  it('pack images declare the size they are shipped at', () => {
    const imgs = [...document.querySelectorAll<HTMLImageElement>('#earn img[src^="/art/packs/"]')];
    expect(imgs).toHaveLength(5 + 13);
    for (const img of imgs) expect(`${img.getAttribute('width')}x${img.getAttribute('height')}`, img.getAttribute('src')!).toBe('360x540');
  });

  it('lists the thirteen themed packs in a row with an arrow at each end', () => {
    const reel = document.querySelector('#earn [data-reel]')!;
    expect(reel.querySelector('button[data-reel-prev][aria-label]')).not.toBeNull();
    expect(reel.querySelector('button[data-reel-next][aria-label]')).not.toBeNull();
    const items = [...reel.querySelectorAll('[data-reel-track] > li[data-themed]')];
    expect(items.map((li) => li.querySelector('.pack__name')!.textContent)).toEqual([
      'Scribble', 'Plushie', '8 Bit', 'Voxel', 'Low Poly', 'Sketchbook', 'Encore', 'Crayon', 'Sports', 'Stained Glass', 'Sci-Fi', 'Watercolor', 'Chibi',
    ]);
    for (const li of items) expect(li.querySelector('img')!.getAttribute('src')).toBe(`/art/packs/themed-${li.getAttribute('data-themed')}.webp`);
  });

  it('has a favicon, a touch icon and a theme colour matching the night token', () => {
    expect(document.querySelector('link[rel="icon"][type="image/png"]')!.getAttribute('href')).toBe('/icon-192.png');
    expect(document.querySelector('link[rel="apple-touch-icon"]')!.getAttribute('href')).toBe('/apple-touch-icon.png');
    for (const f of ['icon-192.png', 'apple-touch-icon.png']) expect(existsSync(resolve(PUBLIC_DIR, f)), f).toBe(true);
    const tokens = readFileSync(resolve(dirname(INDEX), 'src/styles/tokens.css'), 'utf8');
    const night = /--night:\s*(#[0-9a-f]{3,8})\s*;/i.exec(tokens)![1];
    expect(document.querySelector('meta[name="theme-color"]')!.getAttribute('content')!.toLowerCase()).toBe(night.toLowerCase());
  });

  it('every capture slot has a poster image with alt text', () => {
    const slots: [string, string][] = [
      ['discover-timer', 'async'],
      ['gold-fuse', 'async'],
      ['rearrange', 'async'],
      ['save-continue', 'async'],
      ['runeforge', 'runeforge'],
      ['ancient-select', 'ancients'],
      ['career-chart', 'tracking'],
      ['pack-opening', 'earn'],
    ];
    expect(document.querySelectorAll('figure[data-capture]')).toHaveLength(slots.length);
    for (const [s, section] of slots) {
      const img = document.querySelector<HTMLImageElement>(`#${section} figure[data-capture="${s}"] img[data-poster]`)!;
      expect(img, s).not.toBeNull();
      expect(img.getAttribute('src')).toBe(`/captures/${s}.jpg`);
      expect(img.alt.length).toBeGreaterThan(10);
      expect(img.getAttribute('width')).toBeTruthy();
      expect(img.getAttribute('height')).toBeTruthy();
      expect(img.getAttribute('loading')).toBe('lazy');
    }
  });

  it('the async section lists its four points in order, each with a game medallion and its own clip', () => {
    const points = [...document.querySelectorAll('#async .point')];
    expect(points.map((p) => p.getAttribute('data-point'))).toEqual(['clock', 'fuse', 'swap', 'save']);
    for (const p of points) {
      expect(p.querySelector('.point__icon img[alt=""]')!.getAttribute('src'), p.getAttribute('data-point')!).toMatch(/^\/art\/medallions\/\w+\.webp$/);
      expect(p.querySelector('.point__text h3')!.textContent!.length).toBeGreaterThan(8);
      expect(p.querySelector('.point__text p')!.textContent!.length).toBeGreaterThan(30);
    }
    expect([...document.querySelectorAll('#async figure[data-capture]')].map((f) => f.getAttribute('data-capture'))).toEqual(['discover-timer', 'gold-fuse', 'rearrange', 'save-continue']);
  });

  it('the Ancients section states the real rule', () => {
    const t = document.querySelector('#ancients')!.textContent!;
    expect(t).toMatch(/16 points/);
    expect(t).toMatch(/hero power/i);
    expect(t).toMatch(/6 Ancients in total, and you will choose from 3/);
    const imgs = [...document.querySelectorAll<HTMLImageElement>('#ancients [data-ancient] img')];
    expect(imgs).toHaveLength(6);
    expect(imgs.map((i) => i.getAttribute('src'))).toEqual(
      ['bonds', 'death', 'fortune', 'genesis', 'time', 'war'].map((n) => `/art/ancients/${n}.webp`),
    );
    for (const name of ['Bonds', 'Death', 'Fortune', 'Genesis', 'Time', 'War']) expect(t).toContain(name);
  });

  it('introduces Indy and his standard hero power between the six Ancients and the showcase', () => {
    const base = document.querySelector('#ancients > .herobase')!;
    expect(base.previousElementSibling!.classList.contains('ancients')).toBe(true);
    expect(base.nextElementSibling!.classList.contains('ashow')).toBe(true);
    expect(base.querySelector('h3')!.textContent).toBe('Indy');
    // The game's own wording for Masterwork (packages/sim/src/heroes.ts).
    expect(base.querySelector('.herobase__text')!.textContent).toBe('MasterworkMake a friendly minion Gilded. Recharges after you spend 75 Gold.');
    for (const src of ['/art/heroes/indy.webp', '/art/powers/indy.webp']) expect(base.querySelector(`img[src="${src}"]`), src).not.toBeNull();
  });

  it('shows the ladder medals and the five pack rarities, and says Aether is never bought', () => {
    const tracking = document.querySelector('#tracking')!.textContent!;
    for (const r of ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Ascendant']) expect(tracking).toContain(r);
    expect(document.querySelectorAll('#tracking img[src^="/art/ranks/"]')).toHaveLength(6);
    const earn = document.querySelector('#earn')!.textContent!;
    expect(earn).toMatch(/free to earn and unlock, always/i);
    const lede = document.querySelector('#earn .lede')!.textContent!.replace(/\s+/g, ' ');
    expect(earn).toMatch(/The Pack Shop/);
    expect(lede).toMatch(/Aether is not and will never be purchasable with real money\./);
    // Chests are retired in the game: the page must not bring them back.
    expect(document.body.textContent).not.toMatch(/\bchests?\b/i);
    expect([...document.querySelectorAll('#earn [data-pack]')].map((p) => p.getAttribute('data-pack'))).toEqual(['common', 'rare', 'epic', 'legendary', 'ancient']);
    for (const c of ['Common', 'Rare', 'Epic', 'Legendary', 'Ancient']) expect(earn).toContain(c);
  });

  it('Live Games sits with the Career page, under the medals, and not in the modes stage', () => {
    const live = document.querySelector('#tracking > [data-live]')!;
    expect(live.previousElementSibling!.classList.contains('ranks')).toBe(true);
    // It is laid out like the section it sits in: a label, a heading and a lede beside a framed picture.
    expect(live.querySelector('.live__words > .eyebrow')!.textContent).toBe('Live Games');
    expect(live.querySelector('.live__words > h3')!.textContent).toBe('Watch any game as it happens');
    expect(live.querySelector('.live__words > .lede')!.textContent!.length).toBeGreaterThan(80);
    expect(live.querySelector<HTMLImageElement>('figure.capture > img')!.getAttribute('src')).toBe('/modes/live-games.webp');
    expect(existsSync(resolve(PUBLIC_DIR, 'modes/live-games.webp'))).toBe(true);
    expect(live.querySelectorAll('.mode__facts > li')).toHaveLength(3);
    expect(live.hasAttribute('role')).toBe(false);
    expect(document.querySelector('#modes')!.textContent).not.toMatch(/Live Games/);
  });

  it('has about links at the top of the top scene, each to a reading page that exists and links home', () => {
    const links = [...document.querySelectorAll<HTMLAnchorElement>('#top > nav.top__links a')];
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/ai']);
    expect(links.map((a) => a.textContent)).toEqual(['AI Use: Our Promise']);
    for (const a of links) {
      const file = resolve(dirname(INDEX), `${a.getAttribute('href')!.slice(1)}.html`);
      expect(existsSync(file), file).toBe(true);
      const page = new DOMParser().parseFromString(readFileSync(file, 'utf8'), 'text/html');
      expect(page.querySelector('h1')!.textContent).toBe(a.textContent);
      expect(page.querySelector('a.page__home')!.getAttribute('href')).toBe('/');
      expect(page.querySelector('[aria-current="page"]')!.textContent).toBe(a.textContent);
      expect(page.querySelector('[data-page-words]')).not.toBeNull();
    }
  });

  it('has a row of section links under the top scene, one per section, each pointing at a real section, and the patch notes', () => {
    const nav = document.querySelector('main > nav[data-jump]')!;
    expect(nav.getAttribute('aria-label')).toBe('Sections of this page');
    expect(nav.nextElementSibling!.id).toBe('async');
    const hrefs = [...nav.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    expect(hrefs).toEqual(['#runeforge', '#ancients', '#tracking', '#earn', '#modes', '/patch-notes', '#top']);
    // Download goes back up to the main download button, and is never marked as the section in view.
    expect(nav.querySelector('a[href="#top"]')!.hasAttribute('data-jump-plain')).toBe(true);
    expect(document.querySelector('#top .download')).not.toBeNull();
    for (const h of hrefs) if (h!.startsWith('#')) expect(document.querySelector(h!), h!).not.toBeNull();
    for (const a of nav.querySelectorAll('a')) expect(a.textContent!.trim().length).toBeGreaterThan(3);
  });

  it('the modes stage gives all five modes a tab and a full panel', () => {
    expect(document.querySelector('#modes h2')!.textContent).toBe('Five ways to play');
    const ids = ['versus', 'tag-team', 'ranked-duos', 'gauntlet', 'practice'];
    const tabs = [...document.querySelectorAll('#modes [data-stage] [role="tablist"] > [role="tab"]')];
    expect(tabs.map((t) => t.id)).toEqual(ids.map((i) => `mode-tab-${i}`));
    // One tab starts selected; with scripts off every panel shows, so none is hidden in the markup.
    expect(tabs.map((t) => t.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false', 'false', 'false']);
    for (const [n, id] of ids.entries()) {
      const tab = tabs[n]!;
      const panel = document.getElementById(`mode-${id}`)!;
      expect(tab.getAttribute('aria-controls'), id).toBe(panel.id);
      expect(panel.getAttribute('role'), id).toBe('tabpanel');
      expect(panel.getAttribute('aria-labelledby'), id).toBe(tab.id);
      expect(panel.hasAttribute('hidden'), id).toBe(false);
      expect(panel.querySelector('h3')!.textContent, id).toBe(tab.textContent);
      const art = panel.querySelector<HTMLImageElement>('img.mode__art')!;
      expect(art.getAttribute('src'), id).toBe(`/modes/${id}.webp`);
      expect(art.alt.length, id).toBeGreaterThan(10);
      expect(existsSync(resolve(PUBLIC_DIR, `modes/${id}.webp`)), id).toBe(true);
      expect(panel.querySelector('.mode__hook')!.textContent!.length, id).toBeGreaterThan(10);
      expect(panel.querySelector('.mode__text')!.textContent!.length, id).toBeGreaterThan(80);
      expect(panel.querySelectorAll('.mode__facts > li'), id).toHaveLength(3);
      // Two or three stat chips, as the owner's copy has it for each mode.
      expect(panel.querySelectorAll('.mode__stats > li').length, id).toBeGreaterThanOrEqual(2);
      expect(panel.querySelectorAll('.mode__stats > li').length, id).toBeLessThanOrEqual(3);
    }
    // An arrow at each side of the panels, each named for screen readers.
    expect(document.querySelector('#modes .stage__deck > [data-stage-prev]')!.getAttribute('aria-label')).toBe('Previous mode');
    expect(document.querySelector('#modes .stage__deck > [data-stage-next]')!.getAttribute('aria-label')).toBe('Next mode');
    expect(document.querySelectorAll('#modes .stage__deck > [role="tabpanel"]')).toHaveLength(5);
    // Modes that are not live stay off the page.
    expect(document.querySelector('#modes')!.textContent).not.toMatch(/Trial|Cascade/i);
  });

  it('every section has an eyebrow and exactly one h2', () => {
    for (const s of document.querySelectorAll('main > section, footer#get')) {
      expect(s.querySelectorAll('h2'), s.id).toHaveLength(1);
      expect(s.querySelector('.eyebrow'), s.id).not.toBeNull();
    }
    expect(document.querySelectorAll('h1')).toHaveLength(1);
    expect(document.querySelector('h1')!.textContent).toBe('ASCENT');
  });

  it('never makes a banned claim or uses a native tooltip', () => {
    // The whole document (head included) plus every meta content, so share text is held to the same rules.
    const metas = [...document.querySelectorAll('meta[content]')].map((m) => m.getAttribute('content')!);
    const t = [document.documentElement.textContent!, ...metas].join('\n');
    expect(t).not.toMatch(/pay to win/i);
    expect(t).not.toMatch(/never (played )?live|always offline/i);
    expect(t).not.toMatch(/what is an auto-?battler/i);
    expect(t).not.toMatch(/[\u2013\u2014]/);
    expect(document.querySelectorAll('[title], svg title')).toHaveLength(0);
    expect(document.querySelectorAll('[style]')).toHaveLength(0);
  });

  it('never claims every lobby seat is a live player or that you face all seven', () => {
    const metas = [...document.querySelectorAll('meta[content]')].map((m) => m.getAttribute('content')!);
    const t = [document.documentElement.textContent!, ...metas].join('\n');
    expect(t).not.toMatch(/real players/i);
    expect(t).not.toMatch(/seven other players/i);
    expect(t).not.toMatch(/eight-player/i);
    expect(t).toMatch(/lobby of eight/);
    expect(t).toMatch(/snapshots of other players/);
  });

  it('save copy never implies quitting without saving keeps your game', () => {
    const t = document.querySelector('#async [data-point="save"]')!.textContent!;
    expect(t).toMatch(/Save and quit, then continue where you left off/);
    expect(t).not.toMatch(/close the game/i);
  });

  it('has share metadata and the fonts', () => {
    expect(document.title.length).toBeGreaterThan(0);
    // Share cards and the canonical link carry the real address in full.
    expect(document.querySelector('meta[property="og:image"]')!.getAttribute('content')).toBe('https://projectascent.app/share.jpg?v=2');
    expect(document.querySelector('meta[property="og:url"]')!.getAttribute('content')).toBe('https://projectascent.app/');
    expect(document.querySelector('link[rel="canonical"]')!.getAttribute('href')).toBe('https://projectascent.app/');
    expect(document.title).not.toMatch(/waits for you/i);
    expect(document.querySelector('meta[name="description"]')!.getAttribute('content')!.length).toBeGreaterThan(50);
    expect(document.querySelector('meta[property="og:title"]')!.getAttribute('content')).toBeTruthy();
    expect(document.querySelector('meta[property="og:description"]')!.getAttribute('content')).toBeTruthy();
    expect(document.querySelector('meta[name="twitter:card"]')!.getAttribute('content')).toBe('summary_large_image');
    // The fonts ship with the site (scripts/fetch-fonts.mjs): no page links Google Fonts.
    expect(document.querySelector('link[rel="stylesheet"][href="./fonts/fonts.css"]')).not.toBeNull();
    expect(document.documentElement.outerHTML).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
  });

  it('keeps the module entry script', () => {
    expect(document.querySelector('script[type="module"][src="/src/main.ts"]')).not.toBeNull();
  });
});
