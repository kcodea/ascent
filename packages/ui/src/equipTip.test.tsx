// @vitest-environment jsdom
/**
 * THE EQUIPMENT TIP (R-TEXT-EQUIP-TIP-01, owner 2026-12-30: "text here is biffed, maybe others are too?"): every
 * Equipment, in every state, through the real slot.
 */
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EQUIPMENT } from '@game/content';
import { createRun, type RunState } from '@game/sim';
import { StatusBar } from './StatusBar';
import { useGame } from './store';
import { mount, type Mounted } from './renderedText.mount';

vi.mock('./fx/playDef', () => ({ playDef: vi.fn(), canPlayDefs: () => true }));

let ui: Mounted;
beforeEach(() => { ui = mount(<div />); });
afterEach(() => { ui.unmount(); });

/** The slot holding one Equipment. `spent` = its own charge is gone. */
function tip(id: string, o: { gilded?: boolean; embers?: number; spent?: boolean; pool?: number; amplified?: boolean } = {}): HTMLElement {
  const run = {
    ...createRun(21, 'warden'), phase: 'recruit', embers: o.embers ?? 20,
    equipment: {
      available: [{ equipmentId: id, version: o.gilded ? 'gilded' : 'plain', sourceUids: ['f'], grantedTurn: 1, ownChargeSpent: !!o.spent }], ...(o.amplified ? { amplified: { [id]: 1 } } : {}),
      bonusActivations: o.pool ?? 0, bonusSpent: 0, temporaryCostReduction: 0, selectedEquipmentId: id, lastUsedEquipmentId: id,
    },
  } as unknown as RunState;
  act(() => { useGame.setState({ run, equipArmed: false, heroArmed: false }); });
  ui.render(<StatusBar />);
  return ui.container.querySelector<HTMLElement>('.equipslot > .herotip')!;
}
const head = (t: HTMLElement): string[] => [...t.querySelector('.herotip-head')!.children].map((c) => c.textContent!);
const foot = (t: HTMLElement): string[] => [...t.querySelectorAll('.hptip-foot .hptip-kind, .hptip-foot .hptip-state')].map((c) => c.textContent!);

describe('the Equipment tip', () => {
  it('the reported one: a Gilded Pourman\'s Keg you cannot afford', () => {
    const t = tip('s6_pourmans_keg', { gilded: true, embers: 0, pool: 1 });
    expect(head(t)).toEqual(["Pourman's Keg", 'Gilded']);
    expect(t.querySelector('.herotip-rule')!.textContent).toBe('Get 2 random Dwarven Ales.');
    expect(foot(t)).toEqual(['2 charges left (1 shared)', 'Not enough Gold']);
  });

  it('a plain one says no version, and one charge is one charge', () => {
    const t = tip('bloodpot');
    expect(head(t)).toEqual(['Bloodpot']);
    expect(foot(t)).toEqual(['1 charge left']);
  });

  it('with no charges it says only that: Gold would not help', () => {
    expect(foot(tip('bloodpot', { spent: true, embers: 0 }))).toEqual(['No charges left']);
  });

  it('Amplified is a sentence of its own', () => {
    const rules = [...tip('bloodpot', { amplified: true }).querySelectorAll('.herotip-rule')].map((r) => r.textContent);
    expect(rules).toEqual(['Give a friendly minion +3/+3.', 'Amplified: your next use triggers twice.']);
  });

  it.each(EQUIPMENT.map((d) => [d.id, d] as const))('%s: name once, no joining dot, whole sentences', (id, def) => {
    for (const gilded of [false, true]) for (const embers of [0, 20]) {
      const t = tip(id, { gilded, embers });
      const said = [...head(t), ...foot(t)].join(' ');
      expect(said.split(def.name).length - 1, 'the name is in the title band only').toBe(1);
      expect(t.textContent).not.toContain('·');
      expect(t.querySelector('.herotip-rule')!.textContent).toMatch(/^[A-Z].*[.)]$/);
    }
    for (const text of [def.text, def.goldenText ?? def.text]) {
      expect(text, 'a slot has no minion beside it for "this minion" to mean').not.toMatch(/this minion/i);
    }
  });
});
