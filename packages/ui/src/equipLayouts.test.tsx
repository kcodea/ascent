// @vitest-environment jsdom
/**
 * THE FOUR EQUIPMENT TEST LAYOUTS (Casey 2026-12-30: "try some new concepts for me to test"). Driven through the real store
 * and reducer: whichever layout is on, using an Equipment picks it, and only it, and the effects' anchor
 * (`.equipslot .heropowerbtn`) is there exactly once.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRun, equipmentChargesOf, type BoardCard, type RunState } from '@game/sim';
import { StatusBar } from './StatusBar';
import { useGame } from './store';
import { mount, type Mounted } from './renderedText.mount';
import { nextReady, socketSeat } from './EquipLayouts';
import { equipCarry } from './equipCarry';
import { equipItems } from './equipItems';
import { setEquipLayout } from './equipLayoutConfig';

vi.mock('./fx/playDef', () => ({ playDef: vi.fn(), canPlayDefs: () => true }));

const minion = (uid: string, cardId: string): BoardCard => ({ uid, cardId, tribe: 'neutral', attack: 3, health: 3, keywords: [], golden: false });
function holding(ids: string[], over: Partial<RunState> = {}): RunState {
  return {
    ...createRun(21, 'warden'), phase: 'recruit', embers: 20, board: [minion('a', 'sandbag'), minion('b', 'sandbag')],
    equipment: {
      available: ids.map((equipmentId) => ({ equipmentId, version: 'plain', sourceUids: ['a'], grantedTurn: 1, ownChargeSpent: false })),
      bonusActivations: 0, bonusSpent: 0, temporaryCostReduction: 0, selectedEquipmentId: ids[0], lastUsedEquipmentId: ids[0],
    },
    ...over,
  } as RunState;
}
let ui: Mounted;
const show = (run: RunState): void => { act(() => { useGame.setState({ run, showTitle: false, equipArmed: false, heroArmed: false }); }); ui.render(<StatusBar />); };
const fire = (el: EventTarget, type: string, x = 0, y = 0): void => { act(() => { el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y })); }); };
const item = (id: string): HTMLElement | null => ui.container.querySelector<HTMLElement>(`[data-equip="${id}"]`);
const anchors = (): Element[] => [...ui.container.querySelectorAll('.equipslot .hpwrap .heropowerbtn')];
const st = () => useGame.getState();

beforeEach(() => { ui = mount(<div />); });
afterEach(() => { ui.unmount(); act(() => { setEquipLayout('slot'); }); });

const uses = (id: string): number => equipmentChargesOf(st().run, id);
const card = (uid: string): HTMLElement => {
  const zone = document.createElement('div');
  zone.dataset.zone = 'warband';
  zone.innerHTML = `<div class="row"><div class="card" data-uid="${uid}"></div></div>`;
  document.body.appendChild(zone);
  return zone.querySelector<HTMLElement>('.card')!;
};
afterEach(() => { document.querySelectorAll('[data-zone]').forEach((z) => z.remove()); });

describe.each(['sockets', 'belt', 'minion', 'pickup'] as const)('%s', (layout) => {
  beforeEach(() => { act(() => { setEquipLayout(layout); }); });

  it('keeps one anchor, and one press on an aimed Equipment picks and arms it for free', () => {
    show(holding(['bloodpot', 'titan_hammer']));
    expect(anchors()).toHaveLength(1);
    const id = layout === 'pickup' ? 'bloodpot' : 'titan_hammer';
    fire(item(id)!, 'pointerdown');
    expect(st().run.equipment!.selectedEquipmentId).toBe(id);
    expect(st().equipArmed).toBe(true);
    expect(st().run.embers).toBe(20);
    expect(anchors()).toHaveLength(1);
  });

  it('does nothing for a used one, outside the Shop phase, or without the Gold', () => {
    const run = holding(['bloodpot']);
    run.equipment!.available[0]!.ownChargeSpent = true;
    for (const r of [run, holding(['bloodpot'], { embers: 0 })]) {
      show(r);
      fire(item('bloodpot')!, 'pointerdown');
      expect(st().equipArmed).toBe(false);
    }
  });
});

it('Sockets and Belt use one with no target on the press', () => {
  for (const layout of ['sockets', 'belt'] as const) {
    act(() => { setEquipLayout(layout); });
    show(holding(['bloodpot', 'summons']));
    fire(item('summons')!, 'pointerdown');
    expect(uses('summons'), layout).toBe(0);
    expect(uses('bloodpot')).toBe(1);
  }
});

it('the Sockets never overlap and stay on the open stretch of the frame, for 1 to 7', () => {
  for (let n = 1; n <= 7; n++) {
    const s = Array.from({ length: n }, (_, i) => socketSeat(i, n));
    s.slice(1).forEach((b, i) => { expect(b.y - s[i]!.y).toBeGreaterThan(b.d); });
    expect(s[0]!.y - s[0]!.d / 2).toBeGreaterThan(-262);
    expect(s[n - 1]!.y + s[n - 1]!.d / 2).toBeLessThan(116);
  }
});

describe('Belt keys', () => {
  const key = (k: string, on: EventTarget = window): void => { act(() => { on.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })); }); };
  it('1 to 7 use them, and typing in a box does not', () => {
    act(() => { setEquipLayout('belt'); });
    show(holding(['bloodpot', 'summons']));
    const box = document.body.appendChild(document.createElement('input'));
    box.focus();
    key('2', box);
    expect(uses('summons')).toBe(1);
    box.remove();
    key('5');
    expect(st().equipArmed).toBe(false);
    key('2');
    expect(uses('summons')).toBe(0);
  });
});

describe('Minion first', () => {
  const pop = (): NodeListOf<HTMLElement> => document.querySelectorAll('.eqpop [data-equip]');
  beforeEach(() => { act(() => { setEquipLayout('minion'); }); show(holding(['bloodpot', 'titan_hammer', 'summons'])); });

  it('a click on a minion offers what may be used on it, and one press uses it there', () => {
    const el = card('b');
    fire(el, 'pointerdown', 5, 5);
    fire(el, 'pointerup', 5, 5);
    const ids = [...pop()].map((e) => e.dataset.equip);
    expect(ids).toContain('titan_hammer');
    expect(ids).not.toContain('summons');
    fire([...pop()].find((e) => e.dataset.equip === 'titan_hammer')!, 'pointerdown');
    expect(st().run.board[1]).toMatchObject({ attack: 50, health: 50 });
    expect(st().run.board[0]!.attack).toBe(3);
    expect(uses('titan_hammer')).toBe(0);
  });

  it('a drag never opens it, and Escape or a press elsewhere closes it', () => {
    const el = card('b');
    fire(el, 'pointerdown', 5, 5);
    fire(el, 'pointerup', 80, 5);
    expect(pop()).toHaveLength(0);
    for (const close of [() => fire(document.body, 'pointerdown'), () => act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); })]) {
      fire(el, 'pointerdown', 5, 5);
      fire(el, 'pointerup', 5, 5);
      expect(pop().length).toBeGreaterThan(0);
      close();
      expect(pop()).toHaveLength(0);
    }
  });
});

describe('Pick up', () => {
  const held = (): string | undefined => document.querySelector('.eqp-text b')?.textContent ?? undefined;
  beforeEach(() => { act(() => { setEquipLayout('pickup'); }); show(holding(['titan_hammer', 'bloodpot'])); });

  it('loads the next one after each use', () => {
    fire(item('titan_hammer')!, 'pointerdown');
    expect(held()).toBe('Titan Hammer');
    expect(equipCarry.on).toBe(true);
    act(() => { st().dispatch({ type: 'activateEquipment', targetUid: 'a' }); });
    expect(st().run.board[0]!.attack).toBe(50);
    expect(held()).toBe('Bloodpot');
    expect(st().equipArmed).toBe(true);
  });

  it('is put away when the aim is cancelled, with nothing spent', () => {
    fire(item('titan_hammer')!, 'pointerdown');
    act(() => { st().armEquipment(); });
    expect(held()).toBeUndefined();
    expect(equipCarry.on).toBe(false);
    expect(uses('titan_hammer')).toBe(1);
  });

  it('goes round the ready ones only', () => {
    const run = holding(['bloodpot', 'titan_hammer', 'summons']);
    run.equipment!.available[1]!.ownChargeSpent = true;
    const items = equipItems(run, false);
    expect(nextReady(items, 'bloodpot')!.id).toBe('summons');
    expect(nextReady(items, 'summons')!.id).toBe('bloodpot');
    expect(nextReady(items, 'bloodpot', -1)!.id).toBe('summons');
  });
});
