// @vitest-environment jsdom
/**
 * The launcher page's "view to DOM" function (render.js). The page is dumb: it draws the LauncherState the shell
 * pushes and reports clicks. Pinned here: the rows, the buttons' lit / dim / hidden states, the news tiles, and
 * that nothing from the state is ever parsed as markup.
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath, URL as NodeURL } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

interface NewsTile {
  kind: 'gameplay' | 'cosmetics'; date: string; tag: string; text: string; category: 'Balance' | 'Systems';
  pictureUrl: string | null;
}
interface NoteDay { date: string; changes: { category: 'Balance' | 'Systems'; text: string; details: string[] }[] }
interface FriendRow { name: string; doing: string; status: 'online' | 'in_game' | 'offline'; pictureUrl: string | null }
type Friends = { state: 'signedOut' } | { state: 'ok'; friends: number; online: number; playing: number; top: FriendRow[] };
interface LauncherView {
  load: { label: string; percent: number; tryAgain: boolean };
  update: null | { label: string; percent: number | null };
  install: 'hidden' | 'dim' | 'lit';
  enter: 'dim' | 'lit';
}
interface LauncherState {
  version: string; view: LauncherView; news: NewsTile[]; notes?: NoteDay[]; friends?: Friends | null; major?: { name: string } | null;
  timing: { fadeMs: number; reducedFadeMs: number; light: string };
  replay: boolean;
}

const require = createRequire(import.meta.url);
const { render, openNote, closeNote } = require('./render.js') as {
  render: (root: HTMLElement, state: LauncherState) => void;
  openNote: (root: HTMLElement, index: number) => boolean;
  closeNote: (root: HTMLElement) => boolean;
};

function state(over: Partial<LauncherState> & { view?: Partial<LauncherView> } = {}): LauncherState {
  const view: LauncherView = {
    load: { label: 'Loading', percent: 25, tryAgain: false },
    update: null,
    install: 'hidden',
    enter: 'dim',
    ...over.view,
  };
  return {
    version: '0.2.28',
    news: [],
    timing: { fadeMs: 500, reducedFadeMs: 300, light: '#000000' },
    replay: false,
    ...over,
    view,
  };
}

const tile = (over: Partial<NewsTile> = {}): NewsTile => ({
  kind: 'gameplay', date: '2026-12-07', tag: 'Patch notes', text: 'Cindara is back.', category: 'Balance', pictureUrl: null, ...over,
});
const skins = (over: Partial<NewsTile> = {}): NewsTile =>
  tile({ kind: 'cosmetics', tag: 'Cosmetics', date: '2026-01-06', text: 'The Chibi Pack is here.', category: 'Systems', ...over });
const NOTES: NoteDay[] = [
  { date: '2026-12-07', changes: [{ category: 'Balance', text: 'Cindara is back.', details: ['Hero Power costs 1.', 'Starts with 5 Armor.'] }, { category: 'Systems', text: 'The Chibi Pack is here.', details: [] }] },
  { date: '2026-12-05', changes: [{ category: 'Systems', text: 'Lobby tiles say Out on Round N.', details: [] }] },
];
const ann: FriendRow = { name: 'Ann', doing: 'In a game: Ranked', status: 'in_game', pictureUrl: 'app://ascent/assets/ann.webp' };
const bo: FriendRow = { name: 'Bo', doing: 'Browsing Career', status: 'online', pictureUrl: null };
const cy: FriendRow = { name: 'Cy', doing: 'Offline', status: 'offline', pictureUrl: null };
const ok = (friends: number, online: number, playing: number, top: FriendRow[] = [ann, bo].slice(0, Math.min(2, online))): Friends =>
  ({ state: 'ok', friends, online, playing, top });

function mount(s: LauncherState): HTMLElement {
  const root = document.createElement('main');
  document.body.appendChild(root);
  render(root, s);
  return root;
}

const q = (root: HTMLElement, role: string) => root.querySelector(`[data-role="${role}"]`) as HTMLElement;

afterEach(() => { document.body.innerHTML = ''; });

describe('launcher render', () => {
  it('draws the loading row', () => {
    const root = mount(state());
    expect(q(root, 'load-label').textContent).toBe('Loading');
    expect(q(root, 'load-percent').textContent).toBe('25%');
    expect(q(root, 'load-fill').style.transform).toBe('scaleX(0.25)');
    render(root, state({ view: { load: { label: 'Ready', percent: 100, tryAgain: false } } }));
    expect(q(root, 'load-label').textContent).toBe('Ready');
    expect(q(root, 'load-percent').textContent).toBe('100%');
    expect(q(root, 'load-fill').style.transform).toBe('scaleX(1)');
    expect(root.querySelectorAll('[data-role="load-fill"]')).toHaveLength(1);
  });

  it('hides the update row and Install Update when view.update is null / install hidden', () => {
    const root = mount(state());
    expect(q(root, 'update-row').hidden).toBe(true);
    expect((q(root, 'install') as HTMLButtonElement).hidden).toBe(true);

    render(root, state({ view: { update: { label: 'Downloading V1.5', percent: 50 }, install: 'dim' } }));
    expect(q(root, 'update-row').hidden).toBe(false);
    expect(q(root, 'update-label').textContent).toBe('Downloading V1.5');
    expect(q(root, 'update-percent').textContent).toBe('50%');
    expect(q(root, 'update-fill').style.transform).toBe('scaleX(0.5)');
    expect((q(root, 'install') as HTMLButtonElement).hidden).toBe(false);

    render(root, state({ view: { update: { label: 'V1.5 complete', percent: 100 }, install: 'hidden' } }));
    expect(q(root, 'update-row').hidden).toBe(false);
    expect((q(root, 'install') as HTMLButtonElement).hidden).toBe(true);

    render(root, state());
    expect(q(root, 'update-row').hidden).toBe(true);
  });

  it('an indeterminate update row has no percent text and carries the is-running class', () => {
    const root = mount(state({ view: { update: { label: 'Installing V1.5', percent: null } } }));
    expect(q(root, 'update-percent').textContent).toBe('');
    expect(q(root, 'update-row').classList.contains('is-running')).toBe(true);
    expect(q(root, 'update-fill').style.transform).toBe('');
    render(root, state({ view: { update: { label: 'V1.5 downloaded', percent: 100 }, install: 'lit' } }));
    expect(q(root, 'update-row').classList.contains('is-running')).toBe(false);
    expect(q(root, 'update-percent').textContent).toBe('100%');
  });

  it('buttons: lit is enabled, dim is disabled with aria-disabled, hidden is not in the tab order', () => {
    const root = mount(state({ view: { update: { label: 'V1.5 downloaded', percent: 100 }, install: 'lit', enter: 'dim' } }));
    const install = q(root, 'install') as HTMLButtonElement;
    const enter = q(root, 'enter') as HTMLButtonElement;
    expect(install.disabled).toBe(false);
    expect(install.getAttribute('aria-disabled')).toBeNull();
    expect(install.classList.contains('is-lit')).toBe(true);
    expect(enter.disabled).toBe(true);
    expect(enter.getAttribute('aria-disabled')).toBe('true');
    expect(enter.classList.contains('is-lit')).toBe(false);

    render(root, state({ view: { load: { label: 'Ready', percent: 100, tryAgain: false }, enter: 'lit', install: 'hidden' } }));
    expect(enter.disabled).toBe(false);
    expect(enter.getAttribute('aria-disabled')).toBeNull();
    expect(enter.classList.contains('is-lit')).toBe(true);
    expect(install.hidden).toBe(true);
    expect(install.disabled).toBe(true);
    expect(install.tabIndex).toBe(-1);

    render(root, state({ view: { update: { label: 'Downloading V1.5', percent: 10 }, install: 'dim' } }));
    expect(install.hidden).toBe(false);
    expect(install.disabled).toBe(true);
    expect(install.getAttribute('aria-disabled')).toBe('true');
    expect(install.tabIndex).toBe(0);
  });

  it('shows Try again only when load.tryAgain', () => {
    const root = mount(state());
    expect((q(root, 'try-again') as HTMLButtonElement).hidden).toBe(true);
    render(root, state({ view: { load: { label: 'The game did not load.', percent: 0, tryAgain: true } } }));
    expect((q(root, 'try-again') as HTMLButtonElement).hidden).toBe(false);
    expect(q(root, 'try-again').textContent).toBe('Try again');
    expect(q(root, 'load-label').textContent).toBe('The game did not load.');
    render(root, state());
    expect((q(root, 'try-again') as HTMLButtonElement).hidden).toBe(true);
  });

  it('draws the gameplay note large on top, then the cosmetics note and the friends tile side by side', () => {
    const root = mount(state());
    expect(root.querySelectorAll('.tile')).toHaveLength(0);
    expect(q(root, 'news').hidden).toBe(true);

    render(root, state({ news: [tile({ pictureUrl: 'app://ascent/assets/cindara.webp' }), skins()], friends: ok(12, 5, 2) }));
    const tiles = [...root.querySelectorAll('.tile')] as HTMLElement[];
    expect(tiles.map((t) => t.getAttribute('data-role'))).toEqual(['tile-gameplay', 'tile-cosmetics', 'tile-friends']);
    expect(tiles.map((t) => t.classList.contains('is-lead'))).toEqual([true, false, false]);
    expect(tiles.some((t) => t.classList.contains('is-wide'))).toBe(false);
    expect(tiles[0].querySelector('[data-role="tile-tag"]')!.textContent).toBe('Patch notes \u00b7 Dec 7');
    expect(tiles[1].querySelector('[data-role="tile-tag"]')!.textContent).toBe('Cosmetics \u00b7 Jan 6');
    expect(tiles[1].querySelector('[data-role="tile-text"]')!.textContent).toBe('The Chibi Pack is here.');
    expect(tiles.slice(0, 2).map((t) => t.querySelector('img')!.getAttribute('src'))).toEqual(['app://ascent/assets/cindara.webp', 'art/tile-systems.webp']);
    for (const t of tiles.slice(0, 2)) expect(t.querySelector('img')!.getAttribute('alt')).toBe('');
    expect(q(root, 'news').hidden).toBe(false);
  });

  it('the two note tiles are buttons that open their note; the friends tile is not a button', () => {
    const root = mount(state({ news: [tile(), skins()], friends: ok(3, 1, 0) }));
    const [play, cos, friends] = [...root.querySelectorAll('.tile')] as HTMLElement[];
    for (const b of [play, cos]) {
      expect(b.tagName).toBe('BUTTON');
      expect(b.getAttribute('data-action')).toBe('open-note');
    }
    expect([play.getAttribute('data-note'), cos.getAttribute('data-note')]).toEqual(['0', '1']);
    expect(friends.tagName).toBe('ARTICLE');
    expect(friends.querySelector('button, [data-action]')).toBeNull();
  });

  it('the friends tile holds its place before its numbers arrive, so nothing moves when they do', async () => {
    const root = mount(state({ news: [tile(), skins()] }));
    const roles = () => [...root.querySelectorAll('.tile')].map((t) => t.getAttribute('data-role'));
    expect(roles()).toEqual(['tile-gameplay', 'tile-cosmetics', 'tile-friends']);
    expect(q(root, 'tile-cosmetics').classList.contains('is-wide')).toBe(false);
    expect(q(root, 'tile-friends').textContent).toBe('Friends');
    const [play, cos, friends] = [...root.querySelectorAll('.tile')];
    // The numbers land: the same three tiles stay in the page (none is rebuilt, so none fades in again).
    render(root, state({ news: [tile(), skins()], friends: ok(12, 5, 2) }));
    expect([...root.querySelectorAll('.tile')]).toEqual([play, cos, friends]);
    expect(root.querySelectorAll('[data-role="friend"]')).toHaveLength(2);
  });

  it('a missing note tile is left out; with no cosmetics note the friends tile takes the whole row', () => {
    const root = mount(state({ news: [tile()], friends: ok(3, 1, 0) }));
    const roles = () => [...root.querySelectorAll('.tile')].map((t) => t.getAttribute('data-role'));
    expect(roles()).toEqual(['tile-gameplay', 'tile-friends']);
    expect(q(root, 'tile-friends').classList.contains('is-wide')).toBe(true);
    render(root, state({ news: [skins()] }));
    expect(roles()).toEqual(['tile-cosmetics', 'tile-friends']);
    expect(q(root, 'tile-cosmetics').classList.contains('is-wide')).toBe(false);
    expect(q(root, 'tile-friends').classList.contains('is-wide')).toBe(false);
    render(root, state({ friends: { state: 'signedOut' } }));
    expect(roles()).toEqual(['tile-friends']);
    expect(q(root, 'news').hidden).toBe(false);
    render(root, state({ news: [], friends: null }));
    expect(roles()).toEqual([]);
    expect(q(root, 'news').hidden).toBe(true);
  });

  it('the friends tile shows two friends by picture, name and what they are doing, then counts the rest', () => {
    const root = mount(state({ friends: ok(12, 5, 2) }));
    const rows = () => [...root.querySelectorAll('[data-role="friend"]')] as HTMLElement[];
    const text = (row: HTMLElement, role: string) => row.querySelector('[data-role="' + role + '"]')!.textContent;
    expect(rows().map((r) => [text(r, 'friend-name'), text(r, 'friend-doing')])).toEqual([['Ann', 'In a game: Ranked'], ['Bo', 'Browsing Career']]);
    expect(rows().map((r) => r.className)).toEqual(['friend is-in_game', 'friend is-online']);
    // A picture when there is one (decorative), else the first letter of the name.
    const img = rows()[0].querySelector('.friend-face img')!;
    expect([img.getAttribute('src'), img.getAttribute('alt')]).toEqual(['app://ascent/assets/ann.webp', '']);
    expect(rows()[1].querySelector('.friend-face img')).toBeNull();
    expect(rows()[1].querySelector('.friend-face')!.textContent).toBe('B');
    // The third row: the others who are online, and everyone offline.
    expect(q(root, 'friends-line').textContent).toBe('3 others online\u00b77 offline');
    render(root, state({ friends: ok(4, 3, 0) }));
    expect(q(root, 'friends-line').textContent).toBe('1 other online\u00b71 offline');
  });

  it('with fewer than two online the rows fill with offline friends; nobody left over means no third row', () => {
    const root = mount(state({ friends: ok(5, 1, 0, [bo, cy]) }));
    expect([...root.querySelectorAll('[data-role="friend"]')].map((r) => r.className)).toEqual(['friend is-online', 'friend is-offline']);
    expect(q(root, 'friends-line').textContent).toBe('0 others online\u00b74 offline');
    render(root, state({ friends: ok(2, 1, 0, [bo, cy]) }));
    expect(root.querySelectorAll('[data-role="friend"]')).toHaveLength(2);
    expect(root.querySelector('[data-role="friends-line"]')).toBeNull();
  });

  it('the dot is yellow for online and green for in a game (R-LAUNCHER-07)', () => {
    const css = readFileSync(fileURLToPath(new NodeURL('./launcher.css', import.meta.url)), 'utf8');
    const flat = css.split(/\s+/).join(' ');
    expect(flat).toContain('background: #f0d089; /* online, not in a game');
    expect(flat).toContain('.friend.is-in_game .friend-dot { background: #6fd18a; }');
    expect(flat).toContain('.friend.is-offline .friend-dot { display: none; }');
    // An offline friend has greyed-out text.
    expect(flat).toContain('.friend.is-offline .friend-name, .friend.is-offline .friend-doing { color: var(--quiet); }');
  });

  it('the friends tile says what to do when signed out or with no friends yet', () => {
    const root = mount(state({ friends: { state: 'signedOut' } }));
    expect(q(root, 'friends-line').textContent).toBe('Sign in after you enter to see your friends.');
    expect(root.querySelector('.friend-rows')).toBeNull();
    render(root, state({ friends: ok(0, 0, 0) }));
    expect(q(root, 'friends-line').textContent).toBe('Add friends in the game to see them here.');
    expect(root.querySelector('.friend-rows')).toBeNull();
  });

  it('a note tile opens the FULL patch notes: every day, each change with its details', () => {
    const root = mount(state({ news: [tile(), skins()], notes: NOTES }));
    const note = q(root, 'note');
    expect(note.hidden).toBe(true);
    expect(openNote(root, 0)).toBe(true);
    expect(note.hidden).toBe(false);
    expect(q(root, 'note-tag').textContent).toBe('Patch notes');
    expect(q(root, 'note-card').getAttribute('role')).toBe('dialog');
    const days = [...root.querySelectorAll('[data-role="note-day"]')];
    expect(days.map((d) => d.querySelector('.note-date')!.textContent)).toEqual(['Dec 7', 'Dec 5']);
    expect([...days[0].querySelectorAll('.note-line')].map((l) => l.textContent)).toEqual(['Cindara is back.', 'The Chibi Pack is here.']);
    expect([...days[0].querySelectorAll('.note-details li')].map((l) => l.textContent)).toEqual(['Hero Power costs 1.', 'Starts with 5 Armor.']);
    expect(days[1].querySelector('.note-details')).toBeNull(); // no empty list under a change with no details
    expect(document.activeElement).toBe(q(root, 'note-close'));
    // The other tile opens the same notes.
    expect(openNote(root, 1)).toBe(true);
    expect(root.querySelectorAll('[data-role="note-day"]')).toHaveLength(2);
    expect(closeNote(root)).toBe(true);
    expect(note.hidden).toBe(true);
    expect(document.activeElement).toBe(q(root, 'tile-cosmetics'));
    expect(closeNote(root)).toBe(false);
    expect(openNote(root, 7)).toBe(false);
    expect(note.hidden).toBe(true);
  });

  it('before the full notes arrive a tile opens its own line, and the open panel fills in when they land', () => {
    const news = [tile(), skins()];
    const root = mount(state({ news }));
    openNote(root, 1);
    expect([...root.querySelectorAll('.note-line')].map((l) => l.textContent)).toEqual(['The Chibi Pack is here.']);
    render(root, state({ news, notes: NOTES }));
    expect(q(root, 'note').hidden).toBe(false);
    expect(root.querySelectorAll('.note-line')).toHaveLength(3);
  });

  it('an open note closes when its tile goes away, and stays open through an unrelated update', () => {
    const news = [tile(), skins()];
    const root = mount(state({ news }));
    openNote(root, 1);
    const next = state({ news });
    next.view.load.percent = 60;
    render(root, next);
    expect(q(root, 'note').hidden).toBe(false);
    render(root, state({ news: [tile()] }));
    expect(q(root, 'note').hidden).toBe(true);
  });

  it('renders text as text', () => {
    const evil = '<img src=x onerror=1>';
    const root = mount(state({
      version: evil,
      news: [tile({ text: evil, tag: evil })], notes: [{ date: '2026-12-07', changes: [{ category: 'Balance', text: evil, details: [evil] }] }], friends: ok(3, 1, 0, [{ ...bo, name: evil, doing: evil }]),
      view: { load: { label: evil, percent: 5, tryAgain: false }, update: { label: evil, percent: 1 }, install: 'dim' },
    }));
    expect(q(root, 'load-label').textContent).toBe(evil);
    expect(q(root, 'update-label').textContent).toBe(evil);
    expect(root.querySelector('[data-role="tile-text"]')!.textContent).toBe(evil);
    openNote(root, 0);
    expect(root.querySelector('.note-line')!.textContent).toBe(evil);
    expect(root.querySelector('.note-details li')!.textContent).toBe(evil);
    expect(root.querySelector('[data-role="friend-name"]')!.textContent).toBe(evil);
    expect(root.querySelector('[data-role="friend-doing"]')!.textContent).toBe(evil);
    expect(q(root, 'version').textContent).toBe(`V${evil}`);
    // the only image is the tile picture the page itself makes (the logo is CSS); none came from the text
    const imgs = [...root.querySelectorAll('img')].map((i) => i.getAttribute('src'));
    expect(imgs).toEqual(['art/tile-balance.webp']);
    expect(root.innerHTML).not.toContain('<img src="x"');
  });

  it('never sets a title attribute and never an inline cursor', () => {
    const root = mount(state({
      news: [tile(), skins()], friends: ok(3, 2, 1),
      view: { load: { label: 'The game did not load.', percent: 0, tryAgain: true }, update: { label: 'Installing', percent: null }, install: 'lit', enter: 'lit' },
    }));
    expect(root.querySelectorAll('[title]')).toHaveLength(0);
    for (const el of root.querySelectorAll('*')) expect((el as HTMLElement).style?.cursor ?? '').toBe('');
  });

  it('Try again sits beside the label text, never inside the element that clips it', () => {
    const long = 'The game did not load. '.repeat(10);
    const root = mount(state({ view: { load: { label: long, percent: 0, tryAgain: true } } }));
    const label = q(root, 'load-label');
    const tryAgain = q(root, 'try-again');
    expect(label.textContent).toBe(long);
    expect(label.contains(tryAgain)).toBe(false);
    expect(tryAgain.contains(label)).toBe(false);
    expect(label.parentElement).toBe(tryAgain.parentElement);
    // and the stylesheet clips the label text only, never the box that holds the button
    const css = readFileSync(fileURLToPath(new NodeURL('./launcher.css', import.meta.url)), 'utf8');
    const block = (sel: string) => css.match(new RegExp(`\\n${sel.replace('.', '\\.')} \\{([^}]*)\\}`))?.[1] ?? '';
    expect(block(`.${label.className}`)).toMatch(/overflow: hidden/);
    expect(block(`.${label.parentElement!.className}`)).not.toMatch(/overflow|ellipsis|nowrap/);
    expect(block('.try-again')).toMatch(/flex: none/);
    // a long label must not widen the bar column and push the button out of the window
    expect(block('.dock-row')).toMatch(/grid-template-columns: minmax\(0, 1fr\) 232px/);
  });

  it('a repeated state writes nothing; a new load percent touches only the load percent and fill', async () => {
    const full = state({
      news: [tile(), skins()], friends: ok(3, 2, 1),
      view: { load: { label: 'Loading', percent: 25, tryAgain: false }, update: { label: 'Downloading V1.5', percent: 40 }, install: 'dim', enter: 'dim' },
    });
    const root = mount(full);
    const records: MutationRecord[] = [];
    const observer = new MutationObserver((list) => records.push(...list));
    observer.observe(root, { subtree: true, childList: true, attributes: true, characterData: true });
    const flush = async () => { await Promise.resolve(); records.push(...observer.takeRecords()); };

    render(root, structuredClone(full));
    await flush();
    expect(records).toHaveLength(0);

    const next = structuredClone(full);
    next.view.load.percent = 26;
    render(root, next);
    await flush();
    const pct = q(root, 'load-percent');
    const fill = q(root, 'load-fill');
    expect(records.length).toBeGreaterThan(0);
    for (const r of records) expect(r.target === pct || r.target === fill || pct.contains(r.target)).toBe(true);
    expect(pct.textContent).toBe('26%');
    expect(fill.style.transform).toBe('scaleX(0.26)');
    observer.disconnect();
  });

  it('prints the version as V0.2.28', () => {
    const root = mount(state());
    expect(q(root, 'version').textContent).toBe('V0.2.28');
    render(root, state({ version: '1.5' }));
    expect(q(root, 'version').textContent).toBe('V1.5');
  });

  it('the parchment names the major update, is never parsed as markup, and is gone when there is none (R-LAUNCHER-12)', () => {
    const root = mount(state({ major: { name: 'Shards & <b>Stories</b>' } }));
    const btn = q(root, 'major');
    expect(btn.getAttribute('data-action')).toBe('open-major');
    expect(btn.querySelector('b')).toBeNull();
    expect(btn.textContent).toContain('Shards & <b>Stories</b>');
    expect(btn.nextElementSibling).toBe(q(root, 'note'));
    render(root, state({ major: null }));
    expect(root.querySelector('[data-role="major"]')).toBeNull();
  });
});
