import { memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type FocusEvent, type PointerEvent as ReactPointerEvent } from 'react';
import './rossler.css';
import { createPortal } from 'react-dom';
import { ROSSLER_FACES, ROSSLER_FACE_NAME, rosslerFaceId, rosslerFaceText, type RosslerFace, type RosslerLive, type RunState } from '@game/sim';
import { heroPowerArt } from '../art';
import { mdBold } from '../Card';
import { TipPanel } from '../TipPanel';
import { PagedPreview, usePageCycler, type PreviewAnchor } from '../ancients/PagedPreview';
import { prefersReducedMotion } from '../ancients/ancientsFx';
import { getAncientsConfig } from '../ancients/ancientsConfig';
import { rectToStage, stageHost, stageViewport } from '../stage';

/**
 * ROSSLER's FACES ON SCREEN (owner 2026-12-03: "underline handsome/intelligent/charming and have mouseover functionality
 * that shows each in a pop up. this needs to work in hero select too. in game, use the ancient scroll style over so when
 * moused over it shows one option with the 3 pips below, scrolling to go through them.").
 *
 *  · `RosslerRuleText`  renders power text with the three face words as underlined hover terms. Hovering (or focusing)
 *    one opens the shared tooltip skin (`TipPanel`, `.atip`) with that face's art, name and LIVE text. One rect read per
 *    open, never per frame. Every surface that prints his power text uses it (the panel's hover card, Hero Select, the
 *    Compendium, a foe's power tip, the scout card, a seat's power).
 *  · `RosslerPowerPreview`  the in-game hover on his power button: the Ancients preview's own paged card
 *    (`PagedPreview`), ONE face at a time with three dots and the wheel, before the pick; the picked face alone after.
 */

/** The faces' accent (his art's gold), the `--anc-c` the shared card frame reads. */
const ROSSLER_GOLD = '#e8b23a';

/** One face as a card, in the Ancients card frame: its art, its name, its live text. */
export const RosslerFaceCard = memo(function RosslerFaceCard({ face, run, live, tag }: { face: RosslerFace; run?: Pick<RunState, 'firstShopSpellThisTurnId'>; live?: RosslerLive; tag?: string }) {
  const art = heroPowerArt(rosslerFaceId(face)) ?? heroPowerArt('rossler');
  return (
    <div className="anc-cardx rs-facecard" data-rs-face={face} style={{ '--anc-c': ROSSLER_GOLD } as CSSProperties}>
      <div className="anc-art-frame">
        {art && <img decoding="sync" className="anc-art" src={art} alt="" aria-hidden="true" draggable={false} />}
        <span className="anc-glint" aria-hidden="true" />
      </div>
      <div className="anc-cardx-name">{ROSSLER_FACE_NAME[face]}{tag && <span className="anc-cardx-tag">{tag}</span>}</div>
      <span className="anc-cardx-rulebar" aria-hidden="true" />
      <div className="anc-cardx-rule"><span dangerouslySetInnerHTML={{ __html: mdBold(rosslerFaceText(face, run, live)) }} /></div>
    </div>
  );
});

const FACE_BY_NAME: Record<string, RosslerFace> = Object.fromEntries(ROSSLER_FACES.map((f) => [ROSSLER_FACE_NAME[f], f]));

/** Mark the three face words in rendered power HTML (`mdBold` prints them as `<b>Handsome</b>`) as hover terms. A
 *  focusable span so the keyboard reaches it; no native `title=` tooltip; no cursor of its own (the game paints it). */
export function rosslerTermsHtml(html: string): string {
  return html.replace(/<b>(Handsome|Intelligent|Charming)<\/b>/g, (_m, name: string) => `<b class="rs-term" data-rs-face="${FACE_BY_NAME[name]}" tabindex="0">${name}</b>`);
}

interface TermPop { face: RosslerFace; left: number; top: number; below: boolean }

/** The hover-term pop-up state for a container whose HTML carries `.rs-term` spans (event delegation, so the HTML can
 *  stay `dangerouslySetInnerHTML`). */
function useTermPop(): {
  pop: TermPop | null;
  handlers: { onPointerOver: (e: ReactPointerEvent) => void; onPointerOut: (e: ReactPointerEvent) => void; onFocus: (e: FocusEvent) => void; onBlur: (e: FocusEvent) => void };
} {
  const [pop, setPop] = useState<TermPop | null>(null);
  const openOn = useCallback((t: EventTarget | null) => {
    const el = t instanceof Element ? t.closest('.rs-term') : null;
    const face = el?.getAttribute('data-rs-face') as RosslerFace | null;
    if (!el || !face || !ROSSLER_FACES.includes(face)) return false;
    const r = rectToStage(el.getBoundingClientRect()); // ONE read per open
    const vp = stageViewport();
    const below = r.top < 260;
    const left = Math.max(12, Math.min(r.left + r.width / 2 - 130, vp.w - 272));
    setPop((p) => (p && p.face === face ? p : { face, left, top: below ? r.bottom + 8 : r.top - 8, below }));
    return true;
  }, []);
  const close = useCallback((t: EventTarget | null) => {
    if (t instanceof Element && t.closest('.rs-term')) setPop(null);
  }, []);
  return {
    pop,
    handlers: {
      onPointerOver: (e) => { openOn(e.target); },
      onPointerOut: (e) => { close(e.target); },
      onFocus: (e) => { openOn(e.target); },
      onBlur: (e) => { close(e.target); },
    },
  };
}

/** The face pop-up: the shared tooltip skin, with the face's art, name and live text. Portalled to the stage. */
function FacePop({ pop, run, live }: { pop: TermPop; run?: Pick<RunState, 'firstShopSpellThisTurnId'>; live?: RosslerLive }): JSX.Element {
  const art = heroPowerArt(rosslerFaceId(pop.face));
  return createPortal(
    <div className={`rs-facepop${pop.below ? ' below' : ''}`} style={{ left: pop.left, top: pop.top } as CSSProperties} data-rs-pop={pop.face}>
      <TipPanel title={ROSSLER_FACE_NAME[pop.face]} icon={art ? <img decoding="sync" src={art} alt="" draggable={false} /> : undefined}>
        {art && <img decoding="sync" className="rs-facepop-art" src={art} alt="" aria-hidden="true" draggable={false} />}
        <span dangerouslySetInnerHTML={{ __html: mdBold(rosslerFaceText(pop.face, run, live)) }} />
      </TipPanel>
    </div>,
    stageHost(),
  );
}

/**
 * Power rules text with Rossler's face words as hover terms. `text` is the raw (`**bold**`) rule text. For any hero but
 * Rossler it renders exactly what `mdBold` did. `run` / `live` make the pop-up's text live (absent: the printed text).
 */
export function RosslerRuleText({ text, className, run, live, as = 'span', terms = true }: {
  text: string; className?: string; run?: Pick<RunState, 'firstShopSpellThisTurnId'>; live?: RosslerLive; as?: 'span' | 'p' | 'div'; terms?: boolean;
}): JSX.Element {
  const html = useMemo(() => (terms ? rosslerTermsHtml(mdBold(text)) : mdBold(text)), [text, terms]);
  const { pop, handlers } = useTermPop();
  const Tag = as;
  return (
    <>
      <Tag className={className} dangerouslySetInnerHTML={{ __html: html }} {...(terms ? handlers : {})} />
      {pop && <FacePop pop={pop} run={run} live={live} />}
    </>
  );
}

/**
 * THE IN-GAME HOVER on Rossler's power button: before the pick, the Ancients preview's paged card with all three faces
 * (one at a time, three dots, the wheel), headed by the Choose One summary (its face words are hover terms too); after
 * the pick, the picked face alone, no dots. Spectators see the same (it reads the run on screen). It listens on
 * `targetRef` (the power button): open on pointer enter / focus, one rect read per open, a short grace to cross to the
 * card, and the wheel pages while the card is open.
 */
export function RosslerPowerPreview({ run, summary, live, targetRef }: { run: RunState; summary: string; live?: RosslerLive; targetRef: React.RefObject<HTMLElement | null> }): JSX.Element | null {
  const picked = run.rosslerFace;
  const faces = useMemo<readonly RosslerFace[]>(() => (picked ? [picked] : ROSSLER_FACES), [picked]);
  const cycler = usePageCycler(faces.length, 0);
  const pages = useMemo(() => faces.map((f) => ({
    key: f, label: ROSSLER_FACE_NAME[f], color: ROSSLER_GOLD,
    node: <RosslerFaceCard face={f} run={run} live={live} tag={picked ? 'yours' : undefined} />,
  })), [faces, run, live, picked]);
  const [anchor, setAnchor] = useState<PreviewAnchor | null>(null);
  const [leaving, setLeaving] = useState(false);
  const closeTimer = useRef(0);
  const goneTimer = useRef(0);
  const cancelLeave = useCallback(() => { window.clearTimeout(closeTimer.current); window.clearTimeout(goneTimer.current); setLeaving(false); }, []);
  const open = useCallback(() => {
    cancelLeave();
    const sr = targetRef.current?.getBoundingClientRect(); // ONE read per open
    const r = sr && rectToStage(sr);
    if (r) setAnchor((a) => a ?? { left: r.left, top: r.top, right: r.right, bottom: r.bottom });
  }, [cancelLeave, targetRef]);
  const leave = useCallback(() => {
    window.clearTimeout(closeTimer.current);
    window.clearTimeout(goneTimer.current);
    const c = getAncientsConfig();
    closeTimer.current = window.setTimeout(() => {
      setLeaving(true);
      goneTimer.current = window.setTimeout(() => { setAnchor(null); setLeaving(false); }, prefersReducedMotion() ? 80 : c.pvOutMs);
    }, c.pvGraceMs);
  }, []);
  const stepRef = useRef(cycler.step);
  stepRef.current = cycler.step;
  useEffect(() => {
    const el = targetRef.current;
    if (!el) return undefined;
    let last = 0;
    const onWheel = (e: WheelEvent): void => {
      const d = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      const now = performance.now();
      if (Math.abs(d) < 1 || now - last < 140) return;
      last = now;
      stepRef.current(d > 0 ? 1 : -1);
    };
    el.addEventListener('pointerenter', open);
    el.addEventListener('pointerleave', leave);
    el.addEventListener('focus', open);
    el.addEventListener('blur', leave);
    el.addEventListener('wheel', onWheel, { passive: true });
    return () => {
      el.removeEventListener('pointerenter', open);
      el.removeEventListener('pointerleave', leave);
      el.removeEventListener('focus', open);
      el.removeEventListener('blur', leave);
      el.removeEventListener('wheel', onWheel);
    };
  }, [targetRef, open, leave]);
  useEffect(() => () => { window.clearTimeout(closeTimer.current); window.clearTimeout(goneTimer.current); }, []);
  if (!anchor) return null;
  const cfg = getAncientsConfig();
  return (
    <PagedPreview pages={pages} kicker={picked ? 'Your choice' : 'Choose One on turn 4'} hint="scroll to browse"
      header={<div className="rs-pv-summary"><RosslerRuleText text={summary} run={run} live={live} /></div>}
      ariaLabel="The Light" dotsLabel="Browse the three choices" prevLabel="Previous choice" nextLabel="Next choice"
      anchor={anchor} leaving={leaving} inMs={cfg.pvInMs} outMs={cfg.pvOutMs} index={cycler.index} dir={cycler.dir} step={cycler.step} go={cycler.go}
      onWheel={cycler.onWheel} onPointerEnter={cancelLeave} onPointerLeave={leave} measureKey={picked ?? 'all'} className="rs-pv" />
  );
}
