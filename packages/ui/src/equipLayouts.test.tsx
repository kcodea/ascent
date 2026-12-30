// @vitest-environment jsdom
/**
 * THE TOOL HAND AND THE RING (Casey's ask 2026-12-30: "build tool hand and ring on a branch for me to test"). Driven through
 * the real store and reducer: whichever layout is on, using an Equipment picks it, and only it, and the effects' anchor
 * (`.equipslot .heropowerbtn`) is there exactly once.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRun, equipmentChargesOf, type BoardCard, type RunState } from '@game/sim';
import { StatusBar } from './StatusBar';
import { useGame } from './store';
import { mount, type Mounted } from './renderedText.mount';
import { flickPick, handSeat, ringSeat } from './EquipLayouts';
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
const show = (run: RunState): void => { act(() => { useGame.setState({ run, equipArmed: false, heroArmed: false }); }); ui.render(<StatusBar />); };
const fire = (el: EventTarget, type: string, x = 0, y = 0): void => { act(() => { el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y })); }); };
const item = (id: string): HTMLElement | null => ui.container.querySelector<HTMLElement>(`[data-equip="${id}"]`);
const anchors = (): Element[] => [...ui.container.querySelectorAll('.equipslot .hpwrap .heropowerbtn')];
const st = () => useGame.getState();

beforeEach(() => { ui = mount(<div />); });
afterEach(() => { ui.unmount(); act(() => { setEquipLayout('slot'); }); });

describe('the Tool hand', () => {
  beforeEach(() => { act(() => { setEquipLayout('hand'); }); });

  it('pressing a card that wants a minion picks it and arms it, and spends nothing yet', () => {
    show(holding(['bloodpot', 'titan_hammer']));
    expect(anchors()).toHaveLength(1);
    fire(item('titan_hammer')!, 'pointerdown');
    expect(st().run.equipment!.selectedEquipmentId).toBe('titan_hammer');
    expect(st().equipArmed).toBe(true);
    expect(st().run.embers).toBe(20);
    expect(anchors()).toHaveLength(1);
    expect(item('titan_hammer')!.querySelector('.heropowerbtn')).not.toBeNull();
    fire(window, 'pointerup');
    expect(st().equipArmed, 'a press with no drag stays armed for a click').toBe(true);
  });

  it('a card with no target fires on release, once, and a short drag that comes home does not fire', () => {
    show(holding(['bloodpot', 'summons']));
    const uses = (): number => equipmentChargesOf(st().run, 'summons');
    fire(item('summons')!, 'pointerdown');
    expect(uses()).toBe(1);
    fire(window, 'pointermove', 40, 0);
    fire(window, 'pointermove', 0, 0);
    fire(window, 'pointerup', 0, 0);
    expect(uses(), 'dropped back on the fan').toBe(1);
    fire(item('summons')!, 'pointerdown');
    fire(window, 'pointerup');
    expect(uses()).toBe(0);
  });

  it('a used card leaves the fan; with none left it says so, and the anchor stays', () => {
    const run = holding(['bloodpot', 'titan_hammer']);
    run.equipment!.available[0]!.ownChargeSpent = true;
    show(run);
    expect(item('bloodpot')).toBeNull();
    expect(item('titan_hammer')).not.toBeNull();
    expect(anchors()).toHaveLength(1);
    const none = holding(['bloodpot']);
    none.equipment!.available[0]!.ownChargeSpent = true;
    show(none);
    expect(ui.container.querySelector('.eq-empty')?.textContent).toBe('All used');
    expect(anchors()).toHaveLength(1);
  });

  it('one you cannot pay for does nothing when pressed', () => {
    show(holding(['bloodpot', 'titan_hammer'], { embers: 0 }));
    fire(item('titan_hammer')!, 'pointerdown');
    expect(st().equipArmed).toBe(false);
    expect(st().run.equipment!.selectedEquipmentId).toBe('bloodpot');
  });
});

describe('the Ring', () => {
  beforeEach(() => { act(() => { setEquipLayout('ring'); }); });
  const satchel = (): HTMLElement => anchors()[0] as HTMLElement;

  it('opens on a press, and an item press picks and arms that one and closes it', () => {
    show(holding(['bloodpot', 'titan_hammer']));
    expect(item('titan_hammer')).toBeNull();
    fire(satchel(), 'pointerdown');
    expect(item('titan_hammer')).not.toBeNull();
    fire(item('titan_hammer')!, 'pointerdown');
    expect(item('titan_hammer')).toBeNull();
    expect(st().run.equipment!.selectedEquipmentId).toBe('titan_hammer');
    expect(st().equipArmed).toBe(true);
  });

  it('Escape and a press elsewhere close it and use nothing', () => {
    show(holding(['bloodpot', 'titan_hammer']));
    fire(satchel(), 'pointerdown');
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    expect(item('bloodpot')).toBeNull();
    fire(satchel(), 'pointerdown');
    fire(document.body, 'pointerdown');
    expect(item('bloodpot')).toBeNull();
    expect(st().equipArmed).toBe(false);
  });

  it('one Equipment needs no ring: it is the ordinary slot', () => {
    show(holding(['bloodpot']));
    expect(ui.container.querySelector('.eqring')).toBeNull();
    expect(ui.container.querySelector('.equipslot .eqname')?.textContent).toBe('Bloodpot');
  });
});

describe('where things stand', () => {
  it('a flick toward an item picks that item, for every count up to 7', () => {
    for (let n = 2; n <= 7; n++) for (let i = 0; i < n; i++) {
      const s = ringSeat(i, n);
      expect(flickPick(s.x, s.y, n)).toBe(i);
      expect(flickPick(s.x * 1.6, s.y * 1.6, n), 'a flick that overshoots').toBe(i);
    }
    expect(flickPick(10, 10, 5), 'still on the satchel').toBeNull();
    expect(flickPick(500, 0, 5), 'far away').toBeNull();
  });

  it('the fan stays inside the strip left of the board', () => {
    for (let n = 1; n <= 7; n++) for (let i = 0; i < n; i++) {
      const s = handSeat(i, n);
      expect(163 + s.x - 54).toBeGreaterThan(0);
      expect(163 + s.x + 54).toBeLessThan(355);
    }
  });

  it('each row is judged on its own, not on the selected one', () => {
    const rows = equipItems(holding(['bloodpot', 'titan_hammer'], { embers: 1 }), false);
    expect(rows.map((r) => [r.id, r.ready])).toEqual([['bloodpot', true], ['titan_hammer', false]]);
  });
});
