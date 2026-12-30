/**
 * ONE ROW PER HELD EQUIPMENT, everything a layout needs to draw and use it (EquipLayouts.tsx). Reads the same @game/sim
 * helpers the slot reads, asked per Equipment instead of for the selected one, so no layout can disagree with the reducer.
 */
import { EQUIPMENT_INDEX } from '@game/content';
import {
  equipmentAimLegal, equipmentChargesOf, equipmentCostOf, equipmentHasLegalAim, equipmentSourceAlive, equipmentPool, equipmentPrintedCost, equipmentState, equipmentText,
  equipmentWillAmplify, playedThisTurnFor, selectedEquipment, type RunState,
} from '@game/sim';
import { equipmentArtFor } from './art';
import { middleOf } from './moveFx/powerPlays';
import { equipRepeatTribe } from './cardText';
import { playDef } from './fx/playDef';
import { equipmentNextSpell, type NextSpellNote } from './nextSpell';
import { sfx } from './sfx';
import { useGame } from './store';

export interface EquipItem {
  id: string; name: string; art: string | null; gilded: boolean; rule: string; next: NextSpellNote | null;
  cost: number; discounted: boolean; uses: number; shared: number; amplified: boolean; ready: boolean; tooDear: boolean;
  /** It wants a minion. Otherwise it fires as soon as it is used. */
  aimed: boolean;
  /** The board minions that give it. Empty for a rune's Equipment, and once its minion has left the board. */
  from: readonly string[];
  /** Something still gives it: a minion on the board, or a rune. */
  stays: boolean;
  /** May it be used on this minion right now? */
  on: (uid: string) => boolean;
}

export function equipItems(run: RunState, clockLocked: boolean, eotAmplified?: ReadonlySet<string>): EquipItem[] {
  const st = equipmentState(run);
  const shared = equipmentPool(run);
  return st.available.flatMap((g): EquipItem[] => {
    const def = EQUIPMENT_INDEX[g.equipmentId];
    if (!def) return [];
    const uses = equipmentChargesOf(run, def.id);
    const cost = equipmentCostOf(run, def);
    const amplified = equipmentWillAmplify(run, def.id) || !!eotAmplified?.has(def.id);
    const repeat = equipRepeatTribe(def.effectId, def.params);
    // The aim rule reads the SELECTED Equipment, so each one is asked as if it were picked.
    const asPicked = { ...run, equipment: { ...st, selectedEquipmentId: def.id } };
    const ready = run.phase === 'recruit' && !clockLocked && uses > 0 && run.embers >= cost && equipmentHasLegalAim(asPicked);
    return [{
      id: def.id, name: def.name, art: equipmentArtFor(def.id) ?? null, gilded: g.version === 'gilded',
      rule: equipmentText(def, g.version, { amplified, chooseBothCharges: run.chooseBothCharges ?? 0, repeatPlays: repeat ? playedThisTurnFor(run, repeat) : 0 }),
      next: equipmentNextSpell(run, def, g.version),
      cost, discounted: cost < equipmentPrintedCost(run, def), uses, shared: Math.min(shared, uses), amplified,
      ready,
      tooDear: cost > 0 && run.embers < cost, aimed: def.targetMode !== 'none',
      from: g.sourceUids.filter((uid) => run.board.some((c) => c.uid === uid)),
      stays: equipmentSourceAlive(run, g),
      on: (uid) => ready && def.targetMode !== 'none' && equipmentAimLegal(asPicked, uid),
    }];
  });
}

const picked = (): string | undefined => selectedEquipment(useGame.getState().run)?.equipmentId;

const spark = (): void => {
  // After React has moved the anchor onto the picked Equipment.
  requestAnimationFrame(() => {
    const el = document.querySelector<HTMLElement>('.statusbar .equipslot:not(.leaving) .heropowerbtn');
    if (!el) return;
    const c = middleOf(el);
    playDef('equipment-spark', { source: c, target: c, cursor: c });
  });
};

/** Use one held Equipment on one minion, with no aiming step (the Minion first layout). */
export function fireEquipmentOn(item: EquipItem, uid: string): void {
  const g = useGame.getState();
  if (!item.on(uid)) return;
  if (picked() !== item.id) g.dispatch({ type: 'selectEquipment', equipmentId: item.id });
  if (picked() !== item.id) return;
  sfx.pulse();
  g.dispatch({ type: 'activateEquipment', targetUid: uid });
}

/** Use one held Equipment from any layout: make it the selected one (free), then arm it, or fire it when it needs no target. */
export function fireEquipment(item: EquipItem): void {
  const g = useGame.getState();
  if (!item.ready) return;
  if (picked() !== item.id) g.dispatch({ type: 'selectEquipment', equipmentId: item.id });
  if (picked() !== item.id) return; // the pick was refused, so nothing may fire in its place
  sfx.pulse();
  if (!item.amplified || item.aimed) spark();
  const armed = useGame.getState().equipArmed;
  if (item.aimed) { if (!armed) g.armEquipment(); return; }
  if (armed) g.armEquipment();
  g.dispatch({ type: 'activateEquipment' });
}
