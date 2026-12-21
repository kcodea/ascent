/**
 * WHAT A MINION WITH NO ROOM LOOKS LIKE (R-SQUATIMUS-WRAITHS-01). It never gets a place on the board, so there is no card on screen to
 * copy: the game's own `Card` is drawn once, unseen, and kept as one picture on the GPU for every copy of that minion. A fight's
 * pictures are made as it opens, long before the first one leaps; in the Shop one is made the moment it is needed (two or three frames).
 */
import { createRoot } from 'react-dom/client';
import { Texture } from 'pixi.js';
import { CARD_INDEX } from '@game/content';
import { Card, type CardView } from '../Card';
import { pixiFx } from '../pixiFx';
import { cardReady, paintCard } from '../shardStream/cardCut';
import { stageHost } from '../stage';

const KEEP = 12;
/** Oldest first. */
const pictures = new Map<string, Texture>();
const making = new Set<string>();
const keyOf = (cardId: string, golden: boolean): string => `${cardId}${golden ? '*' : ''}`;

const view = (cardId: string, golden: boolean): CardView | null => {
  const d = CARD_INDEX[cardId];
  return d ? { name: d.name, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [], text: '', tier: d.tier, golden } : null;
};

function make(cardId: string, golden: boolean): void {
  const key = keyOf(cardId, golden), card = view(cardId, golden);
  if (!card || making.has(key) || typeof document === 'undefined') return;
  making.add(key);
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;z-index:-1;';
  host.setAttribute('aria-hidden', 'true');
  stageHost().appendChild(host);
  const root = createRoot(host);
  root.render(<div className="unit grinimp-unit"><Card card={card} uid={`wraith:${key}`} /></div>);
  const done = (): void => { making.delete(key); queueMicrotask(() => { root.unmount(); host.remove(); }); };
  const look = (tries: number): void => {
    const el = host.querySelector('.card');
    if (!el || !cardReady(el)) { if (tries > 0) setTimeout(() => look(tries - 1), 16); else done(); return; }
    const c = paintCard(el);
    if (c) {
      const tex = Texture.from(c, true), sys = (pixiFx.renderer as unknown as { texture?: { initSource?: (s: unknown) => void } } | null)?.texture;
      try { sys?.initSource?.(tex.source); } catch { /* a lost context: the first draw uploads it */ }
      pictures.set(key, tex);
      while (pictures.size > KEEP) { const [old, t] = pictures.entries().next().value!; pictures.delete(old); setTimeout(() => t.destroy(true), 4000); } // a play may still be showing it
    }
    done();
  };
  setTimeout(() => look(180), 0);
}

/** This minion's picture, or null while it is being made (asking for it makes it). */
export function bodyPicture(cardId: string, golden: boolean): Texture | null {
  const key = keyOf(cardId, golden), had = pictures.get(key);
  if (!had) { make(cardId, golden); return null; }
  pictures.delete(key); pictures.set(key, had);
  return had;
}
/** Make these ahead of time (a fight that is about to open). */
export function warmBodies(bodies: readonly { cardId: string; golden: boolean }[]): void {
  const seen = new Set<string>();
  for (const b of bodies) { const k = keyOf(b.cardId, b.golden); if (seen.has(k) || seen.size >= KEEP) continue; seen.add(k); if (!pictures.has(k)) make(b.cardId, b.golden); }
}
