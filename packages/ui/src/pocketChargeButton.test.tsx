// @vitest-environment jsdom
/** MERRIN'S CHARGES on the button (R-MERRIN-01): the deaths count, the red number of uses, and a power that stays usable. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRun, type RunState } from '@game/sim';
import { StatusBar } from './StatusBar';
import { useGame } from './store';
import { mount, type Mounted } from './renderedText.mount';

vi.mock('./fx/playDef', () => ({ playDef: vi.fn(), canPlayDefs: () => true }));

let ui: Mounted;
const show = (over: Partial<RunState>): HTMLElement => {
  const run = { ...createRun(9, 'merrin'), phase: 'recruit', embers: 10, hand: [], board: [], powerOffer: undefined, discover: undefined, ...over } as RunState;
  act(() => { useGame.setState({ run, equipArmed: false, heroArmed: false }); });
  ui.render(<StatusBar />);
  return ui.container.querySelector<HTMLElement>('.heropanel')!;
};
const count = (p: HTMLElement): string => p.querySelector('.hpb-face-xy, .hpb-tally')?.textContent ?? '';
const uses = (p: HTMLElement): string | null => p.querySelector('.clearance-uses')?.textContent ?? null;
const usable = (p: HTMLElement): boolean => !p.querySelector<HTMLButtonElement>('.heropowerbtn')!.disabled;

beforeEach(() => { ui = mount(<div />); });
afterEach(() => { ui.unmount(); });

describe('Merrin: the Pocket Magic button', () => {
  it('counts the friendly deaths out of 10', () => {
    const p = show({ pocketDeaths: 7 });
    expect(count(p)).toBe('7/10');
    expect(uses(p), 'one use: no red number').toBeNull();
  });
  it('shows the uses once there are 2 or more', () => {
    expect(uses(show({ pocketCharges: 1 }))).toBe('2');
  });
  it('stays usable after the turn\'s own use while a charge is banked, and only then', () => {
    expect(usable(show({ heroReady: false, pocketCharges: 1 }))).toBe(true);
    expect(usable(show({ heroReady: false, pocketCharges: 0 }))).toBe(false);
  });
});
