import { useEffect, useMemo, useRef, useState } from 'react';
import { ALPHA_TESTER_TITLE_ID, levelProgress, type ProgressionResult } from '@game/progression';
import { useGame } from '../store';
import { cratesVisible, markProgressionPresented, useProgression, wasProgressionPresented, type CurrentRunProgression } from './progressionStore';
import { aetherLines, aetherText, breakdownLines, xpText } from './progressionFormat';
import { AetherIcon } from './AetherIcon';
import './achievements.css';

/**
 * THE POST-GAME ACCOUNT XP PANEL (account progression MVP, 2026-09-27; handoff §10).
 *
 * Sits under the rank result (Ranked), on the practice end screen, and on the tutorial graduation card. Order:
 * the XP breakdown (complete / Top 4 / first / comeback) → the bar sweeps from the old value to the new one →
 * a level-up moment when a level is crossed (several levels: one sweep through the first boundary, then the
 * final level, never a ceremony per level) → the "Alpha Tester" title reveal on reaching Level 2 → for an
 * ANONYMOUS player at that moment, a gentle "Save your progress" prompt (never a gate) that opens the existing
 * account panel. A failed settlement reads "Progress pending. It will sync automatically." Continue is never
 * here: it stays the screen's own button, always available.
 *
 * DECLUTTERED (owner 2026-09-28: "the end game screen here is full of stuff. can you have the unlocks, achievements,
 * and crates be a pop up when the player gets back to the collection?"): the panel is the XP headline, the breakdown,
 * the bar and the level-up moment. Achievements, a new title and crates are NOT shown here any more: the settlement
 * queues them (`newRewards.ts`) for the Collection's New rewards pop-up, and the Collection entry points wear a NEW
 * pill. This panel only says, in one line, that new rewards are waiting there. Achievement XP is still part of the
 * headline total and of the bar's sweep (the server paid it in the same settlement).
 *
 * MOTION: the fill is a `transform: scaleX` transition (compositor only, one-shot); the level badge pop is a
 * one-shot keyframe. Reduced motion, or a result already presented (a remount, a reload, a duplicate answer):
 * no sweep, the final state at once. The ceremony plays once per settled run (`markProgressionPresented`).
 *
 * `active` is false while the rank celebration above is still playing, so the two never compete.
 */
export interface ProgressionPostgameProps {
  /** The finished run's local key (its seed): which settlement this screen is about. */
  localKey: string;
  active: boolean;
  /** Test / DEV override for `prefers-reduced-motion`. */
  reducedMotion?: boolean;
  /** Where the Aether earned shows. 'inline' (default): a block under the XP breakdown. 'separate': not here at all, because
   *  the screen gives it its own plate (`AetherPostgame`, the post-game screen's third column). */
  aether?: 'inline' | 'separate';
  /** Told once when the settled panel has finished its XP sequence (at once when nothing animates). The post-game screen
   *  starts the Aether beat on it, so the two never play over each other. */
  onDone?: () => void;
}

type Phase = 'hold' | 'fill1' | 'levelup' | 'fill2' | 'done';

const T_START = 350;
const T_FILL = 900;
const T_LEVELUP = 450;
const T_FILL2 = 700;

function prefersReducedMotion(): boolean {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
}

/** A tutorial replay's answer is the original claim: say so instead of re-showing the award. */
const ALREADY_CLAIMED_AFTER_MS = 15 * 60_000;
function isStaleClaim(cur: CurrentRunProgression): boolean {
  if (!cur.deduped || cur.mode !== 'tutorial' || !cur.result?.settledAt) return false;
  const t = Date.parse(cur.result.settledAt);
  return Number.isFinite(t) && Date.now() - t > ALREADY_CLAIMED_AFTER_MS;
}

export function ProgressionPostgame({ localKey, active, reducedMotion, aether = 'inline', onDone }: ProgressionPostgameProps): JSX.Element | null {
  const capability = useProgression((s) => s.capability);
  const current = useProgression((s) => s.current);
  const cur = current && current.localKey === localKey ? current : null;
  if (capability !== 'on' || !cur || !active || cur.state === 'none' || cur.state === 'rejected') return null;
  if (cur.state === 'pending') {
    return <div className="acctxp acctxp-status" role="status"><span className="lb-spin acctxp-spin" aria-hidden />Adding Account XP</div>;
  }
  if (cur.state === 'retryable' || !cur.result) {
    return <div className="acctxp acctxp-status" role="status">Progress pending. It will sync automatically.</div>;
  }
  if (isStaleClaim(cur)) {
    return <div className="acctxp acctxp-status" role="status">Tutorial XP already earned.</div>;
  }
  return <SettledPanel key={`${cur.mode}:${cur.result.runId}`} result={cur.result} reduced={reducedMotion ?? prefersReducedMotion()} inlineAether={aether === 'inline'} onDone={onDone} />;
}

function SettledPanel({ result, reduced, inlineAether, onDone }: { result: ProgressionResult; reduced: boolean; inlineAether: boolean; onDone?: () => void }): JSX.Element {
  const anonymous = useGame((s) => s.account.anonymous);
  const openAccountPanel = useGame((s) => s.openAccountPanel);
  const before = useMemo(() => levelProgress(result.before.lifetimeXp), [result.before.lifetimeXp]);
  const after = useMemo(() => levelProgress(result.after.lifetimeXp), [result.after.lifetimeXp]);
  const crossed = after.level > before.level;
  // Decided ONCE per mount: a result already presented settles silently.
  const [animate] = useState(() => !reduced && !wasProgressionPresented(result.mode, result.runId));
  const [phase, setPhase] = useState<Phase>(animate ? 'hold' : 'done');
  const presentedRef = useRef(false);

  useEffect(() => {
    if (!animate) { if (!presentedRef.current) { presentedRef.current = true; markProgressionPresented(result.mode, result.runId); } return; }
    const timers: number[] = [];
    const at = (ms: number, p: Phase): void => { timers.push(window.setTimeout(() => setPhase(p), ms)); };
    at(T_START, 'fill1');
    if (crossed) {
      at(T_START + T_FILL, 'levelup');
      at(T_START + T_FILL + T_LEVELUP, 'fill2');
      at(T_START + T_FILL + T_LEVELUP + T_FILL2, 'done');
    } else {
      at(T_START + T_FILL, 'done');
    }
    // Leaving mid-sweep still counts as presented: a return must not replay it.
    presentedRef.current = true;
    markProgressionPresented(result.mode, result.runId);
    return () => { timers.forEach((t) => window.clearTimeout(t)); };
  }, [animate, crossed, result.mode, result.runId]);

  const onBefore = phase === 'hold' || phase === 'fill1';
  const shown = onBefore ? before : after;
  const fill = phase === 'hold' ? before.fraction
    : phase === 'fill1' ? (crossed ? 1 : after.fraction)
    : phase === 'levelup' ? 0
    : after.fraction;
  const sweeping = phase === 'fill1' || phase === 'fill2';
  const done = phase === 'done';
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  useEffect(() => { if (done) onDoneRef.current?.(); }, [done]);
  const lines = breakdownLines(result);
  // Null (Aether off) and a zero total (Practice / Tutorial with Aether on) both render nothing.
  const aether = inlineAether && result.aether && result.aether.total > 0 ? result.aether : null;
  const unlockedAlpha = result.unlockedTitles.includes(ALPHA_TESTER_TITLE_ID);
  const reachedTwo = result.before.level < 2 && result.after.level >= 2;
  const cratesOn = useProgression(cratesVisible);
  const earnedCrates = cratesOn && result.crateIds.length > 0;
  // Anything waiting in the Collection from THIS game: one quiet line points there.
  const rewardsWaiting = done && (result.achievements.length > 0 || result.unlockedTitles.length > 0 || earnedCrates);
  const showSavePrompt = done && anonymous && (unlockedAlpha || reachedTwo || earnedCrates);
  const levelsGained = after.level - before.level;

  return (
    <section className={`acctxp${animate ? ' animated' : ''}${done ? ' done' : ''}`} aria-label="Account XP">
      <div className="acctxp-head">
        <span className="acctxp-eyebrow">Account XP</span>
        <span className="acctxp-total">{xpText(result.xp.total + result.achievementXp)}</span>
      </div>
      {/* THE BREAKDOWN SCROLLS, THE BAR DOES NOT (owner 2026-10-30): when the end screen is short of room this part shrinks
          and scrolls inside the box; the heading above and the level bar below always show. */}
      <div className="acctxp-scroll">
      <ul className="acctxp-lines" aria-label="XP breakdown">
        {lines.map((l) => (
          <li key={l.key} className={`acctxp-line ${l.key}`}><span>{l.label}</span><b>{xpText(l.xp)}</b></li>
        ))}
      </ul>
      {aether && (
        <div className="acctxp-aether" aria-label="Aether earned">
          <div className="acctxp-aether-head">
            <span className="acctxp-aether-eyebrow">Aether</span>
            <span className="acctxp-aether-total"><AetherIcon />{aetherText(aether.total)}</span>
          </div>
          {/* Ranked: "Played" + the place. Versus: "Win". A watched ranked game: "Watched to the end" + "Player finished 1st". */}
          {aetherLines(result, aether).map((l) => (
            <div key={l.key} className="acctxp-line"><span>{l.label}</span><b>+{l.aether}</b></div>
          ))}
        </div>
      )}
      </div>
      <div className="acctxp-barrow">
        <span className={`acctxp-level${phase === 'levelup' || (done && crossed && animate) ? ' up' : ''}`} aria-label={`Level ${shown.level}`}>
          <span className="acctxp-level-l">Lv</span>{shown.level}
        </span>
        <div className="acctxp-track" aria-hidden>
          <div
            className="acctxp-fill"
            style={{
              transform: `scaleX(${fill})`,
              transition: sweeping ? `transform ${phase === 'fill1' ? T_FILL : T_FILL2}ms cubic-bezier(0.25, 0.8, 0.3, 1)` : 'none',
            }}
          />
        </div>
        <span className="acctxp-num">{shown.xpIntoLevel} / {shown.xpForNextLevel}</span>
      </div>
      {crossed && (phase === 'levelup' || phase === 'fill2' || done) && (
        <div className="acctxp-levelup" role="status">
          {levelsGained > 1 ? `Level up! Level ${after.level} (+${levelsGained} levels)` : `Level up! Level ${after.level}`}
        </div>
      )}
      {rewardsWaiting && (
        <div className="acctxp-waiting" role="status">
          <span className="newpill" aria-hidden="true">New</span>
          <span>New rewards are waiting in your Collection.</span>
        </div>
      )}
      {showSavePrompt && (
        <div className="acctxp-save">
          <div className="acctxp-save-head">Save your progress</div>
          <div className="acctxp-save-body">You are playing as a guest. Create an account to keep your level and title on any device.</div>
          <button type="button" className="acctxp-save-btn pressable" onClick={openAccountPanel}>Create account</button>
        </div>
      )}
    </section>
  );
}

// ── THE AETHER PLATE (the post-game screen's third column) ──────────────────────────────────────────────────────────────

type AePhase = 'lines' | 'total' | 'done';
const T_AE_TOTAL = 420;
const T_AE_DONE = 900;
/** The Aether beat's own "already shown" marker, beside the XP panel's (same list, a key of its own). */
const aeKey = (runId: string): string => `${runId}#aether`;

/** The settled Aether of this run when it paid anything, else null (Aether off, a zero total, nothing settled yet). */
export function settledAether(cur: CurrentRunProgression | null): { result: ProgressionResult; aether: NonNullable<ProgressionResult['aether']> } | null {
  const r = cur && cur.state !== 'none' && cur.state !== 'rejected' && cur.state !== 'pending' && cur.state !== 'retryable' ? cur.result : null;
  return r && r.aether && r.aether.total > 0 ? { result: r, aether: r.aether } : null;
}

/**
 * THE AETHER EARNED, AS ITS OWN PLATE AND ITS OWN BEAT (owner 2026-12-07: "make the aether gain its own beat in the placement
 * reveal. lets shift to three columns"). The post-game screen's third column, beside the rank and the Account XP: what the game
 * paid line by line ("Played", the place), then the total lands, then the wallet's new balance. It plays AFTER the XP sequence
 * (`active` is the XP panel's `onDone`), once per settled run; a return to the screen, or reduced motion, shows it settled.
 *
 * Renders nothing until the settlement answers with Aether to show (the XP plate carries the pending / sync-later words), and
 * nothing at all for a game that paid none. MOTION: one-shot opacity / transform only (styles.css, "THE AETHER PLATE").
 */
export function AetherPostgame({ localKey, active, reducedMotion }: Pick<ProgressionPostgameProps, 'localKey' | 'active' | 'reducedMotion'>): JSX.Element | null {
  const capability = useProgression((s) => s.capability);
  const current = useProgression((s) => s.current);
  const cur = current && current.localKey === localKey ? current : null;
  const paid = capability === 'on' && active ? settledAether(cur) : null;
  if (!paid) return null;
  return <AetherPlate key={`${paid.result.mode}:${paid.result.runId}`} result={paid.result} aether={paid.aether} reduced={reducedMotion ?? prefersReducedMotion()} />;
}

function AetherPlate({ result, aether, reduced }: { result: ProgressionResult; aether: NonNullable<ProgressionResult['aether']>; reduced: boolean }): JSX.Element {
  const [animate] = useState(() => !reduced && !wasProgressionPresented(result.mode, aeKey(result.runId)));
  const [phase, setPhase] = useState<AePhase>(animate ? 'lines' : 'done');
  useEffect(() => {
    markProgressionPresented(result.mode, aeKey(result.runId));
    if (!animate) return undefined;
    const timers = [window.setTimeout(() => setPhase('total'), T_AE_TOTAL), window.setTimeout(() => setPhase('done'), T_AE_DONE)];
    return () => { timers.forEach((t) => window.clearTimeout(t)); };
  }, [animate, result.mode, result.runId]);
  const balance = result.aetherBalance;
  return (
    <section className={`acctxp acctxp-ae${animate ? ' animated' : ''} ae-${phase}`} aria-label="Aether earned">
      <div className="acctxp-head">
        <span className="acctxp-eyebrow">Aether</span>
        <span className="acctxp-ae-total" aria-label={aetherText(aether.total)}><AetherIcon />+{aether.total.toLocaleString('en-US')}</span>
      </div>
      <div className="acctxp-lines" role="list" aria-label="Aether breakdown">
        {aetherLines(result, aether).map((l) => (
          <div key={l.key} role="listitem" className="acctxp-line"><span>{l.label}</span><b>+{l.aether.toLocaleString('en-US')}</b></div>
        ))}
      </div>
      {balance !== null && balance !== undefined && (
        <div className="acctxp-ae-balance"><span>Balance</span><b><AetherIcon />{balance.toLocaleString('en-US')}</b></div>
      )}
    </section>
  );
}
