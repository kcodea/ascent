import { memo, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { CARD_INDEX } from '@game/content';
import { Card } from '../Card';
import { toView } from '../MinionBook';
import { MinionSkinContext, type MinionSkinMap } from '../skins/skinArt';
import { CardPlateContext, type CardPlateLook } from '../cardPlate/cardPlateLook';
import { refPopupLeft } from '../refPreviewPlacement';
import { rectToStage, stageHost, stageViewport, type StageRect } from '../stage';

/**
 * THE IN-GAME CARD PREVIEW for a card skin (owner 2026-09-30: "add a mouseover preview of what minions/spells
 * would look like in game"). Hovering a minion-skin tile (or the detail panel's art) floats the REAL `Card`, the
 * component the game renders, with the skin applied the way a game applies it: through `MinionSkinContext`, the same
 * `cardId -> art` map every `Card` reads in a run. It is the full, PLATED card (frame, tier stars, stats, name, rules
 * text on its carved plate: the look a card has in your hand and in the Compendium, the one way the game shows a
 * card's art AND its text together). Generic over the card's kind, so a spell skin (any skin whose target is a card)
 * previews as a spell card the day one exists.
 *
 * Placement happens ONCE per hover: the anchor's rect is read on pointer enter (by the caller), and the card's own
 * painted box (frame + plate, which overhang the card element) is measured once here, before paint, while the card
 * sits hidden. Then it is placed beside the anchor (right, else left, else centred), vertically centred on it and
 * clamped on screen, and never measured again. `pointer-events: none`, so it never steals the hover.
 */

/** The preview card's height in layout px (its width is the game's 0.752 card ratio). */
export const PREVIEW_CH = 340;
const PREVIEW_CW = Math.round(PREVIEW_CH * 0.752);
export const PREVIEW_CCW = Math.round(PREVIEW_CW * 0.85);

/**
 * `--plate-k` for the preview card. The plate's lift (`--plate-top`, -37px) is plain px tuned against the game's own
 * compact card (`--ccw` = 384px x `--scale` x `--mobile-boost` x `--card-scale` x 0.752 x 0.85, styles.css), so a
 * bigger preview card must lift its plate by the same ratio or the plate sits low against the art, text and dark
 * backbox (owner report 2026-10-15: "when previewing a card, the darkening section is too high"). The same fix the
 * enlarged Discover row makes with its fixed 1.3. Read once per hover; the stage sets these on :root.
 */
export function previewPlateK(): number {
  if (typeof document === 'undefined') return 1;
  const root = getComputedStyle(document.documentElement);
  const num = (name: string, def: number): number => {
    const v = parseFloat(root.getPropertyValue(name));
    return Number.isFinite(v) && v > 0 ? v : def;
  };
  const gameCcw = 384 * num('--scale', 1) * num('--mobile-boost', 1) * num('--card-scale', 0.81) * 0.752 * 0.85;
  return gameCcw > 0 ? PREVIEW_CCW / gameCcw : 1;
}
const GAP = 14;
const EDGE = 8;
/** The "Equipped" tag over the comparison card: its height and its lift above the card's painted top (layout px; collection.css). */
const EQ_TAG_H = 26;
const EQ_TAG_LIFT = 6;

/** The union of a card's painted parts in stage px, or null when nothing has a box (jsdom has no layout). */
export function paintedBox(host: Element): { l: number; t: number; r: number; b: number } | null {
  let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
  for (const el of host.querySelectorAll(PAINTED)) {
    const x = rectToStage(el.getBoundingClientRect());
    if (!x.width || !x.height) continue;
    l = Math.min(l, x.left); t = Math.min(t, x.top); r = Math.max(r, x.right); b = Math.max(b, x.bottom);
  }
  return Number.isFinite(l) && r > l && b > t ? { l, t, r, b } : null;
}

/** The painted parts of a plated card, whose union is what the player sees (the plate and frame overhang `.card`). */
const PAINTED = '.card, .runecard, .cardplate, img.cframe:not(.cshadow), .plate-tribe, .drawer';

export interface PreviewBox { w: number; h: number }

/** Where the preview's PAINTED box sits for an anchor (pure; exported for the test). */
export function previewPlacement(anchor: Pick<StageRect, 'left' | 'right' | 'top' | 'height'>, box: PreviewBox, viewport: { w: number; h: number }): { left: number; top: number } {
  const left = refPopupLeft({ cardLeft: anchor.left, cardRight: anchor.right, tipW: box.w, viewportW: viewport.w, gap: GAP, edge: EDGE });
  const centred = anchor.top + anchor.height / 2 - box.h / 2;
  const top = Math.max(EDGE, Math.min(centred, viewport.h - box.h - EDGE));
  return { left: Math.round(left), top: Math.round(top) };
}

const EMPTY_MAP: MinionSkinMap = new Map();

export const SkinCardPreview = memo(function SkinCardPreview({ cardId, art, anchor, plate, equipped }: {
  cardId: string;
  /** The skin's art, or undefined for the card's default art. */
  art: string | undefined;
  anchor: StageRect;
  /** A CARD PLATE preview (2026-10-14): the card wears this plate (null = the standard plate). Undefined = the
   *  surrounding scope's plate, so a skin preview shows the plate you wear. */
  plate?: CardPlateLook | null;
  /** THE EQUIPPED COMPARISON (owner 2026-12-09: "we should have the players currently equipped version of that hover as
   *  well, to the right of the cosmetic with an Equipped tag on top center of it"): the same card as the player wears it
   *  today, drawn to the right under an "Equipped" tag. `art` undefined = the card's default art; `plate` as above.
   *  Omitted when the hovered item IS what is worn. */
  equipped?: { art: string | undefined; plate?: CardPlateLook | null };
}): JSX.Element | null {
  const def = CARD_INDEX[cardId];
  const view = useMemo(() => (def ? toView(def) : null), [def]);
  const plateK = useMemo(previewPlateK, []);
  const skins = useMemo<MinionSkinMap>(() => (art ? new Map([[cardId, art]]) : EMPTY_MAP), [cardId, art]);
  const eqArt = equipped?.art;
  const eqSkins = useMemo<MinionSkinMap>(() => (eqArt ? new Map([[cardId, eqArt]]) : EMPTY_MAP), [cardId, eqArt]);
  const ref = useRef<HTMLDivElement>(null);
  const eqRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  // The comparison card's place, from the same one measurement: how far right it sits so the two PAINTED cards (frames
  // overhang) are GAP apart, and where its painted top is, for the tag.
  const [eqAt, setEqAt] = useState<{ shift: number; top: number }>({ shift: 0, top: 0 });

  // ONE measurement per hover (the parent keys this component by hover), before paint: the painted box relative to
  // the wrapper, then the placement. jsdom has no layout, so a zero box falls back to the card's nominal size.
  useLayoutEffect(() => {
    const host = ref.current;
    if (!host) return;
    const hr = rectToStage(host.getBoundingClientRect());
    const eqHost = eqRef.current;
    const main = paintedBox(eqHost ? host.querySelector('.colls-cardpreview-slot')! : host);
    const eq = eqHost ? paintedBox(eqHost) : null;
    if (!main) { setPos(previewPlacement(anchor, { w: eqHost ? PREVIEW_CW * 2 + GAP : PREVIEW_CW, h: PREVIEW_CH }, stageViewport())); return; }
    let { l, t, r, b } = main;
    if (eqHost && eq) {
      // Measured with the two slots side by side and unshifted: push the comparison right until the painted boxes clear.
      const shift = Math.round(main.r + GAP - eq.l);
      setEqAt({ shift, top: Math.round(eq.t - rectToStage(eqHost.getBoundingClientRect()).top) });
      r = eq.r + shift;
      t = Math.min(t, eq.t - EQ_TAG_H - EQ_TAG_LIFT);
      b = Math.max(b, eq.b);
      l = Math.min(l, eq.l + shift);
    }
    const at = previewPlacement(anchor, { w: r - l, h: b - t }, stageViewport());
    setPos({ left: Math.round(at.left - (l - hr.left)), top: Math.round(at.top - (t - hr.top)) });
  }, [anchor]);

  if (!view) return null;
  const style = {
    left: pos?.left ?? 0, top: pos?.top ?? 0, visibility: pos ? undefined : 'hidden',
    '--ch': `${PREVIEW_CH}px`, '--cw': `${PREVIEW_CW}px`, '--ccw': `${PREVIEW_CCW}px`, '--plate-k': plateK,
  } as CSSProperties;
  const card = (map: MinionSkinMap, look: CardPlateLook | null | undefined): JSX.Element => (
    <MinionSkinContext.Provider value={map}>
      {look !== undefined
        ? <CardPlateContext.Provider value={look}><Card card={view} forceFull suppressPop plated /></CardPlateContext.Provider>
        : <Card card={view} forceFull suppressPop plated />}
    </MinionSkinContext.Provider>
  );
  return createPortal(
    equipped ? (
      <div ref={ref} className="colls-cardpreview pair" style={style} aria-hidden data-card-preview={cardId}>
        <div className="colls-cardpreview-slot">{card(skins, plate)}</div>
        <div ref={eqRef} className="colls-cardpreview-slot eq" style={{ marginLeft: eqAt.shift, '--eq-top': `${eqAt.top}px` } as CSSProperties}>
          <span className="colls-cardpreview-eqtag">Equipped</span>
          {card(eqSkins, equipped.plate)}
        </div>
      </div>
    ) : (
      <div ref={ref} className="colls-cardpreview" style={style} aria-hidden data-card-preview={cardId}>
        {card(skins, plate)}
      </div>
    ),
    stageHost(),
  );
});

/**
 * The same plated sample card, drawn IN PLACE (no portal, no placement) for the Collection's card-plate preview box
 * (owner 2026-11-06: "use impossible todd's card as the subject for the preview window"). `plate` null = the standard plate.
 */
export const InlinePlateCard = memo(function InlinePlateCard({ cardId, plate, art, bare = false }: {
  cardId: string; plate: CardPlateLook | null;
  /** A skin's art for the card, or undefined for its own. */
  art?: string;
  /** Show only the plate: the same card with everything but its plate hidden, so it is exactly the size it is on the card. */
  bare?: boolean;
}): JSX.Element | null {
  const def = CARD_INDEX[cardId];
  const view = useMemo(() => (def ? toView(def) : null), [def]);
  const plateK = useMemo(previewPlateK, []);
  const skins = useMemo<MinionSkinMap>(() => (art ? new Map([[cardId, art]]) : EMPTY_MAP), [cardId, art]);
  if (!view) return null;
  const style = { '--ch': `${PREVIEW_CH}px`, '--cw': `${PREVIEW_CW}px`, '--ccw': `${PREVIEW_CCW}px`, '--plate-k': plateK } as CSSProperties;
  return (
    <div className={bare ? 'colls-cardinline bare' : 'colls-cardinline'} style={style} aria-hidden data-card-preview={cardId}>
      <MinionSkinContext.Provider value={skins}>
        <CardPlateContext.Provider value={plate}><Card card={view} forceFull suppressPop plated /></CardPlateContext.Provider>
      </MinionSkinContext.Provider>
    </div>
  );
});
