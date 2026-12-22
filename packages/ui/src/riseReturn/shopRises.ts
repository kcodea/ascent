/** A Shop death or return, as the run reports it (`ShopDeathFx`). */
export interface RiseCue { kind: string; uid: string; cardId?: string; rise?: boolean; rebirth?: boolean }
/**
 * PURE: which body came back for which (fallen uid -> new uid). In the Shop the one that returns is a new body with a uid of its own,
 * so the two are matched by card, in the order they happened. A Rebirth has its own flame and is left out.
 */
export function pairShopRises(cues: readonly RiseCue[]): Map<string, string> {
  const out = new Map<string, string>(), fell = cues.filter((c) => c.kind === 'death' && c.rise);
  for (const c of cues) {
    if (c.kind !== 'rise') continue;
    const at = fell.findIndex((f) => f.cardId === c.cardId);
    if (at < 0) continue;
    const [f] = fell.splice(at, 1);
    if (!c.rebirth) out.set(f!.uid, c.uid);
  }
  return out;
}
