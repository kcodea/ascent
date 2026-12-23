import { useCallback, useMemo, useState, type CSSProperties, type FocusEvent, type PointerEvent as ReactPointerEvent } from 'react';
import './rossler.css';
import { createPortal } from 'react-dom';
import { ROSSLER_FACES, ROSSLER_FACE_NAME, rosslerFaceId, rosslerFaceText, type RosslerFace, type RosslerLive, type RunState } from '@game/sim';
import { heroPowerArt } from '../art';
import { mdBold } from '../Card';
import { TipPanel } from '../TipPanel';
import { rectToStage, stageHost, stageViewport } from '../stage';

/**
 * ROSSLER's FACES ON SCREEN (owner 2026-12-03: "underline handsome/intelligent/charming and have mouseover functionality
 * that shows each in a pop up. this needs to work in hero select too. in game, use the ancient scroll style over so when
 * moused over it shows one option with the 3 pips below, scrolling to go through them.").
 *
 *  · `RosslerRuleText`  renders power text with the three face words as underlined hover terms. Hovering (or focusing)
 *    one opens the shared tooltip skin (`TipPanel`, `.atip`) with that face's art, name and LIVE text. One rect read per
 *    open, never per frame. The surfaces a pointer can reach use it (Hero Select, the
 *    Compendium, a foe's power tip, the scout card, a seat's power).
 *
 * His power's own in-game hover is the standard hero tip, like every hero's (owner 2026-12-22, R-HERO-ROSSLER-TIP-01).
 */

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
