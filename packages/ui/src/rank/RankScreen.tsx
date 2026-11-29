import { createRef, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { usePostGameHeld } from '../locationReveal/postGame';
import { sfx } from '../sfx';
import { Icon } from '../Icon';
import { RankBar, type RankBarAnimRefs } from './RankBar';
import { announcement, deltaText, ordinal, outcomeText, placementText } from './rankFormat';
import { markRankPresented, wasRankPresented } from './presented';
import { planRankSequence } from './rankSequence';
import { buildRankTimeline } from './rankTimeline';
import { beginExitFade } from './exitFade';
import type { RankPosition, RankResult, RankSubmission } from './types';

/**
 * THE POST-GAME RANK SCREEN (owner ask 2026-09-20: "the game should dim and the animation plays VICTORY or
 * 2nd etc with the mmr adjustment bar showing up and moving"; blueprint §7).
 *
 * Reveal (placement + pre-match crest) → Establish (old label, old points, the ACTUAL delta) → Apply (the bar
 * travels before → after with a counter, `scaleX` on the fill) → Resolve (crest transition on a division crossing /
 * outcome line) → Hold. The sequence is a paused GSAP timeline built from `planRankSequence` and driven through
 * refs — no React re-render per frame; when it settles the bar REMOUNTS on the after-state (`key`), so React's
 * view and GSAP's inline styles can never disagree.
 *
 * CONTINUE is always visible and usable — single-fire, and it cross-fades the screen into the main menu (see
 * `exitFade.ts`); clicking the rank display (or Skip) settles instantly; neither touches the submission. No Rewatch / Final warband on this screen (owner 2026-09-20) — Rewatch lives in Recent Games. The celebration plays ONCE per run — `presented.ts` keeps a consumed marker apart from rank
 * state, so a remount after Rewatch, a reload or a duplicate confirmation settles silently. Reduced motion:
 * no timeline, everything present, the container's short CSS fade only. Timelines are killed on unmount.
 */

export interface RankScreenProps {
  placement: number;
  seatCount: number;
  submission: RankSubmission;
  /** The confirmed result (null until confirmed, or for unrated / failed states). */
  result: RankResult | null;
  /** The profile's current position — the crest to show while pending / retryable / rejected. */
  current: RankPosition | null;
  /** A truthful message for the rejected state. */
  error?: string;
  /** Why the run was unrated ("Practice"). */
  unratedReason?: string;
  /** The run identity the consumed marker is keyed on. */
  runId: string;
  onContinue: () => void;
  onRetry?: () => void;
  /** DEV preview: never writes the consumed marker. */
  preview?: boolean;
  /** Test/DEV override for `prefers-reduced-motion`. */
  reducedMotion?: boolean;
  /** ACCOUNT PROGRESSION (2026-09-27): content shown under the rank result, above Continue (the Account XP
   *  panel). Handed whether the rank sequence has settled, so it can wait its turn. */
  extra?: (rankSettled: boolean) => ReactNode;
  /** MATCH DETAILS (owner ask 2026-09-28): opens the lobby scoreboard. Offered once the placement has been shown
   *  (the rank sequence settled), in the secondary row where "Skip animation" sat. Absent = no button. */
  onMatchDetails?: () => void;
  /** "CALCULATING SCORE" (strength v2, owner 2026-11-16): fights done / fights to do while the finished game is
   *  scored before it uploads. Non-null = Continue is greyed out and cannot be pressed, with the reason and a bar of
   *  the real progress above it. Null / absent = Continue as always. The store clears it when the work is done and
   *  after 5 seconds at the latest, so the button never stays locked. */
  scoring?: { done: number; total: number } | null;
  /** THE POST-GAME SCREEN (postGame/PostGameScreen.tsx, owner 2026-11-27): what is said under the placement (the result's word
   *  and how the game ended). Absent = the placement alone, as before. */
  headline?: ReactNode;
  /** Called once the rank has been shown (its sequence finished or skipped, or there was none to play). */
  onSettled?: () => void;
  /** The placement as drawn (default its plain text, `placementText`): the post-game screen sets it letter by letter. */
  placeText?: ReactNode;
  /** The secondary button's label (default "Match details"): the post-game screen's is "View lobby". */
  detailsLabel?: string;
  /** Extra classes for Continue (the post-game screen dresses it as the main menu's START plaque, `.ph-start`). */
  continueClassName?: string;
  /** THE POST-GAME SCREEN: the details button dressed like Continue (`detailsClassName`) and there from the start, so nothing pops in
   *  beside Continue as the rank settles (owner 2026-11-27: "they move around when they come in ... i dont like the continue button and
   *  lobby being different"). Skipping the animation stays a click on the rank. */
  detailsClassName?: string;
  detailsAlways?: boolean;
}

function prefersReducedMotion(): boolean {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
}

const cues = {
  progress: () => sfx.rankProgress(),
  gate: () => sfx.rankGate(),
  promote: () => sfx.rankPromote(),
  medal: () => sfx.rankMedal(),
  // The rank-up HIT is the Runeforge lock-in clang (`runeselect.mp3`, owner pick 2026-09-20) — reused, not copied.
  // A demotion has NO cue here: its sound is the `down-rank` def's own `sound` layer (2026-09-21).
  hit: () => sfx.runeSelect(),
};

export function RankScreen(props: RankScreenProps): JSX.Element {
  const { placement, seatCount, submission, result, current, error, unratedReason, runId, onContinue, onRetry, preview = false, extra, onMatchDetails, scoring, headline, detailsLabel, continueClassName, placeText, onSettled, detailsClassName, detailsAlways } = props;
  const locked = !!scoring;
  // Real progress: fights done out of fights to do, clamped (the total is an estimate until the reference loads).
  const scoringShare = scoring && scoring.total > 0 ? Math.min(1, Math.max(0, scoring.done / scoring.total)) : 0;
  const reduced = props.reducedMotion ?? prefersReducedMotion();
  const confirmed = submission === 'confirmed' && !!result;
  // The celebration plays only for a freshly confirmed result that has not been presented before.
  const shouldAnimate = confirmed && !reduced && (preview || !wasRankPresented(runId));
  const [settled, setSettled] = useState(!shouldAnimate);
  const [announce, setAnnounce] = useState('');
  // CONTINUE is single-fire: the first press disables it (mouse and keyboard alike) and starts the exit.
  const [leaving, setLeaving] = useState(false);
  const leavingRef = useRef(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const tlRef = useRef<ReturnType<typeof buildRankTimeline> | null>(null);
  const finishedRef = useRef(false);
  const continueRef = useRef<HTMLButtonElement>(null);
  const placementRef = useRef<HTMLDivElement>(null);
  const deltaRef = useRef<HTMLDivElement>(null);
  const outcomeRef = useRef<HTMLDivElement>(null);
  // Stable refs for the bar GSAP drives (one object for the lifetime of the screen).
  const anim = useMemo<RankBarAnimRefs>(() => ({
    crest: createRef<HTMLDivElement>(), crestNext: createRef<HTMLDivElement>(), label: createRef<HTMLDivElement>(),
    track: createRef<HTMLDivElement>(), fill: createRef<HTMLDivElement>(), tip: createRef<HTMLSpanElement>(), points: createRef<HTMLDivElement>(),
  }), []);

  const finish = useCallback((): void => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    if (!preview) markRankPresented(runId);
    setSettled(true);
    setAnnounce(announcement(placement, result, submission));
  }, [placement, preview, result, runId, submission]);

  // A result that arrives while the screen is up (pending → confirmed) ARMS the sequence: one render with the
  // before-state + refs attached, then the layout effect below builds and plays over those refs.
  const resultKey = confirmed ? result!.runId : null;
  const [armedFor, setArmedFor] = useState<string | null>(shouldAnimate ? resultKey : null);
  useEffect(() => {
    if (shouldAnimate && resultKey && armedFor !== resultKey) {
      finishedRef.current = false;
      setSettled(false);
      setArmedFor(resultKey);
      return;
    }
    if (confirmed && !shouldAnimate) {
      // Shown without a sequence (reduced motion, or already presented) still counts as presented.
      if (!preview) markRankPresented(runId);
      setAnnounce(announcement(placement, result, submission));
    } else if (!confirmed) setAnnounce(announcement(placement, null, submission));
  }, [shouldAnimate, resultKey, armedFor, confirmed, placement, result, submission, preview, runId]);

  // The timeline reads the result + finish through refs so a parent re-render handing an EQUAL result object
  // (or a new `finish` identity) can never restart a sequence in flight: only the run identity re-arms it.
  const resultRef = useRef(result);
  resultRef.current = result;
  const finishRef = useRef(finish);
  finishRef.current = finish;
  // THE POST-GAME JOURNEY (postGame.tsx): mounted behind the gate, the sequence starts as the wave washes the screen in.
  const held = usePostGameHeld();
  useLayoutEffect(() => {
    const result = resultRef.current;
    if (held || !shouldAnimate || !result || settled || armedFor !== resultKey) return;
    const steps = planRankSequence(result);
    const tl = buildRankTimeline(steps, {
      placement: placementRef.current, crestOld: anim.crest.current, crestNew: anim.crestNext.current,
      label: anim.label.current, track: anim.track.current, fill: anim.fill.current, tip: anim.tip.current,
      points: anim.points.current, delta: deltaRef.current, detail: null, outcome: outcomeRef.current,
    }, cues, () => finishRef.current());
    tlRef.current = tl;
    tl.play();
    return () => {
      // Leaving mid-sequence (Rewatch, Continue) counts as presented — a return must not replay it. A timeline
      // that never ticked (StrictMode's synchronous re-run in dev) does not.
      if (!preview && tl.time() > 0 && !finishedRef.current) markRankPresented(runId);
      tl.kill();
      tlRef.current = null;
    };
  }, [held, shouldAnimate, settled, armedFor, resultKey, anim, preview, runId]);

  // The host hears once the rank has been shown (the post-game screen moves on to the Account XP, then the lobby).
  const settledToldRef = useRef(false);
  const onSettledRef = useRef(onSettled);
  onSettledRef.current = onSettled;
  useEffect(() => {
    if (!settled || held || settledToldRef.current) return;
    settledToldRef.current = true;
    onSettledRef.current?.();
  }, [settled, held]);

  // Focus Continue on mount, and again the moment the score lock lifts (a disabled button cannot hold focus), but
  // never away from something the player moved to meanwhile (Match details opened during the lock: a Space there
  // must not leave the end screen).
  const mountedRef = useRef(false);
  useEffect(() => {
    if (locked) return;
    const active = document.activeElement;
    const free = !active || active === document.body || active === continueRef.current;
    if (!mountedRef.current || free) continueRef.current?.focus();
    mountedRef.current = true;
  }, [locked]);
  useEffect(() => { mountedRef.current = true; }, []);

  // Continue → the rank layer CROSS-FADES into the main menu (owner 2026-09-20): the settled overlay is cloned
  // above the title, `onContinue` (→ openTitle) mounts the title and releases this element, and the clone
  // fades out. A sequence still playing is settled first so the clone is the after-state, not a mid-tween.
  const lockedRef = useRef(locked);
  lockedRef.current = locked;
  const leave = useCallback((): void => {
    if (leavingRef.current || lockedRef.current) return;
    leavingRef.current = true;
    const tl = tlRef.current;
    if (tl) { tl.progress(1, true); tl.kill(); tlRef.current = null; }
    finish();
    setLeaving(true);
  }, [finish]);
  // The clone is taken in an EFFECT so it captures the settled (after-state) DOM React has just committed —
  // a synchronous clone inside the click handler would copy the pre-settle frame.
  const onContinueRef = useRef(onContinue);
  onContinueRef.current = onContinue;
  useEffect(() => {
    if (!leaving) return;
    const overlay = rootRef.current?.closest<HTMLElement>('.rankend');
    if (overlay) beginExitFade(overlay, reduced);
    onContinueRef.current();
  }, [leaving, reduced]);

  const skip = useCallback((): void => {
    const tl = tlRef.current;
    if (tl) { tl.progress(1, true); tl.kill(); tlRef.current = null; }
    finish();
  }, [finish]);

  const won = placement === 1;
  const transitions = !!result && (result.promoted || result.demoted);
  const shownPos: RankPosition | null = result ? (settled ? result.after : result.before) : current;
  const delta = result ? deltaText(result) : null;
  const outcome = result ? outcomeText(result) : null;
  const deltaTone = result ? (result.promoted || result.appliedDelta > 0 ? 'up' : result.appliedDelta < 0 ? 'down' : 'flat') : 'flat';

  return (
    <div className={`rankend-panel${settled ? ' settled' : ' playing'}${leaving ? ' leaving' : ''}`} ref={rootRef}>
      <div className={`rankend-place${won ? ' won' : ''}`} ref={placementRef} aria-label={`Finished ${ordinal(placement)} of ${seatCount}`}>
        <span className="rankend-place-text">{placeText ?? placementText(placement)}</span>
      </div>
      {headline}

      {shownPos && (
        <div
          className="rankend-rank"
          role="button"
          tabIndex={0}
          aria-label={settled ? 'Rank result' : 'Rank result. Activate to skip the animation.'}
          onClick={settled ? undefined : skip}
          onKeyDown={settled ? undefined : (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); skip(); } }}
        >
          {/* Keyed on the settle so the after-state remounts clean of GSAP's inline styles. */}
          <RankBar
            key={settled ? 'after' : 'before'}
            position={shownPos}
            size="xl"
            layout="screen"
            showGate={false}
            anim={settled ? undefined : anim}
            nextDivisionIndex={!settled && transitions ? result!.after.divisionIndex : undefined}
            lock={settled && result ? (result.promotionUnlocked ? 'gold' : result.demotionUnlocked ? 'red' : undefined) : undefined}
          />
          {result && (
            <>
              <div className={`rankend-delta ${deltaTone}`} ref={deltaRef}>{delta}</div>
              {outcome && (
                <div className={`rankend-outcome${result.promoted ? ' promo' : result.demoted ? ' demo' : result.promotionUnlocked ? ' gate' : result.demotionUnlocked ? ' demogate' : ''}`} ref={outcomeRef}>
                  {outcome}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {submission === 'pending' && (
        <div className="rankend-status pending" role="status"><span className="lb-spin rankend-spin" aria-hidden />Updating rank…</div>
      )}
      {submission === 'retryable' && (
        <div className="rankend-status retry" role="status">Rank update pending. Your result is saved and will be retried.</div>
      )}
      {submission === 'rejected' && (
        <div className="rankend-status rejected" role="alert">{error ?? 'Rank update failed. This result could not be ranked.'}</div>
      )}
      {submission === 'unrated' && (
        <div className="rankend-status unrated">Unrated{unratedReason ? ` · ${unratedReason}` : ''}</div>
      )}

      {extra?.(settled)}

      {locked && (
        <div className="rankend-scoring" role="status" aria-live="polite">
          <span className="rankend-scoring-text">Calculating Score</span>
          <span className="rankend-scoring-track" aria-hidden>
            <span className="rankend-scoring-fill" style={{ transform: `scaleX(${scoringShare})` }} />
          </span>
        </div>
      )}
      <div className="rankend-actions">
        <button ref={continueRef} type="button" className={`${continueClassName ?? 'endplay pressable'} rankend-continue${locked ? ' scoring' : ''}`} onClick={leave} disabled={leaving || locked}><span>Continue</span></button>
        {submission === 'retryable' && onRetry && (
          <button type="button" className="endplay pressable rankend-retry" onClick={onRetry}>Retry</button>
        )}
      </div>
      {/* The only secondary action (owner 2026-09-20: no Rewatch / Final warband here — Rewatch lives in
          Recent Games). The row keeps its height while settled so the layout never jumps. */}
      <div className="rankend-secondary">
        {!settled && !detailsAlways && <button type="button" className="rankend-link" onClick={skip}>Skip animation</button>}
        {(settled || detailsAlways) && onMatchDetails && (
          detailsClassName
            ? <button type="button" className={`${detailsClassName} rankend-details`} onClick={onMatchDetails} disabled={leaving}><span>{detailsLabel ?? 'Match details'}</span></button>
            : <button type="button" className="rankend-details pressable" onClick={onMatchDetails} disabled={leaving}><Icon name="board" />{detailsLabel ?? 'Match details'}</button>
        )}
      </div>
      <div className="rankend-live" aria-live="polite">{announce}</div>
    </div>
  );
}
