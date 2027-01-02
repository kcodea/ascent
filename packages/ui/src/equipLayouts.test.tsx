// @vitest-environment jsdom
/**
 * THE EQUIPMENT TEST LAYOUTS (Casey 2026-12-30: "try some new concepts for me to test"). Driven through the real store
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
import { DRAWERS, EMPTY_SEATING, seatDrawers, type EvictOrder, type Seating } from './drawerSeats';
import { wornPieces } from './EquipWorn';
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
const settle = async (): Promise<void> => { await act(async () => { await new Promise((r) => { setTimeout(r); }); }); };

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

describe.each(['sockets', 'belt', 'minion', 'pickup', 'drawers'] as const)('%s', (layout) => {
  beforeEach(() => { act(() => { setEquipLayout(layout); }); });

  it('keeps one anchor, and using an aimed Equipment once picks and arms it for free', () => {
    show(holding(['bloodpot', 'titan_hammer']));
    expect(anchors()).toHaveLength(1);
    const id = layout === 'pickup' ? 'bloodpot' : 'titan_hammer';
    if (layout === 'drawers') act(() => { item(id)!.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })); });
    else fire(item(id)!, 'pointerdown');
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

describe.each(['wornTop', 'wornCharm', 'wornTag', 'wornPress', 'wornEmblem', 'wornDrawer'] as const)('on the minion: %s', (layout) => {
  const on = (uid: string, id: string): HTMLElement | null => document.querySelector(`.card[data-uid="${uid}"] [data-equip="${id}"]`);
  const holdBoth = (): RunState => {
    const run = holding(['titan_hammer', 'summons']);
    run.equipment!.available[1]!.sourceUids = ['b'];
    return run;
  };
  beforeEach(() => { act(() => { setEquipLayout(layout); }); });

  it('sits on the minion that gives it, and a press there uses that one', async () => {
    card('a'); card('b');
    show(holdBoth());
    expect(on('a', 'titan_hammer')).not.toBeNull();
    expect(on('b', 'summons')).not.toBeNull();
    expect(on('a', 'summons')).toBeNull();
    expect(anchors()).toHaveLength(1);
    fire(on('b', 'summons')!, 'pointerdown', 5, 5);
    fire(on('b', 'summons')!, 'pointerup', 5, 5);
    await settle();
    expect(uses('summons')).toBe(0);
    fire(on('a', 'titan_hammer')!, 'pointerdown', 5, 5);
    fire(on('a', 'titan_hammer')!, 'pointerup', 5, 5);
    await settle();
    expect(st().equipArmed).toBe(true);
    expect(equipCarry.quiet).toBe(true);
    expect(uses('titan_hammer')).toBe(1);
  });

  it('waits at the old seat when no minion on the board gives it', () => {
    const run = holdBoth();
    run.equipment!.available[1]!.sourceUids = ['sold'];
    card('a');
    show(run);
    expect(item('summons')).not.toBeNull();
    act(() => { item('summons')!.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })); });
    expect(uses('summons')).toBe(0);
  });

  it('nothing happens until the release, and a press that moves is the minion being dragged', async () => {
    const el = card('b');
    card('a');
    show(holdBoth());
    const pressed = vi.fn();
    el.addEventListener('pointerdown', (e) => { if (e.target === el) pressed(); });
    const piece = on('b', 'summons')!;
    fire(piece, 'pointerdown', 5, 5);
    expect(pressed, 'the card gets the press, so its own drag can start').toHaveBeenCalledTimes(1);
    expect(uses('summons')).toBe(1);
    fire(window, 'pointermove', 60, 5);
    fire(window, 'pointermove', 5, 5);
    fire(window, 'pointerup', 5, 5);
    await settle();
    expect(uses('summons'), 'moved away and came back: still a drag').toBe(1);
    fire(piece, 'pointerdown', 5, 5);
    fire(window, 'pointerup', 6, 5);
    await settle();
    expect(uses('summons')).toBe(0);
  });
});

it('Glowing minion: a click on the minion uses it, a drag does not', async () => {
  act(() => { setEquipLayout('wornPress'); });
  const el = card('a');
  show(holding(['summons']));
  fire(el, 'pointerdown', 5, 5);
  fire(el, 'pointerup', 90, 5);
    await settle();
  expect(uses('summons')).toBe(1);
  fire(el, 'pointerdown', 5, 5);
  fire(el, 'pointerup', 5, 5);
    await settle();
  expect(uses('summons')).toBe(0);
});

it('two copies share one count: the last goes dark first, and extra charges show on it', () => {
  const [it0] = equipItems(holding(['summons']), false);
  const of = (n: number): number[] => wornPieces([{ ...it0!, from: ['a', 'b'], uses: n }]).map((p) => p.it.uses);
  expect(of(0)).toEqual([0, 0]);
  expect(of(1)).toEqual([1, 0]);
  expect(of(2)).toEqual([1, 1]);
  expect(of(4)).toEqual([1, 3]);
});

describe('who sits in the four drawers', () => {
  const eq = (id: string, stays = true, n = 1) => ({ id, stays, uses: n });
  const run = (order: EvictOrder, ...steps: ReturnType<typeof eq>[][]): Seating => steps.reduce((s, items) => seatDrawers(s, items, 1, order), EMPTY_SEATING);
  const ids = (s: Seating): (string | null)[] => s.slots.map((x) => x?.id ?? null);

  it('there are four, and Equipment with its minion on the board never leaves for a new one', () => {
    const s = run('newest', ['a', 'b', 'c', 'd', 'e'].map((x) => eq(x)));
    expect(DRAWERS).toBe(4);
    expect(ids(s)).toEqual(['a', 'b', 'c', 'd']);
    expect(s.waiting).toEqual(['e']);
  });

  it('with no minion, the newest or the oldest leaves, a used one before either, and the others keep their place', () => {
    const four = ['a', 'b', 'c', 'd'].map((x) => eq(x));
    const sold = [eq('a', false), eq('b', false), eq('c', false), eq('d')];
    expect(ids(run('newest', four, sold, [...sold, eq('e')]))).toEqual(['a', 'b', 'e', 'd']);
    expect(ids(run('oldest', four, sold, [...sold, eq('e')]))).toEqual(['e', 'b', 'c', 'd']);
    const used = [eq('a', false), eq('b', false, 0), eq('c', false), eq('d')];
    expect(ids(run('newest', four, used, [...used, eq('e')]))).toEqual(['a', 'e', 'c', 'd']);
  });

  it('one that left stays away this turn, unless its minion comes back', () => {
    const start = [eq('a', false), eq('b'), eq('c'), eq('d')];
    const left = run('newest', ['a', 'b', 'c', 'd'].map((x) => eq(x)), start, [...start, eq('e')]);
    expect(left.gone).toEqual(['a']);
    expect(ids(seatDrawers(left, [eq('a', false), eq('b'), eq('c'), eq('d')], 1, 'newest'))).toEqual([null, 'b', 'c', 'd']);
    expect(ids(seatDrawers(left, [eq('a'), eq('b'), eq('c'), eq('d')], 1, 'newest'))).toEqual(['a', 'b', 'c', 'd']);
  });

  it('when all four have a minion a used one steps aside, and does not push back in', () => {
    const items = [eq('a'), eq('b', true, 0), eq('c'), eq('d'), eq('e')];
    const s = run('newest', items.slice(0, 4), items);
    expect(ids(s)).toEqual(['a', 'e', 'c', 'd']);
    expect(s.gone).toEqual([]);
    expect(seatDrawers(s, items, 1, 'newest')).toEqual(s);
  });
});

it('Emblem + drawer: a sold minion\'s Equipment goes to a drawer, later ones go above it, and all seven fit', () => {
  act(() => { setEquipLayout('wornDrawer'); });
  card('a');
  const ids = ['bloodpot', 'napkin', 'titan_hammer', 'summons', 'contract', 'chisel', 's6_culling_knife'];
  const sold = (...gone: string[]): RunState => {
    const run = holding(ids);
    run.equipment!.available.forEach((a) => { a.sourceUids = gone.includes(a.equipmentId) ? ['sold'] : ['a']; });
    return run;
  };
  const rail = (): string[] => [...ui.container.querySelectorAll<HTMLElement>('.eqd .eqt')].map((e) => e.dataset.equip!);
  show(sold());
  expect(rail()).toEqual([]);
  show(sold('titan_hammer'));
  expect(rail()).toEqual(['titan_hammer']);
  show(sold('titan_hammer', 'bloodpot'));
  expect(rail()).toEqual(['titan_hammer', 'bloodpot']);
  show(sold(...ids));
  expect(rail()).toHaveLength(7);
  const at = [...ui.container.querySelectorAll<HTMLElement>('.eqd')].map((d) => [Number(d.style.getPropertyValue('--cy')), Number(d.style.getPropertyValue('--h'))] as const);
  at.forEach(([y, h], i) => { if (i) expect(y + h).toBeLessThan(at[i - 1]![0]); });
  act(() => { item('summons')!.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })); });
  expect(uses('summons')).toBe(0);
});

it('a drawer goes off on the whole click, not on the press', () => {
  act(() => { setEquipLayout('drawers'); });
  show(holding(['bloodpot', 'titan_hammer']));
  fire(item('titan_hammer')!, 'pointerdown');
  expect(st().equipArmed).toBe(false);
  act(() => { item('titan_hammer')!.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })); });
  expect(st().equipArmed).toBe(true);
  expect(st().run.equipment!.selectedEquipmentId).toBe('titan_hammer');
});

it('a used drawer closes, a new Equipment opens the next one', () => {
  act(() => { setEquipLayout('drawers'); });
  const run = holding(['bloodpot', 'titan_hammer']);
  run.equipment!.available[1]!.ownChargeSpent = true;
  show(run);
  const state = (): string[] => [...ui.container.querySelectorAll('.eqd')].map((d) => d.className.split(' ')[1]!);
  expect(state()).toHaveLength(4);
  expect(state()[3]).toBe('empty');
});
