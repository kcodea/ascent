// @vitest-environment jsdom
/**
 * The launcher page's "view to DOM" function (render.js). The page is dumb: it draws the LauncherState the shell
 * pushes and reports clicks. Pinned here: the rows, the buttons' lit / dim / hidden states, the news tiles, and
 * that nothing from the state is ever parsed as markup.
 */
import { createRequire } from 'node:module';
import { afterEach, describe, expect, it } from 'vitest';

interface NewsTile { date: string; tag: string; text: string; category: 'Balance' | 'Systems'; pictureUrl: string | null }
interface LauncherView {
  load: { label: string; percent: number; tryAgain: boolean };
  update: null | { label: string; percent: number | null };
  install: 'hidden' | 'dim' | 'lit';
  enter: 'dim' | 'lit';
}
interface LauncherState {
  version: string; view: LauncherView; news: NewsTile[];
  timing: { chargeMs: number; rippleMs: number; reducedFadeMs: number; light: string };
  replay: boolean;
}

const require = createRequire(import.meta.url);
const { render } = require('./render.js') as { render: (root: HTMLElement, state: LauncherState) => void };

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
    timing: { chargeMs: 500, rippleMs: 500, reducedFadeMs: 300, light: '#fff3cf' },
    replay: false,
    ...over,
    view,
  };
}

const tile = (over: Partial<NewsTile> = {}): NewsTile => ({
  date: '2026-12-07', tag: 'Patch notes', text: 'The Sports Pack now holds its whole set.', category: 'Balance', pictureUrl: null, ...over,
});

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

  it('draws 0 to 3 tiles; the first is the large one; date reads "Dec 7"; a null pictureUrl uses the category default', () => {
    const root = mount(state());
    expect(root.querySelectorAll('.tile')).toHaveLength(0);

    const three = [
      tile({ pictureUrl: 'app://ascent/patch/pack.webp' }),
      tile({ date: '2026-01-06', text: 'Lobby tiles say Out on Round N.', category: 'Systems' }),
      tile({ date: '2026-11-30', text: 'Third.', category: 'Balance' }),
    ];
    render(root, state({ news: three }));
    const tiles = [...root.querySelectorAll('.tile')] as HTMLElement[];
    expect(tiles).toHaveLength(3);
    expect(tiles[0].classList.contains('is-lead')).toBe(true);
    expect(tiles[1].classList.contains('is-lead')).toBe(false);
    expect(tiles[2].classList.contains('is-lead')).toBe(false);
    expect(tiles[0].querySelector('[data-role="tile-tag"]')!.textContent).toBe('Patch notes \u00b7 Dec 7');
    expect(tiles[1].querySelector('[data-role="tile-tag"]')!.textContent).toBe('Patch notes \u00b7 Jan 6');
    expect(tiles[2].querySelector('[data-role="tile-tag"]')!.textContent).toBe('Patch notes \u00b7 Nov 30');
    expect(tiles[1].querySelector('[data-role="tile-text"]')!.textContent).toBe('Lobby tiles say Out on Round N.');
    const pics = tiles.map((t) => t.querySelector('img')!.getAttribute('src'));
    expect(pics).toEqual(['app://ascent/patch/pack.webp', 'art/tile-systems.webp', 'art/tile-balance.webp']);
    for (const t of tiles) expect(t.querySelector('img')!.getAttribute('alt')).toBe('');

    render(root, state({ news: three.slice(0, 2) }));
    expect(root.querySelectorAll('.tile')).toHaveLength(2);
    render(root, state({ news: three.slice(0, 1) }));
    expect(root.querySelectorAll('.tile')).toHaveLength(1);
    expect(root.querySelector('.tile')!.classList.contains('is-lead')).toBe(true);
    render(root, state({ news: [] }));
    expect(root.querySelectorAll('.tile')).toHaveLength(0);
    expect(q(root, 'news').hidden).toBe(true);
  });

  it('renders text as text', () => {
    const evil = '<img src=x onerror=1>';
    const root = mount(state({
      version: evil,
      news: [tile({ text: evil, tag: evil })],
      view: { load: { label: evil, percent: 5, tryAgain: false }, update: { label: evil, percent: 1 }, install: 'dim' },
    }));
    expect(q(root, 'load-label').textContent).toBe(evil);
    expect(q(root, 'update-label').textContent).toBe(evil);
    expect(root.querySelector('[data-role="tile-text"]')!.textContent).toBe(evil);
    expect(q(root, 'version').textContent).toBe(`V${evil}`);
    // the only image is the tile picture the page itself makes (the logo is CSS); none came from the text
    const imgs = [...root.querySelectorAll('img')].map((i) => i.getAttribute('src'));
    expect(imgs).toEqual(['art/tile-balance.webp']);
    expect(root.innerHTML).not.toContain('<img src="x"');
  });

  it('never sets a title attribute and never an inline cursor', () => {
    const root = mount(state({
      news: [tile(), tile({ category: 'Systems' }), tile()],
      view: { load: { label: 'The game did not load.', percent: 0, tryAgain: true }, update: { label: 'Installing', percent: null }, install: 'lit', enter: 'lit' },
    }));
    expect(root.querySelectorAll('[title]')).toHaveLength(0);
    for (const el of root.querySelectorAll('*')) expect((el as HTMLElement).style?.cursor ?? '').toBe('');
  });

  it('prints the version as V0.2.28', () => {
    const root = mount(state());
    expect(q(root, 'version').textContent).toBe('V0.2.28');
    render(root, state({ version: '1.5' }));
    expect(q(root, 'version').textContent).toBe('V1.5');
  });
});
