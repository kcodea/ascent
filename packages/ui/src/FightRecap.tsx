import './fightRecap/fightRecap.css';
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import type { CombatResult } from '@game/core';
import { playerLossDamage, playerOpponent, roundLossCap, seatsAliveOf, type CombatOdds, type RunState } from '@game/sim';
import { artFor } from './art';
import { useMinionSkinMap } from './skins/skins';
import { Icon } from './Icon';
import { combatGainItems, oddsRecap, type GainItem } from './fightRecapData';
import { useWatchedName } from './versus/spectate';
import { rectToStage, stageHost } from './stage';
import { gainLandMs, playRecapClose, playRecapOpen, RECAP_MS } from './fightRecap/recapMix';
import stoneUrl from './fightRecap/summary-stone.webp';

/**
 * THE FIGHT SUMMARY (R-SUMMARY-PANEL-01, Casey 2027-01-02): a small dark stone panel that pours out of the Summary gem. The result
 * and the damage, one bar where your win chance and your loss chance push in from the two ends and clash, and under it what you keep.
 * The top half never changes: nothing kept only leaves that space empty. Closing turns each gain to light, which flies home to the gem,
 * and the dark drains back into it. Procs and the fight log sit behind the Log button. Every value is read off the recorded fight.
 *
 * Opened only from the Summary gem and mounted only while open, so none of this costs anything in the Shop phase. All the motion is
 * one-shot CSS on transform / opacity (and one clip-path pour); nothing here loops.
 */

type Line = { text: string; kind: string };

export interface FightRecapProps {
  result: 'win' | 'lose' | 'draw' | null;
  combatOdds: CombatOdds | null;
  lastCombat: CombatResult | null | undefined;
  lobby: RunState['lobby'];
  /** The run board and hand: they resolve a carried-back gain (keyed by the run card's uid) to its card. */
  board?: RunState['board'];
  hand?: RunState['hand'];
  wave: number;
  mode: RunState['mode'];
  procs: Line[];
  fullLog: Line[];
  /** Absent = no replay to jump to right now (the button is omitted). */
  onWatchReplay?: () => void;
  onClose: () => void;
}

const VERDICT = { win: 'Victory', lose: 'Defeat', draw: 'Draw' } as const;
const ms = (v: number): string => `${Math.round(v)}ms`;
const reducedMotion = (): boolean => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The sparks thrown where the two sides of the bar meet: fixed angles, so the burst never changes. */
const SPARKS = Array.from({ length: 10 }, (_, i) => {
  const a = i * 2.399, d = 46 + ((i * 37) % 60);
  return { x: Math.round(Math.cos(a) * d * 1.5), y: Math.round(Math.sin(a) * d * 0.6), r: Math.round((a * 180) / Math.PI) % 360, t: 200 + ((i * 53) % 160) };
});

/** A percentage that counts up with its side of the bar. The DOM holds the true number from the first paint; the count only
 *  rewrites the text while it runs. */
function Count({ to, still }: { to: number; still: boolean }) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || still || to <= 0 || reducedMotion() || typeof el.animate !== 'function') return;
    let raf = 0;
    const t0 = performance.now(), from = RECAP_MS.push;
    let shown = -1;
    const tick = (now: number): void => {
      const u = Math.min(1, Math.max(0, (now - t0 - from) / (RECAP_MS.clash - from)));
      const v = Math.round(to * u ** 2.1);
      if (v !== shown) { shown = v; el.textContent = `${v}%`; }
      if (u < 1) raf = requestAnimationFrame(tick);
    };
    tick(t0);
    return () => { cancelAnimationFrame(raf); el.textContent = `${to}%`; };
  }, [to, still]);
  return <b ref={ref}>{to}%</b>;
}

/** One thing you keep: its picture, the amount and what it lands on. Memoized with primitive props. */
const Gain = memo(function Gain({ art, icon, label, chip, next, land, out }: {
  art?: string; icon?: string; label: string; chip: string; next?: boolean; land: number; out: number;
}) {
  return (
    <div className={`fr-gain${next ? ' next' : ''}`} style={{ '--land': ms(land), '--out': ms(out) } as CSSProperties} aria-label={`${label}: ${chip}`}>
      <div className="fr-gain-pic">
        {art ? <img decoding="sync" src={art} alt="" draggable={false} /> : <Icon name={icon ?? 'star'} />}
      </div>
      <div className="fr-gain-text" aria-hidden="true">
        <b className={chip.length > 8 || !chip.startsWith('+') ? 'long' : undefined}>{chip}</b>
        <span>{label}</span>
      </div>
      <i className="fr-gain-light" aria-hidden="true" />
    </div>
  );
});

const BTN_ICON = {
  replay: <path d="M5 3l14 9-14 9z" fill="currentColor" />,
  log: <path d="M4 6h16M4 12h16M4 18h10" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" fill="none" />,
  close: <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" fill="none" />,
};
function RecapButton({ icon, label, main, pressed, onClick }: { icon: keyof typeof BTN_ICON; label: string; main?: boolean; pressed?: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`fr-btn${main ? ' main' : ''}`} aria-pressed={pressed} onClick={onClick}>
      <span className="fr-btn-face">
        <svg viewBox="0 0 24 24" aria-hidden="true">{BTN_ICON[icon]}</svg>
        {label}
      </span>
    </button>
  );
}

export const FightRecap = memo(function FightRecap({ result, combatOdds, lastCombat, lobby, board, hand, wave, mode, procs, fullLog, onWatchReplay, onClose }: FightRecapProps) {
  const [view, setView] = useState<'main' | 'log'>('main');
  const [seen, setSeen] = useState(false); // the log was opened: coming back never replays the entrance
  const [tab, setTab] = useState<'procs' | 'log'>('procs');
  const [closing, setClosing] = useState(false);
  const ownSkinArt = useMinionSkinMap();
  // A Versus spectator reads the WATCHED player's fight: their name on the damage line.
  const watched = useWatchedName();
  const verdict = result ?? 'draw';

  // The damage both ways. The summary only exists during the combat phase, BEFORE the lobby round settles (that happens on End
  // Combat), so `playerOpponent` still names this fight's foe and every seat's Armor is still its going-in value.
  const dmg = useMemo(() => {
    const foe = lobby ? playerOpponent(lobby) : null;
    const cap = roundLossCap(lobby?.rules, wave, seatsAliveOf(lobby)); // the run's own cap table (the Gauntlet has its own), lifted at the mode's threshold (R-LOSS-CAP-LIFT-01)
    // VERSUS (R-VERSUS-HEALTH-01): the lobby's damage, as stamped by the resolver. Its display lobby's opponent seat is
    // `invulnerable` only so nothing local ever settles it; it does take damage.
    const taken = !lastCombat || lastCombat.result === 'win' ? 0
      : lobby && mode !== 'practice' ? playerLossDamage(lobby, lastCombat)
      : Math.min(lastCombat.playerDamage, cap);
    // An INVULNERABLE foe (the Gauntlet opponent, R-GAUNTLET-02) takes no damage, so nothing is ever "dealt" to it.
    const invulnerable = mode !== 'versus' && !!foe?.seat?.invulnerable;
    const dealt = !lastCombat || lastCombat.result !== 'win' || foe?.ghost || invulnerable ? 0 : Math.min(lastCombat.enemyDamage ?? 0, cap);
    if (verdict === 'win' && dealt > 0) return { kind: 'dealt', n: dealt };
    if (verdict === 'lose' && taken > 0) return { kind: 'taken', n: taken };
    return null;
  }, [lobby, wave, mode, lastCombat, verdict]);

  const odds = useMemo(() => oddsRecap(combatOdds, result)?.pcts ?? null, [combatOdds, result]);
  const gains = useMemo<GainItem[]>(() => combatGainItems(lastCombat, board, hand), [lastCombat, board, hand]);
  const many = gains.length > 6;

  // Where the gem is: the panel hangs under it and everything pours out of, and drains into, that point. Read once, before paint.
  const ovRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const r = document.querySelector('.sumgem')?.getBoundingClientRect();
    if (!r || !r.width || !ovRef.current) return; // no gem on screen: the stylesheet's own spot
    const g = rectToStage(r);
    ovRef.current.style.setProperty('--gx', `${(g.left + g.right) / 2}px`);
    ovRef.current.style.setProperty('--gy', `${(g.top + g.bottom) / 2}px`);
  }, []);

  // The blur under the panel is recomputed on every frame something below it moves, which a machine with no real GPU cannot keep up
  // with (126 ms a frame measured in software, 17 with the board still). So the board's endless loops (the gem's motes, the HUD's
  // breathing glows) hold still while it is covered, and carry on from the same spot after.
  useEffect(() => {
    if (typeof document.getAnimations !== 'function') return;
    const held = document.getAnimations().filter((a) => a.playState === 'running' && a.effect?.getTiming().iterations === Infinity);
    for (const a of held) a.pause();
    return () => { for (const a of held) if (a.playState === 'paused') a.play(); };
  }, []);

  const stopSound = useRef<(() => void) | null>(null);
  useEffect(() => {
    stopSound.current = playRecapOpen(verdict, gains.length);
    return () => stopSound.current?.();
    // once per opening: odds or a run change arriving while it is up never replay the sound
  }, []);

  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const close = useCallback((): void => {
    if (timer.current) return;
    stopSound.current?.();
    if (reducedMotion()) { onClose(); return; }
    playRecapClose();
    // Each gain's light flies to the gem: one read of the layout, before anything moves.
    const ov = ovRef.current;
    const gem = ov?.querySelector('.fr-gem')?.getBoundingClientRect();
    if (ov && gem) {
      const from = [...ov.querySelectorAll<HTMLElement>('.fr-gain-light')].map((el) => ({ el, r: el.getBoundingClientRect() }));
      const to = rectToStage(gem);
      for (const { el, r } of from) {
        const f = rectToStage(r);
        el.style.setProperty('--fx', `${(to.left + to.right - f.left - f.right) / 2}px`);
        el.style.setProperty('--fy', `${(to.top + to.bottom - f.top - f.bottom) / 2}px`);
      }
    }
    setClosing(true);
    timer.current = window.setTimeout(onClose, RECAP_MS.close);
  }, [onClose]);

  const watch = onWatchReplay && ((): void => { if (!timer.current) onWatchReplay(); });
  const clashAt = odds ? (odds.lose > 0 ? odds.win + odds.draw / 2 : 100) : 0;

  return createPortal(
    <div ref={ovRef} className={`fr-ov ${verdict}${closing ? ' closing' : ''}`} role="dialog" aria-label="Fight summary" onClick={close}>
      <div className="fr-dim" aria-hidden="true" />
      <div className="fr-anchor">
        <div className={`fr-panel${view === 'log' ? ' log' : ''}${seen ? ' seen' : ''}`} onClick={(e) => e.stopPropagation()}>
          <div className="fr-shadow" aria-hidden="true" />
          <div className="fr-pour" aria-hidden="true">
            <div className="fr-edge">
              <div className="fr-stone" style={{ backgroundImage: `url("${stoneUrl}")` }} />
              <div className="fr-glow" />
            </div>
          </div>

          <header className="fr-head">
            <h2 className="fr-verdict">{VERDICT[verdict]}</h2>
            <p className="fr-dmg">
              {dmg ? <><b>{dmg.n}</b> damage {dmg.kind}{watched ? ` by ${watched}` : ''}</> : 'No damage'}
            </p>
          </header>

          {view === 'main' ? (
            <>
              <section className="fr-odds" aria-label={odds ? `Chance before the fight: ${odds.win}% to win, ${odds.draw}% to draw, ${odds.lose}% to lose` : undefined}>
                {odds && (
                  <>
                    <div className="fr-pcts" aria-hidden="true">
                      <span className="win"><Count to={odds.win} still={seen} /> to win</span>
                      <span className="lose"><Count to={odds.lose} still={seen} /> to lose</span>
                    </div>
                    <div className="fr-barwrap" aria-hidden="true">
                      <div className="fr-bar">
                        <div className="fr-bar-in">
                          {odds.win > 0 && <span className="fr-side win" style={{ width: `${odds.win}%` }}><i /></span>}
                          {odds.draw > 0 && <span className="fr-side draw" style={{ left: `${odds.win}%`, width: `${odds.draw}%` }} />}
                          {odds.lose > 0 && <span className="fr-side lose" style={{ width: `${odds.lose}%` }}><i /></span>}
                        </div>
                      </div>
                      <div className="fr-clash" style={{ left: `${clashAt}%` }}>
                        <i className="fr-burst" />
                        {SPARKS.map((q, i) => <i key={i} className="fr-spark" style={{ '--sx': q.x, '--sy': q.y, '--sr': `${q.r}deg`, '--st': ms(q.t) } as CSSProperties} />)}
                      </div>
                      {odds.draw > 0 && <div className="fr-draw" style={{ left: `${odds.win + odds.draw / 2}%` }}>{odds.draw}% draw</div>}
                    </div>
                  </>
                )}
              </section>
              <section className={`fr-gains${many ? ' many' : ''}`} aria-label={gains.length ? 'What you keep' : undefined}>
                {gains.map((g, i) => (
                  <Gain
                    key={g.key} art={g.cardId ? (ownSkinArt.get(g.cardId) ?? artFor(g.cardId)) : undefined} icon={g.icon} label={g.label} chip={g.chip} next={g.next}
                    land={gainLandMs(i, gains.length)} out={60 + Math.min(i, 14) * (many ? 12 : 36)}
                  />
                ))}
              </section>
            </>
          ) : (
            <section className="fr-logview">
              <div className="fr-tabs" role="tablist" aria-label="Fight log view">
                <button type="button" role="tab" aria-selected={tab === 'procs'} className={`fr-tab${tab === 'procs' ? ' on' : ''}`} onClick={() => setTab('procs')}>Procs</button>
                <button type="button" role="tab" aria-selected={tab === 'log'} className={`fr-tab${tab === 'log' ? ' on' : ''}`} onClick={() => setTab('log')}>Log</button>
              </div>
              <div className="fr-lines">
                {tab === 'procs'
                  ? procs.map((s, i) => <div className={`fr-line sum ${s.kind}`} key={i}>{s.text}</div>)
                  : fullLog.length === 0
                    ? <div className="fr-line">No blows were struck.</div>
                    : fullLog.map((l, i) => <div className={`fr-line ${l.kind}`} key={i}>{l.text}</div>)}
              </div>
            </section>
          )}

          <footer className="fr-foot">
            {watch && <RecapButton icon="replay" label="Replay" onClick={watch} />}
            <RecapButton icon="log" label={view === 'log' ? 'Summary' : 'Log'} pressed={view === 'log'} onClick={() => { setSeen(true); setView((v) => (v === 'log' ? 'main' : 'log')); }} />
            <RecapButton icon="close" label="Close" main onClick={close} />
          </footer>
        </div>
        <i className="fr-gem" aria-hidden="true" />
      </div>
    </div>,
    stageHost(),
  );
});
