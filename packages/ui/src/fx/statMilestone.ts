import type { StatKind } from '../choreo/statMilestones';
import { bindingFor, statMilestoneKind } from '../choreo/bindings';
import { canPlayDefs, playDef } from './playDef';
import { launchMedallion } from './milestoneCoin';
import { sfx } from '../sfx';

export interface MilestoneCrossing {
  cardId: string | null;
  stat: StatKind;
  /** The badge that crossed: the medallion that flies. */
  badge: HTMLElement;
  /** The tier it reached, the one it wore, and the number it last showed. */
  tier: number;
  from: number;
  fromText: string;
  /** The fight's speed; 1 in the Shop. */
  speed: number;
}

/**
 * A badge's number just reached a milestone: its medallion lifts off, turns over, locks its new parts on and slaps back
 * down (R-MILESTONE-LOCKIN-01, `milestoneCoin.ts`).
 *
 * The LIGHT round it is the def bound in `bindings.json` to `(cardId, statMilestoneN)`, so a card may carry its own and
 * every tier is rebindable from the workbench; it rides the badge. Its sounds are de-duped: one moment rings once
 * however many medallions fly (owner ask 2026-09-15). An unbound tier plays nothing; the frame still changes.
 *
 * The same in the Shop, in hand and in combat: `Card`'s badges decide when, this does not know which phase it is in.
 */
export function fireStatMilestone(c: MilestoneCrossing): void {
  if (!canPlayDefs()) return;
  const binding = bindingFor(c.cardId, statMilestoneKind(c.tier));
  if (!binding) return;
  launchMedallion({
    badge: c.badge, stat: c.stat, tier: c.tier, from: c.from, fromText: c.fromText, speed: c.speed,
    light: (at, first) => {
      const p = at();
      if (!p) return null;
      return playDef(binding.def, { source: p, target: p, cursor: p }, { uids: { source: null, target: null }, follow: at, speed: c.speed, muteSound: !first });
    },
    onLock: (first) => {
      if (first && binding.sfx !== undefined) (sfx[binding.sfx] as ((vol?: number) => void) | undefined)?.(LOCK_VOLUME);
    },
  });
}

/** The milestone clang at half the rune-arrival clip's normal level (owner ask 2026-09-15). */
const LOCK_VOLUME = 0.5;
