// @vitest-environment jsdom
/**
 * PRACTICE'S DEV SET PICKER (owner 2026-10-26: "can you add a dev only practice option in sandbox to select the set to
 * practice with? this would then just use the bot runs for that sandbox test environment."). The dev-only Set row on
 * the Practice screen, and the store seam that carries the pick onto the run (and never into a player build).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { SETS, activeSet, type SetId } from '@game/content';
import { isPracticeDevSetRun, practiceTribeOptions, type PracticeConfig } from '@game/sim';
import { mount, type Mounted } from './renderedText.mount';
import { useGame } from './store';
import { PracticeOptions } from './PracticeOptions';
import { pendingSetId } from './locationReveal/pendingLocation';

const LIVE: SetId = activeSet().id;
const DEV: SetId = 'set3'; // the Underbelly: any location but the live one

let ui: Mounted | null = null;
afterEach(() => {
  ui?.unmount(); ui = null;
  vi.unstubAllEnvs();
  act(() => { useGame.getState().setPracticeDraft({ setId: undefined, tribes: [], godMode: false }); });
});
const open = (draft: Partial<PracticeConfig> = {}): HTMLElement => {
  act(() => { useGame.setState({ practiceSetupOpen: true, practiceDraft: { ...useGame.getState().practiceDraft, godMode: false, rank: 'all', tribes: [], setId: undefined, ...draft } }); });
  ui = mount(<PracticeOptions />);
  return ui.container;
};
const row = (el: HTMLElement, label: string): HTMLElement | undefined =>
  [...el.querySelectorAll<HTMLElement>('.porow')].find((r) => r.querySelector('.poseg')?.getAttribute('aria-label') === label);
const buttons = (el: HTMLElement, label: string) => [...(row(el, label)?.querySelectorAll<HTMLButtonElement>('.poseg-btn') ?? [])];
const lit = (el: HTMLElement, label: string) => buttons(el, label).filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent);
const press = (b: HTMLElement): void => { act(() => { b.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true })); }); };

describe('the Practice screen: dev-only Locations row', { timeout: 120_000 }, () => {
  it('offers the locations by name (owner 2026-11-24), the live one lit by default', () => {
    const el = open();
    expect(buttons(el, 'Locations').map((b) => b.textContent)).toEqual(['Scrapyard', 'The Outskirts', 'The Underbelly', 'Rune Barriers', 'Cascades', 'Season 1', 'Cascades (Season 1)', 'The Sunken Archive', 'The Emberforge']);
    expect(lit(el, 'Locations')).toEqual(['Cascades (Season 1)']); // the first live one
    expect(el.textContent).not.toMatch(/Set \d/);
  });

  it("picking another set writes it to the setup, swaps the Tribes row to that set's tribes and benches Opponent Rank", () => {
    const el = open();
    press(buttons(el, 'Locations').find((b) => b.textContent === 'The Underbelly')!);
    expect(useGame.getState().practiceDraft.setId).toBe(DEV);
    expect(buttons(el, 'Tribes').slice(1).map((b) => b.textContent?.toLowerCase())).toEqual(practiceTribeOptions(DEV));
    expect(buttons(el, 'Opponent Rank').every((b) => b.disabled)).toBe(true);
    expect(row(el, 'Locations')!.textContent).toContain('bots playing here');
  });

  it('in a player build it lists only the live places, and a stored pick of another has no say', () => {
    vi.stubEnv('DEV', false);
    const el = open({ setId: DEV });
    expect(buttons(el, 'Locations').map((b) => b.textContent)).toEqual(['Cascades', 'The Sunken Archive', 'The Emberforge']);
    expect(lit(el, 'Locations')).toEqual(['Cascades']);
    // The rank row is live and the tribes are the live set's.
    expect(buttons(el, 'Opponent Rank').some((b) => b.disabled)).toBe(false);
    expect(buttons(el, 'Tribes').slice(1).map((b) => b.textContent?.toLowerCase())).toEqual(practiceTribeOptions(LIVE));
  });

  it('with three places live, a player build lists those and plays the picked one (R-SEASON-03)', () => {
    const places = ['set7', 'set8', 'set9'] as const;
    SETS.set5.enabled = false; for (const id of places) SETS[id].enabled = true;
    vi.stubEnv('DEV', false);
    try {
      const el = open();
      expect(buttons(el, 'Locations').map((b) => b.textContent)).toEqual(['Cascades', 'The Sunken Archive', 'The Emberforge']);
      press(buttons(el, 'Locations')[2]!);
      expect(buttons(el, 'Tribes').slice(1).map((b) => b.textContent)).toEqual(['Demon', 'Dragon', 'Kobold', 'Dwarf', 'Undead'].sort((a, b) => practiceTribeOptions('set9').indexOf(a.toLowerCase() as never) - practiceTribeOptions('set9').indexOf(b.toLowerCase() as never)));
      act(() => { useGame.getState().confirmPracticeSetup(); });
      act(() => { useGame.getState().pickHero(useGame.getState().heroChoices![0]!); });
      const run = useGame.getState().run;
      expect(run.setId).toBe('set9');
      expect(isPracticeDevSetRun(run)).toBe(false); // a real practice game: it is saved like any other
    } finally { SETS.set5.enabled = false; for (const id of places) SETS[id].enabled = true; }
  });

  it('God Mode has its own Locations row, of the live places only, and the game is played at the pick (R-SEASON-03)', () => {
    const el = open({ godMode: true });
    const god = (): HTMLButtonElement[] => [...el.querySelectorAll<HTMLButtonElement>('.pogodplace .poseg-btn')];
    expect(god().map((b) => b.textContent)).toEqual(['Cascades (Season 1)', 'The Sunken Archive', 'The Emberforge'].map((n) => expect.stringContaining(n.replace(' (Season 1)', ''))));
    expect(god().every((b) => !b.disabled)).toBe(true);
    press(god()[1]!);
    expect(god().map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'true', 'false']);
    act(() => { useGame.getState().confirmPracticeSetup(); });
    expect(pendingSetId(useGame.getState())).toBe('set8'); // the gate reveals the picked place too
    act(() => { useGame.getState().pickHero(useGame.getState().heroChoices![0]!); });
    const run = useGame.getState().run;
    expect(run.godMode).toBe(true);
    expect(run.setId).toBe('set8');
    expect(isPracticeDevSetRun(run)).toBe(false);
    act(() => { useGame.getState().openTitle(); });
  });

  it('carries no native tooltip and no em dash', () => {
    const el = open({ setId: DEV });
    expect(row(el, 'Locations')!.querySelector('[title]')).toBeNull();
    expect(row(el, 'Locations')!.textContent).not.toMatch(/—|--/);
  });
});

describe('the Set pick reaches the run', { timeout: 120_000 }, () => {
  it('a dev build starts the Practice game on the picked set against bots on that set; the live switch is untouched', () => {
    open({ setId: DEV });
    act(() => { useGame.getState().confirmPracticeSetup(); });
    expect(useGame.getState().practiceDraft.setId).toBe(DEV);
    const hero = useGame.getState().heroChoices![0]!;
    act(() => { useGame.getState().pickHero(hero); });
    const run = useGame.getState().run;
    expect(run.mode).toBe('practice');
    expect(run.setId).toBe(DEV);
    expect(run.practiceConfig?.setId).toBe(DEV);
    expect(run.lobby!.seats.filter((s) => s.kind !== 'player').every((s) => s.kind === 'hybrid' && s.setId === DEV)).toBe(true);
    expect(activeSet().id).toBe(LIVE);
    act(() => { useGame.getState().openTitle(); });
  });

  it('a player build drops a stored pick at confirm, so the game is on the live set', () => {
    open({ setId: DEV });
    vi.stubEnv('DEV', false);
    act(() => { useGame.getState().confirmPracticeSetup(); });
    expect(useGame.getState().practiceDraft.setId).toBeUndefined();
    act(() => { useGame.getState().openTitle(); });
  });
});
