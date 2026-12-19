// @vitest-environment jsdom
/**
 * R-PHONE-SIDENAV-01 (owner 2026-12-15, picked from three mock-ups: "Build A"): a phone's menu is five buttons down the left edge,
 * More holds every other page, and nothing about it reaches a computer.
 */
import { factColumns, phoneFacts } from '../pages/gameView';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { mount, type Mounted } from '../../renderedText.mount';
import { useGame } from '../../store';
import { PhTopNav } from './PhTopNav';

const here = (p: string): string => readFileSync(new URL(p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
let ui: Mounted | null = null;
afterEach(() => { ui?.unmount(); ui = null; });
const labels = (sel: string): string[] => [...document.body.querySelectorAll(sel)].map((b) => b.querySelector('.phsn-lbl')!.textContent!);
const press = (sel: string, text: string): void => act(() => { [...document.body.querySelectorAll<HTMLButtonElement>(sel)].find((b) => b.textContent!.includes(text))!.click(); });

describe('R-PHONE-SIDENAV-01: the phone menu', () => {
  it('is Play, Shop, Collection, Career and More, with the page you are on lit', () => {
    ui = mount(<PhTopNav current="live" side />);
    expect(labels('.phsn-tab')).toEqual(['Play', 'Shop', 'Collection', 'Live', 'More']);
    expect(labels('.phsn-tab.on')).toEqual(['Live']);
    expect(ui.container.querySelector('.ph-top')).toBeNull();
  });

  it('More reaches every other page, Settings and Friends, and lights for them', () => {
    ui = mount(<PhTopNav current="rankings" side />);
    expect(labels('.phsn-tab.on')).toEqual(['More']);
    press('.phsn-tab', 'More');
    expect(labels('.phsn-tile')).toEqual(['Career', 'Leaderboard', 'Compendium', 'Recent Games', 'Patch Notes', 'Settings', 'Friends']);
    press('.phsn-tile', 'Recent Games');
    expect(useGame.getState().showRecentGames).toBe(true);
    expect(document.body.querySelector('.phsn-sheet')).toBeNull();
  });

  it('signed out, the Play screen keeps Sign in among its top-right pills', () => {
    act(() => { useGame.setState((s) => ({ account: { ...s.account, anonymous: true, email: null } })); });
    ui = mount(<PhTopNav current="home" side />);
    expect(document.body.querySelector('.phsn-wallet > .ph-signin')?.textContent).toBe('Sign in');
  });

  it('never reaches a computer: the attribute is phones only, and every rule is keyed to it', () => {
    expect(here('../../Title.tsx')).toContain("html.toggleAttribute('data-ph-side', shellAttr && !pageOverGame && isPhone());");
    expect(here('./PhSteadyNav.tsx')).toContain('side={isPhone()}');
    const css = here('./sideNav.css').replace(/\/\*[\s\S]*?\*\//g, '').replace(/@keyframes[^{]*\{(?:[^{}]*\{[^}]*\})*[^}]*\}/g, '');
    const selectors = [...css.matchAll(/([^{}]+)\{/g)].map((m) => m[1]!.trim()).filter((s) => s && !s.startsWith('@'));
    expect(selectors.length).toBeGreaterThan(40);
    for (const s of selectors) for (const part of s.split(/,(?![^(]*\))/)) expect(part.trim(), s).toMatch(/^html\[data-ph-side\]/);
  });

  it('the pack shop takes the whole screen on a phone, with its own Close, and Back leaves it', () => {
    const src = here('../../progression/packShop/PackShop.tsx');
    expect(src).toContain("if (!host || fullPhone) return undefined;");
    expect(src).toContain('usePhLayer(fullPhone, () => closeRef.current?.());');
  });
});

/** R-PHONE-MENUS-05 (owner 2026-12-15: "go through every single screen and edit the UI to fit with a mobile scheme"). */
describe('R-PHONE-MENUS-05: every menu screen and window on a phone', () => {
  const css = here('./phoneMenus.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].map((m) => ({ sel: m[1]!.trim(), body: m[2]! }));

  it('never reaches a computer: every rule is keyed to a phone\'s menus, twice, so no later stylesheet outranks it', () => {
    expect(rules.length).toBeGreaterThan(80);
    for (const r of rules) for (const part of r.sel.split(/,(?![^(]*\))/)) expect(part.trim(), r.sel).toMatch(/^html\[data-ph-side\]\[data-ph-side\]/);
  });

  it('windows over the menus take the pages\' own unit, and each plain-px window is zoomed to reading size', () => {
    expect(rules.find((r) => / \.ph-tokens$/.test(r.sel))?.body).toContain('--phu: calc(var(--ph-h, var(--lvh, 100vh)) / 620)');
    for (const w of ['.pkc-panel', '.rankedconfirm', '.nrw-panel', '.bgrpanel', '.frmenu-z', '.dm-toast.vspanel', '.fr-notice.vspanel', '.achtoast', '.pks-session-panel', '.lvend-menu .vspanel'])
      expect(rules.some((r) => r.sel.endsWith(w) && /zoom:/.test(r.body)), w).toBe(true);
  });

  it('Settings drops what a phone has no use for (keys, hover sounds, the cursor)', () => {
    const src = here('../pages/PhSettings.tsx');
    expect(src).toContain("isPhone() ? SETTINGS_TABS.filter((t) => t.id !== 'keys') : SETTINGS_TABS");
    expect(src).toContain('{!isPhone() && <Section title="Interface">');
    expect(src).toContain('reactiveCursorReady() && !isPhone() && <Section title="Cursor">');
  });

  it('a page head stays one row, and a box never takes the keyboard before it is tapped', () => {
    const head = rules.find((r) => r.sel.endsWith('[data-ph-compact] .phc-page .phk-pagehead'));
    expect(head?.body).toContain('flex-wrap: nowrap');
    expect(here('../pages/career/PhCareer.tsx')).toContain("[{ id: 'overview' as const, label: 'Overview' }, ...tabs]");
    for (const f of ['../../AccountPanel.tsx', '../ChangeName.tsx', '../DeleteAccount.tsx', '../PartyHome.tsx']) expect(here(f), f).not.toMatch(/\bautoFocus(?!=\{!isPhone\(\)\})/);
  });

  it('a match\'s facts are cards with short names, split over even lines (owner 2026-12-16)', () => {
    const f = (label: string, value = '1'): { label: string; value: string } => ({ label, value });
    expect(phoneFacts([f('Played'), f('Length'), f('Gold spent'), f('Mode'), f('Final Health'), f('Mid Game Strength'), f('Final Board Strength')]).map((x) => x.label))
      .toEqual(['Length', 'Gold', 'Health', 'Mid strength', 'Final strength']);
    expect(phoneFacts([f('Health', 'Normal HP'), f('Final Health')]).map((x) => x.label)).toEqual(['Health']);
    expect([0, 3, 5, 6, 7, 8].map(factColumns)).toEqual([1, 3, 5, 3, 4, 4]);
    expect(rules.find((r) => r.sel.endsWith('.rgp .rgp-facts .phk-stat'))?.body).toContain('background: var(--ph-plate)');
  });

  it('a switch is built at its phone size, never scaled over its neighbours, and the knob fits inside it', () => {
    const kit = here('../kit/kit.css');
    const body = (sel: string): string => kit.slice(kit.indexOf(`[data-ph-compact] ${sel} {`)).split('}')[0]!;
    const px = (s: string, prop: string): number => Number(s.match(new RegExp(`[ ;{]${prop}: calc\\((\\d+)`))![1]);
    const box = body('.phk-switch'), knob = body('.phk-switchknob');
    expect(box).not.toMatch(/transform|padding|background-clip/);
    expect(px(knob, 'height') + 2 * px(knob, 'top')).toBe(px(box, 'height'));
    expect(px(body('.phk-switch.is-on .phk-switchknob').replace('translateX(calc', 'x: calc'), 'x') + px(knob, 'width') + 2 * px(knob, 'left')).toBe(px(box, 'width'));
  });
});
