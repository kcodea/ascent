import { inRunTribes, type CardDef } from '@game/core';
import { poolOf } from './cardPool';
import type { RunState } from './state';
import { hasEquipmentInPlay } from './outskirtsNeutrals1129';

/**
 * THE run's drawable SPELL pool — the set's spells, TRIBE-GATED to the run (owner 2026-09-10: "tribe-gated spells
 * are important, as are tribe-gated runes and heroes"). A spell whose `tribe` is not `neutral` is offered only
 * when that tribe is one of the run's rolled tribes: a Ruby spell in a run without Kobolds, or Lantern of Souls
 * without Undead, has no payoff line and only burns a slot.
 *
 * Every spell draw goes through here — the shop roll, the Spell Cart, every Discover-a-spell pool, every
 * "get a random spell" grant — so the gate cannot be bypassed by one site reading `poolOf(state).spells`
 * directly (a repo-wide sweep replaced them all on 2026-09-10). Tier filters stay at the call sites: this is
 * membership, not eligibility.
 */
export function runSpells(state: Pick<RunState, 'setId' | 'tribes'> & Partial<Pick<RunState, 'equipment' | 'board'>>): CardDef[] {
  const tribes = state.tribes ?? [];
  // `needsEquipment` (Tune-Up, Outskirts 32): a spell that only acts on an Equipment is offered only while the player
  // has one in play (held now, or granted by a board minion). The same one gate, so no draw site can bypass it.
  const equipped = hasEquipmentInPlay(state);
  return poolOf(state).spells.filter((c: CardDef) => inRunTribes(c, tribes) && (!c.needsEquipment || equipped));
}
