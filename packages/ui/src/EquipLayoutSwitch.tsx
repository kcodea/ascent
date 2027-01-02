/**
 * TEST CONTROLS for the Equipment layouts (dev and bench builds only): swap the layouts, and hand yourself 1, 3 or 7
 * Equipment with fresh charges and full Gold. The Equipment is written straight into the run, so it is for looking and feeling,
 * not for a real game.
 */
import { createPortal } from 'react-dom';
import { CARD_INDEX, EQUIPMENT_INDEX } from '@game/content';
import type { BoardCard, RunState } from '@game/sim';
import { setEvictOrder, useEvictOrder } from './drawerSeats';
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

/** Every state at once: one ready, one used up, two that cost more than the 1 Gold left. */
function giveStates(): void {
  give(5);
  useGame.setState((s) => {
    const eq = s.run.equipment;
    if (s.run.phase !== 'recruit' || !eq) return {};
    const show = ['bloodpot', 'napkin', 'titan_hammer', 'contract'];
    return { run: {
      ...s.run, embers: 1, board: s.run.board.filter((_, i) => show.includes(SETS[i]![0])),
      equipment: { ...eq, available: eq.available.filter((a) => show.includes(a.equipmentId)).map((a) => ({ ...a, ownChargeSpent: a.equipmentId === 'napkin' })) },
    } };
  });
}

/** Every Equipment and a card that gives it, the seven above first: what "Play one" and "Cycle one" deal from. */
const ALL: [string, string][] = [...SETS, ...Object.values(CARD_INDEX).flatMap((c): [string, string][] => {
  const id = c.effects?.find((e) => e.do === 'grantEquipment')?.params?.equipmentId;
  return typeof id === 'string' && EQUIPMENT_INDEX[id] && !SETS.some(([e]) => e === id) ? [[id, c.id]] : [];
})];
let serial = 0;
/** Play an Equip minion for an Equipment you don't hold yet. The run is written the way the real play leaves it. */
function playOne(): string | null {
  const { run } = useGame.getState();
  const held = run.equipment?.available ?? [];
  const next = ALL.find(([id]) => !held.some((a) => a.equipmentId === id));
  if (run.phase !== 'recruit' || run.board.length >= 7 || !next) return null;
  const c = CARD_INDEX[next[1]]!;
  const uid = `eqtestplay${serial++}`;
  const body = { uid, cardId: c.id, tribe: c.tribe, attack: c.attack, health: c.health, keywords: [...(c.keywords ?? [])], golden: false } as BoardCard;
  useGame.setState({ equipArmed: false, run: { ...run, board: [...run.board, body], equipment: {
    bonusActivations: 0, bonusSpent: 0, temporaryCostReduction: 0, selectedEquipmentId: next[0], lastUsedEquipmentId: next[0], ...run.equipment,
    available: [...held, { equipmentId: next[0], version: 'plain', sourceUids: [uid], grantedTurn: run.wave, ownChargeSpent: false }],
  } } as RunState });
  return uid;
}
/** Take minions off the board as a sale does: their Equipment is kept for the turn. */
const take = (gone: (c: BoardCard) => boolean): void => {
  useGame.setState((s) => (s.run.phase === 'recruit' ? { equipArmed: false, run: { ...s.run, board: s.run.board.filter((c) => !gone(c)) } } : {}));
};
function cycleOne(): void {
  const uid = playOne();
  if (uid) window.setTimeout(() => { take((c) => c.uid === uid); }, 650);
}

function Bar(): JSX.Element {
  const on = useEquipLayout();
  const order = useEvictOrder();
  return createPortal(
    <div className="eqtest" role="group" aria-label="Equipment test controls">
      <b>Equipment</b>
      {(['sockets', ...EQ_LAYOUTS.filter((l) => !isWorn(l) && l !== 'sockets')] as const).map((l) => <button key={l} type="button" aria-pressed={l === on} onClick={() => setEquipLayout(l)}>{EQ_LAYOUT_LABELS[l]}</button>)}
      <b>On the minion</b>
      {(['wornDrawer', ...EQ_LAYOUTS.filter((l) => isWorn(l) && l !== 'wornDrawer')] as const).map((l) => <button key={l} type="button" aria-pressed={l === on} onClick={() => setEquipLayout(l)}>{EQ_LAYOUT_LABELS[l]}</button>)}
      <b>Give me</b>
      {[1, 3, 4, 7].map((n) => <button key={n} type="button" onClick={() => give(n)}>{n}</button>)}
      <button type="button" onClick={giveStates}>Greyed out</button>
      {on === 'drawers' && (
        <span className="eqtest-more">
          <button type="button" onClick={() => { playOne(); }}>Play one</button>
          <button type="button" onClick={cycleOne}>Play one, sell it</button>
          <button type="button" onClick={() => { const b = useGame.getState().run.board; take((c) => c === b[0]); }}>Sell the first</button>
          <b>When full</b>
          <button type="button" aria-pressed={order === 'newest'} onClick={() => setEvictOrder('newest')}>Newest leaves</button>
          <button type="button" aria-pressed={order === 'oldest'} onClick={() => setEvictOrder('oldest')}>Oldest leaves</button>
        </span>
      )}
    </div>,
    stageHost(),
  );
}

const SHOW = (!!import.meta.env.DEV && import.meta.env.MODE !== 'test') || !!import.meta.env.VITE_PERF_BENCH;
export const EquipLayoutSwitch = (): JSX.Element | null => (SHOW ? <Bar /> : null);
