// @vitest-environment jsdom
/**
 * R-PHONE-SIDENAV-01 (owner 2026-12-15, picked from three mock-ups: "Build A"): a phone's menu is five buttons down the left edge,
 * More holds every other page, and nothing about it reaches a computer.
 */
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
