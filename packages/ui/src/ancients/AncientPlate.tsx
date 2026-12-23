import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { ANCIENTS, type RunState } from '@game/sim';
import { useGame } from '../store';
import { sfx } from '../sfx';
import { AncientPreview, useAncientCycler, type PreviewAnchor } from './AncientPreview';
import { ancientVars, getAncientsConfig } from './ancientsConfig';
import { markRingSettled, peekPickRelease, prefersReducedMotion, tickAllowed } from './ancientsFx';
import { plateArt } from './plateArt';
import { sameAncientRun, useAncCfg } from './AncientMeter';
import { rectToStage } from '../stage';
import './ancientPlate.css';

/**
 * THE ANCIENT PLATE (owner 2026-12-22, R-ANCIENT-PLATE-01: "I like the ancient plate the most. Build that"). The bronze
 * plate cast into the table frame under the bottom rail, beside the hero power. It replaces the ring around the hero
 * power and the "Ancients 7/16" pill.
 *
 * ── What it shows ─────────────────────────────────────────────────────────────────────────────────────────────
 * The SIM owns the number (`run.ancients.points` of `run.ancients.cost`); this only PRESENTS it, lagging the real value
 * so each gain reads:
 *  · a Refresh's point pours in as the Refresh happens;
 *  · a fight's points pour in on the return to the Shop, AFTER the wipe (the shown value waits for the curtain);
 *  · one point short, the socket's rim warms;
 *  · at full the rim lights, and only then may the offer rise (`markRingSettled`);
 *  · after the pick the Ancient's own colour pours in at the slam's release, and the window names the Ancient.
 *
 * ── Where it sits ─────────────────────────────────────────────────────────────────────────────────────────────
 * On the BOARD ART, not on the hero-power button: `ancientPlate.css` places it by fractions of the painted board (the
 * `HandMeter` way), so it stays cast into the frame at every window size, zoom and phone. It is drawn inside
 * `.statusbar`, so it shows and hides with the hero cluster and sits under the units and the hand.
 *
 * ── Performance ───────────────────────────────────────────────────────────────────────────────────────────────
 * Ready-made pictures that only slide (`transform`) and fade (`opacity`). The window is a hole cut in the plate's own
 * picture, so there is no mask and no filter. One layout read per panel open.
 */

/** A big hand lies over the plate. From eight cards the words step aside into the gap the cards leave (`data-hand`, the
 *  seats in ancientPlate.css); below that the hand never reaches them. */
const handSeat = (run: RunState): number | undefined => (run.hand.length >= 8 ? Math.min(10, run.hand.length) : undefined);

/** The liquid's slide for `frac` filled, in % of its own width. The strip is `STRIP` units long over a `WELL` wide window;
 *  its bright front edge stops exactly on the fraction, and past the window's end when full. */
const WELL = 156.5, STRIP = 170.5;
export const liquidX = (frac: number): string =>
  `${(frac >= 1 ? 0 : -((STRIP - 2.5 - WELL * Math.max(0, frac)) / STRIP) * 100).toFixed(2)}%`;

/** "A Refresh gives 1. A fight gives 2.", from the run's own numbers. */
export function plateRule(refresh: number, combat: number): string {
  return [refresh > 0 && `A Refresh gives ${refresh}.`, combat > 0 && `A fight gives ${combat}.`].filter(Boolean).join(' ');
}

/** `borrowed`: a Duos teammate's run, shown while their board fights. It shows their value as it stands: no pour, no sound. */
export const AncientPlate = memo(function AncientPlate({ run, borrowed = false }: { run: RunState; borrowed?: boolean }) {
  const anc = run.ancientsEnabled ? run.ancients : undefined;
  const cfg = useAncCfg();
  const wipeIdle = useGame((s) => s.wipeIdle);
  const combatStaged = useGame((s) => s.combatStaged);
  const btnRef = useRef<HTMLButtonElement | null>(null);

  const total = Math.max(1, anc?.cost ?? 1);
  const target = anc ? (anc.picked ? total : anc.points) : 0;
  const [held, setShown] = useState(target);
  const shown = borrowed ? target : held;
  const canAnimate = !borrowed && run.phase === 'recruit' && wipeIdle && !combatStaged;
  const [flashKey, setFlashKey] = useState(0);
  const enabled = !!anc && !borrowed;

  // FILL: follow the sim's value once the Shop is at rest (a gain under a curtain waits for it). A drop (a restart,
  // the rig lowering it) snaps without a pour.
  const [sweep, setSweep] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    if (target < shown) { setSweep(false); setShown(target); return; }
    if (target === shown || !canAnimate) return;
    setSweep(true);
    setShown(target);
    if (cfg.tickGain > 0 && tickAllowed()) sfx.ancientFillTick(cfg.tickGain); // soft + immediate (owner 2026-09-26)
  }, [enabled, target, shown, canAnimate, cfg.tickGain]);

  // FULL: the shown value completes with the offer open → the rim lights once, then release the offer.
  const offerSeq = anc?.offerSeq ?? 0;
  const offerOpen = !!anc?.offer?.length;
  useEffect(() => {
    if (!offerOpen || shown < total || !canAnimate) return;
    if (prefersReducedMotion() || cfg.flashMs <= 0) { markRingSettled(offerSeq); return; }
    const land = sweep ? cfg.fillMs : 0; // let the pour land first, then light the rim
    const t1 = window.setTimeout(() => {
      setFlashKey((k) => k + 1);
      if (cfg.revealGain > 0) sfx.goodLuckShine(cfg.revealGain);
    }, land);
    // The awakening starts as the flash PEAKS, not after it has faded (whole-sequence pass 2026-09-27: waiting out the
    // flash left ~0.5 s of nothing between the full meter and the omen). The flash plays on under the omen's first beat.
    const t2 = window.setTimeout(() => markRingSettled(offerSeq), land + cfg.flashMs * 0.4);
    return () => { window.clearTimeout(t1); window.clearTimeout(t2); };
  }, [offerOpen, offerSeq, shown, total, canAnimate, sweep, cfg.flashMs, cfg.fillMs, cfg.revealGain]);

  // AFTER THE PICK: the Ancient's colour pours in as the card's slam releases (the frame the hero power cracks open).
  // Mounting on an already-picked run shows it settled.
  const picked = anc?.picked;
  const pickSeq = anc?.pickSeq ?? 0;
  const lastPick = useRef(pickSeq);
  const [pour, setPour] = useState<'none' | 'wait' | 'play'>('none');
  useLayoutEffect(() => {
    const fresh = pickSeq > lastPick.current && !borrowed;
    lastPick.current = pickSeq;
    if (!picked || !fresh || prefersReducedMotion()) return;
    const wait = (peekPickRelease() ?? 0) - performance.now();
    if (wait <= 0) { setPour('play'); return; }
    setPour('wait');
    const t = window.setTimeout(() => setPour('play'), wait);
    return () => { window.clearTimeout(t); setPour('play'); };
  }, [picked, pickSeq, borrowed]);
  const mine = picked && pour !== 'wait' ? picked : undefined;

  // THE PANEL (hover / focus / tap): one anchor read per open; a short grace period lets the pointer cross to the card.
  const cycler = useAncientCycler(picked ?? 'death');
  // In: slide + fade (`pvInMs`). Leave: after a short grace (`pvGraceMs`, the plate → card bridge) it slides + fades
  // out quickly (`pvOutMs`) and then really unmounts; re-entering at any point cancels the leave.
  const [anchor, setAnchor] = useState<PreviewAnchor | null>(null);
  const [leaving, setLeaving] = useState(false);
  const touch = useRef(false); // the last press was a finger: it has no hover, so a tap opens and a tap elsewhere closes
  const closeTimer = useRef(0);
  const goneTimer = useRef(0);
  const cancelLeave = useCallback(() => {
    window.clearTimeout(closeTimer.current);
    window.clearTimeout(goneTimer.current);
    setLeaving(false);
  }, []);
  const open = useCallback(() => {
    cancelLeave();
    const el = btnRef.current;
    if (!el) return;
    const r = rectToStage(el.getBoundingClientRect()); // stage px (stage.ts): the panel is placed with CSS left/top
    setAnchor((a) => a ?? { left: r.left, top: r.top, right: r.right, bottom: r.bottom });
  }, [cancelLeave]);
  const leave = useCallback(() => {
    if (touch.current) return;
    window.clearTimeout(closeTimer.current);
    window.clearTimeout(goneTimer.current);
    const c = getAncientsConfig();
    closeTimer.current = window.setTimeout(() => {
      setLeaving(true);
      goneTimer.current = window.setTimeout(() => { setAnchor(null); setLeaving(false); }, prefersReducedMotion() ? 80 : c.pvOutMs);
    }, c.pvGraceMs);
  }, []);
  useEffect(() => () => { window.clearTimeout(closeTimer.current); window.clearTimeout(goneTimer.current); }, []);
  const isOpen = !!anchor;
  useEffect(() => {
    if (!isOpen) return;
    const away = (e: PointerEvent): void => {
      if (e.pointerType !== 'touch') { touch.current = false; return; }
      const el = e.target as Element | null;
      if (!el?.closest?.('.anc-pv, .anc-plate-btn')) setAnchor(null);
    };
    window.addEventListener('pointerdown', away, true);
    return () => window.removeEventListener('pointerdown', away, true);
  }, [isOpen]);
  // The panel never outlives the Shop (a fight starting mid-hover), nor the count it explains (the offer, the pick).
  useEffect(() => { setAnchor(null); }, [run.phase, picked, offerOpen]);
  const onKeyDown = (e: React.KeyboardEvent): void => {
    if (e.key === 'ArrowRight' && !picked) { e.preventDefault(); if (!anchor) open(); cycler.step(1); }
    else if (e.key === 'ArrowLeft' && !picked) { e.preventDefault(); if (!anchor) open(); cycler.step(-1); }
    else if (e.key === 'Escape' && anchor) { e.stopPropagation(); setAnchor(null); } // it closes the panel, not the whole game's Settings
  };

  if (!anc) return null;
  const frac = Math.max(0, Math.min(1, shown / total));
  const state = mine ? 'picked' : frac >= 1 ? 'full' : frac > 0 && total - shown === 1 ? 'near' : frac > 0 ? 'some' : 'empty';
  const rule = plateRule(anc.refresh, anc.combat);
  const short = mine ? ANCIENTS[mine].name.replace(/^Ancient of /, '') : '';
  const label = picked ? `${ANCIENTS[picked].name}, your Ancient.` : `Ancients: ${shown} of ${total}. ${rule}`;
  const x = liquidX(frac);
  const spill = (id: string, cls: string): JSX.Element => <img className={`anc-spill ${cls}`} src={plateArt(`glow-${id}`)} alt="" draggable={false} style={cls.includes('own') ? undefined : { transform: `translateX(${x})` }} />;

  return (
    <div className="anc-plate" data-state={state} data-hand={handSeat(run)}
      style={{ '--anc-fill-ms': `${sweep ? cfg.fillMs : 0}ms`, '--anc-flash-ms': `${cfg.flashMs}ms`, ...(mine ? ancientVars(mine) : {}) } as CSSProperties}>
      <div className="anc-plate-seat">
        <span className="anc-rim" aria-hidden="true" />
        {flashKey > 0 && !picked && <span key={flashKey} className="anc-rim flash" aria-hidden="true" />}
        <img className="anc-plate-back" src={plateArt('back')} alt="" decoding="sync" draggable={false} />
        <span className="anc-well" aria-hidden="true">
          <img className="anc-liquid" src={plateArt('liquid-gold')} alt="" decoding="sync" draggable={false} style={{ transform: `translateX(${x})` }} />
          {mine && <img className={`anc-liquid own${pour === 'play' ? ' pour' : ''}`} src={plateArt(`liquid-${mine}`)} alt="" decoding="sync" draggable={false} />}
          {sweep && !picked && <span key={`l${shown}`} className="anc-lite" />}
        </span>
        <img className="anc-plate-lip" src={plateArt('front')} alt="" decoding="sync" draggable={false} />
        <span className="anc-spillbox" aria-hidden="true">
          {!mine && spill('gold', 'gold')}
          {mine && spill(mine, `own${pour === 'play' ? ' pour' : ''}`)}
        </span>
        <button ref={btnRef} type="button" className="anc-plate-btn" aria-label={label}
          onPointerDown={(e) => { touch.current = e.pointerType === 'touch'; }}
          onPointerEnter={(e) => { if (e.pointerType !== 'touch' && !e.buttons) { touch.current = false; open(); } }}
          onPointerLeave={leave} onFocus={() => { if (!touch.current) open(); }} onBlur={leave}
          onClick={() => { if (touch.current && anchor) setAnchor(null); else open(); }}
          onWheel={(e) => { if (picked) return; open(); cycler.onWheel(e); }} onKeyDown={onKeyDown}>
          {mine
            ? <span key={mine} className={`anc-plate-name${pour === 'play' ? ' pour' : ''}`}>{short}</span>
            : <span key={shown} className={`anc-plate-count${sweep ? ' pop' : ''}`}>{shown}/{total}</span>}
        </button>
      </div>
      {anchor && run.phase === 'recruit' && !offerOpen && (
        <AncientPreview heroId={run.heroId} anchor={anchor} leaving={leaving} inMs={cfg.pvInMs} outMs={cfg.pvOutMs} index={cycler.index} dir={cycler.dir} step={cycler.step} go={cycler.go}
          onWheel={cycler.onWheel} onPointerEnter={cancelLeave} onPointerLeave={leave} pickedId={picked} meter={picked ? undefined : { points: anc.points, cost: total, rule }} />
      )}
    </div>
  );
}, (a, b) => a.borrowed === b.borrowed && handSeat(a.run) === handSeat(b.run) && sameAncientRun(a, b));
