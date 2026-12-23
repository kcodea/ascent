import type { CombatEvent } from '@game/core';
import type { Moment } from '../choreo/compile';
import { bindingFor } from '../choreo/bindings';
import { executesGivenIn, givesExecute, type ExecuteGiven } from '../choreo/channels/executeGiven';
import { giveExecute } from '../executeFx/executeFx';
import { unitSelector } from './combatAnchors';
import { launchKeywordBeam } from './keywordBeam';
import { canPlayDefs } from './playDef';

/**
 * "ON EXECUTE GIVEN" in combat (R-FX-EXECUTE-GIVEN-01): a minion that gives another minion Execute (Raven's Rally,
 * Tort's Avenge) sends it across as a light, and that minion's Execute look appears where the light closes round it
 * (`executeFx/`). The giver is always alive on the board, so there is no dying slot to aim around.
 *
 * WHEN IT LEAVES. A Rally's grant is absorbed into the giver's own wind-up, so the frame commits it the moment the
 * swing starts; `launchDelayMs` (the wind-up's length, from the caller) holds the launch to the Rally medallion pulse.
 * Any other grant (Tort's Avenge) launches as its beat starts.
 *
 * THE SOUND rings ONCE per giver per beat, so a Gilded Raven's two lights are one sound, not two stacked copies.
 *
 * A card can still have an effect of its own bound to "On Execute given" (the workbench's slot): that plays instead.
 */

/** Is this grant one its giver travels to? */
export function isTravelledExecute(g: ExecuteGiven): boolean {
  return givesExecute(g.cardId);
}

/** When each grant's effect LEAVES (ms at 1x from the beat's start): the attacker's own leave at its Rally pulse. */
export function executeLaunchDelayMs(g: ExecuteGiven, attackerUid: string | null, windupMs: number): number {
  return attackerUid !== null && g.source === attackerUid ? Math.max(0, windupMs) : 0;
}

/** The givers already heard in one beat. */
export type ExecuteSoundGate = Set<string>;
export const executeSoundGate = (): ExecuteSoundGate => new Set();

/** The middle of a unit on screen now. */
const middleOf = (uid: string): { x: number; y: number } | null => {
  const r = document.querySelector(unitSelector(uid))?.getBoundingClientRect();
  return r && r.width > 0 ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
};

/**
 * ONE grant, in either phase: hide the receiver's Execute look, send the light after `launchAt` ms (at 1x), and show the
 * look where it lands. `register` receives every timer id.
 */
export function launchExecuteGiven(
  g: ExecuteGiven,
  opts: { speed: number; launchAt: number; gate: ExecuteSoundGate; register: (id: number) => void },
): void {
  if (!canPlayDefs()) return;
  const sound = !opts.gate.has(g.source), own = bindingFor(g.cardId, 'executeGiven');
  opts.gate.add(g.source);
  const { speed, launchAt, register } = opts;
  if (own && launchKeywordBeam('V', () => middleOf(g.source), g.target, { launchAt, speed, sound, register, def: own.def, gain: own.gain })) return;
  giveExecute(g.target, () => middleOf(g.source), { launchAt, speed, sound, register });
}

/**
 * Beat start in COMBAT: hide each given Execute aura, launch its giver's effect, and show the aura when it lands.
 * `register` keeps the timers in the combat-lifetime registry so a seek / reset cancels them (a cancelled hold still
 * expires on its own, see `executeHold.ts`).
 */
export function startExecutesGiven(
  moment: Moment,
  events: CombatEvent[],
  cardIds: ReadonlyMap<string, string>,
  speed: number,
  register: (id: number) => void,
  attackerUid: string | null,
  windupMs: number,
): void {
  if (!canPlayDefs()) return;
  const gate = executeSoundGate();
  executesGivenIn(moment, events, cardIds).filter(isTravelledExecute).forEach((g) => {
    launchExecuteGiven(g, { speed, launchAt: executeLaunchDelayMs(g, attackerUid, windupMs), gate, register });
  });
}

/**
 * THE SHOP (R-FX-EXECUTE-GIVEN-01, owner 2026-11-12 "Yes, add the Shop"): a Rally forced in the Shop (an End-of-Turn
 * Rally replay, Rune of Rallying) delivers its Execute as a `keywordChanged` on the giver's own beat. The beat has
 * already pulsed the giver, so the effect leaves at once. One sound gate per (beat, giver).
 */
const shopGates = new Map<string, ExecuteSoundGate>();
export function launchShopExecuteGiven(g: ExecuteGiven, beatId: string): boolean {
  if (!isTravelledExecute(g) || g.source === g.target || !canPlayDefs()) return false;
  const key = `${beatId}|${g.source}`;
  let gate = shopGates.get(key);
  if (!gate) {
    if (shopGates.size > 64) shopGates.clear(); // beats are long past; never grows with a run
    gate = executeSoundGate();
    shopGates.set(key, gate);
  }
  launchExecuteGiven(g, { speed: 1, launchAt: 0, gate, register: () => {} });
  return true;
}
