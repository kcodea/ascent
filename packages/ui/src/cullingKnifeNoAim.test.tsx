// @vitest-environment jsdom
/**
 * THE CULLING KNIFE THAT "ISN'T DOING ANYTHING" (Mike's live report 2026-12-21, R-EQUIP-NO-AIM-01).
 *
 * Umbra's Culling Knife then gave its stats to a random OTHER Beast. With Umbra as the only Beast there was no heir,
 * so the aim rule refused every minion and the reducer spent nothing. But the slot still read "ready": the press armed it, the prompt
 * "Select a non-Beast to destroy" showed, the line followed the cursor onto a Demon, nothing lit, and the release
 * cancelled. That reads as a broken Equipment. The fix: a targeted Equipment with no legal aim on the table is not
 * ready, exactly like an unaffordable one. It stays visible and greyed, and a press does nothing. Since the owner's
 * 2026-12-21 ruling ("Umbra can take them") Umbra is an heir too, so the Knife greys out only with no non-Beast.
 */
import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import { act } from 'react';
import { createRun, type BoardCard, type RunState } from '@game/sim';
import { CARD_INDEX } from '@game/content';
import { StatusBar } from './StatusBar';
import { useGame } from './store';
import { mount, type Mounted } from './renderedText.mount';

vi.mock('./fx/playDef', () => ({ playDef: vi.fn(), canPlayDefs: () => true }));

const card = (id: string, uid: string): BoardCard => {
  const c = CARD_INDEX[id]!;
  return { uid, cardId: id, tribe: c.tribe, attack: c.attack, health: c.health, keywords: [...c.keywords], golden: false } as BoardCard;
};

/** A recruit-phase run where Umbra (`e`) holds the Culling Knife over `board`. */
function holdingKnife(board: BoardCard[]): RunState {
  const base = createRun(21, 'warden');
  return {
    ...base,
    phase: 'recruit',
    embers: 20,
    board,
    equipment: {
      available: [{ equipmentId: 'culling_knife', version: 'plain', sourceUids: ['e'], grantedTurn: 1, ownChargeSpent: false }],
      bonusActivations: 0, bonusSpent: 0, temporaryCostReduction: 0,
      selectedEquipmentId: 'culling_knife', lastUsedEquipmentId: 'culling_knife',
    },
  } as RunState;
}

let ui: Mounted;
const show = (run: RunState): void => {
  act(() => { useGame.setState({ run, equipArmed: false, heroArmed: false }); });
  ui.render(<StatusBar />);
};
const button = (): HTMLButtonElement => ui.container.querySelector<HTMLButtonElement>('.equipslot .heropowerbtn')!;
const press = (): void => { act(() => { button().dispatchEvent(new MouseEvent('pointerdown', { bubbles: true })); }); };

beforeEach(() => { ui = mount(<div />); });
afterEach(() => { ui.unmount(); });

describe('Culling Knife with no legal aim (R-EQUIP-NO-AIM-01)', () => {
  it('Umbra is the only Beast: Umbra is the heir, so the slot is ready and arms (Mike\'s board)', () => {
    show(holdingKnife([card('b2_packelder', 'e'), card('dm_hydraskus', 'h')]));
    expect(button().disabled).toBe(false);
    press();
    expect(useGame.getState().equipArmed).toBe(true);
  });

  it('with another Beast on the board the same slot is ready and arms', () => {
    show(holdingKnife([card('b2_packelder', 'e'), card('b2_trex', 't'), card('dm_hydraskus', 'h')]));
    expect(button().disabled).toBe(false);
    press();
    expect(useGame.getState().equipArmed).toBe(true);
  });

  it('with no non-Beast to destroy the slot is not ready and a press does not arm the aim', () => {
    show(holdingKnife([card('b2_packelder', 'e'), card('b2_trex', 't')]));
    expect(button(), 'the slot still shows').not.toBeNull();
    expect(button().disabled).toBe(true);
    press();
    expect(useGame.getState().equipArmed, 'the prompt never opens').toBe(false);
  });
});
