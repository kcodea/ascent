// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';

const played: string[] = [];
vi.mock('./fx/playDef', async (o) => ({ ...(await o<object>()), playDef: (id: string) => { played.push(id); } }));
vi.mock('./moveFx/moveFx', async (o) => ({ ...(await o<object>()), playLook: (id: string) => { played.push(id); } }));

import { mount, type Mounted } from './renderedText.mount';
import { EndTurnButton } from './EndTurnButton';
import { FreezeButton } from './FreezeButton';
import { RefreshButton } from './RefreshButton';
import { TavernUpButton } from './TavernUpButton';
import { useGame } from './store';

HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext'];

/** R-SHOP-REFUSED-FX-01 (Kevin 2027-01-02): "The freeze effect shouldn't go out if pressed when it can't be pressed". */
describe('R-SHOP-REFUSED-FX-01: a Shop button the game will refuse plays no press effect', () => {
  const before = useGame.getState().run;
  let ui: Mounted;
  const pressed = vi.fn();
  const press = (sel: string): string[] => { played.length = 0; act(() => { ui.container.querySelector<HTMLButtonElement>(sel)!.click(); }); return [...played]; };
  const run = (x: object): void => { useGame.setState({ run: { ...before, phase: 'recruit', discover: undefined, pendingTarget: undefined, ...x } as typeof before }); };
  beforeEach(() => {
    pressed.mockClear();
    ui = mount(<div className="app">
      <FreezeButton frozen={false} disabled={false} onFreeze={pressed} />
      <RefreshButton cost={1} disabled={false} onRefresh={pressed} />
      <TavernUpButton tier={1} maxTier={6} cost={5} disabled={false} onUpgrade={pressed} />
      <EndTurnButton onEndTurn={pressed} pressed={false} disabled={false} urgent={false} />
    </div>);
  });
  afterEach(() => { ui.unmount(); useGame.setState({ run: before }); });

  it('with a Discover waiting: no ice, sparkle, burst or strike, and the press is still sent on so the refusal is reported', () => {
    run({ discover: ['impscrap'] });
    for (const sel of ['.frzwrap', '.rfbwrap', '.tvbwrap', '.etbwrap']) expect(press(sel), sel).toEqual([]);
    expect(pressed).toHaveBeenCalledTimes(4);
  });

  it('with nothing waiting every one of them plays its own, and a refused Refresh has not started the cooldown', () => {
    run({ discover: ['impscrap'] });
    press('.rfbwrap');
    run({});
    expect(press('.frzwrap')).toEqual(['freeze-blast']);
    expect(press('.rfbwrap')).toEqual(['refresh']);
    expect(press('.tvbwrap')).toEqual(['shop-tier-up']);
    expect(press('.etbwrap')).toEqual(['end-turn']);
  });

  it('while only a target is being picked, End Turn is allowed and still strikes; Freeze is not', () => {
    run({ pendingTarget: {} });
    expect(press('.frzwrap')).toEqual([]);
    expect(press('.etbwrap')).toEqual(['end-turn']);
  });
});
