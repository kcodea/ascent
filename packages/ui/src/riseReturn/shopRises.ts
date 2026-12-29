import type { RiseAhead } from './riseAhead';

/** A Shop death or return, as the run reports it (`ShopDeathFx`). */
export interface RiseCue { kind: string; uid: string; cardId?: string; rise?: boolean; rebirth?: boolean }
/**
 * PURE: which body came back for which (fallen uid -> new uid). In the Shop the one that returns is a new body with a uid of its own,
 * so the two are matched by card, in the order they happened. A Rebirth has its own picture: `rebirths` asks for those instead.
 */
export function pairShopRises(cues: readonly RiseCue[], rebirths = false): Map<string, string> {
  const out = new Map<string, string>(), fell = cues.filter((c) => c.kind === 'death' && c.rise);
  for (const c of cues) {
    if (c.kind !== 'rise') continue;
    const at = fell.findIndex((f) => f.cardId === c.cardId);
    if (at < 0) continue;
    const [f] = fell.splice(at, 1);
    if (!!c.rebirth === rebirths) out.set(f!.uid, c.uid);
  }
  return out;
}
/**
 * PURE: what the Shop knows of each body with Rise that fell in this action (fallen uid -> what comes next), the twin of a fight's
 * `riseAhead`. `came`: the warband's uids that were not in it before, less the card just played. A body left out has a Rebirth, or
 * its return is still to be reported: with room in the warband (`full` is false) a Rise always comes back.
 */
export function shopRisesAhead(cues: readonly RiseCue[], came: readonly string[], full: boolean): Map<string, RiseAhead> {
  const rises = pairShopRises(cues), back = new Set(cues.filter((c) => c.kind === 'rise').map((c) => c.uid)), echoed = new Set(cues.filter((c) => c.kind === 'echo').map((c) => c.uid));
  const more = came.some((u) => !back.has(u)), rebirth = cues.some((c) => c.kind === 'rise' && c.rebirth), out = new Map<string, RiseAhead>();
  for (const c of cues) {
    if (c.kind !== 'death' || !c.rise) continue;
    const returns = rises.has(c.uid);
    if (returns || (full && !rebirth)) out.set(c.uid, { returns, summons: more && echoed.has(c.uid) });
  }
  return out;
}
