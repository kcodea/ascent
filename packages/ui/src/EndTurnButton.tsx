import { memo, useEffect, useRef } from 'react';
import { useScreenSwapped, useSwapRef } from './screenSwap';
import { getEndTurnConfig, rgba } from './endTurnConfig';
import { playLook } from './moveFx/moveFx';
import { playDef } from './fx/playDef';
import { sfx } from './sfx';
import { viewerPress } from './viewerGuard';
import { shopWaits } from './shopWaits';
import { onPressCue } from './pressCue';
import { GemAura } from './SummaryGem';
import { publicArt } from './phoneArt';
import { warmEndTurnArt } from './decodeAhead';
import { CountdownTail } from './versus/countdownBeat';
import { useDuosViewingClass } from './duosViewing';
import { useGemFeel } from './gemFeel/useGemFeel';
import type { GemLook } from './gemFeel/gemSpring';

// Public-folder assets must carry the BASE_URL — itch serves the game from a CDN sub-path, where a
// root-absolute '/frames/…' 404s and the button renders as a broken image (owner report 2026-07-27). Vite
// rewrites CSS `url(/…)` to relative at build time but CANNOT rewrite JS string literals, so every one of
// these has to prefix the base itself ('/' in dev, './' in the build). Same rule as Card.tsx's frame srcs.
// `publicArt()` (phoneArt.ts) adds it, and on a phone picks the build's smaller copy.

/**
 * The standalone END TURN / START COMBAT diamond — the gem-in-bronze button pinned to the board's
 * middle-right (de-coupled from the shop tray, owner direction 2026-07-16).
 *
 * THE GEM IS A SOLID IN A SOCKET (owner 2027-01-02, R-GEM-TACTILE-01): it slides out under the pointer and a press drives it in
 * with a knock. `gemFeel/` draws and moves it; the bronze picture's socket is empty. The End Turn burst is `end-turn` in
 * `moveFx/looks.ts` (R-FX-BOARD-LOOKS-01). `.etb-bolts` is a small canvas for arcs along the edges, off by default.
 *
 * WHAT IT SAYS (owner 2027-01-02, R-GEM-STATES-01): raised and lit can be pressed, sunk and grey cannot.
 *   - End Turn: blue.
 *   - `.skip`   YELLOW, arrows running across it: fast forward the fight (R-SKIP-DIAMOND-01, R-SKIP-TURBO-01).
 *   - `.locked` GREY and sunk: a press does nothing (Skip was pressed, the hero strike is playing, the turn is ending).
 *   - `.live`   vivid BLUE, with slow wisps turning round the gem and motes rising: back to the Shop.
 *   - `.readyon` GREEN: a live Versus player is ready (R-VERSUS-READY-02).
 *
 * Position/scale come from `--etb-*` vars (stage-pinned like the hero power); the DEV tuner
 * (`EndTurnTuner.tsx`) dials everything live.
 */
/** A press cue this soon after a strike is the same press (it lands before `pressed` flips on). */
const STRIKE_DEDUPE_MS = 1500;
/** The looks a fight brings, loaded while the Shop is open. */
const NEXT = ['wait', 'fast', 'back'] as const;

export const EndTurnButton = memo(function EndTurnButton({ onEndTurn, disabled, pressed, urgent, combatReady, onEndCombat, skipReady, onSkip, note, label, readyOn = false, screen = '' }: {
  /** The run on screen (Recruit's `screenId`): a Duos teammate swap re-renders this gem in place (R-DUOS-VIEW-NOREMOUNT-01),
   *  so its one-shot strike / relight / skip state starts over on it, as the remount it replaced did. */
  screen?: string;
  onEndTurn: () => void;
  disabled: boolean;
  /** The button has been hit — the end-of-turn beats are playing; show the dulled gem + stop the effects. */
  pressed: boolean;
  /** Turn timer expired — everything else is locked; draw attention. */
  urgent: boolean;
  /** The combat replay has finished — the pressed diamond doubles as the END COMBAT button (owner note
   *  2026-07-16): clicking relights it with a clean shine (no strike sfx/vfx) and returns to the shop. */
  combatReady?: boolean;
  onEndCombat?: () => void;
  /** The combat replay is playing and can still be skipped: the diamond glows yellow and is the SKIP button. */
  skipReady?: boolean;
  onSkip?: () => void;
  /** A status the gem's own pill shows, pinned on, in place of its label (VERSUS: "Players ready 1/2" while this
   *  player waits on the other one, owner 2026-10-14). Null / absent: the ordinary hover label. */
  note?: string | null;
  /** LIVE READY (R-VERSUS-READY-02, owner 2026-10-27): the shop-phase hover label in place of "End your turn and start
   *  combat" (a live Versus / Ranked Duos game: "Ready up"). Null / absent: the ordinary label. */
  label?: string | null;
  /** LIVE READY: I am ready and the round is still open. The gem stays LIT (not the spent crack) under a steady green
   *  ready glow, and a press takes the signal back. */
  readyOn?: boolean;
}) {
  const mateView = useDuosViewingClass(); // dimmed while I watch my Duos teammate (duosViewing.ts)
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLButtonElement>(null);
  const pressedRef = useRef(pressed);
  pressedRef.current = pressed;
  const swapped = useScreenSwapped(screen);
  const struckAtRef = useSwapRef(-1, swapped); // when this press last struck (-1: not yet this turn) — one strike per End Turn
  const wakeRef = useRef<() => void>(() => {}); // re-arms the (idling) bolt loop — see the arc effect

  /** End Combat can be pressed now (in Versus it stays `combatReady` but disabled once pressed). */
  const live = !!combatReady && !skipReady && !disabled;
  /** The gem is spent and a press does nothing. */
  const locked = pressed && disabled && !skipReady && !readyOn;
  const look: GemLook = skipReady ? 'fast' : live ? 'back' : readyOn && !combatReady ? 'ready' : pressed ? 'wait' : 'shop';
  // A gem that just locked keeps the words it had while its tip fades out, never the next press's.
  const tipRef = useRef('');
  if (!locked || !tipRef.current) tipRef.current = skipReady ? 'Skip Combat' : combatReady ? 'End combat and go back to shop' : label ?? 'End your turn and start combat';
  const gem = useGemFeel(wrapRef, { look, next: NEXT, enabled: !disabled, refused: () => !pressedRef.current && shopWaits('endTurn') });

  /** END COMBAT (replay done): no strike sfx/vfx. The gem is pushed in, with the soft pulse, as the shop fades
   *  back in; on a click, and on a spectator's replay of one (`pressCue.ts`). */
  const playRelight = (): void => {
    // A microtask, so the pulse starts AFTER End Combat's hard stop (R-COMBAT-HARDSTOP-01) has cut the fight's sounds,
    // whichever of the two runs first (the click below, or the press cue's listeners in any order).
    queueMicrotask(() => sfx.pulse());
    gem.tap();
  };
  /** The End Turn strike: on a click, and on a press cue (a spectator's replay of
   *  one, Versus's automatic End Turn). It also releases the crystal fuse's stored charge, so it plays ONCE per End
   *  Turn: a cue for a press that already struck (the gem still pressed, or a strike just now) is skipped. */
  const playStrike = (): void => {
    if (struckAtRef.current >= 0 && (pressedRef.current || performance.now() - struckAtRef.current < STRIKE_DEDUPE_MS)) return;
    struckAtRef.current = performance.now();
    gem.tap();
    const r = wrapRef.current?.getBoundingClientRect();
    if (r) playLook('end-turn', { to: [{ x: r.left + r.width / 2, y: r.top + r.height / 2 }] });
  };
  useEffect(() => onPressCue('endTurn', playStrike));
  useEffect(() => onPressCue('endCombat', playRelight));
  const click = (): void => {
    if (viewerPress(wrapRef.current)) return; // a viewer's press does nothing (R-SPECTATE-INERT-01)
    if (skipReady) {
      // The owner's `skip-sparks` burst at the gem (owner ask 2026-10-22). Wall clock: this click is what starts
      // the Skip racing the FX clock, and the sparks are the button's, not the fight's.
      const r = wrapRef.current?.getBoundingClientRect();
      if (r) {
        const at = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        playDef('skip-sparks', { source: at, target: at }, { realTime: true });
      }
      gem.tap();
      onSkip?.();
      return;
    }
    if (combatReady) {
      playRelight();
      onEndCombat?.();
      return;
    }
    // VERSUS READY (R-VERSUS-READY-01): a pressed gem that is still live is a ready signal; pressing it again takes the signal
    // back, so it relights with the clean shine instead of striking again.
    if (pressed) {
      playRelight();
      onEndTurn();
      return;
    }
    if (!shopWaits('endTurn')) playStrike(); // refused while a choice waits: no strike (R-SHOP-REFUSED-FX-01)
    onEndTurn();
  };

  // Lightning arcs — half ride a diamond edge, half CROSS the face between two edges (owner note
  // 2026-07-16: across the button as well as around it); jittered midpoints, fading over boltLife ms.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    // The canvas covers the button box + margin for jitter/blur; the art box inside is BASE_W×BASE_H
    // (the trimmed diamond's aspect). Edge geometry is derived from the four diamond points.
    const PAD = 24;
    const BASE_W = 128, BASE_H = 140; // matches .etbwrap's un-scaled art box (468×512 trim ≈ 0.914 aspect)
    canvas.width = BASE_W + PAD * 2;
    canvas.height = BASE_H + PAD * 2;
    const cx = PAD + BASE_W / 2, cy = PAD + BASE_H / 2;
    // Diamond points (top, right, bottom, left) pulled slightly inward so arcs ride the bronze frame.
    const inset = 0.03;
    const pts = [
      [cx, PAD + BASE_H * inset], [PAD + BASE_W * (1 - inset), cy],
      [cx, PAD + BASE_H * (1 - inset)], [PAD + BASE_W * inset, cy],
    ] as const;
    interface Arc { ax: number; ay: number; bx: number; by: number; born: number; seed: number; }
    const edgePoint = (seg: number, t: number): [number, number] => {
      const [x0, y0] = pts[seg]!;
      const [x1, y1] = pts[(seg + 1) % 4]!;
      return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
    };
    let arcs: Arc[] = [];
    let raf = 0;
    let idleTimer = 0;
    let running = false;
    let lastSpawn = 0;
    let dirty = false; // the canvas has strokes on it — lets an idle frame skip the clearRect entirely
    // IDLE CONTRACT (perf audit 2026-08-06): this loop used to re-arm its rAF unconditionally, so the shop
    // paid a per-frame config read + body-class query + (usually) a canvas clear/stroke pass for the whole
    // session — the one uncancelled rAF in the always-mounted UI, undoing pixiFx's own auto-idle. It now
    // runs ONLY while arcs are alive; between spawns it sleeps on a timeout sized to the spawn cadence, and
    // with spawning off (pressed — i.e. all of combat — or rate 0) it stops entirely. Wake sources: the
    // spawn timeout, a strike burst (click), and the pressed-prop flip (the relight effect below).
    const loop = (now: number): void => {
      raf = 0;
      const cfg = getEndTurnConfig();
      const spawning = !pressedRef.current && cfg.boltRate > 0 && cfg.boltAlpha > 0;
      arcs = arcs.filter((a) => now - a.born < cfg.boltLife);
      const spawnArc = (): void => {
        if (Math.random() < 0.5) {
          // EDGE arc — a spark riding one of the diamond's four edges (length = boltScale of the edge).
          const seg = Math.floor(Math.random() * 4);
          const t0 = Math.random() * (1 - cfg.boltScale);
          const [ax, ay] = edgePoint(seg, t0);
          const [bx, by] = edgePoint(seg, t0 + cfg.boltScale);
          arcs.push({ ax, ay, bx, by, born: now, seed: Math.random() * 1e4 });
        } else {
          // CROSS arc — a bolt spanning the gem's FACE between two different edges, shrunk about its
          // midpoint so the length slider still bites (×1.6 keeps crossings long by default).
          const s0 = Math.floor(Math.random() * 4);
          const s1 = (s0 + 1 + Math.floor(Math.random() * 3)) % 4;
          const [px, py] = edgePoint(s0, 0.2 + Math.random() * 0.6);
          const [qx, qy] = edgePoint(s1, 0.2 + Math.random() * 0.6);
          const span = Math.min(1, cfg.boltScale * 1.6);
          const lo = (1 - span) / 2, hi = (1 + span) / 2;
          arcs.push({
            ax: px + (qx - px) * lo, ay: py + (qy - py) * lo,
            bx: px + (qx - px) * hi, by: py + (qy - py) * hi,
            born: now, seed: Math.random() * 1e4,
          });
        }
      };
      if (spawning && now - lastSpawn > 1000 / cfg.boltRate) {
        lastSpawn = now;
        spawnArc();
      }
      if (arcs.length === 0) {
        if (dirty) { ctx.clearRect(0, 0, canvas.width, canvas.height); dirty = false; }
        running = false;
        // Nothing on screen. If the crackle is on, sleep until the next bolt is due (a timeout, not a
        // per-frame rAF); if it's off (pressed / rate 0), stop dead — wake() restarts us.
        if (spawning) {
          const wait = Math.max(16, 1000 / cfg.boltRate - (now - lastSpawn));
          idleTimer = window.setTimeout(() => { idleTimer = 0; wake(); }, wait);
        }
        return;
      }
      raf = requestAnimationFrame(loop);
      running = true;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      dirty = true;
      ctx.lineCap = 'round';
      ctx.strokeStyle = rgba(cfg.boltColor, 1);
      for (const a of arcs) {
        const life = 1 - (now - a.born) / cfg.boltLife; // 1 → 0
        const { ax, ay, bx, by } = a;
        // Perpendicular for the jitter direction.
        const dx = bx - ax, dy = by - ay;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len, ny = dx / len;
        const segs = 9;
        ctx.globalAlpha = cfg.boltAlpha * life;
        ctx.lineWidth = cfg.boltWidth;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        for (let i = 1; i < segs; i++) {
          const t = i / segs;
          // ZIGZAG (owner note 2026-07-16): a forced alternating sign flips direction at EVERY joint, with a
          // shimmering pseudo-random magnitude per joint (seeded sin — deterministic per arc, no allocs),
          // tapered toward the endpoints. More joints + hard flips = jagged bolts, not smooth waves.
          const r = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(a.seed + i * 12.9898 + now * 0.02));
          const j = (i % 2 ? 1 : -1) * r * cfg.boltMag * (1 - Math.abs(t - 0.5) * 0.6);
          ctx.lineTo(ax + dx * t + nx * j, ay + dy * t + ny * j);
        }
        ctx.lineTo(bx, by);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    };
    const wake = (): void => {
      if (running || raf) return;
      running = true;
      raf = requestAnimationFrame(loop);
    };
    wakeRef.current = wake;
    wake();
    return () => {
      if (raf) cancelAnimationFrame(raf);
      if (idleTimer) window.clearTimeout(idleTimer);
      wakeRef.current = () => {};
    };
  }, []);

  // Relight: when the shop reopens (pressed flips false) the ambient crackle resumes — the loop stopped
  // itself the moment the pressed gem's last arc faded, so it needs this nudge to start spawning again.
  useEffect(() => {
    if (!pressed) { wakeRef.current(); struckAtRef.current = -1; } // a new turn: the next End Turn strikes again
  }, [pressed]);

  return (
    <button
      ref={wrapRef}
      data-spec="endturn"
      className={`etbwrap${pressed ? ' pressed' : ''}${urgent && !pressed ? ' urgent' : ''}${combatReady ? ' ready' : ''}${skipReady ? ' skip' : ''}${live ? ' live' : ''}${locked ? ' locked' : ''}${note ? ' noted' : ''}${readyOn && !combatReady && !skipReady ? ' readyon' : ''}${mateView}`}
      disabled={disabled}
      onClick={click}
      onPointerEnter={combatReady || skipReady ? undefined : warmEndTurnArt}
      aria-pressed={readyOn && !combatReady && !skipReady ? true : undefined}
      aria-label={skipReady ? 'Skip combat' : combatReady ? 'End combat and go back to shop' : readyOn ? 'Ready. Press again to cancel' : label ?? 'End your turn and start combat'}
    >
      <canvas ref={canvasRef} className="etb-bolts" aria-hidden="true" />
      <span ref={gem.house} className="gemhouse" aria-hidden="true">
        {/* THE LIGHT ROUND A GEM THAT WANTS A PRESS (R-GEM-STATES-01): yellow to fast forward and green while ready, behind the
            bronze; blue to go back, in front of it (below). Always mounted so it fades; only the lit one breathes, on opacity. */}
        <span className="gemlight fast"><i /></span>
        <span className="gemlight ready"><i /></span>
        {/* The bronze, with an empty socket. It never dims (board furniture). */}
        <img decoding="sync" className="etb-base" src={publicArt(`frames/end_button_base.webp`)} alt="" draggable={false} />
        {/* The blue one stands IN FRONT of the bronze (owner 2027-01-02), with its wisps, and the gem on top of both. */}
        <span className="gemlight back"><i /></span>
        {live && <span className="etb-gembox etb-livefx"><span className="etb-wisp"><i /></span><span className="etb-wisp back"><i /></span></span>}
        {live && <span className="etb-gembox etb-livefx"><GemAura className="etb-aura" glow={false} /></span>}
        {/* The gem. Every look is its own picture, drawn on this canvas (`gemFeel/`). `--etb-gem-*` seat it in the socket. */}
        <span className="etb-gembox etb-seat"><canvas ref={gem.canvas} className="etb-gem gemcanvas" data-look={look} /></span>
        {/* What lies on the gem's face and moves with it: the slow glare, and the fast forward arrows. Each is a still, clipped box
            whose bars move on transform / opacity only. */}
        <span ref={gem.ride} className="gemride">
          <span className="etb-sheen"><span className="etb-sheen-bar" /></span>
          {skipReady && <span className="etb-arrows"><img decoding="sync" src={publicArt(`frames/gem_chevron.webp`)} alt="" draggable={false} /><img decoding="sync" src={publicArt(`frames/gem_chevron.webp`)} alt="" draggable={false} /></span>}
        </span>
      </span>
      <span className="etb-tip" aria-live={note ? 'polite' : undefined}>{note ?? tipRef.current}{note ? <CountdownTail /> : null}</span>
    </button>
  );
});
