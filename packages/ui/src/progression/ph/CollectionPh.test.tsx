// @vitest-environment jsdom
/**
 * THE COLLECTION + CHEST SHOP IN THE PARTY HOME SHELL (DEV switch). The same page and the same shop, drawn by
 * `CollectionPh` / `CrateShopPh`: with the switch OFF the page is today's (nothing of the shell mounts); ON, every
 * capability is still there and still goes through the page's own handlers (categories, filters, equip, the chest bay,
 * the theatre, the shop, the guest gate). Plus the UI rules on the new files.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { CrateRow, ProgressionProfile } from '@game/progression';
import { mount, type Mounted } from '../../renderedText.mount';
import type { CrateFx } from '../crateFx/crateFxPixi';

vi.hoisted(() => { HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext']; });

const equipTitleRemote = vi.fn();
const buyCrateRemote = vi.fn();
vi.mock('../../identity', async (orig) => ({ ...(await orig<typeof import('../../identity')>()), currentUserId: () => 'u-1' }));
vi.mock('../../remoteBoards', async (orig) => ({ ...(await orig<typeof import('../../remoteBoards')>()), remoteEnabled: () => true }));
vi.mock('../progressionRemote', async (orig) => ({
  ...(await orig<typeof import('../progressionRemote')>()),
  openCrateRemote: vi.fn(async () => undefined),
  buyCrateRemote: (req: unknown) => buyCrateRemote(req),
  fetchAetherEconomy: async () => undefined,
  equipTitleRemote: (id: string | null) => equipTitleRemote(id),
  fetchOwnCrates: async () => undefined,
  fetchSeenCosmeticIds: async () => undefined,
  markCosmeticsSeenRemote: async () => true,
}));

import { CollectionPage } from '../CollectionScreen';
import { resetProgressionForTests, useProgression } from '../progressionStore';
import { setCrateFxFactoryForTests } from '../crateFx/crateFxPixi';
import { setPartyHome } from '../../partyHome/partyHomeFlag';
import { leaveCrates, openCrates, setCollectionIntent, usePhShell } from '../../partyHome/shell/shellStore';
import { useGame } from '../../store';

const noopFx = (): CrateFx => new Proxy({}, { get: (_t, k) => (k === 'then' ? undefined : k === 'mount' ? async () => true : () => {}) }) as CrateFx;

let ui: Mounted | null = null;
afterEach(() => { ui?.unmount(); ui = null; setCrateFxFactoryForTests(null); setPartyHome(false); setCollectionIntent(null); usePhShell.setState({ crates: false }); });
beforeEach(() => {
  resetProgressionForTests();
  localStorage.clear();
  equipTitleRemote.mockReset();
  buyCrateRemote.mockReset();
  setCrateFxFactoryForTests(noopFx);
  useGame.setState({ account: { userId: 'u-1', email: 'kev@example.com', anonymous: false, discriminator: null }, accountPanelOpen: false, playerName: 'Kevin' });
});

const crateList: CrateRow[] = [
  { crateId: 'c-2', earnedLevel: 2, state: 'sealed', rewardId: null, earnedAt: null, openedAt: null },
  { crateId: 'c-3', earnedLevel: 3, state: 'sealed', rewardId: null, earnedAt: null, openedAt: null },
];
const profile = (over: Partial<ProgressionProfile> = {}): ProgressionProfile =>
  ({ accountXp: 325, accountLevel: 2, revision: 9, equippedTitleId: 'alpha_tester', titles: ['alpha_tester', 'title_star_chaser'], aether: 1500, ...over });

/** Mount the page (the shell on or off) and let the lazy skins load. */
async function open(opts: { ph: boolean; aether?: boolean; guest?: boolean; crates?: CrateRow[]; landing?: boolean; unseen?: boolean }): Promise<void> {
  // `unseen`: the second owned title has not been seen yet, so it wears NEW.
  localStorage.setItem('ascent.collection.seen.u-1', JSON.stringify(opts.unseen ? ['alpha_tester'] : ['alpha_tester', 'title_star_chaser']));
  localStorage.setItem('ascent.collection.baseline.u-1', '1');
  localStorage.setItem('ascent.aetherIntro.seen.u-1', '1');
  setPartyHome(opts.ph);
  if (opts.guest) useGame.setState({ account: { userId: 'u-1', email: null, anonymous: true, discriminator: null } });
  useProgression.setState({ capability: 'on', cratesCapability: 'on', aetherCapability: opts.aether ? 'on' : 'off', crateList: opts.crates ?? crateList, mirror: { userId: 'u-1', ...profile() } });
  ui = mount(<CollectionPage reducedMotion />);
  await settle();
  // Most tests read the Titles shelf; `landing` keeps the page where it opened.
  if (opts.ph && !opts.landing && $('.phc')) act(() => { cat('Titles').querySelector('button')!.click(); });
}
const settle = async (): Promise<void> => {
  // The skins are lazy chunks: load them, then let React commit.
  await import('./CollectionPh');
  await import('./CrateShopPh');
  await import('../../partyHome/shell/PhPageChrome');
  for (let i = 0; i < 4; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
};
const $ = (sel: string): HTMLElement | null => document.querySelector<HTMLElement>(sel);
const $$ = (sel: string): HTMLElement[] => [...document.querySelectorAll<HTMLElement>(sel)];
const btn = (label: string): HTMLButtonElement | undefined => [...document.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === label);
const tileNames = (): string[] => $$('.phc-tile .phc-tile-name').map((n) => n.textContent ?? '');
const cat = (label: string): HTMLElement => $$('.phc-cat').find((c) => c.querySelector('.phk-rowtitle')?.textContent === label)!;

const tileBy = (name: string): HTMLElement => [...document.querySelectorAll<HTMLElement>('.phc-tile')].find((t) => t.textContent?.includes(name))!;

describe('the Collection in the party home shell', () => {
  it('with the switch OFF the page is today\'s: nothing of the shell mounts', async () => {
    await open({ ph: false });
    expect($('.colls-tabs')).not.toBeNull();
    expect($('.phc')).toBeNull();
    expect($('.phk-page')).toBeNull();
  });

  it('COMPACT: no side column; a tap opens the item in a sheet, and the close button, Esc and a new category shut it', async () => {
    document.documentElement.setAttribute('data-ph-compact', '');
    try {
      await open({ ph: true });
      expect($('.phc-side')).toBeNull();
      expect($('.phc-sheet')).toBeNull();
      act(() => { tileBy('Star Chaser').click(); });
      expect($('.phc-sheet h2')?.textContent).toBe('Star Chaser');
      act(() => { $('.phc-sheetx')!.click(); });
      expect($('.phc-sheet')).toBeNull();
      act(() => { tileBy('Star Chaser').click(); });
      act(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); });
      expect($('.phc-sheet')).toBeNull();
      act(() => { tileBy('Star Chaser').click(); });
      act(() => { cat('Heroes').querySelector('button')!.click(); });
      expect($('.phc-sheet')).toBeNull();
    } finally { document.documentElement.removeAttribute('data-ph-compact'); }
  });

  it('COMPACT: the rail fades at an edge only while there is more that way', async () => {
    const seen: { cb: IntersectionObserverCallback }[] = [];
    vi.stubGlobal('IntersectionObserver', class { constructor(cb: IntersectionObserverCallback) { seen.push({ cb }); } observe(): void {} disconnect(): void {} });
    document.documentElement.setAttribute('data-ph-compact', '');
    try {
      await open({ ph: true });
      const rail = $('.phc-rail')!;
      const hit = (edge: string, isIntersecting: boolean): void => seen.at(-1)!.cb([{ target: $(`.phc-railedge.${edge}`)!, isIntersecting } as unknown as IntersectionObserverEntry], {} as IntersectionObserver);
      hit('end', false); hit('start', true);
      expect(rail.hasAttribute('data-more-r')).toBe(true);
      expect(rail.hasAttribute('data-more-l')).toBe(false);
      hit('end', true); hit('start', false);
      expect(rail.hasAttribute('data-more-r')).toBe(false);
      expect(rail.hasAttribute('data-more-l')).toBe(true);
    } finally { document.documentElement.removeAttribute('data-ph-compact'); vi.unstubAllGlobals(); }
  });

  it('Esc on Crates: from the Collection it steps back; from the nav on another page it is left to the shell', async () => {
    const esc = (): boolean => { const e = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }); act(() => { document.dispatchEvent(e); }); return e.defaultPrevented; };
    await open({ ph: true, aether: true });
    act(() => { openCrates(); });
    await settle();
    expect(esc()).toBe(true);
    await settle();
    expect($('.phs')).toBeNull();
    ui?.unmount(); ui = null;
    setCollectionIntent('shop');
    await open({ ph: true, aether: true });
    await settle();
    expect($('.phs')).not.toBeNull();
    expect(esc()).toBe(false);
    expect($('.phs')).not.toBeNull();
  });

  it('ON: the page opens on the first category, Heroes', async () => {
    await open({ ph: true, landing: true });
    expect($$('.phc-cat')[0]).toBe(cat('Heroes'));
    expect(cat('Heroes').className).toMatch(/\bsel\b/);
  });

  it('ON: the kit page under the top nav, every category with its count, the album and the selected item', async () => {
    await open({ ph: true });
    expect($('.phc.phk-page h1')?.textContent).toBe('Collection');
    expect($('.ph-top')).not.toBeNull();
    expect($('.colls-tabs')).toBeNull();
    expect(cat('Titles').className).toMatch(/\bsel\b/);
    expect(cat('Titles').querySelector('.phk-rowcount')?.textContent).toMatch(/^2 \/ \d+$/);
    expect(tileNames()).toContain('Alpha Tester');
    // The equipped title is selected by default and its detail says so, with Take off.
    expect($('.phc-detail h2')?.textContent).toBe('Alpha Tester');
    expect($('.phc-stage-name')?.textContent).toBe('Kevin');
    expect(btn('Take off')).toBeDefined();
    expect($('.phc-meter')?.getAttribute('aria-valuenow')).toMatch(/^\d+$/);
  });

  it('ON: filters and picking work through the page; Equip calls the store', async () => {
    equipTitleRemote.mockResolvedValue({ ok: true, profile: { userId: 'u-1', ...profile({ equippedTitleId: 'title_star_chaser' }) } });
    await open({ ph: true });
    act(() => { $$('.phk-tab').find((t) => t.textContent?.startsWith('Owned'))!.click(); });
    expect(tileNames().sort()).toEqual(['Alpha Tester', 'Star Chaser']);
    act(() => { $$('.phc-tile').find((t) => t.textContent?.includes('Star Chaser'))!.click(); });
    expect($('.phc-detail h2')?.textContent).toBe('Star Chaser');
    await act(async () => { btn('Equip')!.click(); await Promise.resolve(); });
    expect(equipTitleRemote).toHaveBeenCalledWith('title_star_chaser');
    // A missing item says so beside its kind, clear of the preview.
    act(() => { $$('.phk-tab').find((t) => t.textContent?.startsWith('Show All'))!.click(); });
    act(() => { tileBy('Kingbreaker').click(); });
    expect(document.querySelector('.phc-actions .phc-notowned')?.textContent).toContain('Not owned');
    expect(document.querySelector('.phc-stage .phc-notowned')).toBeNull();
  });

  // Owner 2026-11-07: "we need a tab for NEW items. any item marked new should be part of that filter".
  it('ON: the New tab sits right after Missing; with nothing new it says so (R-COLLECTION-NEW-TAB-01)', async () => {
    await open({ ph: true }); // both owned titles have been seen
    const labels = $$('.phk-tab').map((t) => t.textContent?.trim() ?? '');
    const at = labels.indexOf('Show All');
    expect(labels.slice(at, at + 4)).toEqual(['Show All', 'Owned', 'Missing', 'New']);
    act(() => { $$('.phk-tab').find((t) => t.textContent?.trim() === 'New')!.click(); });
    expect(tileNames()).toEqual([]);
    expect(document.querySelector('.phc-gridwrap')?.textContent).toContain('Nothing new here');
    expect(document.querySelector('.phc-gridwrap')?.textContent).toContain('New items from chests and rewards show up here.');
  });

  // Owner 2026-11-08: "lets have the NEW subcategory uptop glow and pulse green whenever theres something available in that section".
  it('ON: the New tab glows only while this category has something new (R-COLLECTION-NEW-GLOW-01)', async () => {
    await open({ ph: true });
    expect($('.phk-tab .phc-newglow')).toBeNull();
    ui?.unmount();
    await open({ ph: true, unseen: true });
    const newTab = $$('.phk-tab').find((t) => t.textContent?.trim() === 'New')!;
    expect(newTab.querySelector('.phc-newglow')).not.toBeNull();
    act(() => { btn('Mark all as seen')!.click(); });
    expect($('.phk-tab .phc-newglow')).toBeNull();
  });

  it('ON: the chest bay counts the sealed chests and Open plays the theatre in the shell skin', async () => {
    await open({ ph: true });
    expect($('.phc-bay-num')?.textContent).toBe('2 ready');
    expect(btn('Open all (2)')).toBeDefined();
    act(() => { btn('Open')!.click(); });
    expect($('.crth.phx')).not.toBeNull();
  });

  it('ON: a guest\'s Open shows the sign-in gate, never the theatre', async () => {
    await open({ ph: true, guest: true });
    expect($('.phc-guest')).not.toBeNull();
    act(() => { [...document.querySelectorAll<HTMLButtonElement>('.phc-bay-actions button')][0]!.click(); });
    expect($('.crth')).toBeNull();
    expect(document.body.textContent).toMatch(/account/i);
  });

  it('ON, packs on (2026-12-01): the bay holds the chests with no Open or Open all, and the exchanged-later line', async () => {
    const { FROZEN_CHESTS_NOTE } = await import('../collectionModel');
    useProgression.setState({ packsCapability: 'on' });
    await open({ ph: true });
    expect($('.phc-bay-frozen')).not.toBeNull();
    expect($('.phc-bay-frozen-note')?.textContent).toBe(FROZEN_CHESTS_NOTE);
    expect(btn('Open')).toBeUndefined();
    expect(btn('Open all (2)')).toBeUndefined();
    expect($('.phc-bay-actions')).toBeNull();
    expect($('.phc-rail')?.getAttribute('aria-label')).toBe('Categories and chests');
  });

  it('ON, packs on, no chest held: only the level-only bay (no chest, no Open, no frozen line)', async () => {
    useProgression.setState({ packsCapability: 'on' });
    await open({ ph: true, crates: [] });
    expect($('.phc-bay-frozen')).toBeNull();
    expect($('.phc-bay-frozen-note')).toBeNull();
    expect(btn('Open')).toBeUndefined();
    const bay = $('.phc-bay');
    expect(bay).not.toBeNull();
    expect(bay!.className).toContain('phc-bay-levelonly');
    // no chest drawn, so the rail is named for what it holds
    expect($('.phc-rail')?.getAttribute('aria-label')).toBe('Categories');
  });

  it('ON: a switched-off category is listed as Soon and opens a coming-soon view', async () => {
    await open({ ph: true });
    const locked = $$('.phc-cat.locked');
    if (!locked.length) return; // every category is live in this build
    act(() => { locked[0]!.querySelector('button')!.click(); });
    expect($('.phc-soon')).not.toBeNull();
  });

  it('ON with Aether: the Chest Shop opens in the shell skin (the shop\'s own cards and rows), with no back button; the nav returns', async () => {
    await open({ ph: true, aether: true });
    act(() => { openCrates(); });
    await settle();
    expect($('.cshop.phs')).not.toBeNull();
    expect($('.phs h1')?.textContent).toBe('Shop');
    expect($('.phs .phk-back')).toBeNull(); // a top-level nav page
    expect($$('.phs .cshop-chest')).toHaveLength(5);
    expect($$('.phs .cshop-cat:not(.cshop-cat-head)').length).toBeGreaterThan(0);
    expect($('.phs-wallet')).toBeNull(); // the nav's wallet is the one balance
    expect($('.phs-buy')?.textContent).toMatch(/^Open chest/);
    act(() => { leaveCrates(); });
    await settle();
    expect($('.cshop')).toBeNull();
    expect($('.phc')).not.toBeNull();
  });

  it('ON with Aether: the shell\'s Crates tab (its Collection intent) lands straight on the Chest Shop, once', async () => {
    setCollectionIntent('shop');
    await open({ ph: true, aether: true });
    await settle();
    expect($('.cshop.phs')).not.toBeNull();
    expect(usePhShell.getState().collectionIntent).toBeNull();
    expect(usePhShell.getState().crates).toBe(true);
    act(() => { leaveCrates(); });
    await settle();
    expect(usePhShell.getState().crates).toBe(false);
  });

  it('Crates with the shop out of reach: the plain offline note under a lit Crates tab; the Collection tab steps back', async () => {
    useProgression.setState({ cratesCapability: 'off' });
    await open({ ph: true, aether: false });
    useProgression.setState({ cratesCapability: 'off' });
    await settle();
    expect($('.phc-bay')?.textContent).toContain('Chests are unavailable right now.');
    act(() => { openCrates(); });
    await settle();
    expect($('.phs h1')?.textContent).toBe('Shop');
    expect($('.phs-offline')?.textContent).toContain('Crates are unavailable right now');
    expect(btn('Retry')).toBeDefined();
    expect(usePhShell.getState().crates).toBe(true);
    act(() => { leaveCrates(); });
    await settle();
    expect($('.phs')).toBeNull();
    expect($('.phc')).not.toBeNull();
  });

  it('ON with Aether: Crates pressed while the Collection is already open switches to the Chest Shop', async () => {
    await open({ ph: true, aether: true });
    expect($('.cshop')).toBeNull();
    act(() => { openCrates(); });
    await settle();
    expect($('.cshop.phs')).not.toBeNull();
    expect(usePhShell.getState().collectionIntent).toBeNull();
  });

  it('ON with Aether: a guest\'s buy is the sign-in gate, never the store', async () => {
    await open({ ph: true, aether: true, guest: true });
    act(() => { openCrates(); });
    await settle();
    // Live (it opens sign-in), but it reads as sign-in: the outlined plate, never the gold buy.
    expect($('.phs-buy')?.textContent).toMatch(/^Sign in to open/);
    expect($('.phs-buy')?.className).toMatch(/\bv-plate\b/);
    expect(($('.phs-buy') as HTMLButtonElement).disabled).toBe(false);
    act(() => { $('.phs-buy')!.click(); });
    expect(buyCrateRemote).not.toHaveBeenCalled();
  });
});

describe('the Minions and Heroes tabs: pick one, see all of its skins (owner 2026-11-30, 2026-12-01)', () => {
  const here = (f: string): string => readFileSync(fileURLToPath(new URL(f, import.meta.url)), 'utf8');
  const pickerOpts = (): HTMLElement[] => $$('.phk-selscroll .phk-selopt');
  const openPicker = (): void => { act(() => { $('.phc-pick')!.click(); }); };
  const search = (text: string): void => {
    const input = $('.phk-selsearch') as HTMLInputElement;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, text);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };
  const tileFor = (): string[] => $$('.phc-tile .phc-tile-for').map((n) => n.textContent ?? '');
  const minions = async (): Promise<void> => {
    await open({ ph: true, landing: true });
    act(() => { cat('Minions').querySelector('button')!.click(); });
  };

  it('only the Minions and Heroes tabs have the picker; it starts on All with the whole album', async () => {
    await open({ ph: true });
    expect($('.phc-pick')).toBeNull();
    act(() => { cat('Minions').querySelector('button')!.click(); });
    expect($('.phc-pick')?.textContent).toContain('All minions');
    expect(new Set(tileFor()).size).toBeGreaterThan(1);
    act(() => { cat('Heroes').querySelector('button')!.click(); });
    expect($('.phc-pick')?.textContent).toContain('All heroes');
    expect(new Set(tileFor()).size).toBeGreaterThan(1);
  });

  it('HEROES: search a hero, pick it: the album is exactly the skins of that hero; Minions then starts fresh', async () => {
    await open({ ph: true, landing: true });
    act(() => { cat('Heroes').querySelector('button')!.click(); });
    const all = tileFor();
    const hero = all[0]!;
    const count = all.filter((n) => n === hero).length;
    openPicker();
    expect(($('.phk-selsearch') as HTMLInputElement).placeholder).toBe('Search heroes');
    expect(pickerOpts().length).toBe(new Set(all).size + 1);
    act(() => { pickerOpts().find((o) => o.textContent === `${hero}0/${count}`)!.click(); });
    expect(tileFor()).toEqual(Array<string>(count).fill(hero));
    expect($('.phc-pick')?.textContent).toContain(hero);
    act(() => { cat('Minions').querySelector('button')!.click(); });
    expect($('.phc-pick')?.textContent).toContain('All minions');
  });

  it('each minion and hero row carries its art, fading in from the right; the All row has none', async () => {
    await minions();
    openPicker();
    const rows = pickerOpts();
    expect(rows[0]!.querySelector('.phk-selart')).toBeNull();
    const withArt = rows.slice(1).filter((o) => o.querySelector('img.phk-selart'));
    expect(withArt.length).toBeGreaterThan(rows.length / 2);
    expect(withArt[0]!.classList.contains('hasart')).toBe(true);
    // The owned / total count sits outside the pill, to its right (owner 2026-12-01); the closed dropdown shows the name alone.
    const pill = withArt[0]!.querySelector('.phk-selpill')!;
    const aside = withArt[0]!.querySelector('.phk-selaside')!;
    expect(aside.textContent).toMatch(/^\d+\/\d+$/);
    expect(pill.contains(aside)).toBe(false);
    expect(pill.textContent).not.toMatch(/\d+\/\d+/);
    act(() => { withArt[0]!.click(); });
    expect($('.phc-pick .phk-selectval')?.textContent).toBe(pill.textContent);
    expect(here('../../partyHome/kit/kit.css')).toMatch(/\.phk-selart \{[^}]*mask-image: linear-gradient\(90deg, transparent/);
  });

  it('it sits in the title row, so the album never moves; a compact frame gives it a row above the rarity chips', async () => {
    await minions();
    expect($('.phk-pageactions .phc-pick')).not.toBeNull();
    expect($('.phc-filters .phc-pick')).toBeNull();
    // SORT BY sits just left of the dropdown (owner 2026-12-01).
    expect($('.phc-picklbl')?.textContent).toBe('Sort by');
    expect($('.phc-picklbl')!.nextElementSibling?.querySelector('.phc-pick')).not.toBeNull();
    ui?.unmount(); ui = null;
    document.documentElement.setAttribute('data-ph-compact', '');
    try {
      await minions();
      expect($('.phc-filters .phc-pick')).not.toBeNull();
      expect($('.phk-pageactions .phc-pick')).toBeNull();
    } finally { document.documentElement.removeAttribute('data-ph-compact'); }
  });

  it('search a minion, pick it: the album is exactly its skins, owned or not, and the detail shows one of them', async () => {
    await minions();
    const all = tileFor();
    const brians = all.filter((n) => n === 'Black Belt Brian').length;
    expect(brians).toBeGreaterThan(1);
    openPicker();
    expect(pickerOpts().length).toBe(new Set(all).size + 1); // every minion with a skin, plus All minions
    search('black belt');
    expect(pickerOpts().map((o) => o.textContent)).toEqual([`Black Belt Brian0/${brians}`]);
    act(() => { pickerOpts()[0]!.click(); });
    expect(tileFor()).toEqual(Array<string>(brians).fill('Black Belt Brian'));
    expect($$('.phc-tile.missing')).toHaveLength(brians);
    expect($('.phc-pick')?.textContent).toContain('Black Belt Brian');
    expect($$('.phc-tile.sel')).toHaveLength(1);
  });

  it('a skin\'s name finds its minion', async () => {
    await minions();
    openPicker();
    search('grandmaster');
    expect(pickerOpts().map((o) => o.textContent?.replace(/\d+\/\d+$/, ''))).toEqual(['Black Belt Brian']);
  });

  it('picking a minion puts the Show tab and the rarity back to all, so nothing of it is hidden', async () => {
    await minions();
    const brians = tileFor().filter((n) => n === 'Black Belt Brian').length;
    act(() => { btn('Owned')!.click(); });
    expect(tileFor()).toEqual([]);
    openPicker();
    search('black belt');
    act(() => { pickerOpts()[0]!.click(); });
    expect(tileFor()).toHaveLength(brians);
  });

  it('CLEAR: an X inside the dropdown while one is picked; pressing it brings the whole album back (owner 2026-12-01)', async () => {
    await minions();
    const whole = tileFor().length;
    expect($('.phc-pickclear')).toBeNull(); // nothing picked, nothing to clear
    expect($('.phc-pick')!.classList.contains('hasclear')).toBe(false);
    openPicker(); search('black belt'); act(() => { pickerOpts()[0]!.click(); });
    const clear = $('.phc-pickclear')!;
    expect(clear.getAttribute('aria-label')).toBe('Clear, show all minions');
    expect(clear.closest('.phc-pick')).toBeNull(); // beside the dropdown's button, never inside it
    expect($('.phc-pick')!.classList.contains('hasclear')).toBe(true);
    act(() => { clear.click(); });
    expect($('.phk-selectlist')).toBeNull(); // clearing does not open the list
    expect($('.phc-pick')?.textContent).toContain('All minions');
    expect(tileFor()).toHaveLength(whole);
    expect($('.phc-pickclear')).toBeNull();
    expect(document.activeElement).toBe($('.phc-pick'));
    // Heroes words it for heroes.
    act(() => { cat('Heroes').querySelector('button')!.click(); });
    openPicker(); act(() => { pickerOpts()[1]!.click(); });
    expect($('.phc-pickclear')?.getAttribute('aria-label')).toBe('Clear, show all heroes');
  });

  it('All minions brings the whole album back; another tab forgets the pick', async () => {
    await minions();
    const whole = tileFor().length;
    openPicker(); search('black belt'); act(() => { pickerOpts()[0]!.click(); });
    openPicker();
    act(() => { pickerOpts().find((o) => o.textContent === 'All minions')!.click(); });
    expect(tileFor()).toHaveLength(whole);
    openPicker(); search('black belt'); act(() => { pickerOpts()[0]!.click(); });
    act(() => { cat('Titles').querySelector('button')!.click(); });
    act(() => { cat('Minions').querySelector('button')!.click(); });
    expect($('.phc-pick')?.textContent).toContain('All minions');
    expect(tileFor()).toHaveLength(whole);
  });
});

describe('the shell skins keep the UI rules', () => {
  const here = (f: string): string => readFileSync(fileURLToPath(new URL(f, import.meta.url)), 'utf8');
  it('the skins are lazy', () => {
    expect(here('../CollectionScreen.tsx')).toMatch(/= lazy\(\(\) => import\('\.\/ph\/CollectionPh'\)/);
    expect(here('../CrateShop.tsx')).toMatch(/= lazy\(\(\) => import\('\.\/ph\/CrateShopPh'\)/);
  });
  it('the chest opening ph-error phase class meets no shell rule of that name; it once pulled a failed opening off screen (R-PH-COLLECTION-01)', () => {
    expect(here('../../partyHome/partyHome.css')).not.toMatch(/\.ph-error\b/);
  });
  it('a tap opens a chest or odds tip on a phone: its .tt-on twin stands apart from :hover, which the hover guard moves (R-PH-COLLECTION-01)', () => {
    const css = here('./crateShopPh.css');
    expect(css).toMatch(/\.phs :is\(\.cshop-chest, \.cshop-seg\)\.tt-on \.cshop-pop[^{]*\{ display: block; \}|\.phs :is\(\.cshop-chest, \.cshop-seg\)\.tt-on \.cshop-pop, /);
    expect(css).not.toMatch(/:is\([^)]*:hover[^)]*\.tt-on/);
  });
  it('idle Crates goes still: the picked chest\'s halo, the On toggle and the rays run a bounded time, then hold', () => {
    const css = here('./crateShopPh.css');
    expect(css).toMatch(/\.cshop-chest\.on::after, [^{]*\.cshop-toggle::before \{ animation-iteration-count: 1\.5; animation-fill-mode: forwards; \}/);
    expect(css).toMatch(/\.cshop-chest-rays \{ animation-iteration-count: 0\.5; animation-fill-mode: forwards; \}/);
  });
  it('no native tooltips, no cursor rules, no em dashes, no looping animation', () => {
    const tsx = [here('./CollectionPh.tsx'), here('./CrateShopPh.tsx')].join('\n');
    const css = [here('./collectionPh.css'), here('./crateShopPh.css')].join('\n');
    expect(tsx).not.toMatch(/<[a-z][a-z0-9]*\s[^>]*\stitle=/);
    expect(tsx).not.toMatch(/[—–]/);
    expect(css).not.toMatch(/cursor\s*:/);
    // The one sanctioned loop: the New tab's green pulse (owner 2026-11-08, R-COLLECTION-NEW-GLOW-01), opacity only.
    const pulse = /@keyframes phc-newpulse \{[^}]*\}[^}]*\}/;
    expect(css).toMatch(pulse);
    expect(css.match(pulse)![0].replace(/@keyframes phc-newpulse/, '')).not.toMatch(/transform|filter|shadow|background|width|height/);
    const rest = css.replace(pulse, '').replace(/animation: phc-newpulse 1\.6s ease-in-out infinite;/, '');
    expect(rest).not.toMatch(/infinite/);
    expect(rest).not.toMatch(/@keyframes/);
  });
});
