/**
 * A PRESS THE SHOP REFUSED WHILE AN OFFER WAITS (R-DISCOVER-RETURN-01, Kevin 2027-01-02). With a Discover, a hero offer
 * or the Ancients peeked away, the reducer refuses every Shop action, and the game said nothing about why. The store
 * reports each refused player action here, and the Return button (only while it is showing) flares in answer.
 *
 * Presentation only: nothing the reducer, a replay or a snapshot reads.
 */

/** What a player does in the Shop by hand. Anything the game dispatches by itself must never set the button off. */
const PLAYER_ACTIONS: ReadonlySet<string> = new Set(['buy', 'sell', 'play', 'roll', 'upgrade', 'freeze', 'heroPower', 'activateEquipment', 'buyHenchman', 'reposition', 'passCard', 'faceOmen']);

const listeners = new Set<() => void>();

/** The store: this action was sent and the run came back unchanged. */
export function noteRefusedAction(type: string): void {
  if (listeners.size && PLAYER_ACTIONS.has(type)) for (const f of [...listeners]) f();
}

/** The Return button, while an offer waits behind it. Returns the unsubscribe. */
export function onRefusedAction(f: () => void): () => void {
  listeners.add(f);
  return () => { listeners.delete(f); };
}

/** The Shop's own buttons (`data-spec`), which a waiting hero offer or quest greys out. */
const GREYED = ['refresh', 'freeze', 'upgrade', 'endturn'].map((s) => `button[data-spec="${s}"]:disabled`).join(',');

/** A press on a greyed-out Shop button. It sends no action, so the store never hears it. Returns the unsubscribe. */
export function onGreyedShopPress(f: () => void): () => void {
  const press = (e: PointerEvent): void => { if (e.button === 0 && e.target instanceof Element && e.target.closest(GREYED)) f(); };
  document.addEventListener('pointerdown', press, true);
  return () => document.removeEventListener('pointerdown', press, true);
}
