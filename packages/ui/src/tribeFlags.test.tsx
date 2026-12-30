// @vitest-environment jsdom
/** THE TRIBE FLAGS (R-TRIBE-FLAGS-01). */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import type { Tribe } from '@game/core';
import { SETS, liveSets, type SetId } from '@game/content';
import { mount, type Mounted } from './renderedText.mount';
import { useGame } from './store';
import { TribeFlags, tribeFlagsOf } from './TribeFlags';

let ui: Mounted | null = null;
const initial = useGame.getState();
afterEach(() => { ui?.unmount(); ui = null; act(() => { useGame.setState(initial, true); }); });
const show = (setId: SetId, tribes: readonly Tribe[]): HTMLButtonElement[] => {
  act(() => { useGame.setState({ showTitle: false, heroChoices: null, run: { ...useGame.getState().run, mode: 'lobby', setId, tribes: [...tribes] } as never }); });
  ui = mount(<TribeFlags />);
  return [...ui.container.querySelectorAll<HTMLButtonElement>('.tribeflag')];
};

describe('the tribe flags', () => {
  it.each(liveSets().map((s) => s.id))('%s: one flag for each tribe of the game, and nothing else', (id) => {
    const shown = tribeFlagsOf(SETS[id].tribes, id);
    expect([...shown].sort()).toEqual([...SETS[id].tribes].sort());
    expect(show(id, SETS[id].tribes)).toHaveLength(SETS[id].tribes.length);
  });

  it('Practice with two tribes shows two', () => {
    expect(show('set7', ['beast', 'dwarf']).map((b) => b.dataset.tip).sort()).toEqual(['Beasts', 'Dwarves']);
  });

  it('hover says only the name of the tribe, in the game bubble', () => {
    const b = show('set7', ['dwarf'])[0]!;
    expect(b.classList.contains('gtip')).toBe(true);
    expect(b.dataset.tip).toBe('Dwarves');
    expect(b.hasAttribute('title')).toBe(false);
  });

  it('a press opens the Compendium on that tribe, in the set of this game', () => {
    const b = show('set9', SETS.set9.tribes).find((x) => x.dataset.tip === 'Undead')!;
    act(() => { b.click(); });
    expect(useGame.getState().showBook).toBe(true);
    expect(useGame.getState().bookTribe).toEqual({ tribe: 'undead', setId: 'set9' });
  });

  it('every tribe of every set has its flag art', () => {
    for (const t of new Set(Object.values(SETS).flatMap((s) => s.tribes))) expect(existsSync(join(__dirname, `../../../apps/web/public/tribe-flags/${t}.webp`)), t).toBe(true);
  });

  it('they leave the corner in combat, and take the pointer only through the painted shape', () => {
    const css = readFileSync(join(__dirname, 'tribeFlags.css'), 'utf8');
    expect(css).toMatch(/\.app\.staged \.tribeflags \{[^}]*opacity: 0/);
    expect(css).toMatch(/\.app\.staged \.tribeflag::before \{ pointer-events: none/);
    expect(css).toMatch(/\.tribeflag \{[^}]*pointer-events: none/);
    expect(css).toMatch(/\.tribeflag::before \{[^}]*pointer-events: auto;\s*clip-path: polygon/);
    expect(readFileSync(join(__dirname, 'Recruit.tsx'), 'utf8')).toMatch(/!heroSelecting && !introPlaying && <TribeFlags \/>/);
  });
});
