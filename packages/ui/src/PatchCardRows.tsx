/**
 * The cards under one patch note, and the old and new card side by side on hover (R-PATCHNOTES-CARDS-01; owner, Mike and
 * Suulomade 2026-12-29). Numbers: green for a buff, red for a nerf. Rules text: "Old" and "New", the changed words bold.
 */
import { memo, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { RUNE_INDEX } from '@game/content';
import type { RuneDef } from '@game/core';
import { Card, mdBold, type CardView } from './Card';
import { RuneCard } from './RuneCard';
import { PREVIEW_CCW, PREVIEW_CH, paintedBox, previewPlateK } from './progression/SkinCardPreview';
import { rectToStage, stageHost, stageViewport } from './stage';
import { markChanged } from './patchTextDiff';
import { PATCH_FILTERS, before, textChange, valueChanges, type PatchCard, type PatchCardChange, type PatchFilter } from './patchCards';
import { sfx } from './sfx';
import './patchCards.css';

const drawn = (k: PatchCard['k']): boolean => k === 'minion' || k === 'spell' || k === 'rune';

function cardView(c: PatchCard, old: PatchCard | null, gilded: boolean): CardView {
  const mul = gilded ? 2 : 1, text = gilded ? (c.g ?? c.x) : c.x, from = old && (gilded ? (old.g ?? old.x) : old.x);
  return {
    name: c.n, cardId: c.id, tribe: c.t ?? 'neutral', tribe2: c.t2, universalTribe: c.all, attack: (c.a ?? 0) * mul, health: (c.h ?? 0) * mul,
    keywords: c.kw ?? [], text, goldenText: text, golden: gilded, tier: c.tier, spell: c.k === 'spell', cost: c.cost,
    baseAttack: (old?.a ?? c.a ?? 0) * mul, baseHealth: (old?.h ?? c.h ?? 0) * mul,
    ...(from && from !== text ? { textBefore: from } : {}),
  };
}
const noop = (): void => {};
function Face({ card, old, gilded }: { card: PatchCard; old: PatchCard | null; gilded: boolean }): JSX.Element {
  if (card.k !== 'rune') return <Card card={cardView(card, old, gilded)} forceFull suppressPop plated noReveal />;
  const live = RUNE_INDEX[card.id];
  const rune = { ...(live ?? { reward: {} }), id: card.id, name: card.n, cost: card.cost ?? 0, text: card.x, epic: card.epic } as RuneDef;
  return <RuneCard rune={rune} affordable onBuy={noop} textBefore={old && old.x !== card.x ? old.x : undefined} />;
}
const turnOf = (c: PatchCardChange, label: string): string => valueChanges(c).find((v) => v.label === label)?.turn ?? '';

/** The pair, placed once per hover at the right of the screen, level with its row, so the names stay readable.
 *  `clear` = the right edge of the update window it was opened from: the pair starts past it where the screen has room. */
const Pair = memo(function Pair({ change, top, clear }: { change: PatchCardChange; top: number; clear: number }): JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const plateK = useMemo(previewPlateK, []);
  const k = document.documentElement.hasAttribute('data-touch-small') ? 1.6 : 1; // a phone needs bigger cards to read
  const old = before(change), gilded = textChange(change)?.gilded ?? false;
  useLayoutEffect(() => {
    const host = ref.current;
    if (!host) return;
    const at = rectToStage(host.getBoundingClientRect()), b = paintedBox(host) ?? { l: at.left, t: at.top, r: at.right, b: at.bottom }, vp = stageViewport();
    const w = b.r - b.l, h = b.b - b.t, left = Math.max(8, Math.min(vp.w - w - 28, Math.max((vp.w - w) / 2 + vp.w * 0.24, clear + 16))), y = Math.max(40, Math.min(top - h / 2, vp.h - h - 24));
    setPos({ left: Math.round(left - (b.l - at.left)), top: Math.round(y - (b.t - at.top)) });
  }, [top, clear]);
  const style = { left: pos?.left ?? 0, top: pos?.top ?? 0, visibility: pos ? undefined : 'hidden', '--ch': `${PREVIEW_CH}px`, '--cw': `${Math.round(PREVIEW_CH * 0.752)}px`, '--ccw': `${PREVIEW_CCW}px`, '--k': k, '--plate-k': plateK } as CSSProperties;
  return createPortal(
    <div ref={ref} className={`pnpair${change.now.k === 'rune' ? ' runes' : ''}`} style={style} aria-hidden>
      {old && <div className="pnpair-card"><span className="pnpair-tag">Old</span><Face card={old} old={null} gilded={gilded} /></div>}
      <div className="pnpair-card" data-tier={turnOf(change, 'Tier')} data-cost={turnOf(change, 'Cost')}><span className="pnpair-tag new">New</span><Face card={change.now} old={old} gilded={gilded} /></div>
    </div>,
    stageHost(),
  );
});

function Row({ change, detailed }: { change: PatchCardChange; detailed: boolean }): JSX.Element {
  const [top, setTop] = useState<number | null>(null);
  const clear = useRef(0);
  const touch = useRef(false);
  const { now } = change, values = valueChanges(change), text = textChange(change), can = drawn(now.k);
  const open = (el: Element): void => {
    const r = rectToStage(el.getBoundingClientRect()), win = el.closest('.updpanel');
    clear.current = win ? rectToStage(win.getBoundingClientRect()).right : 0;
    setTop(r.top + r.height / 2);
  };
  const on = can ? {
    tabIndex: 0,
    onPointerEnter: (e: PointerEvent) => { touch.current = e.pointerType === 'touch'; if (!touch.current) open(e.currentTarget); },
    onPointerLeave: () => { if (!touch.current) setTop(null); },
    onClick: (e: { currentTarget: Element }) => { if (touch.current) { if (top === null) open(e.currentTarget); else setTop(null); } },
    onKeyDown: (e: KeyboardEvent) => { if (e.key === 'Enter') open(e.currentTarget); },
    onBlur: () => setTop(null),
  } : {};
  const newText = text && markChanged(mdBold(text.to), mdBold(text.from));
  return (
    <li className={`pncard${can ? ' can' : ''}${top !== null ? ' on' : ''}`} {...on}>
      <span className="pncard-name">{now.n}</span>
      {!change.was && <span className="pncard-newtag">New</span>}
      {values.map((v) => (
        <span key={v.label} className="pncard-val">{v.label} {v.from} <i aria-hidden="true">→</i><span className="pnsr"> to </span> <b data-turn={v.turn}>{v.to}</b></span>
      ))}
      {!detailed && text && <span className="pncard-val">{text.gilded ? 'Gilded text changed' : 'Text changed'}</span>}
      {detailed && text && (
        <span className="pncard-text">
          <span><em>{text.gilded ? 'Old Gilded' : 'Old'}</em><span dangerouslySetInnerHTML={{ __html: mdBold(text.from) }} /></span>
          <span className="new"><em>{text.gilded ? 'New Gilded' : 'New'}</em><span dangerouslySetInnerHTML={{ __html: newText! }} /></span>
        </span>
      )}
      {detailed && !change.was && <span className="pncard-text"><span className="new"><span dangerouslySetInnerHTML={{ __html: mdBold(now.x) }} /></span></span>}
      {top !== null && <Pair change={change} top={top} clear={clear.current} />}
    </li>
  );
}
export function PatchCardRows({ cards, detailed }: { cards: readonly PatchCardChange[]; detailed: boolean }): JSX.Element {
  return <ul className="pncards">{cards.map((c) => <Row key={`${c.now.k}:${c.now.id}`} change={c} detailed={detailed} />)}</ul>;
}
/** The Game tab's parts: units, spells, runes, heroes, Ancients. */
export function PatchFilterBar({ value, onPick }: { value: PatchFilter; onPick: (f: PatchFilter) => void }): JSX.Element {
  return (
    <div className="pnfilters" role="group" aria-label="Show">
      {PATCH_FILTERS.map(([f, label]) => (
        <button key={f} type="button" className={`pnfilter${f === value ? ' on' : ''}`} aria-pressed={f === value} onClick={() => { sfx.tick(); onPick(f); }}>{label}</button>
      ))}
    </div>
  );
}
