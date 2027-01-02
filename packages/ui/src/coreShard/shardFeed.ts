/**
 * FED BY THE SHOP (R-FX-SHARD-UP-01, owner 2026-12-31, picked from four concepts): your Shop Tier goes up, and light runs from the Upgrade
 * button into each Shard for sale whose number it raised. The Shard fills with its own colour and shows the new number for a moment.
 *
 * This file is what it is about and what the card itself wears (compositor-only, in the art window, under the frame). The light on the table is
 * `drawFeed` (`coreShardDraw.ts`), started by `playShardFeeds` (`coreShardFx.ts`). Nothing waits for it: the Shard can be bought at any moment.
 */
import { CORE_SHARD_INDEX, shardNumber } from '@game/content';
import { FEED } from './coreShardDraw';

export interface ShardUp { uid: string; id: string; gain: string }
/** The Shards that were already for sale and now give more. One whose number does not follow the Shop Tier (Surge, Twin...) never counts. */
export function shardsRaised(was: readonly { uid: string }[], now: readonly { uid: string; cardId: string }[], from: number, to: number): ShardUp[] {
  if (to <= from) return [];
  return now.flatMap(({ uid, cardId: id }) => {
    const def = CORE_SHARD_INDEX[id], n = def ? shardNumber(id, to) : 0;
    if (!def || n <= shardNumber(id, from) || !was.some((o) => o.uid === uid)) return [];
    return [{ uid, id, gain: def.text.includes('/+{N}') ? `+${n}/+${n}` : `+${n}` }];
  });
}

/** Where each crystal stands in its square picture, measured from the art: its size, and its left and top corner (shares of the picture). */
export const CRYSTAL_AT: Record<string, readonly [number, number, number]> = {
  shard_stone: [0.867, 0.008, 0.039], shard_pulse: [0.828, 0.062, 0.031], shard_ember: [0.836, 0.07, 0.031], shard_battle: [0.805, 0.102, 0.07],
  shard_mirror: [0.797, 0.086, 0.062], shard_hungry: [0.828, 0.094, 0.047], shard_tampered: [0.828, 0.109, 0.062], shard_giant: [0.773, 0.094, 0.055],
  shard_boundless: [0.801, 0.079, 0.049],
};
const HOT = { duration: 700, fill: 'both' } as const;

/** What the card wears: it fills, its crystal swells and lights, and the number stands on it. `gem`: the crystal's picture. `still`: the number alone. */
export function wearFeed(card: HTMLElement, up: ShardUp, gem: string | undefined, colour: string, wait: number, still: boolean): void {
  if (typeof card.animate !== 'function') return;
  for (const old of card.querySelectorAll('.shardfed, .shardfed-n')) old.remove(); // the Shop went up twice: the newer number is the true one
  const hit = wait + (still ? 0 : FEED.hit), art = card.querySelector('.art'), at = CRYSTAL_AT[up.id];
  if (!still && art && at && gem) {
    const box = document.createElement('span'), pic = document.createElement('span'), fill = document.createElement('i'), body = document.createElement('img'), lit = document.createElement('img');
    box.className = 'shardfed'; box.setAttribute('aria-hidden', 'true'); box.style.setProperty('--fed', colour);
    lit.className = 'lit';
    for (const img of [body, lit]) { img.src = gem; img.alt = ''; img.draggable = false; img.style.width = `${at[0] * 100}%`; img.style.left = `${at[1] * 100}%`; img.style.top = `${at[2] * 100}%`; }
    pic.append(body, lit); box.append(fill, pic); art.appendChild(box);
    const swell: Keyframe[] = [{ scale: 1, easing: 'ease-out' }, { scale: 1.12, offset: 0.3, easing: 'ease-in-out' }, { scale: 1 }];
    fill.animate([{ translate: '0 100%', opacity: 1, easing: 'cubic-bezier(.3,.1,.3,1)' }, { translate: '0 0', opacity: 0.7, offset: 0.4 }, { translate: '0 0', opacity: 0 }], { ...HOT, delay: hit });
    pic.animate(swell, { ...HOT, delay: hit });
    lit.animate([{ opacity: 0 }, { opacity: 0.8, offset: 0.1, easing: 'ease-out' }, { opacity: 0 }], { ...HOT, delay: hit - 30 });
    body.animate([{ opacity: 0 }, { opacity: 1, offset: 0.05 }, { opacity: 1, offset: 0.92 }, { opacity: 0 }], { ...HOT, delay: hit - 30 }).onfinish = () => box.remove();
  }
  const n = document.createElement('b');
  n.className = 'shardfed-n'; n.textContent = up.gain; n.setAttribute('aria-hidden', 'true');
  card.appendChild(n);
  const k = (s: number): string => (still ? '1' : `${s}`), a = n.animate(
    [{ opacity: 0, scale: k(1.4) }, { opacity: 1, scale: k(1.4), offset: 0.02, easing: 'cubic-bezier(.2,.8,.3,1)' }, { opacity: 1, scale: '1', offset: 0.16 }, { opacity: 1, scale: '1', offset: 0.8 }, { opacity: 0, scale: '1' }],
    { duration: FEED.shown, delay: hit, fill: 'both' });
  a.onfinish = a.oncancel = () => n.remove();
}
