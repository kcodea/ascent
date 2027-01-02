/**
 * WHERE A DISCOVER'S LIGHTS LEAVE FROM (R-DISCOVER-ENTER-01, Kevin 2027-01-02: "The lights from the source looks good").
 *
 * The run does not record what gave a Discover (see `offerSource.ts`), and nothing here names it. It only asks what the
 * player can SEE happen just before one opens: a minion that came onto the board, or the place they let go of or pressed
 * (a spell, the hero power, the Tier button, the last option they took). Where there is neither (the start of a turn, a rune,
 * a Discover that waited in line) the answer is null, and the lights leave the title instead of a wrong guess.
 */
import { unitSelector } from '../fx/combatAnchors';
import { useGame } from '../store';

export interface LightSource { x: number; y: number }

/** A press or an arrival older than this did not open what opens now. */
export const RECENT_MS = 2500;
/** A minion put down lands on the board this soon after it was let go of. */
const LANDS_MS = 400;

interface Seen extends LightSource { at: number; /** The turn it was made in, in the Shop. */ wave: number }
let pressed: Seen | null = null, landed: { uid: string; at: number; wave: number } | null = null;

const middle = (el: Element): LightSource | null => { const r = el.getBoundingClientRect(); return r.width > 0 ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null; };

/** Watch the pointer and the board while the Shop is up. Returns what stops it. */
export function watchLightSource(): () => void {
  const onUp = (e: PointerEvent): void => {
    const { run } = useGame.getState();
    if (run.phase !== 'recruit') { pressed = null; return; }
    // A button or an option is its own middle; a card let go of over the board is where it was let go.
    const on = (e.target as Element | null)?.closest?.('button, .disc-slot');
    pressed = { ...((on && middle(on)) ?? { x: e.clientX, y: e.clientY }), at: performance.now(), wave: run.wave };
  };
  const stop = useGame.subscribe((now, before) => {
    if (now.run.board === before.run.board || now.run.phase !== 'recruit' || before.run.phase !== 'recruit') return;
    const had = new Set(before.run.board.map((c) => c.uid)), held = new Set(before.run.hand.map((c) => c.uid));
    const fresh = now.run.board.filter((c) => !had.has(c.uid)), card = fresh.find((c) => held.has(c.uid)) ?? fresh[0];
    if (card) landed = { uid: card.uid, at: performance.now(), wave: now.run.wave };
  });
  window.addEventListener('pointerup', onUp, true);
  return () => { stop(); window.removeEventListener('pointerup', onUp, true); pressed = null; landed = null; };
}

/** What the Discover opening now came from, if the player just saw it happen. */
export function lightSource(now = performance.now()): LightSource | null {
  const { run } = useGame.getState();
  const fresh = (s: { at: number; wave: number } | null): boolean => !!s && now - s.at < RECENT_MS && s.wave === run.wave;
  const press = fresh(pressed) ? pressed : null;
  // The newer of the two. A minion lands a moment after its own press, and is the better answer then.
  if (landed && fresh(landed) && (!press || (landed.at >= press.at && landed.at - press.at < LANDS_MS))) {
    const el = document.querySelector(unitSelector(landed.uid)), at = el && middle(el);
    if (at) return at;
  }
  return press ? { x: press.x, y: press.y } : null;
}
