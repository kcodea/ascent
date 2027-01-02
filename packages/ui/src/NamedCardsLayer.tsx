import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Card, type CardView } from './Card';
import { runOnScreen, spotRefViews } from './refViews';
import { rectToStage, stageHost } from './stage';
import { useGame } from './store';
import { offBook, offBookClass, useFitRefPopup, type RefPopupPos } from './useFitRefPopup';

/**
 * THE CARDS A HUD SPOT NAMES (R-REFS-EVERYWHERE-01, owner 2027-01-01: "it's extremely important that the player has all of
 * the information available to them without having to navigate"). A hero power, an owned rune, a quest or the Equipment
 * slot says what it does in a text tip, so a card it names was only a name there. Any element that carries `data-refs`
 * (the tokens `spotRefs` reads: `rune:<id>`, `hero:<id>`, ...) gets those cards floated beside its tip, the same popup a
 * card uses. `data-refs-mine` = it is the player's own, so the cards print the run's live numbers.
 *
 * One listener for the whole game, and nothing is built or measured until the pointer has rested on such a spot. A
 * finger's tap is a parked hover (touchInput.ts), so touch opens and closes it the same way.
 */
const OPEN_MS = 220;

/** The spot's box and its open text tip's together, so the cards never land on the words. Stage px. */
function anchorOf(el: Element): { left: number; right: number; top: number } {
  const next = el.nextElementSibling;
  const tip = el.querySelector('[role="tooltip"]') ?? (next?.matches('[role="tooltip"]') ? next : null) ?? document.querySelector('.cv2-rune-tip');
  const rects = [el, tip].flatMap((x) => (x ? [x.getBoundingClientRect()] : [])).filter((r) => r.width > 0).map((r) => rectToStage(r));
  return { left: Math.min(...rects.map((r) => r.left)), right: Math.max(...rects.map((r) => r.right)), top: Math.min(...rects.map((r) => r.top)) };
}

export function NamedCardsLayer(): JSX.Element | null {
  const [tip, setTip] = useState<(RefPopupPos & { views: CardView[] }) | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);
  useFitRefPopup(popRef, tip, setTip);

  useEffect(() => {
    let host: Element | null = null;
    let timer = 0;
    const close = (): void => { window.clearTimeout(timer); host = null; setTip(null); };
    const open = (): void => {
      const el = host;
      const busy = document.body.classList;
      if (!el?.isConnected || busy.contains('dragging') || busy.contains('aiming')) return;
      const views = spotRefViews(el.getAttribute('data-refs') ?? '', el.hasAttribute('data-refs-mine') ? runOnScreen() : undefined);
      if (!views.length) return;
      const a = anchorOf(el);
      setTip({ left: a.right + 10, top: Math.max(6, a.top), origin: 'left', anchorLeft: a.left, anchorRight: a.right, prefTop: a.top, offBook: offBook(el), views });
    };
    const over = (e: Event): void => {
      const at = (e.target as Element | null)?.closest?.('[data-refs]') ?? null;
      if (at === host) return;
      // After a tap the browser also sends its stand-in mouse, which can land beside the spot: only a finger or a real
      // mouse moving there closes it, and both send `pointerover`.
      if (!at && e.type === 'mouseover') return;
      if (host) close();
      if (!at) return;
      host = at;
      timer = window.setTimeout(open, OPEN_MS);
    };
    const out = (e: PointerEvent): void => { if (host && !host.contains(e.relatedTarget as Node | null)) close(); };
    const down = (e: PointerEvent): void => { if (e.pointerType !== 'touch') close(); };
    // `mouseover` as well: a finger's hold opens a hover with a synthetic one.
    document.addEventListener('pointerover', over);
    document.addEventListener('mouseover', over);
    document.addEventListener('pointerout', out);
    document.addEventListener('pointerdown', down, true);
    // A spot that leaves with its screen sends no `pointerout`.
    const unsub = useGame.subscribe((s, was) => { if (host && (s.run?.phase !== was.run?.phase || s.showTitle !== was.showTitle)) close(); });
    return () => {
      close();
      document.removeEventListener('pointerover', over);
      document.removeEventListener('mouseover', over);
      document.removeEventListener('pointerout', out);
      document.removeEventListener('pointerdown', down, true);
      unsub();
    };
  }, []);

  if (!tip) return null;
  return createPortal(
    <div className={`cardref${offBookClass(tip)}`} data-testid="named-cards" ref={popRef} style={{ left: tip.left, top: tip.top }}>
      <div className="cardref-shadow"><div className="cardref-inner" style={{ transformOrigin: `${tip.origin} center` }}>
        {tip.views.map((v, i) => <Card key={`${v.cardId}-${i}`} card={v} refCards={NO_REFS} forceFull suppressPop plated />)}
      </div></div>
    </div>,
    stageHost(),
  );
}
const NO_REFS: CardView[] = [];
