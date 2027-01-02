/** What the replay screen prints about a recorded action (R-REPLAY-TOOLS-01). Pure. */
import { CARD_INDEX } from '@game/content';
import type { ShopFrame, ShopView } from '@game/sim';

const nameOf = (id: string | undefined): string => (id ? CARD_INDEX[id]?.name ?? '' : '');
const ids = (v: ShopView, zone: 'hand' | 'board' | 'shop'): { uid: string; cardId: string }[] =>
  zone === 'shop' ? (v.shop ?? []).filter((o): o is NonNullable<typeof o> => !!o) : v[zone];
/** The card that left `zone` between the two frames. */
function left(a: ShopView, b: ShopView, zone: 'hand' | 'board' | 'shop'): string {
  const now = new Set(ids(b, zone).map((c) => c.uid));
  return nameOf(ids(a, zone).find((c) => !now.has(c.uid))?.cardId);
}
const withName = (verb: string, name: string, alone: string): string => (name ? `${verb} ${name}` : alone);

/** One short line for the action that made this frame ('' when there is nothing worth a line). */
export function actionText(prev: ShopView | null, f: ShopFrame): string {
  const v = f.view;
  switch (f.cause as string) {
    case 'turnStart': return 'Shop opens';
    case 'buy': return withName('Bought', prev ? left(prev, v, 'shop') : '', 'Bought a card');
    case 'sell': return withName('Sold', prev ? left(prev, v, 'board') : '', 'Sold a minion');
    case 'play': return withName('Played', prev ? left(prev, v, 'hand') : '', 'Played a card');
    case 'roll': return 'Refreshed the Shop';
    case 'upgrade': return `Reached Tier ${v.tier}`;
    case 'freeze': case 'toggleFreeze': return v.frozen ? 'Froze the Shop' : 'Unfroze the Shop';
    case 'heroPower': return 'Used the hero power';
    case 'buyRune': return 'Took a rune';
    case 'skipRuneforge': return 'Skipped the Runeforge';
    case 'pickAncient': return 'Picked an Ancient';
    case 'discover': return 'Picked a discovered card';
    case 'battlecryTarget': case 'target': return 'Picked a target';
    case 'chooseOne': return 'Made a choice';
    case 'reposition': case 'reorderShop': case 'reorderHand': return 'Moved a card';
    default: return '';
  }
}

/** How loud an action's mark is on the bar: a real change, or a small one. */
export const actionWeight = (cause: string): 'big' | 'mid' | 'low' =>
  cause === 'upgrade' || cause === 'buyRune' || cause === 'pickAncient' ? 'big'
    : cause === 'buy' || cause === 'play' || cause === 'sell' || cause === 'heroPower' || cause === 'discover' ? 'mid' : 'low';
