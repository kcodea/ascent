import { bindingFor } from '../choreo/bindings';
import { SKEWER_IMPACT_MS } from '../fx/skewerDraw';

/** Gasket draws in for this long before its pass lands. */
const GASKET_PULL_MS = 420;
/** Red Rake: from the cast to its cuts being through, near enough for a row (its own hits say it exactly). */
const RAKE_LAND_MS = 420;
/** When each travelling `damage` effect lands. A number here, never read from the def registry: this is asked for in a render, and a
 *  `getDef` before the primitives have loaded would keep every effect empty for the rest of the session (`fx/fxDefs.ts`). */
const FLIGHT_MS: Record<string, number> = { 'fel-skewer': SKEWER_IMPACT_MS };

/** How long the volley of a card that damages your own minions in the Shop takes from leaving to landing, ms at 1x (R-FX-SHOP-STRIKE-01). */
export function strikeTravelMs(cardId: string): number {
  const b = bindingFor(cardId, 'damage');
  if (!b) return RAKE_LAND_MS;
  return b.fanOut === 'pass' ? GASKET_PULL_MS : FLIGHT_MS[b.def] ?? RAKE_LAND_MS;
}
