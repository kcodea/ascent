import { memo, useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type SyntheticEvent } from 'react';
import { createPortal } from 'react-dom';
import { COSMETIC_CATEGORY_DEFS, RARITY_LABELS, cosmeticOf, type CosmeticDef, type PackLook } from '@game/progression';
import { previewAnnouncerPack, stopAnnouncerPreview } from '../../announcer';
import { HeroAttackPreview } from '../../heroBlast/HeroAttackPreview';
import { MenuMedal, type MenuMedalName } from '../../menuIcons';
import { HeroPortraitRing } from '../../portraitFrame/HeroPortraitRing';
import { stageHost } from '../../stage';
import { TitleBadge } from '../../titles/TitleBadge';
import { hasTitlePlate } from '../../titles/titleStyle';
import { FramePreview, LockGlyph, PLATE_SAMPLE_CARD, plateLookOf } from '../CollectionScreen';
import { InlinePlateCard } from '../SkinCardPreview';
import { announcerPackOf } from '../announcerPack';
import { skinTargetName } from '../collectionModel';
import { rewardPreview } from '../rewardPreview';
import { packArtFor } from '../packOpening/packArt';
import { rarityIconSrc } from '../packOpening/packRarity';
import { packContents } from './contentsModel';
import './packContents.css';

/**
 * A PACK'S CONTENTS (Mike 2026-11-30, R-PROG-PACK-24): everything the pack's guaranteed last card can be, lit when owned
 * and greyed out when not (docs/superpowers/specs/2026-11-30-pack-contents-design.md). A panel over the Pack Shop: the
 * list on the left (only it scrolls), the item under the pointer (or focused, or tapped) large on the right, previewed the
 * Collection's way: an item you do not own is only ever its greyed art (owner 2026-10-01: "do not allow preview if you do
 * not own the art"); an attack plays for anyone, and a press on an announcer plays a line.
 *
 * Off-screen tiles are skipped by `content-visibility` and their art loads lazily, so the 594 minion skins cost what is on
 * screen. The tiles are memoized and the hover is delegated, so pointing at one re-renders only the preview.
 * The shop owns Esc (`PackShop`), and is inert while this is up.
 */

/** The pointer rests this long on a tile before the preview changes, so a sweep across the list builds nothing. */
const HOVER_MS = 70;
/** The categories with no art of their own: their painted medallion stands in. */
const EMBLEM_MEDALS: Readonly<Record<string, MenuMedalName>> = { title: 'titles', hero_attack: 'attacks', announcer: 'announcers' };

const Tile = memo(function Tile({ item, owned }: { item: CosmeticDef; owned: boolean }): JSX.Element {
  const { art, emblem } = rewardPreview(item.id);
  const medal = emblem ? EMBLEM_MEDALS[emblem] : undefined;
  const target = skinTargetName(item);
  return (
    <button type="button" className={`pkc-tile r-${item.rarity}${owned ? ' owned' : ' missing'}${art ? ` art-${art.kind}` : ''}`} data-item={item.id}
            aria-label={`${item.name}${target ? `, for ${target}` : ''}, ${RARITY_LABELS[item.rarity]}, ${owned ? 'owned' : 'not owned'}`}>
      <span className="pkc-tile-art" aria-hidden>
        {art ? <img src={art.url} alt="" loading="lazy" decoding="sync" draggable={false} /> : medal ? <span className="pkc-tile-medal"><MenuMedal name={medal} /></span> : null}
      </span>
      <span className="pkc-tile-text">
        {target && <span className="pkc-tile-for">{target}</span>}
        <span className="pkc-tile-name">{hasTitlePlate(item.id) ? <TitleBadge item id={item.id} className="pkc-titleplate" /> : item.name}</span>
      </span>
      {!owned && <span className="pkc-tile-lock" aria-hidden><LockGlyph /></span>}
    </button>
  );
});

function Stage({ item, owned, reducedMotion }: { item: CosmeticDef; owned: boolean; reducedMotion: boolean }): JSX.Element | null {
  const { art } = rewardPreview(item.id);
  switch (item.category) {
    case 'hero_skin': return art && <HeroPortraitRing art={art.url} alt="" className="colls-heroring" />;
    case 'portrait_frame': return <FramePreview item={item} owned={owned} showDefault={false} bare={!owned} />;
    case 'card_plate': return <div className="pkc-card"><InlinePlateCard cardId={PLATE_SAMPLE_CARD} plate={plateLookOf(item)} bare={!owned} /></div>;
    case 'hero_attack': return <HeroAttackPreview key={item.id} style={typeof item.assets.style === 'string' ? item.assets.style : ''} reducedMotion={reducedMotion} embedded autoKey={item.id} />;
    case 'title': return <span className="pkc-title">{hasTitlePlate(item.id) ? <TitleBadge item id={item.id} className="pkc-titleplate" /> : item.name}</span>;
    case 'announcer': return <span className="pkc-voice"><MenuMedal name="announcers" /></span>;
    case 'minion_skin':
      if (owned && item.target && art) return <div className="pkc-card"><InlinePlateCard cardId={item.target.id} plate={null} art={art.url} /></div>;
      break;
    default:
  }
  return art && <img className={`pkc-art art-${art.kind}`} src={art.url} alt="" decoding="sync" draggable={false} />;
}

function Preview({ item, owned, reducedMotion }: { item: CosmeticDef; owned: boolean; reducedMotion: boolean }): JSX.Element {
  const target = skinTargetName(item);
  const voice = item.category === 'announcer';
  // an announcer's sample stops when you look at something else
  useEffect(() => (voice ? stopAnnouncerPreview : undefined), [voice, item]);
  const kind = item.category === 'hero_skin' ? 'Hero skin' : item.category === 'minion_skin' ? 'Minion skin' : COSMETIC_CATEGORY_DEFS[item.category].label.replace(/s$/, '');
  return (
    <aside className={`pkc-preview r-${item.rarity}${owned ? '' : ' missing'}`} aria-label="Preview">
      <div className="pkc-stage"><Stage item={item} owned={owned} reducedMotion={reducedMotion} /></div>
      <span className="pkc-kind">{kind}</span>
      <h3>{item.name}</h3>
      <span className="pkc-rarity">{RARITY_LABELS[item.rarity]}</span>
      {target && <span className="pkc-for">{`For ${target}`}</span>}
      {voice && <span className="pkc-for">Click it to hear a line</span>}
      <span className={`pkc-state${owned ? ' yes' : ''}`}>{owned ? 'Owned' : 'Not owned'}</span>
    </aside>
  );
}

export interface PackContentsProps {
  look: PackLook;
  owned: ReadonlySet<string>;
  reducedMotion: boolean;
  /** How far down the main menu's nav reaches (the panel stands under it, as the shop does). */
  navH?: number;
  onClose: () => void;
}

export function PackContents({ look, owned, reducedMotion, navH = 0, onClose }: PackContentsProps): JSX.Element {
  const c = useMemo(() => packContents(look, owned), [look, owned]);
  const [shownId, setShownId] = useState<string | null>(null);
  const shown = cosmeticOf(shownId) ?? c.sections[0]?.items[0] ?? null;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  /** A press that began on this panel: the right-click that OPENED it sends its `contextmenu` here too. */
  const pressedRef = useRef(false);
  const stop = useCallback((): void => { if (timer.current !== null) { clearTimeout(timer.current); timer.current = null; } }, []);
  useEffect(() => stop, [stop]);
  useEffect(() => { panelRef.current?.focus(); }, []);

  const idOf = (e: SyntheticEvent): string | null => (e.target instanceof Element ? e.target.closest<HTMLElement>('[data-item]')?.dataset.item ?? null : null);
  const onOver = (e: ReactPointerEvent): void => {
    if (e.pointerType === 'touch') return;
    stop();
    const id = idOf(e);
    if (id) timer.current = setTimeout(() => { timer.current = null; setShownId(id); }, HOVER_MS);
  };
  const onPick = (e: SyntheticEvent): void => {
    const id = idOf(e);
    if (!id) return;
    stop();
    setShownId(id);
    const item = cosmeticOf(id);
    if (e.type === 'click' && item?.category === 'announcer') previewAnnouncerPack(announcerPackOf(item));
  };

  const art = packArtFor(look);
  return createPortal(
    <div className={`pkc${reducedMotion ? ' pkc-still' : ''}`} style={{ paddingTop: navH + 24 }} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
         onPointerDown={() => { pressedRef.current = true; }} onContextMenu={(e) => { e.preventDefault(); if (pressedRef.current) onClose(); }}>
      <div className="pkc-panel" role="dialog" aria-modal="true" aria-label={`What ${look.name} can give`} tabIndex={-1} ref={panelRef}>
        <header className="pkc-head">
          <img className={`pkc-pack${art ? '' : ' pkc-medal'}`} src={art ?? rarityIconSrc(look.guaranteedFloor)} alt="" aria-hidden decoding="sync" draggable={false} />
          <div className="pkc-heading">
            <h2>{look.name}</h2>
            <p>{`What the last card can be.${c.higherToo ? ' It can also be a higher rarity.' : ''}`}</p>
          </div>
          <span className="pkc-total" data-testid="pkc-total"><b>{`${c.owned}/${c.total}`}</b> owned</span>
          <button type="button" className="pkc-x pressable" aria-label="Close" onClick={onClose}>✕</button>
        </header>
        <div className="pkc-body">
          <div className="pkc-scroll" onPointerOver={onOver} onPointerLeave={stop} onFocus={onPick} onClick={onPick}>
            {c.sections.map((s) => (
              <section key={s.key} className={s.rarity ? `r-${s.rarity}` : undefined} aria-label={`${s.label}, ${s.owned} of ${s.items.length} owned`}>
                <h3 className="pkc-sec"><span>{s.label}</span><b>{`${s.owned}/${s.items.length}`}</b></h3>
                <ul className="pkc-grid">
                  {s.items.map((item) => <li key={item.id}><Tile item={item} owned={owned.has(item.id)} /></li>)}
                </ul>
              </section>
            ))}
            {c.total === 0 && <p className="pkc-empty">Nothing in this pack yet</p>}
          </div>
          {shown && <Preview item={shown} owned={owned.has(shown.id)} reducedMotion={reducedMotion} />}
        </div>
      </div>
    </div>,
    stageHost(),
  );
}
