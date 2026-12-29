/** A card's whole picture: the one `cardCut.ts` paints, with its Attack and Health on. `box` measures a card that is not standing square
 *  (`levelBox`); `badges` picks which numbers go on it. */
import { EDGE_COLOR, getMilestoneFrameConfig, ledgePx, outlinePx } from '../milestoneFrameConfig';
import { cardCentre, frameBox, paintCard, type Box } from '../shardStream/cardCut';
import { CARD_W, PIC_H, PIC_W, PIC_X, PIC_Y } from '../shardStream/shardDraw';

export function paintWhole(card: Element, o: { box?: Box; badges?: string } = {}): HTMLCanvasElement | null {
  const box = o.box ?? ((el: Element): DOMRect => el.getBoundingClientRect());
  const c = paintCard(card, false, box), f = c && frameBox(card, box), g = c?.getContext('2d');
  if (!c || !f || !g) return null;
  const px = c.width / PIC_W, k = (CARD_W / f.w) * px, mid = cardCentre(f);
  const X = (x: number): number => c.width / 2 + (x - mid.x) * k - PIC_X * px, Y = (y: number): number => c.height / 2 + (y - mid.y) * k - PIC_Y * (c.height / PIC_H);
  for (const b of card.querySelectorAll(o.badges ?? '.badge.atk, .badge.hp')) {
    const r = box(b), x = X(r.left + r.width / 2), y = Y(r.top + r.height / 2), rad = (r.width / 2) * k;
    if (rad <= 0) continue;
    const disc = b.querySelector<HTMLImageElement>('.msframe'), plate = b.querySelector('.plate'), value = b.querySelector('.value');
    // The milestone frame is only the ring: its colour is the tint behind it (`.mstint`).
    const tint = b.querySelector('.mstint');
    if (disc && disc.complete && disc.naturalWidth > 0) { const t = box(tint ?? disc); g.fillStyle = tint ? getComputedStyle(tint).backgroundColor : '#000'; g.beginPath(); g.arc(X(t.left + t.width / 2), Y(t.top + t.height / 2), tint ? (t.width / 2) * k : rad * 0.86, 0, Math.PI * 2); g.fill(); const q = box(disc); g.drawImage(disc, X(q.left), Y(q.top), q.width * k, q.height * k); }
    else if (plate) {
      const st = getComputedStyle(plate);
      for (const [q, fill] of [[1.07, '#9c6f24'], [1, st.borderTopColor], [0.88, st.backgroundColor]] as const) { g.fillStyle = fill; g.beginPath(); g.arc(x, y, rad * q, 0, Math.PI * 2); g.fill(); }
    }
    if (!value) continue;
    // `font-size` is in the card's own px: the box it stands in says how big that is drawn.
    const st = getComputedStyle(value), grown = r.width / ((b as HTMLElement).offsetWidth || r.width);
    g.font = `${st.fontWeight} ${parseFloat(st.fontSize) * grown * k}px ${st.fontFamily}`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (document.documentElement.hasAttribute('data-msnum-edge') && b.getAttribute('data-milestone') !== '0') { // the number's edge, as the badge draws it
      const { numDropOpacity, numOutlineOpacity } = getMilestoneFrameConfig(), before = g.globalAlpha;
      g.strokeStyle = g.fillStyle = EDGE_COLOR; g.lineJoin = 'round'; g.lineWidth = 2 * outlinePx() * grown * k;
      for (const [dy, pct] of [[ledgePx(), numDropOpacity], [0, numOutlineOpacity]] as const) {
        g.globalAlpha = before * pct / 100;
        const at = [value.textContent ?? '', x, y + rad * 0.05 + dy * grown * k] as const;
        if (outlinePx() > 0) g.strokeText(...at); else g.fillText(...at); // no outline: the edge is a plain copy of the digits
      }
      g.globalAlpha = before;
    }
    g.fillStyle = st.color;
    g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowOffsetY = 2; g.shadowBlur = 2;
    g.fillText(value.textContent ?? '', x, y + rad * 0.05);
    g.shadowColor = 'transparent'; g.shadowOffsetY = g.shadowBlur = 0;
  }
  return c;
}
