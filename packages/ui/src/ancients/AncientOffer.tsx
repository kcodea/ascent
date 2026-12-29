import { memo, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type Dispatch, type SetStateAction } from 'react';
import { createPortal } from 'react-dom';
import { ANCIENTS, ancientOfferCardIds, ancientOfferText, ancientPairingHeroId, type Action, type AncientId, type RunState } from '@game/sim';
import { Card, mdBold, type CardView } from '../Card';
import { useFitRefPopup, type RefPopupPos } from '../useFitRefPopup';
import { OfferBanner } from '../discoverEntrance/OfferBanner';
import { DiscoverPeekToggle } from '../discoverEntrance/DiscoverPeekToggle';
import { AncientCard } from './AncientCard';
import { playAwakenDemo, prefersReducedMotion, setAwakenStage, useAwakenCanvas, useAwakenStage, useGateDemo } from './ancientsFx';
import { pickTimeline, playPickSlam } from './ancientPickSlam';
import { lineArt } from './plateArt';
import { ancientColor, getAncientsConfig, revealStyleOf } from './ancientsConfig';
import { playCue } from './ancientsSound';
import { ancientRevealBurst, ancientRevealSpark } from './ancientsSmoke';
import { panelTimeline } from './panelClock';
import { fxSlowRate } from '../replay/replayRate';
import { playLook } from '../moveFx/moveFx';
import { ANCIENT_COLOUR } from '../moveFx/runeColour';
import { OFFER_HIT } from '../moveFx/runeLooks';
import { rectToStage, stageHost } from '../stage';
import '../discoverEntrance/discoverEntrance.css';
import './ancients.css';
import { ancientKey } from '../pings/pingKeys';
import { focusInAwakening, pickInAwakening } from './awakening/awakeningStage';
import { AWAKEN_TIMES, castOrder } from './awakening/show';

/**
 * THE ANCIENTS' REVEAL: its own emergence, not the standard Discover entrance (owner 2026-09-25: "make the discover
 * animation unique to the ancients in timing, sound and appearance"). Mounted by the awakening (`AncientGate`) on its
 * `reveal` beat, over the Discover view's backdrop:
 *   · the banner ("Choose an Ancient") pops in;
 *   · each Ancient REVEALS OUT OF ITS LIGHT (owner 2026-09-27: "if they revealed out of the spark"; the approved effect
 *     since 2026-12-28, R-FX-RUNE-LOOKS-01): wisps of its colour are drawn in, its picture settles into them, white hot,
 *     and lands with a soft well of light. The middle first, then the sides left → right. The older `seam` and `bloom`
 *     styles are still on the ✦ tuner (`revealStyle`);
 *   · the name, then the effect, after the card; a slow transform-only idle float.
 * ON THE AWAKENING CANVAS (R-ANCIENT-AWAKENING-01) the three stand as THRONES instead: the pictures are the canvas's, and
 * this lays the title, each name and effect, and one button per third of the screen over them. Same buttons, clicks,
 * preview, peek and pick.
 * A card takes its click only once every Ancient is present. WAAPI transform / opacity (and the seam style's one-shot
 * clip), scheduled up front; Pixi one-shots. Reduced motion: a plain fade, sounds kept.
 */
const DEMO_OFFER: AncientId[] = ['death', 'fortune', 'war'];

/** The idle float + hover dim dials, as the CSS reads them. */
function idleVars(): CSSProperties {
  const c = getAncientsConfig();
  return { '--anc-idle-px': String(c.idleFloat), '--anc-idle-ms': `${c.idleMs}ms`, '--anc-hover-dim': String(c.hoverDim) } as CSSProperties;
}

export const AncientOfferOverlay = memo(function AncientOfferOverlay({ held, run, dispatch, minimized = false, setMinimized, cardView }: {
  held: boolean; run: RunState; dispatch: (a: Action) => void;
  /** THE NAMED-CARD PREVIEW (R-ANCIENT-OFFER-PREVIEW-01): builds the LIVE view of a card an option names (Kindness ×
   *  Death: the Grave Invitation), shown beside the option on hover. Recruit hands over its own live chain
   *  (`conjuredView`), so the Gift reads here as it will in hand. Absent: no preview. */
  cardView?: (cardId: string, run: RunState) => CardView | null;
  /** PEEK (owner ask 2026-11-18, R-ANCIENT-PEEK-01): the pick is minimized so the board and Shop can be inspected.
   *  Recruit owns it (like `discoverMin`), so the stands and a replay follow it. */
  minimized?: boolean; setMinimized?: Dispatch<SetStateAction<boolean>>;
}) {
  const realOffer = run.ancientsEnabled ? run.ancients?.offer : undefined;
  const offerSeq = run.ancients?.offerSeq ?? 0;
  const stage = useAwakenStage();
  const canvasSeq = useAwakenCanvas();
  const demo = stage.seq < 0;
  const inReveal = (stage.stage === 'reveal' || stage.stage === 'settled') && (demo || stage.seq === offerSeq);
  // THE PICK (owner 2026-09-27): the reveal stays up while the awakening CLOSES, so the chosen card can fly into the
  // hero power and the rest fade with the backdrop. The run's offer is already gone by then, so the last one shown
  // is kept for its seq.
  const shown = useRef<{ seq: number; offer: AncientId[] } | null>(null);
  const gateDemo = useGateDemo();
  const live = demo ? (gateDemo?.offer.length ? gateDemo.offer : DEMO_OFFER) : realOffer;
  if (inReveal && live?.length) shown.current = { seq: stage.seq, offer: live };
  const closing = stage.stage === 'closing' && shown.current?.seq === stage.seq;
  const offer = closing ? shown.current!.offer : live;
  // Safety net: an awakening that never reaches its reveal (the hero power not on screen) still releases the offer.
  // Armed per OFFER (its seq), never per array: a watch screen gets a fresh copy of the run (a new `offer` array) on every
  // keyframe, and keying on the array restarted the timer each time, so the net never caught (R-SPECTATE-ANCIENT-01).
  const [timedOut, setTimedOut] = useState(0);
  const offerUp = !!realOffer?.length;
  useEffect(() => {
    if (!offerUp) return;
    const c = getAncientsConfig();
    const id = window.setTimeout(() => setTimedOut(offerSeq), 6000 + c.omenMs + panelTimeline(c).revealAt);
    return () => window.clearTimeout(id);
  }, [offerUp, offerSeq]);
  if (!offer?.length || held || run.phase !== 'recruit') return null;
  if (!inReveal && !closing && !(timedOut === offerSeq && !demo)) return null;
  // THE PEEK TOGGLE: the Discover's own button (same component, same contract: one spot for both states). Offered
  // once the reveal has SETTLED (the emergence swallows clicks, and peeking mid-reveal would hide it half-played),
  // never on a tuner demo or while the pick closes. While minimized the reveal stays MOUNTED and is only hidden
  // (`body.ancpeek`, ancients.css): unmounting would replay the whole emergence, sparks and sounds, on Return.
  // Not in Learn: its coached pick step parks the coach panel exactly where this button sits, and steers the pick.
  const settledHere = (stage.stage === 'settled' && stage.seq === offerSeq) || (timedOut === offerSeq && !inReveal);
  const peekable = !demo && !closing && !!realOffer?.length && settledHere && !!setMinimized && run.mode !== 'tutorial';
  const pairingHero = ancientPairingHeroId(run);
  // Built when a hover OPENS (never per render): the views are as live as the moment the player looks.
  const refsOf = (id: AncientId): CardView[] => (cardView
    ? ancientOfferCardIds(pairingHero, id).map((c) => cardView(c, run)).filter((v): v is CardView => v !== null)
    : []);
  const thrones = canvasSeq === stage.seq;
  const reveal = <Reveal key={`${stage.seq}:${thrones}`} thrones={thrones} gated={inReveal || closing} closing={closing} offer={offer} heroId={pairingHero} seq={demo ? stage.seq : offerSeq} refsOf={refsOf}
    onPick={(id, el) => {
      // The slam measures the card where it was clicked, before anything re-renders; the awakening then closes
      // (the backdrop fades) in the same render as the pick lands in the run.
      playCue('pickClick');
      playPickSlam(el as HTMLElement, id);
      if (thrones) pickInAwakening(id, pickTimeline().fade);
      if (inReveal) setAwakenStage('closing', stage.seq);
      if (demo) playAwakenDemo(id, pickTimeline().end + 3000); // a demo's hero power splits too, run untouched
      else dispatch({ type: 'pickAncient', id });
    }} />;
  return (
    <>
      {reveal}
      {peekable && (
        <DiscoverPeekToggle minimized={minimized} options={realOffer.length} noun="Ancients" className="anc-peek"
          onToggle={() => setMinimized((m) => !m)} />
      )}
    </>
  );
});

function Reveal({ thrones, gated, closing, offer: given, heroId, seq, onPick, refsOf }: { thrones: boolean; gated: boolean; closing: boolean; offer: AncientId[]; heroId: string; seq: number; onPick: (id: AncientId, el: Element) => void; refsOf: (id: AncientId) => CardView[] }): JSX.Element {
  // The canvas keeps the six in their own order, so the words and the buttons over it must stand in that order too
  // (R-ANCIENT-TARGET-01): the run offers its three in any order.
  const offer = thrones ? castOrder(given) : given;
  const rootRef = useRef<HTMLDivElement | null>(null);
  const anims = useRef<Animation[]>([]);
  const timers = useRef<number[]>([]);
  const [landed, setLanded] = useState<boolean[]>(() => offer.map(() => false));
  const [settled, setSettled] = useState(false);
  const picked = useRef<Element | null>(null);
  const style = revealStyleOf(getAncientsConfig().revealStyle);

  // THE NAMED-CARD PREVIEW (owner 2026-12-09: "kindness's ancients should showcase the gift when hovering on them as
  // an option"): an option whose text names a card floats that card beside it on hover, the same `.cardref` popup a
  // rune that grants a card uses (RuneCard). Opened from ONE layout read per hover; `useFitRefPopup` then re-places it
  // on its real size, so it flips left of the right-most option instead of running off screen.
  const [tip, setTip] = useState<(RefPopupPos & { views: CardView[] }) | null>(null);
  const tipTimer = useRef<number | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);
  useFitRefPopup(popRef, tip, setTip);
  const hideRefs = (): void => {
    if (tipTimer.current) { window.clearTimeout(tipTimer.current); tipTimer.current = null; }
    setTip(null);
  };
  const showRefs = (el: HTMLElement, id: AncientId): void => {
    hideRefs();
    if (closing || picked.current) return;
    const views = refsOf(id);
    if (!views.length) return;
    tipTimer.current = window.setTimeout(() => {
      const r = rectToStage(el.getBoundingClientRect()); // stage px (stage.ts): written as the popup's CSS left / top
      setTip({ left: r.right + 10, top: Math.max(6, r.top), origin: 'left', anchorLeft: r.left, anchorRight: r.right, prefTop: r.top, views });
    }, 220);
  };
  useEffect(() => () => { if (tipTimer.current) window.clearTimeout(tipTimer.current); }, []);

  // THE PICK: everything but the chosen card fades off with the backdrop (the card itself is collapsing, see
  // `ancientPickSlam.ts`). One-shot opacity.
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!closing || !root) return;
    const { fade } = pickTimeline();
    const going = [root.querySelector('.disc-ornate, .anc-title'), ...Array.from(root.querySelectorAll('.anc-card')).filter((el) => el !== picked.current)];
    for (const el of going) {
      if (el && typeof (el as HTMLElement).animate === 'function') (el as HTMLElement).animate([{ opacity: 1 }, { opacity: 0 }], { duration: fade, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'forwards' });
    }
  }, [closing]);

  // THE THRONES' HIGHLIGHT: the canvas lights the Ancient under the pointer and darkens the others. A pointer that was already
  // resting there when the choice opened sends no enter event, so ask once as each one lands.
  useEffect(() => {
    if (!thrones || picked.current) return;
    const i = Array.from(rootRef.current?.querySelectorAll('.anc-card') ?? []).findIndex((el) => el.matches(':hover'));
    if (i >= 0 && landed[i]) focusInAwakening(offer[i]!);
  }, [thrones, landed, offer.join()]);

  // Once per reveal (the component is keyed by the awakening's seq).
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const c = getAncientsConfig();
    const reduced = prefersReducedMotion();
    const push = (a: Animation | undefined | null): void => { if (a) anims.current.push(a); };
    const anim = (el: Element | null | undefined, k: Keyframe[], o: KeyframeAnimationOptions): void => {
      if (el && typeof (el as HTMLElement).animate === 'function') push((el as HTMLElement).animate(k, o));
    };
    const at = (ms: number, fn: () => void): void => { timers.current.push(window.setTimeout(fn, ms)); };
    const land = (i: number): void => setLanded((l) => l.map((v, k) => (k === i ? true : v)));
    const finish = (total: number): void => { at(total, () => { setSettled(true); setAwakenStage('settled', seq); }); };

    // THE THRONES: the words arrive on the canvas's own clock (its choice began with this beat).
    if (thrones) {
      const t0 = AWAKEN_TIMES.text - AWAKEN_TIMES.pick, slots = Array.from(root.querySelectorAll('.anc-slot'));
      anim(root.querySelector('.anc-title'), [
        { opacity: 0, transform: 'scale(0.7)' }, { opacity: 1, transform: 'scale(1.04)', offset: 0.7 }, { opacity: 1, transform: 'scale(1)' },
      ], { duration: 340, delay: t0 - 160, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)', fill: 'backwards' });
      slots.forEach((slot, i) => {
        anim(slot.querySelector('.anc-throne-words'), [{ opacity: 0, transform: 'translateY(24px)' }, { opacity: 1, transform: 'none' }],
          { duration: 320, delay: t0 + i * 90, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)', fill: 'backwards' });
        at(t0 + i * 90 + 200, () => land(i));
      });
      finish(AWAKEN_TIMES.done - AWAKEN_TIMES.pick);
      return () => { for (const t of timers.current) window.clearTimeout(t); for (const a of anims.current) a.cancel(); anims.current = []; };
    }

    // THE TITLE: "Choose an Ancient" pops in with the select screen (owner 2026-11-18: "have it pop in once the ancient
    // select moment occurs"). The panels carry no title of their own.
    const banner = root.querySelector<HTMLElement>('.disc-ornate');
    if (banner) {
      if (reduced) {
        anim(banner, [{ opacity: 0, transform: 'translateX(-50%) translateY(10px)' }, { opacity: 1, transform: 'translateX(-50%)' }], { duration: 400, easing: 'ease-out', fill: 'backwards' });
      } else {
        anim(banner, [
          { opacity: 0, transform: 'translateX(-50%) scale(0.6)' },
          { opacity: 1, transform: 'translateX(-50%) scale(1.1)', offset: 0.6 },
          { opacity: 1, transform: 'translateX(-50%)' },
        ], { duration: 340, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)', fill: 'backwards' });
      }
    }

    const slots = Array.from(root.querySelectorAll<HTMLElement>('.anc-slot'));
    // ONE layout read, at rest (nothing has moved yet): each Ancient's art centre, where its spark lights.
    const cores = slots.map((sl) => {
      const r = (sl.querySelector('.anc-art-frame') ?? sl).getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width };
    });

    if (reduced) {
      slots.forEach((slot, i) => {
        anim(slot.querySelector('.anc-card'), [{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: i * 120, fill: 'backwards' });
        playCue('cardReveal', i * 120, { rateMul: 1 - i * 0.07 });
        at(i * 120 + 260, () => land(i));
      });
      finish(slots.length * 120 + 260);
      return () => { for (const t of timers.current) window.clearTimeout(t); for (const a of anims.current) a.cancel(); anims.current = []; };
    }

    // THE NAME, THEN THE EFFECT, rising in once the card has resolved (so the art arrives alone and the words read in
    // order). Scheduled up front; `fill: backwards` holds them hidden.
    const textIn = (i: number, fromMs: number): void => {
      if (c.textInMs <= 0) return;
      const card = slots[i]?.querySelector('.anc-cardx');
      for (const [sel, off] of [['.anc-cardx-name', 0], ['.anc-cardx-rulebar', 60], ['.anc-cardx-rule', 90]] as const) {
        anim(card?.querySelector(sel), [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'translateY(0)' }],
          { duration: c.textInMs, delay: Math.max(0, fromMs + off), easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)', fill: 'backwards' });
      }
    };

    /**
     * ONE ANCIENT OUT OF ITS SPARK, the older two styles (the game's own is `revealInLight`) (owner 2026-09-27: "if they revealed out of the spark or something that may be
     * cool? i think the rise and slam in general is pretty bad"). From `t0`:
     *   SPARK    a crisp star-point of its colour lights where the card will stand; motes are drawn in and a faint ring
     *            contracts onto it (`ancient-reveal-spark`), the point tightening: the anticipation (`sparkMs`).
     *   BURST    it bursts: the pick's own ring (`ancient-pick-impact`) and the reveal's turbulent sparks
     *            (`ancient-slam-sparks`), in its colour, and the card appears OUT of the light, by the style:
     *              seam   the spark draws a vertical slash of light that opens like a seam, the card inside it;
     *              bloom  the spark swells into a disc of light filling the art, which resolves into the card;
     *            its art OVEREXPOSED first (a flood of its colour and white) and settling to normal (`overexposeMs`).
     *   TEXT     the name, then the effect.
     * Returns when the card is fully present (clickable).
     */
    const revealOne = (i: number, t0: number): number => {
      const slot = slots[i]!;
      const card = slot.querySelector<HTMLElement>('.anc-card');
      const spark = slot.querySelector<HTMLElement>('.anc-spark');
      const seam = slot.querySelector<HTMLElement>('.anc-seam');
      const col = ancientColor(offer[i]!);
      const core = cores[i]!;
      const burst = t0 + c.sparkMs;
      const M = Math.max(120, c.materialiseMs);
      const fit = Math.max(0.5, Math.min(2.5, core.w / 290));
      if (style === 'burst') return revealInLight(i, t0);
      at(t0, () => ancientRevealSpark(col, core, fit, c.sparkMs));
      at(burst, () => ancientRevealBurst(col, core, fit));
      // The point of light: in, tightening, then gone into the burst. ONE animation per element (two stacked one-shots
      // with `fill: backwards` let the later one's first frame show the spark before its time: spark pass 1).
      const grow = style === 'bloom';
      const out = grow ? 260 : 200;
      const S = Math.max(1, c.sparkMs), ST = S + out, so = (ms: number): number => Math.min(1, ms / ST);
      const sc = (k: number, r = 0): string => `translate(-50%, -50%) scale(${k}) rotate(${r}deg)`;
      anim(spark, grow
        ? [
          { offset: 0, opacity: 0, transform: sc(0.2), easing: 'cubic-bezier(0.3, 0, 0.5, 1)' },
          { offset: so(S * 0.3), opacity: 1, transform: sc(1), easing: 'cubic-bezier(0.5, 0, 0.8, 0.6)' },
          { offset: so(S), opacity: 1, transform: sc(4.2), easing: 'cubic-bezier(0.1, 0.7, 0.3, 1)' },
          { offset: 1, opacity: 0, transform: sc(5) },
        ]
        : [
          { offset: 0, opacity: 0, transform: sc(0.2, 0), easing: 'cubic-bezier(0.3, 0, 0.5, 1)' },
          { offset: so(S * 0.4), opacity: 1, transform: sc(1.15, 20), easing: 'cubic-bezier(0.3, 0, 0.5, 1)' },
          { offset: so(S), opacity: 1, transform: sc(0.7, 45), easing: 'cubic-bezier(0.1, 0.7, 0.3, 1)' },
          { offset: 1, opacity: 0, transform: sc(3, 45) },
        ], { duration: ST, delay: t0, fill: 'backwards' });
      // The card, out of the light.
      if (style === 'seam') {
        // The slash draws through the spark, then opens: the card is clipped to a widening vertical opening.
        const inMs = Math.round(S * 0.55), outMs = Math.round(M * 0.6), SE = inMs + outMs;
        anim(seam, [
          { offset: 0, opacity: 0, transform: 'translate(-50%, -50%) scale(1, 0)', easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' },
          { offset: inMs / SE, opacity: 1, transform: 'translate(-50%, -50%) scale(1, 1)', easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' },
          { offset: 1, opacity: 0, transform: 'translate(-50%, -50%) scale(14, 1)' },
        ], { duration: SE, delay: burst - inMs, fill: 'backwards' });
        anim(card, [
          { opacity: 1, clipPath: 'inset(0 50% 0 50% round 6%)' },
          { opacity: 1, clipPath: 'inset(0 0 0 0 round 6%)' },
        ], { duration: Math.round(M * 0.75), delay: burst, easing: 'cubic-bezier(0.2, 0.8, 0.25, 1)', fill: 'backwards' });
      } else {
        anim(card, [
          { opacity: 0, transform: 'scale(0.97)' },
          { opacity: 1, transform: 'scale(1)', offset: 0.45 },
          { opacity: 1, transform: 'scale(1)' },
        ], { duration: M, delay: burst - 40, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)', fill: 'backwards' });
      }
      // OVEREXPOSED, then settling: a flood of its colour and white over the art, held a moment, resolving away.
      if (c.landFlash > 0) {
        anim(slot.querySelector('.anc-land-flash'), [
          { opacity: c.landFlash },
          { opacity: c.landFlash, offset: 0.18 },
          { opacity: 0 },
        ], { duration: c.overexposeMs, delay: burst, easing: 'cubic-bezier(0.3, 0, 0.3, 1)', fill: 'backwards' });
      }
      textIn(i, burst + Math.round(M * 0.55));
      at(burst + M, () => land(i));
      return burst + M;
    };

    /** The one the game uses (R-FX-RUNE-LOOKS-01): light in its own colour is drawn in, the picture settles into it, and it lands. The
     *  effect moves the picture itself (`ancient-pick`); the card is only kept from sight until then. */
    function revealInLight(i: number, t0: number): number {
      const core = cores[i]!, land0 = t0 + OFFER_HIT;
      at(t0, () => { playLook('ancient-pick', { to: [core], colour: ANCIENT_COLOUR[offer[i]!], speed: fxSlowRate() || 1 }); });
      anim(slots[i]!.querySelector('.anc-card'), [{ opacity: 0 }, { opacity: 0 }], { duration: t0 + 240, fill: 'backwards' });
      textIn(i, land0);
      at(land0 + 60, () => land(i));
      return land0 + 60;
    }

    // THE ORDER: the middle first (the eye is already at the centre, under the title), then the sides left → right, a
    // short stagger apart, so the eye sweeps outward in reading order.
    const mid = Math.floor((slots.length - 1) / 2);
    const midT0 = Math.max(0, c.revealDelayMs);
    let end = revealOne(mid, midT0);
    const sideT0 = midT0 + c.sparkMs + Math.max(0, c.sideDelayMs);
    let k = 0;
    slots.forEach((_, i) => { if (i !== mid) end = Math.max(end, revealOne(i, sideT0 + k++ * Math.max(0, c.sideStaggerMs))); });
    // THE SOUND OF A MAGIC REVEAL, not a slam (owner 2026-09-27: "the sounds can be replaced with something a bit less
    // BOOMING since it's more of a magic reveal"): a rising glow as each spark gathers (`revealSpark`) and a bright
    // sheen as it blooms (`cardReveal`). The middle has its own pair; the two sides SHARE one of each, pitched up a
    // touch, so three reveals never stack three sounds.
    playCue('revealSpark', midT0);
    playCue('cardReveal', Math.max(0, midT0 + c.sparkMs - 20));
    if (slots.length > 1) {
      playCue('revealSpark', sideT0, { rateMul: 1.08 });
      playCue('cardReveal', Math.max(0, sideT0 + c.sparkMs - 20), { rateMul: 1.12 });
    }
    finish(end);
    return () => { for (const t of timers.current) window.clearTimeout(t); for (const a of anims.current) a.cancel(); anims.current = []; };
  }, []);

  return (
    <div ref={rootRef} className={`discover-ov dce disc-look anc-offer rs-${style}${thrones ? ' thrones' : ''}${gated ? ' gated' : ''}${settled ? ' settled' : ''}${closing ? ' closing' : ''}`} role="dialog" aria-label="Choose an Ancient"
      style={idleVars()}
      onPointerDownCapture={(e) => {
        // No click-to-skip (owner 2026-09-26): a click during the emergence is swallowed and the reveal plays through.
        if (!settled) { e.stopPropagation(); e.preventDefault(); }
      }}>
      <div className="disc-panel">
        {thrones
          ? <div className="anc-title" role="heading" aria-level={2}>Choose an Ancient</div>
          : <OfferBanner title="Choose an Ancient" />}
        <div className="disc-cards anc-cards">
          {offer.map((id, i) => (
            <div className="disc-slot anc-slot" key={id} style={{ '--anc-c': ancientColor(id) } as CSSProperties} data-ping={ancientKey(id, given.indexOf(id))}>
              <button type="button" className="anc-card" disabled={!landed[i]}
                aria-label={`${ANCIENTS[id].name}: ${ancientOfferText(heroId, id).replace(/\*\*/g, '')}`}
                onMouseEnter={(e) => { if (landed[i]) { showRefs(e.currentTarget, id); if (thrones) focusInAwakening(id); } }}
                onMouseLeave={() => { hideRefs(); if (thrones) focusInAwakening(null); }}
                onFocus={(e) => { if (thrones && e.currentTarget.matches(':focus-visible')) focusInAwakening(id); }}
                onBlur={() => { if (thrones) focusInAwakening(null); }}
                onClick={(e) => { if (landed[i] && !closing && !picked.current) { picked.current = e.currentTarget; hideRefs(); onPick(id, e.currentTarget); } }}>
                {thrones ? (
                  <>
                    <span className="anc-art-frame" aria-hidden="true" />{/* where the picked one gathers to a point: its face */}
                    <span className="anc-throne-words">
                      <span className="anc-cardx-name">{ANCIENTS[id].name}</span>
                      <span className="anc-cardx-rulebar" style={lineArt(id)} aria-hidden="true" />
                      <span className="anc-cardx-rule"><span dangerouslySetInnerHTML={{ __html: mdBold(ancientOfferText(heroId, id)) }} /></span>
                    </span>
                  </>
                ) : <AncientCard id={id} heroId={heroId} />}
                {/* The overexposure: inside the card, so it rides the card's own motion. */}
                {!thrones && <span className="anc-land-flash" aria-hidden="true" />}
              </button>
              {!thrones && <span className="anc-spark" aria-hidden="true" />}
              {style === 'seam' && <span className="anc-seam" aria-hidden="true" />}
            </div>
          ))}
        </div>
      </div>
      {tip && !closing && createPortal(
        <div className="cardref questref anc-ref offbook" ref={popRef} style={{ left: tip.left, top: tip.top } as CSSProperties}>
          <div className="cardref-shadow"><div className="cardref-inner" style={{ transformOrigin: `${tip.origin} center` } as CSSProperties}>
            {tip.views.map((v, i) => <Card key={`${v.cardId ?? i}-${i}`} card={v} forceFull suppressPop plated />)}
          </div></div>
        </div>,
        stageHost(),
      )}
    </div>
  );
}
