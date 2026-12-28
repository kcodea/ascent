/** Which cards an Equipment's effect runs to (R-FX-GEAR-LOOKS-01): one it was aimed at, all it touched, or itself. */
import { CARD_INDEX } from '@game/content';
import { isTribe, type RunState } from '@game/sim';
import { unitSelector } from '../fx/combatAnchors';
import { restingRect } from '../heroBlast/portraits';
import { cardCentre, frameBox } from '../shardStream/cardCut';
import { GEAR_LOOKS } from './gearLooks';
import type { LookEnd } from './moveFx';

/** The minions an untargeted Equipment lands on, by uid. Undefined: it lands on none, or names its own. */
export function equipReach(equipmentId: string, run: Pick<RunState, 'board' | 'shop'>): string[] | undefined {
  if (equipmentId === 'blast_pump') return run.board.map((c) => c.uid);
  if (equipmentId === 'stellar_lens') return run.shop.filter((o) => { const d = CARD_INDEX[o.cardId]; return !!d && !d.spell && !d.ruby; }).map((o) => o.uid);
  if (equipmentId === 'dueling_rubettas') { const k = run.board.filter((c) => isTribe(c, 'kobold')); return k.length > 1 ? [k[0]!.uid, k[k.length - 1]!.uid] : k.map((c) => c.uid); }
  return undefined;
}

const SKETCH_CARD = 190;
const isGear = (id: string): id is keyof typeof GEAR_LOOKS => Object.hasOwn(GEAR_LOOKS, id);

/** Both ends of an Equipment's effect. Null: `id` is not one, or it plays on its own button, as any look does. */
export function gearEnds(id: string, source: { x: number; y: number } | undefined, reach: readonly string[] | undefined): { from?: LookEnd; to?: LookEnd[] } | null {
  if (!isGear(id) || !('from' in GEAR_LOOKS[id])) return null;
  if (id === 'prismatic-pick') {
    const r = document.querySelector('.equipslot .heropowerbtn')?.getBoundingClientRect();
    // The two cards are still floating in: aim at where they come to rest.
    const to = [...document.querySelectorAll('.disc-slot .card')].flatMap((el): LookEnd[] => { const f = frameBox(el, (e) => restingRect(e, el.closest('.disc-slot'))); return f ? [{ ...cardCentre(f), k: f.w / SKETCH_CARD }] : []; });
    return { ...(r ? { from: { x: r.left + r.width / 2, y: r.top + r.height / 2 } } : {}), to };
  }
  const to = reach?.flatMap((uid): LookEnd[] => { const card = document.querySelector(unitSelector(uid)); return card ? [{ x: 0, y: 0, card }] : []; });
  return { ...(source ? { from: source } : {}), ...(to ? { to } : {}) };
}
