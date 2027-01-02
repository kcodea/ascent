// @vitest-environment jsdom
/**
 * THE AUDIO TAB in Settings. Pins: Master sits on top (owner ask 2026-09-26), then the three channels, Game sounds /
 * Music / Announcer, each a slider and a mute; a mute persists to its own localStorage key and applies live (the value
 * reads Off); no `title=` attribute (the owner banned native tooltips); no player-facing em dash or double hyphen.
 *
 * Plus the store side of the announcer's persistence: `markAnnounced` records the line, and the Save & Quit
 * write (`flushSave`) carries the slice, keyed by the run seed, so a Continue never replays it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createLobbyRun } from '@game/sim';
import { mount, type Mounted } from './renderedText.mount';
import { PhSettings } from './partyHome/pages/PhSettings';
import { useGame } from './store';
import { isMuted, toggleMute } from './sfx';
import { isMusicMuted, toggleMusicMute } from './music';
import { getAnnouncerVolume, isAnnouncerMuted, setAnnouncerVolume, toggleAnnouncerMute } from './announcer';
import { getMasterVolume, isMasterMuted, masterLevel, setMasterVolume, toggleMasterMute } from './audio/master';
import { announcedFor, type AnnouncedSlice } from './announcerSlice';

let ui: Mounted | null = null;
const press = (el: Element | null | undefined): void => { act(() => { (el as HTMLElement).click(); }); };
/** The volume rows: a settings row with a slider whose mute sits beside it. */
const rows = (root: ParentNode): HTMLElement[] => [...root.querySelectorAll<HTMLElement>('.phs-row')].filter((r) => r.querySelector('input[type="range"]') && r.querySelector('button[aria-pressed]'));
const labelOf = (row: HTMLElement): string => row.querySelector('.phs-name')?.textContent ?? '';
const sliderOf = (i: number): HTMLInputElement => rows(ui!.container)[i]!.querySelector<HTMLInputElement>('input[type="range"]')!;
const muteOf = (i: number): HTMLButtonElement => rows(ui!.container)[i]!.querySelector<HTMLButtonElement>('button[aria-pressed]')!;
const valueOf = (i: number): string => rows(ui!.container)[i]!.querySelector('.phk-sliderval')!.textContent ?? '';
const drag = (slider: HTMLInputElement, to: string): void => {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(slider, to);
    slider.dispatchEvent(new Event('input', { bubbles: true }));
  });
};
const unmuteAll = (): void => {
  if (isMuted()) toggleMute();
  if (isMusicMuted()) toggleMusicMute();
  if (isAnnouncerMuted()) toggleAnnouncerMute();
  if (isMasterMuted()) toggleMasterMute();
  setMasterVolume(1);
};

beforeEach(() => {
  localStorage.clear();
  unmuteAll();
  useGame.setState({ showTitle: false, replaying: false, settingsOpen: false });
});
afterEach(() => {
  ui?.unmount();
  ui = null;
  unmuteAll();
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('the Audio tab', () => {
  const open = (): void => { ui = mount(<PhSettings initialTab="audio" />); };

  it('shows Master first, then the three channels, each a slider and a mute', () => {
    open();
    expect(rows(ui!.container).map(labelOf)).toEqual(['Master', 'Game sounds', 'Music', 'Announcer']);
    for (const row of rows(ui!.container)) {
      const mute = row.querySelector<HTMLButtonElement>('button[aria-pressed]');
      expect(mute).not.toBeNull();
      expect(mute!.getAttribute('aria-pressed')).toBe('false');
      expect(mute!.textContent).toBe('Mute');
    }
  });

  it('each mute is its own persisted toggle: the value reads Off, the others are untouched', () => {
    open();
    press(muteOf(3));
    expect(isAnnouncerMuted()).toBe(true);
    expect(localStorage.getItem('ascent.announcermuted')).toBe('1');
    expect(isMusicMuted()).toBe(false);
    expect(isMuted()).toBe(false);
    expect(valueOf(3)).toBe('Off');
    expect(muteOf(3).getAttribute('aria-pressed')).toBe('true');
    expect(muteOf(3).textContent).toBe('Muted');
    press(muteOf(3));
    expect(isAnnouncerMuted()).toBe(false);
    expect(localStorage.getItem('ascent.announcermuted')).toBe('0');
    press(muteOf(2));
    expect(isMusicMuted()).toBe(true);
    expect(localStorage.getItem('ascent.musicmuted')).toBe('1');
    expect(isAnnouncerMuted()).toBe(false);
  });

  it('the Announcer slider drives its own persisted level (default 90)', () => {
    setAnnouncerVolume(0.9);
    open();
    const slider = sliderOf(3);
    expect(slider.value).toBe('90');
    expect(slider.getAttribute('aria-label')).toBe('Announcer volume');
    drag(slider, '35');
    expect(getAnnouncerVolume()).toBeCloseTo(0.35);
    expect(localStorage.getItem('ascent.announcervol.v2')).toBe('0.35');
    expect(valueOf(3)).toBe('35');
    setAnnouncerVolume(0.9);
  });

  it('Master sits on top: default 100, its slider persists, its mute silences everything and leaves the channel mutes alone', () => {
    open();
    const slider = sliderOf(0);
    expect(slider.value).toBe('100');
    expect(slider.getAttribute('aria-label')).toBe('Master volume');
    drag(slider, '60');
    expect(getMasterVolume()).toBeCloseTo(0.6);
    expect(localStorage.getItem('ascent.mastervol.v1')).toBe('0.6');
    press(muteOf(0));
    expect(isMasterMuted()).toBe(true);
    expect(masterLevel()).toBe(0);
    expect(localStorage.getItem('ascent.mastermuted')).toBe('1');
    expect(valueOf(0)).toBe('Off');
    expect(muteOf(0).getAttribute('aria-label')).toBe('Unmute master');
    expect(isMuted()).toBe(false);
    expect(isMusicMuted()).toBe(false);
    expect(isAnnouncerMuted()).toBe(false);
  });

  it('nothing native, nothing typographic: no title= anywhere, no em dash / double hyphen in the text', () => {
    open();
    expect(ui!.container.querySelectorAll('[title]')).toHaveLength(0);
    expect(ui!.container.textContent ?? '').not.toMatch(/\u2014|--/);
  });
});

describe('the announced slice in the store', () => {
  it('markAnnounced records the line and Save & Quit persists it, keyed by the run seed', () => {
    // A LOBBY run: only a started lobby game may be saved (R-PERSIST-01), so a lobby-less run would write nothing.
    const run = createLobbyRun(777, 'warden', {}, 'practice', { opponents: 'bots', botDifficulty: 5, health: 'unlimited', timeMult: 1, tribes: [] });
    useGame.setState({ run, showTitle: false, replaying: false, announced: announcedFor(null, run.seed) });
    useGame.getState().markAnnounced('gameStart', 1);
    useGame.getState().markAnnounced('tierSix', 4);
    expect(useGame.getState().announced).toEqual({ seed: 777, fired: { gameStart: [1], tierSix: [4] }, count: 2 });
    useGame.getState().flushSave();
    const saved = JSON.parse(localStorage.getItem('ascent.save') ?? '{}') as { announced?: AnnouncedSlice };
    expect(saved.announced).toEqual({ seed: 777, fired: { gameStart: [1], tierSix: [4] }, count: 2 });
    // The boot path adopts a slice for its own seed and discards one for another run.
    expect(announcedFor(saved.announced, 777)).toEqual(saved.announced);
    expect(announcedFor(saved.announced, 778)).toEqual({ seed: 778, fired: {}, count: 0 });
  });
});
