/**
 * TEST CONTROLS for the Equipment layouts (dev and bench builds only): swap the layouts, and hand yourself 1, 3 or 7
 * Equipment with fresh charges and full Gold. The Equipment is written straight into the run, so it is for looking and feeling,
 * not for a real game.
 */
import { createPortal } from 'react-dom';
import { CARD_INDEX } from '@game/content';
import type { BoardCard, RunState } from '@game/sim';
import { EQ_LAYOUTS, EQ_LAYOUT_LABELS, isWorn, setEquipLayout, useEquipLayout } from './equipLayoutConfig';
import { stageHost } from './stage';
import { useGame } from './store';

const SETS: [string, string][] = [
  ['bloodpot', 'e3_frank'], ['napkin', 'dm_finedining'], ['titan_hammer', 'e3_sculptor'], ['summons', 'dm_soulbroker'],
  ['contract', 'n2_mercenary'], ['chisel', 'k_jewelsmith'], ['s6_culling_knife', 's6_b2_packelder'],
];

function give(n: number): void {
  const kit = SETS.slice(0, n);
  useGame.setState((s) => {
    if (s.run.phase !== 'recruit') return {};
    const body = (id: string, i: number): BoardCard => {
      const c = CARD_INDEX[id]!;
      return { uid: `eqtest${i}`, cardId: id, tribe: c.tribe, attack: c.attack, health: c.health, keywords: [...(c.keywords ?? [])], golden: false } as BoardCard;
    };
    const board = kit.map(([, id], i) => body(id, i));
    for (let i = board.length; i < 3; i++) board.push(body(SETS[i]![1], i));
    return {
      equipArmed: false,
      run: {
        ...s.run, embers: 10, maxEmbers: Math.max(10, s.run.maxEmbers), board,
        equipment: {
          available: kit.map(([equipmentId], i) => ({ equipmentId, version: 'plain', sourceUids: [`eqtest${i}`], grantedTurn: s.run.wave, ownChargeSpent: false })),
          bonusActivations: 0, bonusSpent: 0, temporaryCostReduction: 0, selectedEquipmentId: kit[0]![0], lastUsedEquipmentId: kit[0]![0],
        },
      } as RunState,
    };
  });
}

function Bar(): JSX.Element {
  const on = useEquipLayout();
  return createPortal(
    <div className="eqtest" role="group" aria-label="Equipment test controls">
      <b>Equipment</b>
      {EQ_LAYOUTS.filter((l) => !isWorn(l)).map((l) => <button key={l} type="button" aria-pressed={l === on} onClick={() => setEquipLayout(l)}>{EQ_LAYOUT_LABELS[l]}</button>)}
      <b>On the minion</b>
      {EQ_LAYOUTS.filter(isWorn).map((l) => <button key={l} type="button" aria-pressed={l === on} onClick={() => setEquipLayout(l)}>{EQ_LAYOUT_LABELS[l]}</button>)}
      <b>Give me</b>
      {[1, 3, 7].map((n) => <button key={n} type="button" onClick={() => give(n)}>{n}</button>)}
    </div>,
    stageHost(),
  );
}

const SHOW = (!!import.meta.env.DEV && import.meta.env.MODE !== 'test') || !!import.meta.env.VITE_PERF_BENCH;
export const EquipLayoutSwitch = (): JSX.Element | null => (SHOW ? <Bar /> : null);
