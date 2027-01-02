// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createRun, type RunState } from '@game/sim';
import { useGame } from '../store';
import { lightSource, RECENT_MS, watchLightSource } from './lightSource';

/** R-DISCOVER-ENTER-01: the lights leave what the player just did or saw land, and nothing is guessed. */
const card = (uid: string): RunState['board'][number] => ({ uid, cardId: 'impscrap', attack: 1, health: 1, keywords: [], golden: false } as unknown as RunState['board'][number]);
const put = (over: Partial<RunState>): void => { useGame.setState((s) => ({ run: { ...s.run, ...over } })); };
const up = (x: number, y: number, on: Element = document.body): void => { on.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientX: x, clientY: y })); };
const at = (el: Element, x: number, y: number): void => { el.getBoundingClientRect = () => new DOMRect(x - 50, y - 60, 100, 120); };
let stop = (): void => {};

beforeEach(() => {
  useGame.setState({ run: { ...createRun(7, 'indy'), phase: 'recruit', wave: 3, board: [card('a')], hand: [card('h')] } });
  document.body.innerHTML = '<div data-zone="warband"><div class="card" data-uid="h"></div></div><button id="b"><i></i></button>';
  at(document.querySelector('.card')!, 1200, 580);
  at(document.querySelector('#b')!, 300, 700);
  stop = watchLightSource();
});
afterEach(() => stop());

describe('R-DISCOVER-ENTER-01: where a Discover\'s lights leave from', () => {
  it('a minion that was just played', () => {
    up(1150, 610);
    put({ board: [card('a'), card('h')], hand: [] });
    expect(lightSource()).toEqual({ x: 1200, y: 580 });
  });
  it('a spell: where it was let go of', () => {
    up(900, 500);
    put({ hand: [] });
    expect(lightSource()).toEqual({ x: 900, y: 500 });
  });
  it('a button: its own middle', () => {
    up(310, 690, document.querySelector('#b i')!);
    expect(lightSource()).toEqual({ x: 300, y: 700 });
  });
  it('nothing the player did just now, or something from before the fight: no answer', () => {
    expect(lightSource()).toBeNull();
    up(900, 500);
    expect(lightSource(performance.now() + RECENT_MS)).toBeNull();
    put({ wave: 4 });
    expect(lightSource()).toBeNull();
  });
  it('a press made during a fight does not count', () => {
    put({ phase: 'combat' } as Partial<RunState>);
    up(900, 500);
    put({ phase: 'recruit' });
    expect(lightSource()).toBeNull();
  });
});
