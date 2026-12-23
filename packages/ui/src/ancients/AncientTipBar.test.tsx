// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRun, enableAncients, type RunState } from '@game/sim';
import { mount, type Mounted } from '../renderedText.mount';
import { useGame } from '../store';
import { StatusBar } from '../StatusBar';

/** R-ANCIENT-PLATE-02 (owner 2026-12-22): the hero power's hover ends in the Ancient meter until the pick. */
let m: Mounted | null = null;
afterEach(() => { m?.unmount(); m = null; });
const show = (over: Partial<NonNullable<RunState['ancients']>>, enabled = true): HTMLElement => {
  const r = enableAncients({ ...createRun(3, 'warden'), phase: 'recruit' } as RunState);
  act(() => { useGame.setState({ run: { ...r, ancientsEnabled: enabled, ancients: { ...r.ancients!, ...over } } } as never); });
  m = mount(<StatusBar />);
  return m.container;
};

describe('the Ancient bar in the hero power tooltip', () => {
  it('is the last strip of the tip and prints the run’s own count', () => {
    const tip = show({ points: 5, cost: 9 }).querySelector('.hphead > .herotip')!;
    expect(tip.lastElementChild?.className).toBe('hptip-meter');
    expect(tip.querySelector('.hptip-bar-n')?.textContent).toBe('5/9');
  });
  it('is gone once an Ancient is picked', () => {
    const c = show({ points: 16, picked: 'death' });
    expect(c.querySelector('.hphead > .herotip')).not.toBeNull();
    expect(c.querySelector('.hptip-meter')).toBeNull();
  });
  it('is not there in a run without Ancients', () => {
    expect(show({ points: 4 }, false).querySelector('.hptip-meter')).toBeNull();
  });
});
