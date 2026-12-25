// @vitest-environment jsdom
/**
 * THE PHONE'S GAME SCREENS (owner 2026-12-16, live feedback on the phone build). What a test can pin: the in-game menu and the
 * buffs panel as they render, and that each phone rule is in its stylesheet, keyed to a phone. How a screen LOOKS was judged in
 * photos at phone sizes, never here.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BuffsFrame } from './BuffsFrame';
import { PhoneGameMenu } from './PhoneGameMenu';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const read = (f: string): string => readFileSync(join(__dirname, f), 'utf8');
/** The declarations of every rule whose selector holds all of these. */
const rulesOf = (css: string, ...parts: string[]): string => css.replace(/\/\*[\s\S]*?\*\//g, '').split('}')
  .filter((r) => { const sel = r.split('{').slice(0, -1).join('{'); return parts.every((p) => sel.includes(p)); }).map((r) => r.split('{').at(-1)!).join('\n');
const PHONE = 'html[data-touch-ui][data-touch-small][data-phone-zoom]';

let root: Root | null = null;
const mount = (el: JSX.Element): void => { const host = document.createElement('div'); document.body.append(host); root = createRoot(host); act(() => root!.render(el)); };
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ''; });

describe('R-PHONE-GAME-MENU-01: one menu button in a phone game', () => {
  it('opens a sheet whose last tile is Options, never a second Settings, and the tile opens the next sheet', () => {
    const onSettings = vi.fn(), onCompendium = vi.fn();
    mount(<PhoneGameMenu onSettings={onSettings} onCompendium={onCompendium} />);
    expect(document.documentElement.hasAttribute('data-phone-menu')).toBe(true);
    act(() => document.querySelector<HTMLElement>('.pgm-btn')!.click());
    const tiles = [...document.querySelectorAll<HTMLElement>('.pgm-tile')];
    expect(tiles.map((b) => b.textContent)).toEqual(['Friends', 'Compendium', 'Options']); // Guides only where the game has them
    act(() => tiles.at(-1)!.click());
    expect(onSettings).toHaveBeenCalledOnce();
    expect(document.querySelector('.pgm')).toBeNull();
  });
});

describe('R-PHONE-GAME-MENU-01: the Options sheet always shows the way out', () => {
  const css = read('phoneGameMenu.css');
  it('its rows share the height however many tiles there are, and Resume steps aside for Quit', () => {
    const sheet = rulesOf(css, '.gmenu-rail > .msb');
    expect(sheet).toContain('grid-auto-rows: minmax(0, 1fr)');
    expect(sheet).not.toMatch(/grid-template(-rows)?:/); // three fixed rows cut the fourth, the one with Quit, off the screen
    expect(rulesOf(css, '.sbbtn.sbbtn.sb-play')).toContain('display: none'); // must beat .sbbtn.sbbtn { display: flex }
  });
});

describe('R-PHONE-BUFFS-TAP-01: a tap on your portrait always answers', () => {
  it('the panel says so in words when there is nothing to list, and only where asked', () => {
    mount(<BuffsFrame open rows={[]} empty="No game-wide buffs yet" />);
    expect(document.body.textContent).toContain('No game-wide buffs yet');
    act(() => root!.render(<BuffsFrame open rows={[]} />));
    expect(document.body.textContent).toBe('');
  });
});

describe('R-PHONE-DISCOVER-EYE-01 and R-TOUCH-INSPECTACT-01: an eye reads a Discover option', () => {
  it('the eye inspects without picking, on picture options only, and a phone has no Pick button on a card', () => {
    const src = read('discoverEntrance/DiscoverDialog.tsx');
    expect(src).toContain('{!full && touchUi().small && <OfferEye card={card} />}');
    expect(src).toMatch(/className="disc-eye"[^]*?e\.stopPropagation\(\);[^;]*inspectCard\(/);
    expect(rulesOf(read('touchUi.css'), '[data-touch-small]', '.inspect-ov:not(.rune-inspect-ov) .inspect-act')).toContain('display: none');
  });
});

describe('R-PHONE-EQUIP-01: your Equipment beside your runes', () => {
  const css = read('touchUi.css');
  it('never moves the runes', () => { expect(rulesOf(css, '.equipslot', '.questbadges')).toBe(''); });
  it('what it does shows while it is aimed, larger than on a computer', () => {
    expect(rulesOf(css, PHONE, '.equipslot.armed > .herotip')).toContain('opacity: 1');
    expect(rulesOf(css, PHONE, '.equipslot > .herotip')).toContain('font-size: calc(var(--atip-z-body)');
  });
  it('has a seat on a phone with no room beside the runes', () => { expect(rulesOf(css, ':not([data-pz-strip])', '.heropanel.equipslot')).toContain('translate:'); });
});

describe('R-PHONE-CHOICES-01: a choice fits the phone screen', () => {
  const css = read('touchUi.css');
  it('whole-card offers shrink with the screen height and stay clear of the forge and the Ancients', () => {
    const plated = rulesOf(css, PHONE, ':not(.anc-offer):not(.forge-ov):has(.disc-slot .card.plated) .disc-panel');
    expect(plated).toMatch(/scale: calc\([^;]*--pz-vfit/);
  });
  it('the forge frame is sized by the panel it holds, and the Ancients read larger than on a computer', () => {
    expect(rulesOf(css, PHONE, '.forge-panel::before')).toMatch(/inset: -\d+px -\d+px -\d+px[\s\S]*runeforgebg2/);
    expect(rulesOf(css, PHONE, '.anc-cardx-rule {') || rulesOf(css, PHONE, '.anc-cardx-rule')).toMatch(/font-size: calc\(28 \* var\(--u\)\)/);
  });
  it('Peek at Board is a thumb-sized button', () => {
    const pk = /--pk: ([\d.]+)/.exec(rulesOf(css, PHONE, '.disc-peek:not(.inspect-act):not(.anc-peek):not(.forge-peek)'));
    expect(Number(pk?.[1])).toBeGreaterThanOrEqual(2);
  });
});

describe('R-PHONE-BOARD-READ-01: the pieces round the board are sized for a phone', () => {
  const css = read('touchUi.css');
  it('Health stays centred however wide its plate is: the shift is the share of its own width that the growth adds', () => {
    const m = /\.hpbox \{ translate: ([\d.]+)% [^;]+; scale: ([\d.]+); \}/.exec(css);
    expect(Number(m?.[1])).toBeCloseTo((Number(m?.[2]) - 1) * 50, 5);
  });
  it('the cost coin is 30% larger, your runes 15%, and the opponent portrait shrinks while its words do not', () => {
    expect(rulesOf(css, 'html[data-touch-ui][data-touch-small] .card .cost')).toContain('scale: calc(1.3 * var(--row-card-k, 1))'); // 1.3x the coin of the card it is on (R-ROW-CARD-SIZE-01)
    expect(css).toMatch(/var\(--pz-runex\)[^}]*scale: 1\.15/);
    const drop = Number(/scale: ([\d.]+)/.exec(rulesOf(css, PHONE, '.combatopp-drop').split('\n')[0]!)?.[1]);
    const words = Number(/scale: ([\d.]+)/.exec(rulesOf(css, PHONE, '.combatopp-drop > :is(.combatopp-name'))?.[1]);
    expect(drop).toBeLessThan(1);
    expect(drop * words).toBeCloseTo(1, 6);
  });
  it('the opponent\'s rune rings grow with their runes, and the shop timer\'s Gold count is larger', () => {
    expect(Number(/--orunes-k: ([\d.]+)/.exec(css)?.[1])).toBeGreaterThan(1);
    expect(rulesOf(css, '.combatopp-runeslots .combatopp-slot')).toContain('scale: calc(1.65 * var(--orunes-k))'); // 1.65 is the ring\'s own size
    expect(read('styles.css')).toContain('scale: var(--hd-slot1-s, 1.65)');
    const desk = Number(/\.statcell\.time \.gclock-n \{[^}]*font-size: calc\((\d+) \* var\(--u\)\)/.exec(read('styles.css'))?.[1]);
    const phone = Number(/font-size: calc\((\d+) \*/.exec(rulesOf(css, PHONE, '.gclock-n'))?.[1]);
    expect(phone).toBeGreaterThan(desk);
  });
  it('the round number and the Summary label are larger in a fight', () => {
    expect(Number(/font-size: calc\((\d+) \*/.exec(rulesOf(css, PHONE, '.combatround'))?.[1])).toBeGreaterThan(24); // the desktop size
    expect(Number(/font-size: calc\((\d+) \*/.exec(rulesOf(css, PHONE, '.sumgem .sumgem-tip'))?.[1])).toBeGreaterThanOrEqual(24);
  });
  it('the lobby rail is plain rectangles on a phone only', () => {
    expect(read('LobbyPanel.tsx')).toMatch(/phone \? \{ \.\.\.dockCfg, plain: true \} : dockCfg/);
  });
  it('R-TOUCH-INSPECTACT-01: no Buy button on a phone\'s enlarged card', () => {
    expect(rulesOf(css, '[data-touch-small]', '.inspect-buy')).toContain('display: none');
  });
});

describe('R-PHONE-PLAY-01 and R-PHONE-COLLECTION-BAR-01: Play and the Collection', () => {
  const nav = read('partyHome/shell/sideNav.css'), menus = read('partyHome/shell/phoneMenus.css'), home = read('partyHome/PartyHome.tsx');
  it('the mode panel dims and blurs the page, and Confirm only closes it', () => {
    expect(rulesOf(nav, '[data-ph-side] .ph-fcatch')).toMatch(/backdrop-filter: blur/);
    expect(home).toMatch(/sideNav && tab === 'settings' && <PhButton [^>]*className="ph-sideconfirm" onClick=\{\(\) => \{ sfx\.pulse\(\); setFriendsOpen\(false\); \}\}>Confirm</);
  });
  it('START stands level with the card, and a note under it never lifts it', () => {
    expect(rulesOf(nav, '.ph-stage:has(> .phs-lineup > .phs-full) > .ph-actions')).toContain('padding-block: var(--ph-cardfoot)');
    expect(rulesOf(nav, '.phs-full) > .ph-actions > .ph-side-r')).toContain('position: absolute');
  });
  it('the Collection has its own bar beside the menu and four columns', () => {
    expect(rulesOf(menus, '.phc-rail.phc-navbar')).toContain('left: var(--ph-side-w)');
    expect(rulesOf(menus, '[data-touch-small] .phc .phc-grid')).toContain('repeat(4, minmax(0, 1fr))');
    expect(read('progression/ph/CollectionPh.tsx')).toMatch(/const bar = compact && isPhone\(\);/);
  });
  it('the Compendium\'s gold trim is drawn over its cards', () => {
    expect(rulesOf(read('partyHome/pages/phCompendium.css'), 'html[data-ph-compact] .phb .book-main::after')).toMatch(/z-index: 2[^}]*pointer-events: none/);
  });
  it('a drag asks whether the hold took this finger, its release included', () => {
    expect(read('Recruit.tsx')).toMatch(/touch \? \(longPressTookFinger\(\) \? Infinity/);
  });
  it('more than one Equipment shows a button that steps to the next', () => {
    const bar = read('StatusBar.tsx');
    expect(bar).toMatch(/phone && equipOptions\.length > 1 && !equipArmed && \(\s*<button type="button" className="eqnext"/);
    expect(bar).toContain('equipOptions[(equipAt + 1) % equipOptions.length].equipmentId');
    const css = read('touchUi.css');
    expect(rulesOf(css, PHONE, '.statusbar .eqnext')).toContain('pointer-events: auto');
    expect(rulesOf(css, PHONE, '.statusbar .equiprail')).toContain('display: none');
    expect(rulesOf(css, PHONE, '.eqname.eqname[data-two]')).toContain('white-space: normal');
  });
});

describe('R-LOCATION-08: on a phone the tribes at hero select are navy name cards', () => {
  it('drops the picture, colours the edge by tribe, and only on a phone', () => {
    const css = read('hero-select/heroShowcase.css');
    const small = 'html[data-touch-ui][data-touch-small]';
    expect(rulesOf(css, small, '.hs-poster-hang > img')).toContain('display: none');
    const card = rulesOf(css, small, '.hs-poster {') || rulesOf(css, small, '.hs-poster ');
    expect(card).toContain('background: #0c1733');
    expect(card).toContain('var(--c)');
    expect(rulesOf(css, '.hs-poster')).toBe(rulesOf(css, small, '.hs-poster')); // the desktop parchments are untouched here
  });
});

describe('R-PHONE-SPECTATE-END-01: the end of a watched game fits a phone', () => {
  const css = read('touchUi.css');
  const P = 'html[data-touch-ui][data-touch-small] .lvend';
  it('is never taller than the screen, and only the rewards scroll, so the buttons are always there', () => {
    expect(css).toMatch(/--lvend-h: calc\(\(100 \* var\(--vh, 1vh\)[^;]*\/ var\(--lvend-z\)\)/); // the cap divides by the zoom
    expect(rulesOf(css, `${P} .vspanel {`) || rulesOf(css, `${P} .vspanel `)).toContain('max-height: var(--lvend-h)');
    const xp = rulesOf(css, P, '> .lvend-xp').split('\n')[0]!;
    expect(xp).toContain('overflow-y: auto');
    expect(xp).toContain('grid-column: 2');
    expect(read('live/SpectatorEndNotice.tsx')).toMatch(/className="vspanel-actions">[\s\S]*dismissSpectatorEnd\(\); \}\}>Continue</); // outside the scrolling part
  });
  it('no other phone rule zooms it past that cap', () => {
    expect(read('partyHome/shell/phoneMenus.css')).not.toMatch(/\.lvend[^{]*\.vspanel[^{]*\{[^}]*zoom/);
    expect(css.match(/\.lvend \.vspanel \{[^}]*zoom:/g)).toHaveLength(1);
  });
});

describe('R-PHONE-EQUIP-01: the camera never covers the Equipment\'s cost', () => {
  it('the cost stands in from the corner, only where the Equipment is beside the cut-out', () => {
    expect(rulesOf(read('touchUi.css'), '[data-touch-small][data-pz-strip]', '.equipslot .hpwrap .hpcost')).toMatch(/translate: calc\(\d+ \* var\(--u\)\) 0/);
  });
});
