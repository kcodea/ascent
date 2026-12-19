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
import { cosmeticOf, type CrateRow, type ProgressionProfile } from '@game/progression';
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

describe('a found holographic version (R-PROG-PACK-35; owner 2026-12-05)', () => {
  const SKIN = 'skin_sylus_1', PLAIN = 'skin_sylus_2';
  const tileOf = (id: string): HTMLElement => $$('.phc-tile').find((t) => t.getAttribute('aria-label')?.startsWith(`${cosmeticOf(id)!.name},`))!;
  const withHolos = async (holosOn: string[]): Promise<void> => {
    await open({ ph: true, landing: true });
    act(() => { useProgression.setState({ mirror: { userId: 'u-1', ...profile({ cosmetics: [SKIN, PLAIN], holos: [SKIN], holosOn }) } }); });
    act(() => { cat('Minions').querySelector('button')!.click(); });
  };

  it('its tile wears the mark; a skin whose version is not found does not', async () => {
    await withHolos([SKIN]);
    expect(tileOf(SKIN).querySelector('.phc-tile-holo')).not.toBeNull();
    expect(tileOf(SKIN).getAttribute('aria-label')).toContain('holographic version found');
    expect(tileOf(PLAIN).querySelector('.phc-tile-holo')).toBeNull();
  });

  it('the mark stays while the version is switched off, and the detail row is a real switch', async () => {
    await withHolos([]);
    expect(tileOf(SKIN).querySelector('.phc-tile-holo')).not.toBeNull();
    act(() => { tileOf(SKIN).click(); });
    const sw = $('.phc-detail .phc-holo [role="switch"]')!;
    expect(sw.getAttribute('aria-checked')).toBe('false');
    expect(sw.getAttribute('aria-label')).toBe('Holographic');
    act(() => { tileOf(PLAIN).click(); });
    expect($('.phc-detail .phc-holo')).toBeNull(); // not found yet: the hint, no switch
  });

  // owner 2026-12-05: "another tab in the by rarity tier section ... for Holographic and it shows all cards that you
  // have a holographic for, no matter the tier"
  it('the Holographic chip lists only the skins whose version is found, and only the Minions tab has it', async () => {
    await withHolos([]);
    const chip = $('.phc-rchip-holo')!;
    expect(chip.textContent).toContain('Holographic');
    expect(chip.querySelector('.phc-n')!.textContent).toBe('1');
    act(() => { chip.click(); });
    expect(chip.getAttribute('aria-pressed')).toBe('true');
    expect($$('.phc-tile').map((t) => t.getAttribute('aria-label')!.split(',')[0])).toEqual([cosmeticOf(SKIN)!.name]);
    // leaving the tab drops the filter: no other category has holographic versions
    act(() => { cat('Heroes').querySelector('button')!.click(); });
    expect($('.phc-rchip-holo')).toBeNull();
    expect($$('.phc-tile').length).toBeGreaterThan(0);
  });
});

describe('the Minions and Heroes tabs: tick minions or heroes, see all of their skins (owner 2026-11-30, 2026-12-01)', () => {
  const here = (f: string): string => readFileSync(fileURLToPath(new URL(f, import.meta.url)), 'utf8');
  /** The minion / hero rows of the open list (not the All row, not a heading). */
  const rows = (): HTMLElement[] => $$('.phc-pkscroll .phc-pkrow[data-id]');
  const row = (name: string): HTMLElement => rows().find((r) => r.querySelector('.phc-pkname')?.textContent === name)!;
  /** The tribe / tier headings (not a tribe's own tier headings: those are `subsOf`). */
  const heads = (): HTMLElement[] => $$('.phc-pkscroll .phc-pkhead:not(.phc-pksub)');
  const head = (label: string): HTMLElement => heads().find((h) => h.querySelector('.phc-pkname')?.textContent === label)!;
  /** Everything listed under a tribe / tier heading, down to the next one. */
  const below = (h: HTMLElement): HTMLElement[] => {
    const out: HTMLElement[] = [];
    for (let el = h.nextElementSibling; el && !(el.classList.contains('phc-pkhead') && !el.classList.contains('phc-pksub')); el = el.nextElementSibling) out.push(el as HTMLElement);
    return out;
  };
  /** A tribe's tier headings, and the minions listed under one of them. */
  const subsOf = (tribe: string): HTMLElement[] => below(head(tribe)).filter((el) => el.classList.contains('phc-pksub'));
  const subOf = (tribe: string, tier: string): HTMLElement => subsOf(tribe).find((s) => s.querySelector('.phc-pkname')?.textContent === tier)!;
  const underSub = (s: HTMLElement): string[] => {
    const out: string[] = [];
    for (let el = s.nextElementSibling; el && !el.classList.contains('phc-pkhead'); el = el.nextElementSibling) out.push((el as HTMLElement).dataset.id!);
    return out;
  };
  const allRow = (): HTMLElement => $('.phc-pkscroll .phc-pkall')!;
  const summary = (): string => $('.phc-pick .phk-selectval')?.textContent ?? '';
  const openPicker = (): void => { act(() => { $('.phc-pick')!.click(); }); };
  const groupBy = (label: string): void => { act(() => { $$('.phc-pkby .phk-segbtn').find((b) => b.textContent === label)!.click(); }); };
  const search = (text: string): void => {
    const input = $('.phc-pksearch') as HTMLInputElement;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, text);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };
  const key = (k: string): void => { act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })); }); };
  const tileFor = (): string[] => $$('.phc-tile .phc-tile-for').map((n) => n.textContent ?? '');
  const minions = async (): Promise<void> => {
    await open({ ph: true, landing: true });
    act(() => { cat('Minions').querySelector('button')!.click(); });
  };

  it('only the Minions and Heroes tabs have the picker; it starts on All with the whole album', async () => {
    await open({ ph: true });
    expect($('.phc-pick')).toBeNull();
    act(() => { cat('Minions').querySelector('button')!.click(); });
    expect(summary()).toBe('All minions');
    expect(new Set(tileFor()).size).toBeGreaterThan(1);
    act(() => { cat('Heroes').querySelector('button')!.click(); });
    expect(summary()).toBe('All heroes');
    expect(new Set(tileFor()).size).toBeGreaterThan(1);
  });

  it('it sits in the title row with SORT BY to its left, so the album never moves; a compact frame gives it a row above the rarity chips', async () => {
    await minions();
    expect($('.phk-pageactions .phc-pick')).not.toBeNull();
    expect($('.phc-filters .phc-pick')).toBeNull();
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

  it('tick a minion: the album is exactly its skins, owned or not, the detail shows one of them, and the list stays open', async () => {
    await minions();
    const all = tileFor();
    const brians = all.filter((n) => n === 'Black Belt Brian').length;
    expect(brians).toBeGreaterThan(1);
    openPicker();
    expect(document.activeElement).toBe($('.phc-pksearch'));
    expect(rows().length).toBe(new Set(all).size); // every minion with a skin
    expect(allRow().getAttribute('aria-selected')).toBe('true'); // nothing ticked = All
    search('black belt');
    expect(rows().map((r) => r.textContent)).toEqual([`Black Belt Brian0/${brians}`]);
    act(() => { rows()[0]!.click(); });
    expect($('.phc-pk')).not.toBeNull(); // still open: you can tick more
    expect(rows()[0]!.getAttribute('aria-selected')).toBe('true');
    expect(tileFor()).toEqual(Array<string>(brians).fill('Black Belt Brian'));
    expect($$('.phc-tile.missing')).toHaveLength(brians);
    expect(summary()).toBe('Black Belt Brian');
    expect($$('.phc-tile.sel')).toHaveLength(1);
  });

  it('tick several: the album lists all of them, the dropdown says how many; unticking one drops only its skins', async () => {
    await minions();
    const count = (n: string): number => tileFor().filter((x) => x === n).length;
    openPicker();
    const [a, b] = [rows()[0]!.querySelector('.phc-pkname')!.textContent!, rows()[1]!.querySelector('.phc-pkname')!.textContent!];
    const [na, nb] = [count(a), count(b)];
    act(() => { row(a).click(); });
    act(() => { row(b).click(); });
    expect(summary()).toBe('2 minions');
    expect(new Set(tileFor())).toEqual(new Set([a, b]));
    expect(tileFor()).toHaveLength(na + nb);
    expect(allRow().getAttribute('aria-selected')).toBe('false');
    act(() => { row(a).click(); });
    expect(summary()).toBe(b);
    expect(tileFor()).toEqual(Array<string>(nb).fill(b));
  });

  it('TRIBE: minions sit under tribe headings; a heading\'s checkbox ticks everything under it, and again unticks it', async () => {
    await minions();
    const whole = tileFor().length;
    openPicker();
    expect(heads()).toHaveLength(0); // A to Z: one plain list
    groupBy('Tribe');
    expect(heads().map((h) => h.querySelector('.phc-pkname')!.textContent)).toContain('Beasts');
    const beasts = head('Beasts');
    // The rows between this heading and the next tribe's are its minions.
    const under = below(beasts).filter((el) => el.dataset.id).map((el) => el.dataset.id!);
    expect(under.length).toBeGreaterThan(1);
    expect(beasts.querySelector('.phc-pkbox')!.classList.contains('off')).toBe(true);
    act(() => { beasts.click(); });
    expect(head('Beasts').querySelector('.phc-pkbox')!.classList.contains('on')).toBe(true);
    expect(new Set($$('.phc-pkrow.on[data-id]').map((r) => r.dataset.id))).toEqual(new Set(under));
    expect(summary()).toBe(`${new Set(under).size} minions`);
    expect(tileFor().length).toBeGreaterThan(0);
    expect(tileFor().length).toBeLessThan(whole);
    // One unticked: the heading shows a dash (some, not all).
    act(() => { rows().find((r) => r.dataset.id === under[0])!.click(); });
    expect(head('Beasts').querySelector('.phc-pkbox')!.classList.contains('some')).toBe(true);
    // The heading again ticks the rest; once more unticks them all.
    act(() => { head('Beasts').click(); });
    expect(head('Beasts').querySelector('.phc-pkbox')!.classList.contains('on')).toBe(true);
    act(() => { head('Beasts').click(); });
    expect($$('.phc-pkrow.on[data-id]')).toHaveLength(0);
    expect(summary()).toBe('All minions');
    expect(tileFor()).toHaveLength(whole);
  });

  it('TRIBE, by tier (owner 2026-12-01): each tribe lists its minions under tier headings, Tier 1 upward, and a tier\'s checkbox ticks only that tribe\'s minions of that tier', async () => {
    await minions();
    openPicker();
    groupBy('Tribe');
    for (const tribe of heads()) {
      const name = tribe.querySelector('.phc-pkname')!.textContent!;
      const tiers = subsOf(name).map((s) => s.querySelector('.phc-pkname')!.textContent!);
      expect(tiers.length).toBeGreaterThan(0);
      expect(tiers.every((l) => /^Tier \d+$/.test(l))).toBe(true);
      expect(tiers).toEqual([...tiers].sort((x, y) => Number(x.replace('Tier ', '')) - Number(y.replace('Tier ', ''))));
      // Every minion of the tribe sits under one of its tier headings, never straight under the tribe.
      expect(tribe.nextElementSibling!.classList.contains('phc-pksub')).toBe(true);
      // A tier heading's count is the owned / total skins of the minions under it.
      for (const s of subsOf(name)) {
        const counts = underSub(s).map((id) => rows().find((r) => r.dataset.id === id)!.querySelector('.phc-pkn')!.textContent!.split('/').map(Number));
        expect(s.querySelector('.phc-pkn')!.textContent).toBe(`${counts.reduce((n, c) => n + c[0]!, 0)}/${counts.reduce((n, c) => n + c[1]!, 0)}`);
      }
    }
    // Under a tier the minions are A to Z. No line is stepped in (owner 2026-12-01, "clean up that navigation"): a row wears
    // the same classes whichever way the list is grouped, so the checkboxes are one column.
    const tier = subsOf('Beasts')[0]!;
    const label = tier.querySelector('.phc-pkname')!.textContent!;
    const ids = underSub(tier);
    const names = ids.map((id) => rows().find((r) => r.dataset.id === id)!.querySelector('.phc-pkname')!.textContent!);
    expect(names).toEqual([...names].sort((x, y) => x.localeCompare(y)));
    expect(rows().find((r) => r.dataset.id === ids[0])!.className).toBe('phc-pkrow');
    // Its checkbox ticks exactly those; the tribe then shows a dash (some of it), unless that tier is the whole tribe.
    expect(tier.querySelector('.phc-pkbox')!.classList.contains('off')).toBe(true);
    expect(tier.getAttribute('aria-label')).toBe(`All Beasts, ${label}, 0 of ${ids.length} ticked`);
    act(() => { tier.click(); });
    expect(new Set($$('.phc-pkrow.on[data-id]').map((r) => r.dataset.id))).toEqual(new Set(ids));
    expect(subOf('Beasts', label).querySelector('.phc-pkbox')!.classList.contains('on')).toBe(true);
    expect(subsOf('Beasts').length).toBeGreaterThan(1);
    expect(head('Beasts').querySelector('.phc-pkbox')!.classList.contains('some')).toBe(true);
    expect(summary()).toBe(ids.length === 1 ? names[0] : `${ids.length} minions`);
    expect(new Set(tileFor())).toEqual(new Set(names));
    // One of them unticked: the tier shows a dash; the tier again ticks it back, once more unticks them all.
    if (ids.length > 1) {
      act(() => { rows().find((r) => r.dataset.id === ids[0])!.click(); });
      expect(subOf('Beasts', label).querySelector('.phc-pkbox')!.classList.contains('some')).toBe(true);
      act(() => { subOf('Beasts', label).click(); });
      expect(subOf('Beasts', label).querySelector('.phc-pkbox')!.classList.contains('on')).toBe(true);
    }
    act(() => { subOf('Beasts', label).click(); });
    expect($$('.phc-pkrow.on[data-id]')).toHaveLength(0);
    expect(summary()).toBe('All minions');
    // The tribe's checkbox still ticks every tier of it.
    act(() => { head('Beasts').click(); });
    expect(subsOf('Beasts').every((s) => s.querySelector('.phc-pkbox')!.classList.contains('on'))).toBe(true);
    // The Tier list is unchanged: tier headings only, the minions straight under them.
    groupBy('Tier');
    expect($$('.phc-pkscroll .phc-pksub')).toHaveLength(0);
  });

  it('TRIBE PILLS (owner 2026-12-01): a pill per tribe above the list, only under Tribe; a pill ticks its whole tribe, several can be on, a part-ticked tribe wears a ring', async () => {
    await minions();
    const whole = tileFor().length;
    const pills = (): HTMLElement[] => $$('.phc-pktribes .phc-pkchip');
    const pill = (label: string): HTMLElement => pills().find((p) => p.textContent === label)!;
    const tribeIds = (label: string): string[] => below(head(label)).filter((el) => el.dataset.id).map((el) => el.dataset.id!);
    openPicker();
    expect($('.phc-pktribes')).toBeNull(); // A to Z: no pills
    groupBy('Tribe');
    // One pill per tribe heading, in the headings' order, between the switch and the list.
    const labels = heads().map((h) => h.querySelector('.phc-pkname')!.textContent!);
    expect(pills().map((p) => p.textContent)).toEqual(labels);
    expect($('.phc-pkby')!.nextElementSibling).toBe($('.phc-pktribes'));
    expect($('.phc-pktribes')!.nextElementSibling).toBe($('.phc-pkscroll'));
    expect(pills().every((p) => p.getAttribute('aria-pressed') === 'false')).toBe(true);
    // A pill is its tribe's heading checkbox.
    const [a, b] = [labels[0]!, labels[1]!];
    const idsA = tribeIds(a);
    act(() => { pill(a).click(); });
    expect($('.phc-pk')).not.toBeNull(); // still open
    expect(pill(a).getAttribute('aria-pressed')).toBe('true');
    expect(head(a).querySelector('.phc-pkbox')!.classList.contains('on')).toBe(true);
    expect(new Set($$('.phc-pkrow.on[data-id]').map((r) => r.dataset.id))).toEqual(new Set(idsA));
    expect(tileFor().length).toBeLessThan(whole);
    // A second pill adds its tribe.
    act(() => { pill(b).click(); });
    expect(pill(a).getAttribute('aria-pressed')).toBe('true');
    expect(pill(b).getAttribute('aria-pressed')).toBe('true');
    expect(new Set($$('.phc-pkrow.on[data-id]').map((r) => r.dataset.id))).toEqual(new Set([...idsA, ...tribeIds(b)]));
    // The pill follows the list: one of its minions unticked = a ring, not gold; the heading's checkbox turns it off.
    act(() => { allRow().click(); });
    expect(pills().every((p) => p.getAttribute('aria-pressed') === 'false' && !p.classList.contains('some'))).toBe(true);
    act(() => { pill(a).click(); });
    act(() => { rows().find((r) => r.dataset.id === idsA[0])!.click(); });
    expect(pill(a).getAttribute('aria-pressed')).toBe('false');
    expect(pill(a).classList.contains('some')).toBe(true);
    act(() => { pill(a).click(); }); // some -> all
    expect(pill(a).getAttribute('aria-pressed')).toBe('true');
    expect(pill(a).classList.contains('some')).toBe(false);
    act(() => { head(a).click(); });
    expect(pill(a).getAttribute('aria-pressed')).toBe('false');
    expect(summary()).toBe('All minions');
    // Enter on a pill that holds the keyboard presses nothing else (the highlighted line is not ticked by it).
    pill(a).focus();
    act(() => { pill(a).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); });
    expect($$('.phc-pkrow.on[data-id]')).toHaveLength(0);
    // A search keeps only the tribes still listed; Tier and A to Z have no pills.
    search('black belt');
    expect(pills().map((p) => p.textContent)).toEqual(heads().map((h) => h.querySelector('.phc-pkname')!.textContent));
    expect(pills().length).toBeLessThan(labels.length);
    search('');
    groupBy('Tier');
    expect($('.phc-pktribes')).toBeNull();
  });

  it('TIER: the same under tier headings, Tier 1 upward; two tiers can be ticked together', async () => {
    await minions();
    openPicker();
    groupBy('Tier');
    const labels = heads().map((h) => h.querySelector('.phc-pkname')!.textContent!);
    expect(labels.length).toBeGreaterThan(1);
    expect(labels).toEqual([...labels].sort((x, y) => Number(x.replace('Tier ', '')) - Number(y.replace('Tier ', ''))));
    expect(labels.every((l) => /^Tier \d+$/.test(l))).toBe(true);
    act(() => { head(labels[0]!).click(); });
    const first = $$('.phc-pkrow.on[data-id]').length;
    act(() => { head(labels[1]!).click(); });
    expect($$('.phc-pkrow.on[data-id]').length).toBeGreaterThan(first);
    expect(head(labels[0]!).querySelector('.phc-pkbox')!.classList.contains('on')).toBe(true);
    expect(head(labels[1]!).querySelector('.phc-pkbox')!.classList.contains('on')).toBe(true);
  });

  it('HEROES: the same picker with hero words and no tribe / tier switch; Minions then starts fresh', async () => {
    await open({ ph: true, landing: true });
    act(() => { cat('Heroes').querySelector('button')!.click(); });
    const all = tileFor();
    const hero = all[0]!;
    const count = all.filter((n) => n === hero).length;
    openPicker();
    expect(($('.phc-pksearch') as HTMLInputElement).placeholder).toBe('Search heroes');
    expect($('.phc-pkby')).toBeNull();
    expect(rows().length).toBe(new Set(all).size);
    act(() => { row(hero).click(); });
    expect(tileFor()).toEqual(Array<string>(count).fill(hero));
    expect(summary()).toBe(hero);
    key('Escape');
    act(() => { cat('Minions').querySelector('button')!.click(); });
    expect(summary()).toBe('All minions');
  });

  it('a row is a checkbox, a pill (the name over its art, fading in from the right) and the owned count outside the pill', async () => {
    await minions();
    openPicker();
    const r = rows()[0]!;
    expect([...r.children].map((c) => c.className.split(' ')[0])).toEqual(['phc-pkbox', 'phc-pkpill', 'phc-pkn']);
    const pill = r.querySelector('.phc-pkpill')!;
    expect(pill.querySelector('img.phc-pkart')?.getAttribute('decoding')).toBe('sync');
    expect(pill.textContent).not.toMatch(/\d+\/\d+/);
    expect(r.querySelector('.phc-pkn')!.textContent).toMatch(/^\d+\/\d+$/);
    expect(allRow().querySelector('.phc-pkart')).toBeNull();
    expect(here('./collectionPh.css')).toMatch(/\.phc-pkart \{[^}]*mask-image: linear-gradient\(90deg, transparent/);
  });

  it('a skin\'s name finds its minion; nothing found says so', async () => {
    await minions();
    openPicker();
    search('grandmaster');
    expect(rows().map((r) => r.querySelector('.phc-pkname')!.textContent)).toEqual(['Black Belt Brian']);
    search('zzzz');
    expect(rows()).toHaveLength(0);
    expect($('.phc-pknone')?.textContent).toBe('No matches');
  });

  it('the keyboard: Down and Enter tick a row, a letter is typing (never a tick, never a game hotkey), Esc closes', async () => {
    await minions();
    let leaked = 0;
    const onDoc = (): void => { leaked++; };
    document.addEventListener('keydown', onDoc);
    try {
      openPicker();
      key('c'); key(' ');
      expect(leaked).toBe(0);
      expect($$('.phc-pkrow.on[data-id]')).toHaveLength(0);
      key('ArrowDown'); // from the All row to the first minion
      key('Enter');
      expect($$('.phc-pkrow.on[data-id]').map((r) => r.dataset.id)).toEqual([rows()[0]!.dataset.id]);
      expect($('.phc-pk')).not.toBeNull();
      key('Escape');
      expect($('.phc-pk')).toBeNull();
      expect(document.activeElement).toBe($('.phc-pick'));
    } finally { document.removeEventListener('keydown', onDoc); }
  });

  it('ticking puts the Show tab and the rarity back to all, so nothing of it is hidden', async () => {
    await minions();
    const brians = tileFor().filter((n) => n === 'Black Belt Brian').length;
    act(() => { btn('Owned')!.click(); });
    expect(tileFor()).toEqual([]);
    openPicker();
    act(() => { row('Black Belt Brian').click(); });
    expect(tileFor()).toHaveLength(brians);
  });

  it('CLEAR: an X inside the dropdown while anything is ticked; it, and the All row, bring the whole album back', async () => {
    await minions();
    const whole = tileFor().length;
    expect($('.phc-pickclear')).toBeNull(); // nothing ticked, nothing to clear
    expect($('.phc-pick')!.classList.contains('hasclear')).toBe(false);
    openPicker();
    act(() => { row('Black Belt Brian').click(); });
    key('Escape');
    const clear = $('.phc-pickclear')!;
    expect(clear.getAttribute('aria-label')).toBe('Clear, show all minions');
    expect(clear.closest('.phc-pick')).toBeNull(); // beside the dropdown's button, never inside it
    expect($('.phc-pick')!.classList.contains('hasclear')).toBe(true);
    act(() => { clear.click(); });
    expect($('.phc-pk')).toBeNull(); // clearing does not open the list
    expect(summary()).toBe('All minions');
    expect(tileFor()).toHaveLength(whole);
    expect($('.phc-pickclear')).toBeNull();
    expect(document.activeElement).toBe($('.phc-pick'));
    // The All row does the same from inside the list.
    openPicker();
    act(() => { row('Black Belt Brian').click(); });
    act(() => { allRow().click(); });
    expect(summary()).toBe('All minions');
    expect(tileFor()).toHaveLength(whole);
  });

  it('another tab forgets what was ticked', async () => {
    await minions();
    const whole = tileFor().length;
    openPicker();
    act(() => { row('Black Belt Brian').click(); });
    key('Escape');
    act(() => { cat('Titles').querySelector('button')!.click(); });
    act(() => { cat('Minions').querySelector('button')!.click(); });
    expect(summary()).toBe('All minions');
    expect(tileFor()).toHaveLength(whole);
  });

  it('row art mounts only as its row nears the list\'s window, and then stays', async () => {
    const seen: { cb: IntersectionObserverCallback; watched: Element[] }[] = [];
    vi.stubGlobal('IntersectionObserver', class {
      watched: Element[] = [];
      constructor(cb: IntersectionObserverCallback) { seen.push({ cb, watched: this.watched }); }
      observe(el: Element): void { this.watched.push(el); }
      unobserve(): void {}
      disconnect(): void {}
    });
    try {
      await minions();
      openPicker();
      expect($$('.phc-pkart')).toHaveLength(0);
      const io = seen.at(-1)!;
      expect(io.watched.length).toBe(rows().length);
      act(() => { io.cb([{ target: io.watched[0]!, isIntersecting: true } as unknown as IntersectionObserverEntry], {} as IntersectionObserver); });
      expect($$('.phc-pkart')).toHaveLength(1);
      expect(rows()[0]!.querySelector('.phc-pkart')).not.toBeNull();
      key('Escape');
      openPicker();
      expect(rows()[0]!.querySelector('.phc-pkart')).not.toBeNull();
    } finally { vi.unstubAllGlobals(); }
  });

  it('the picker keeps the UI rules: no native tooltips, no cursor rules, no em dashes', () => {
    const tsx = here('./SkinPickerPh.tsx');
    expect(tsx).not.toMatch(/<[a-z][a-z0-9]*\s[^>]*\stitle=/);
    expect(tsx).not.toMatch(/[—–]/);
    expect(tsx).toMatch(/stageHost\(\)/); // the open list is drawn in the stage, never on document.body
    expect(tsx).not.toMatch(/document\.body/);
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
