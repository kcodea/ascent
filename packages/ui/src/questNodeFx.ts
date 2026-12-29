import { useEffect, useRef } from 'react';
import { bindingFor } from './choreo/bindings';
import { canPlayDefs, playDef } from './fx/playDef';

/**
 * A QUEST'S OWN EFFECTS, ON ITS NODE (R-FX-RUNE-LOOKS-01): its rim is drawn in gold as it completes, and it glows softly each time
 * its reward goes off after that. `bindings.json` had an effect for each since the start, but the fight's score can only play one
 * on a minion, so neither had ever been seen. The node knows both moments, as a rune's badge does (`runeTriggerFx.ts`).
 */
export interface QuestNodeState {
  id: string;
  /** It has gone off at least once. */
  done: boolean;
  /** It was completed in the fight on screen, which the run itself only learns when the fight settles. */
  now: boolean;
  /** How often it has completed (a repeatable one goes on). */
  count: number;
  /** How often its reward went off in this fight. */
  fires: number;
  /** The action its End of Turn reward went off in, else 0. */
  seq: number;
}
export type QuestMoment = 'questComplete' | 'questTrigger';

/** What happened to a quest between two looks at it. The first look is never an event, and neither is a fight's counts going back to 0,
 *  nor the run catching up with a completion the fight has already shown. */
export function questMoment(before: QuestNodeState | undefined, now: QuestNodeState): QuestMoment | null {
  if (!before) return null;
  if (!before.done) return now.done ? 'questComplete' : null;
  const caughtUp = before.now && !now.now;
  return now.fires > before.fires || (now.count > before.count && !caughtUp) || (now.seq !== 0 && now.seq !== before.seq) ? 'questTrigger' : null;
}

/** Play each quest's effect as it happens. `runKey`: another run's nodes are looked at for the first time. */
export function useQuestNodeFx(nodes: readonly QuestNodeState[], runKey: string): void {
  const seen = useRef<{ run: string; at: Map<string, QuestNodeState> }>({ run: runKey, at: new Map() });
  // No list of what it depends on: the nodes are built again with every render, and a look at them costs a few comparisons.
  useEffect(() => {
    const before = seen.current.run === runKey ? seen.current.at : new Map<string, QuestNodeState>();
    seen.current = { run: runKey, at: new Map(nodes.map((n) => [n.id, n])) };
    for (const n of nodes) {
      const what = questMoment(before.get(n.id), n), def = what && canPlayDefs() ? bindingFor(null, what)?.def : undefined;
      if (!def) continue;
      const r = document.querySelector(`.questbadges .questbadge[data-source-id="${CSS.escape(n.id)}"]`)?.getBoundingClientRect();
      if (!r || r.width === 0) continue;
      const at = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      playDef(def, { source: at, target: at, camera: { x: window.innerWidth / 2, y: window.innerHeight / 2 } });
    }
  });
}
