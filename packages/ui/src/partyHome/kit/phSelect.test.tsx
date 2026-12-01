// @vitest-environment jsdom
/**
 * PhSelect thumbnails: the open list lives in the stage layer outside the page, so a page sets its thumbs' shape through
 * `thumbAspect` / `thumbSize` (info-pages builder ask 2026-11-02: 16:9 backdrop thumbs).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { PhSelect } from './index';
import { mount, type Mounted } from '../../renderedText.mount';

let ui: Mounted | null = null;
afterEach(() => { ui?.unmount(); ui = null; });
const opts = [{ value: 'a', label: 'Hall', thumb: '/a.webp' }, { value: 'b', label: 'Citadel', thumb: '/b.webp' }] as const;
const openList = (): void => { act(() => { (document.querySelector('.phk-select') as HTMLButtonElement).click(); }); };

describe('PhSelect thumbnails', () => {
  it('default thumbs stay square with no inline size', () => {
    ui = mount(<PhSelect value="a" options={opts} onChange={() => {}} />);
    openList();
    const thumbs = [...document.querySelectorAll<HTMLImageElement>('.phk-selectlist .phk-selthumb')];
    expect(thumbs).toHaveLength(2);
    expect(thumbs[0]!.style.aspectRatio).toBe('');
  });
  it('thumbAspect + thumbSize shape the open list thumbs; the button thumb keeps its 28 height', () => {
    ui = mount(<PhSelect value="a" options={opts} onChange={() => {}} thumbAspect="16/9" thumbSize={40} />);
    openList();
    const t = document.querySelector<HTMLImageElement>('.phk-selectlist .phk-selthumb')!;
    expect(t.style.aspectRatio).toBe('16/9');
    expect(t.style.height).toContain('40');
    expect(t.style.width).toBe('auto');
    const b = document.querySelector<HTMLImageElement>('.phk-select .phk-selthumb')!;
    expect(b.style.aspectRatio).toBe('16/9');
    expect(b.style.height).toContain('28');
  });
});

describe('PhSelect with a search box (the Collection\'s one-minion picker, owner 2026-11-30)', () => {
  const many = [
    { value: '', label: 'All minions', text: 'all minions' },
    { value: 'brian', label: 'Black Belt Brian', text: 'Black Belt Brian Sheriff Brian Glitch Brian' },
    { value: 'drakko', label: 'Drakko', text: 'Drakko Rock Star Drakko' },
    { value: 'sylus', label: 'Sylus', text: 'Sylus Tee Time Sylus' },
  ] as const;
  const type = (text: string): void => {
    const input = document.querySelector<HTMLInputElement>('.phk-selsearch')!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, text);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };
  const key = (k: string): void => { act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })); }); };
  const listed = (): string[] => [...document.querySelectorAll('.phk-selscroll .phk-selopt')].map((o) => o.textContent ?? '');

  it('no search prop: no search box (every other select is unchanged)', () => {
    ui = mount(<PhSelect value="a" options={opts} onChange={() => {}} />);
    openList();
    expect(document.querySelector('.phk-selsearch')).toBeNull();
    expect(document.querySelector('.phk-selectlist')!.getAttribute('role')).toBe('listbox');
  });

  it('opens with the search box focused and every option listed', () => {
    ui = mount(<PhSelect value="" options={many} onChange={() => {}} search="Search minions" label="Minion" />);
    openList();
    const input = document.querySelector<HTMLInputElement>('.phk-selsearch')!;
    expect(document.activeElement).toBe(input);
    expect(input.placeholder).toBe('Search minions');
    expect(listed()).toEqual(['All minions', 'Black Belt Brian', 'Drakko', 'Sylus']);
  });

  it('typing keeps the options whose text contains it, in any case, and matches the hidden text too', () => {
    ui = mount(<PhSelect value="" options={many} onChange={() => {}} search="Search minions" />);
    openList();
    type('DRAK');
    expect(listed()).toEqual(['Drakko']);
    type('sheriff');
    expect(listed()).toEqual(['Black Belt Brian']);
    type('zzz');
    expect(listed()).toEqual([]);
    expect(document.querySelector('.phk-selnone')?.textContent).toBe('No matches');
    type('');
    expect(listed()).toHaveLength(4);
  });

  it('Enter picks the first match; Up / Down move through the matches only', () => {
    const picked: string[] = [];
    ui = mount(<PhSelect value="" options={many} onChange={(v) => picked.push(v)} search="Search minions" />);
    openList();
    type('s'); // Black Belt Brian (Sheriff...), Drakko (Rock Star...), Sylus; "All minions" has an s too
    expect(listed()).toEqual(['All minions', 'Black Belt Brian', 'Drakko', 'Sylus']);
    type('sy');
    key('Enter');
    expect(picked).toEqual(['sylus']);
    expect(document.querySelector('.phk-selectlist')).toBeNull();
    openList();
    type('r'); // Black Belt Brian, Drakko (no r in "all minions" or "sylus tee time sylus")
    expect(listed()).toEqual(['Black Belt Brian', 'Drakko']);
    key('ArrowDown');
    key('ArrowDown'); // stays on the last match
    key('Enter');
    expect(picked).toEqual(['sylus', 'drakko']);
  });

  it('a letter or Space is typing: it never picks, and it never reaches a game hotkey', () => {
    const picked: string[] = [];
    let leaked = 0;
    const onDoc = (): void => { leaked++; };
    document.addEventListener('keydown', onDoc);
    try {
      ui = mount(<PhSelect value="" options={many} onChange={(v) => picked.push(v)} search="Search minions" />);
      openList();
      key('c'); key(' ');
      expect(picked).toEqual([]);
      expect(leaked).toBe(0);
      expect(document.querySelector('.phk-selectlist')).not.toBeNull();
    } finally { document.removeEventListener('keydown', onDoc); }
  });

  it('reopening starts from an empty search', () => {
    ui = mount(<PhSelect value="" options={many} onChange={() => {}} search="Search minions" />);
    openList();
    type('drak');
    key('Escape');
    openList();
    expect(document.querySelector<HTMLInputElement>('.phk-selsearch')!.value).toBe('');
    expect(listed()).toHaveLength(4);
  });
});

describe('PhSelect row art (the Collection pickers, owner 2026-12-01: "fades in on the right side")', () => {
  const arty = [
    { value: '', label: 'All minions' },
    { value: 'a', label: 'Alpha', art: '/a.webp', aside: '1/3' },
    { value: 'b', label: 'Beta', art: '/b.webp' },
    { value: 'c', label: 'Gamma' },
  ] as const;
  const arts = (): (string | null)[] => [...document.querySelectorAll('.phk-selopt')].map((o) => o.querySelector<HTMLImageElement>('img.phk-selart')?.getAttribute('src') ?? null);

  it('a row with art draws it (sync decode, never dragged); a row without art is unchanged', () => {
    ui = mount(<PhSelect value="" options={arty} onChange={() => {}} search="Search" />);
    openList();
    expect(arts()).toEqual([null, '/a.webp', '/b.webp', null]);
    const img = document.querySelector<HTMLImageElement>('img.phk-selart')!;
    expect(img.getAttribute('decoding')).toBe('sync');
    expect(img.getAttribute('alt')).toBe('');
    expect([...document.querySelectorAll('.phk-selopt')].map((o) => o.classList.contains('hasart'))).toEqual([false, true, true, false]);
  });

  it('an art row is a pill (art and name); its aside sits outside the pill, to the right (owner 2026-12-01)', () => {
    ui = mount(<PhSelect value="" options={arty} onChange={() => {}} search="Search" />);
    openList();
    const [all, a, b] = [...document.querySelectorAll('.phk-selopt')];
    const pill = a!.querySelector('.phk-selpill')!;
    expect(pill.querySelector('img.phk-selart')).not.toBeNull();
    expect(pill.textContent).toBe('Alpha');
    const aside = a!.querySelector('.phk-selaside')!;
    expect(aside.textContent).toBe('1/3');
    expect(pill.contains(aside)).toBe(false);
    expect(pill.nextElementSibling).toBe(aside);
    expect(b!.querySelector('.phk-selpill')).not.toBeNull();
    expect(b!.querySelector('.phk-selaside')).toBeNull(); // no aside given
    expect(all!.querySelector('.phk-selpill')).toBeNull(); // a plain row is unchanged
  });

  it('art loads only once its row nears the list\'s window, and then stays', () => {
    const seen: { cb: IntersectionObserverCallback; watched: Element[] }[] = [];
    vi.stubGlobal('IntersectionObserver', class {
      watched: Element[] = [];
      constructor(cb: IntersectionObserverCallback) { seen.push({ cb, watched: this.watched }); }
      observe(el: Element): void { this.watched.push(el); }
      unobserve(): void {}
      disconnect(): void {}
    });
    try {
      ui = mount(<PhSelect value="" options={arty} onChange={() => {}} search="Search" />);
      openList();
      expect(arts()).toEqual([null, null, null, null]);
      const io = seen.at(-1)!;
      expect(io.watched).toHaveLength(2); // only the rows that have art
      act(() => { io.cb([{ target: io.watched[0]!, isIntersecting: true } as unknown as IntersectionObserverEntry], {} as IntersectionObserver); });
      expect(arts()).toEqual([null, '/a.webp', null, null]);
      // Closed and reopened: the row that showed its art still has it, at once.
      act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); });
      openList();
      expect(arts()).toEqual([null, '/a.webp', null, null]);
    } finally { vi.unstubAllGlobals(); }
  });
});
