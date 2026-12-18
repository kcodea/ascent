import { createRoot, type Root } from 'react-dom/client';
import { CARD_INDEX } from '@game/content';
import { Card, type CardView } from '../Card';
import { rectToStage, stageHost, toStage } from '../stage';

/**
 * THE IMP THAT IS NOT THERE YET (R-IMP-GRIN-01). An Imp buff with no Imp on the board still has to land on something, so a
 * small Imp fades in beside the giver, takes the grin and the buff like any other, and fades away: the buff is for the next
 * ones. It is the game's own Imp card (`Card`, real art, real badges), mounted once per play in its own root. Nothing here
 * runs per frame: the fades are `opacity` and `scale` on the compositor.
 */
export interface ImpStats { attack: number; health: number }
export interface GhostImp {
  /** The card the grin plays on. */
  card: Element;
  /** Show these stats now (the buff landing). */
  set(stats: ImpStats): void;
  /** Fade away and unmount. */
  leave(ms: number): void;
  /** Gone at once. */
  drop(): void;
}

const IMP_ID = 'impscrap';
const view = (s: ImpStats | null): CardView => {
  const d = CARD_INDEX[IMP_ID];
  return { name: d?.name ?? 'Imp', cardId: IMP_ID, tribe: d?.tribe ?? 'demon', attack: s?.attack ?? d?.attack ?? 1, health: s?.health ?? d?.health ?? 1, keywords: [], text: '', tier: d?.tier ?? 1 };
};

/** `at`, `width` and `height` are screen px: the middle of the ghost and the size its card should be. `stats` null: the
 *  totals are not known here, so the card shows without numbers rather than with wrong ones. The box the grin plays on
 *  exists at once; the card is drawn into it by React right after (a render asked for inside React's own work is put off),
 *  well inside the fade in. */
export function mountGhostImp(key: string, at: { x: number; y: number }, width: number, height: number, stats: ImpStats | null, fadeMs: number): GhostImp | null {
  if (typeof document === 'undefined') return null;
  const host = document.createElement('div'), box = document.createElement('div');
  let root: Root | null = null, gone = false;
  try {
    const p = rectToStage({ left: at.x, top: at.y, width: 0, height: 0 }), w = toStage(width), h = toStage(height);
    host.className = stats ? 'grinimp' : 'grinimp grinimp-nostats';
    host.style.cssText = `position:fixed;left:${p.left}px;top:${p.top}px;width:0;height:0;z-index:60;pointer-events:none;`;
    box.className = 'grinimp-box';
    box.style.cssText = `position:absolute;left:${-w / 2}px;top:${-h / 2}px;width:${w}px;height:${h}px;visibility:hidden;`;
    host.appendChild(box);
    stageHost().appendChild(host);
    root = createRoot(box);
    const draw = (s: ImpStats | null): void => root?.render(<div className="unit grinimp-unit"><Card card={view(s)} uid={`grinimp:${key}`} /></div>);
    draw(stats);
    // Size the real card to the box once it is there: one transform, set once.
    const fit = (tries: number): void => {
      if (gone) return;
      const unit = box.firstElementChild as HTMLElement | null, card = unit?.querySelector<HTMLElement>('.card') ?? null;
      if (unit) unit.style.cssText = 'position:absolute;left:50%;top:50%;transform-origin:0 0;transition:none;';
      if (!unit || !card || card.offsetWidth <= 0) { if (tries > 0) setTimeout(() => fit(tries - 1), 16); return; }
      // LAYOUT sizes, never the drawn box: the box this sits in is already moving (the grin's own card pop is a transform on
      // it), and a drawn-box read mid-move is wrong. Layout sizes do not see transforms. And the PICTURE, not the card: out
      // here (no board around it) the card's own box is taller than its picture, so the card's middle sat above the grin
      // and the picture came out small. Size the picture to the box and put its middle on the box's middle, where the grin
      // is drawn. That is what a board Imp's card box is: its picture.
      const pic = card.querySelector<HTMLElement>('.archbox') ?? card;
      let cx = pic.offsetWidth / 2, cy = pic.offsetHeight / 2;
      for (let n: HTMLElement | null = pic; n && n !== unit; n = n.offsetParent as HTMLElement | null) { cx += n.offsetLeft; cy += n.offsetTop; }
      const k = w / Math.max(1, pic.offsetWidth);
      unit.style.transform = `translate(${(-k * cx).toFixed(2)}px,${(-k * cy).toFixed(2)}px) scale(${k.toFixed(4)})`;
      box.style.visibility = ''; // shown only once it is the right size, in the right place
    };
    queueMicrotask(() => fit(20));
    host.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: fadeMs, easing: 'ease-out' });
    const drop = (): void => { if (gone) return; gone = true; const r = root; root = null; queueMicrotask(() => { r?.unmount(); host.remove(); }); };
    return {
      card: box,
      set: (s) => { if (!gone && stats) draw(s); },
      leave: (ms) => {
        if (gone) return;
        const a = host.animate?.([{ opacity: 1, scale: '1' }, { opacity: 0, scale: '0.75' }], { duration: ms, easing: 'ease-in', fill: 'forwards' });
        if (a) a.onfinish = drop; else drop();
      },
      drop,
    };
  } catch {
    root?.unmount(); host.remove();
    return null;
  }
}
