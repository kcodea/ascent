// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ADVANCE_MS, initModes } from './modes';

const IDS = ['versus', 'tag-team', 'gauntlet'];

function build(): HTMLElement {
  const stage = document.createElement('div');
  stage.setAttribute('data-stage', '');
  const list = document.createElement('div');
  list.setAttribute('role', 'tablist');
  stage.append(list);
  IDS.forEach((id, i) => {
    const tab = document.createElement('button');
    tab.setAttribute('role', 'tab');
    tab.id = `mode-tab-${id}`;
    tab.setAttribute('aria-controls', `mode-${id}`);
    tab.setAttribute('aria-selected', String(i === 0));
    list.append(tab);
    const panel = document.createElement('article');
    panel.id = `mode-${id}`;
    panel.setAttribute('role', 'tabpanel');
    stage.append(panel);
  });
  for (const attr of ['data-stage-prev', 'data-stage-next']) {
    const arrow = document.createElement('button');
    arrow.setAttribute(attr, '');
    stage.append(arrow);
  }
  document.body.replaceChildren(stage);
  return stage;
}

const tabs = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('[role="tab"]')];
const showing = (): string[] => [...document.querySelectorAll<HTMLElement>('[role="tabpanel"]')].filter((p) => !p.hidden).map((p) => p.id);
const selected = (): string[] => tabs().filter((t) => t.getAttribute('aria-selected') === 'true').map((t) => t.id);
const key = (el: HTMLElement, k: string): boolean => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));

describe('the modes stage', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('shows one panel, marks the stage live and leaves only the selected tab in the tab order', () => {
    const stage = build();
    initModes(document, { reducedMotion: true });
    expect(stage.classList.contains('is-live')).toBe(true);
    expect(showing()).toEqual(['mode-versus']);
    expect(tabs().map((t) => t.tabIndex)).toEqual([0, -1, -1]);
  });

  it('a click shows that tab and only that one', () => {
    build();
    initModes(document, { reducedMotion: true });
    tabs()[2]!.click();
    expect(showing()).toEqual(['mode-gauntlet']);
    expect(selected()).toEqual(['mode-tab-gauntlet']);
  });

  it('arrow keys, Home and End move the selection and the focus, wrapping at the ends', () => {
    build();
    initModes(document, { reducedMotion: true });
    key(tabs()[0]!, 'ArrowLeft');
    expect(showing()).toEqual(['mode-gauntlet']);
    expect(document.activeElement).toBe(tabs()[2]);
    key(tabs()[2]!, 'ArrowRight');
    expect(showing()).toEqual(['mode-versus']);
    key(tabs()[0]!, 'End');
    expect(showing()).toEqual(['mode-gauntlet']);
    key(tabs()[2]!, 'Home');
    expect(showing()).toEqual(['mode-versus']);
  });

  it('the side arrows step back and on, wrap at the ends, and end the auto-advance', () => {
    build();
    initModes(document, { reducedMotion: false });
    document.querySelector<HTMLElement>('[data-stage-prev]')!.click();
    expect(showing()).toEqual(['mode-gauntlet']);
    expect(selected()).toEqual(['mode-tab-gauntlet']);
    document.querySelector<HTMLElement>('[data-stage-next]')!.click();
    document.querySelector<HTMLElement>('[data-stage-next]')!.click();
    expect(showing()).toEqual(['mode-tag-team']);
    vi.advanceTimersByTime(ADVANCE_MS * 3);
    expect(showing()).toEqual(['mode-tag-team']);
  });

  it('turns to the next tab on its own, and wraps', () => {
    build();
    initModes(document, { reducedMotion: false });
    vi.advanceTimersByTime(ADVANCE_MS);
    expect(showing()).toEqual(['mode-tag-team']);
    vi.advanceTimersByTime(ADVANCE_MS * 2);
    expect(showing()).toEqual(['mode-versus']);
  });

  it('never turns on its own under reduced motion', () => {
    build();
    initModes(document, { reducedMotion: true });
    vi.advanceTimersByTime(ADVANCE_MS * 3);
    expect(showing()).toEqual(['mode-versus']);
  });

  it.each(['pointerenter', 'pointerdown', 'focusin'])('stops for good on %s', (type) => {
    const stage = build();
    initModes(document, { reducedMotion: false });
    stage.dispatchEvent(new Event(type, { bubbles: true }));
    vi.advanceTimersByTime(ADVANCE_MS * 3);
    expect(showing()).toEqual(['mode-versus']);
  });

  it('only turns while it is on screen, and never again once touched', () => {
    const stage = build();
    let report: (v: boolean) => void = () => {};
    initModes(document, { reducedMotion: false, watch: (_el, cb) => (report = cb) });
    vi.advanceTimersByTime(ADVANCE_MS * 2);
    expect(showing()).toEqual(['mode-versus']);
    report(true);
    vi.advanceTimersByTime(ADVANCE_MS);
    expect(showing()).toEqual(['mode-tag-team']);
    report(false);
    vi.advanceTimersByTime(ADVANCE_MS * 2);
    expect(showing()).toEqual(['mode-tag-team']);
    stage.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    report(true);
    vi.advanceTimersByTime(ADVANCE_MS * 2);
    expect(showing()).toEqual(['mode-tag-team']);
  });

  it('does nothing when a tab points at no panel', () => {
    const stage = build();
    document.getElementById('mode-gauntlet')!.remove();
    initModes(document, { reducedMotion: false });
    expect(stage.classList.contains('is-live')).toBe(false);
  });
});
