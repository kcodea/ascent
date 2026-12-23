// @vitest-environment jsdom
/**
 * R-ANCIENT-PHONE-MEMORY-01 (owner 2026-12-17, the iPhone app: "the game suddenly blips and returns to the main menu ... when
 * the ancient summon animation occurred"). iOS closes a page that holds too much, and the six panels were the most layers the
 * game ever had up at once. Pins what a phone leaves out, and that a PC still gets all of it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const device = vi.hoisted(() => ({ lite: false }));
vi.mock('../phoneArt', async (orig) => ({ ...(await orig<typeof import('../phoneArt')>()), get LITE_ART() { return device.lite; } }));
vi.mock('../wipeFx', () => ({ wipeFx: { grind: () => {}, spray: () => {} } }));
vi.mock('./ancientsSound', () => ({ playCue: () => {} }));

import { act } from 'react';
import { mount } from '../renderedText.mount';
import { AncientPanels } from './AncientPanels';
import { getAncientsConfig } from './ancientsConfig';
import { panelTimeline } from './panelClock';

const offered = ['death', 'fortune', 'war'] as const;
const count = (sel: string): number => document.querySelectorAll(sel).length;
/** Scale in the figures' own resting move: 1 = laid out at the size it is drawn. */
let figureScales: number[] = [];

beforeEach(() => {
  vi.useFakeTimers();
  figureScales = [];
  (Element.prototype as unknown as { animate: unknown }).animate = function (this: Element, k: Keyframe[]) {
    if (this.classList.contains('anc-pn-fig')) figureScales.push(Number(/scale\(([\d.]+)\)/.exec(String(k.at(-1)!.transform))![1]));
    return { cancel: () => {} };
  };
});
afterEach(() => { vi.useRealTimers(); document.body.className = ''; });

const tick = (ms: number): void => { act(() => { vi.advanceTimersByTime(ms); }); };

describe('the Ancient awakening on a phone', () => {
  it('leaves out the glow copies, lights only the three on offer, and lays each figure out at its drawn size', () => {
    device.lite = true;
    const ui = mount(<AncientPanels offered={offered} phase="eruption" />);
    expect([count('.anc-pn'), count('.anc-pn-cut'), count('.anc-pn-back')]).toEqual([6, 6, 6]); // every Ancient is still there
    expect([count('.anc-pn-rim'), count('.anc-pn-lit'), count('.anc-pn-glow')]).toEqual([0, 3, 3]);
    expect(figureScales).toEqual([1, 1, 1, 1, 1, 1]);
    ui.unmount();
  });

  it('does not draw the game while the strips hide it, and drops the fallen panels', () => {
    device.lite = true;
    const tl = panelTimeline(getAncientsConfig()), c = getAncientsConfig();
    const ui = mount(<AncientPanels offered={offered} phase="eruption" />);
    const covered = (): boolean => document.body.classList.contains('anc-covered');
    expect(covered()).toBe(false);
    tick(Math.max(...tl.bg) + c.panelBgMs + 10);
    expect(covered()).toBe(true);
    tick(tl.fallAt - Math.max(...tl.bg) - c.panelBgMs);
    expect(covered()).toBe(false); // back before the strips fall away
    tick(c.panelFallMs + 200);
    const gone = (sel: string): number => [...document.querySelectorAll<HTMLElement>(sel)].filter((e) => e.style.display === 'none').length;
    expect([gone('.anc-pn'), gone('.anc-pn-over')]).toEqual([6, 3]);
    ui.unmount();
  });

  it('gives the game back when the awakening is cut short', () => {
    device.lite = true;
    const ui = mount(<AncientPanels offered={offered} phase="eruption" />);
    tick(panelTimeline(getAncientsConfig()).pickAt);
    expect(document.body.classList.contains('anc-covered')).toBe(true);
    ui.unmount();
    expect(document.body.classList.contains('anc-covered')).toBe(false);
  });

  it('a PC keeps every layer and never hides the game', () => {
    device.lite = false;
    const ui = mount(<AncientPanels offered={offered} phase="eruption" />);
    expect([count('.anc-pn-rim'), count('.anc-pn-lit'), count('.anc-pn-glow')]).toEqual([3, 6, 6]);
    expect(Math.max(...figureScales)).toBeLessThan(1);
    tick(panelTimeline(getAncientsConfig()).pickAt);
    expect(document.body.classList.contains('anc-covered')).toBe(false);
    ui.unmount();
  });
});
