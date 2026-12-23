import { memo, useCallback, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type Ref } from 'react';
import { type AncientId, type RunState } from '@game/sim';
import { sfx } from '../sfx';
import { AncientFace } from './AncientFace';
import { ancientPowerArt } from '../art';
import { getAncientsConfig, subscribeAncientsConfig, type AncientsFullConfig } from './ancientsConfig';
import { prefersReducedMotion, takePickRelease, useAwakenDemo } from './ancientsFx';
import { playPickImpactNow } from './ancientPickSlam';
import './ancients.css';

/**
 * THE AWAKENED HERO POWER (owner rulings 2026-09-25: "cleaner and more minimalistic"). Once picked, the Ancient is simply
 * the right HALF of the round hero-power button (`AncientSplit`, rendered inside the button). Nothing else overlays it;
 * its hover is the power's own tip, which prints the combined text. The meter that leads here is `AncientPlate.tsx`, on
 * the table frame (R-ANCIENT-PLATE-01; it replaced the ring round the button and its "Ancients 7/16" pill).
 *
 * PERF: loop-free. Everything is a one-shot WAAPI transform / opacity.
 */
export function useAncCfg(): AncientsFullConfig {
  return useSyncExternalStore(subscribeAncientsConfig, getAncientsConfig, getAncientsConfig);
}

/**
 * THE MEMO THAT HOLDS (R-PERF-LOBBY-STABLE-01, perf pass 2026-11-18). The Ancient components are `memo`'d on
 * `{ run }`, and the reducer clones the run on every dispatch, so the default identity check never held: each one
 * re-rendered on every buy, sell and roll. They read four things off the run (whether Ancients are on, the phase, the
 * hero, and the small `ancients` record), so this compares those. The record is a few numbers and ids; its JSON is a
 * cheap, complete comparison of it.
 */
export function sameAncientRun(a: { run: RunState }, b: { run: RunState }): boolean {
  const x = a.run; const y = b.run;
  if (x === y) return true;
  if (x.ancientsEnabled !== y.ancientsEnabled || x.phase !== y.phase || x.heroId !== y.heroId) return false;
  return x.ancients === y.ancients || JSON.stringify(x.ancients) === JSON.stringify(y.ancients);
}

/**
 * THE SPLIT hero-power face (rendered INSIDE `.heropowerbtn`, over the art): the Ancient's face is the right HALF of
 * the round button, with a fine cream divider. On a fresh pick (or the tuner's ▶) it plays the FOLLOW-THROUGH of the
 * pick's slam (owner 2026-09-27: "give more emphasis on the choice slamming the hero power"; the chosen card itself
 * now flies in, `ancientPickSlam.ts`, replacing the triple's `gild-trail`):
 *   at the slam's RELEASE (after its hit-stop) the crack draws, the half slides in through it, one light shine sweeps.
 *   The tuner's ▶ Awaken has no card to fly, so it plays the impact on the button itself, then the same reveal.
 * It always plays through (no click-to-skip, owner 2026-09-26). Reduced motion: a plain fade.
 */
export const AncientSplit = memo(function AncientSplit({ run }: { run: RunState }) {
  const anc = run.ancientsEnabled ? run.ancients : undefined;
  const demo = useAwakenDemo();
  const cfg = useAncCfg();
  const picked = anc?.picked;
  // The tuner's ▶ shows its Ancient for the length of the demo, then the run's own (if any) comes back.
  const id: AncientId | undefined = demo?.id ?? picked;
  const pickSeq = anc?.pickSeq ?? 0;
  const demoSeq = demo?.seq ?? 0;
  const btnRef = useRef<HTMLSpanElement | null>(null);
  const halfRef = useRef<HTMLSpanElement | null>(null);
  const seamRef = useRef<SVGSVGElement | null>(null);
  const shineRef = useRef<HTMLSpanElement | null>(null);
  // Mounting on an already-picked run (a reload, a remount) shows the settled split: no beat (the refs start at the
  // current seqs). Only a pick or a ▶ that happens while mounted plays it.
  const lastPick = useRef(pickSeq);
  const lastDemo = useRef(demoSeq);
  const [hidden, setHidden] = useState(false);

  const reveal = useCallback(() => {
    setHidden(false);
    const cfg = getAncientsConfig();
    const reduced = prefersReducedMotion();
    const half = halfRef.current, seam = seamRef.current, shine = shineRef.current;
    // 1. THE CRACK OPENS: its edge draws top to bottom (a one-shot dash sweep on a static path).
    const openMs = reduced ? 0 : Math.max(0, cfg.crackOpenMs);
    const inAt = openMs * 0.5; // the half starts through the crack while it is still drawing: one motion, no gap
    if (openMs > 0 && seam) {
      for (const line of Array.from(seam.querySelectorAll<SVGPolylineElement>('polyline'))) {
        if (typeof line.animate === 'function') line.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: openMs, easing: 'cubic-bezier(0.5, 0, 0.3, 1)', fill: 'backwards' });
      }
    }
    // 2. ...and the Ancient shows through it.
    if (half && typeof half.animate === 'function') {
      half.animate(reduced
        ? [{ opacity: 0 }, { opacity: 1 }]
        : [{ opacity: 0, transform: 'translateX(4%)' }, { opacity: 1, transform: 'translateX(0)' }],
      { duration: reduced ? 200 : cfg.splitMs, delay: inAt, easing: 'cubic-bezier(0.16, 0.9, 0.24, 1)', fill: 'backwards' });
    }
    if (!reduced && cfg.shineMs > 0 && shine && typeof shine.animate === 'function') {
      shine.animate([
        { transform: 'translateX(-130%) skewX(-18deg)', opacity: 0 },
        { transform: 'translateX(-20%) skewX(-18deg)', opacity: 1, offset: 0.35 },
        { transform: 'translateX(140%) skewX(-18deg)', opacity: 0 },
      ], { duration: cfg.shineMs, delay: inAt + cfg.splitMs * 0.35, easing: 'cubic-bezier(0.4, 0, 0.3, 1)', fill: 'backwards' });
    }
    if (cfg.revealGain > 0) { sfx.runeSelectImplosion(cfg.revealGain); sfx.equipmentSheen(cfg.revealGain, (inAt + cfg.splitMs * 0.35) / 1000); }
  }, []);

  useLayoutEffect(() => {
    const fresh = pickSeq > lastPick.current || demoSeq > lastDemo.current;
    lastPick.current = pickSeq;
    lastDemo.current = Math.max(lastDemo.current, demoSeq);
    if (!id || !fresh) return;
    // The pick's slam noted when it releases; the crack opens on that frame. No slam (the tuner's ▶ Awaken): the
    // impact plays here, now. No click-to-skip (owner 2026-09-26).
    const releaseAt = takePickRelease();
    if (releaseAt == null) { playPickImpactNow(id); reveal(); return; }
    const wait = releaseAt - performance.now();
    if (wait <= 0) { reveal(); return; }
    setHidden(true);
    const t = window.setTimeout(reveal, wait);
    return () => { window.clearTimeout(t); };
  }, [id, pickSeq, demoSeq, reveal]);

  if (!id) return <span ref={btnRef} className="anc-split-anchor" aria-hidden="true" />;
  return <SplitFace id={id} cfg={cfg} hidden={hidden} btnRef={btnRef} halfRef={halfRef} seamRef={seamRef} shineRef={shineRef} />;
}, sameAncientRun);

/** The split face's markup: the Ancient's half through the crack, the crack's edge, and the (still) shine. Shared by the
 *  live button (`AncientSplit`, which animates the refs) and the static record view (`AncientSplitStatic`). */
function SplitFace({ id, cfg, hidden = false, btnRef, halfRef, seamRef, shineRef }: {
  id: AncientId; cfg: AncientsFullConfig; hidden?: boolean;
  btnRef?: Ref<HTMLSpanElement>; halfRef?: Ref<HTMLSpanElement>; seamRef?: Ref<SVGSVGElement>; shineRef?: Ref<HTMLSpanElement>;
}) {
  const art = crackGeometry(cfg, id);
  const hasPowerArt = !!ancientPowerArt(id);
  return (
    <span ref={btnRef} className="anc-split" aria-hidden="true">
      {/* The Ancient's half: its hero-power art at the SAME size and place as the power's own art (the power's
          --hpb-art-* fit, then this Ancient's tuner fit), clipped to the right of the crack. */}
      <span ref={halfRef} className="anc-split-half" style={{ clipPath: art.clip, ...(hidden ? { opacity: 0 } : {}) }}>
        {hasPowerArt
          ? <span className="anc-split-art" style={art.fit}><AncientFace id={id} variant="power" /></span>
          : <AncientFace id={id} className="anc-split-emblem" />}
      </span>
      {/* The crack's edge: a soft shadow just inside it, then the thin bright highlight. Static paths. */}
      <svg ref={seamRef} className="anc-split-crack" viewBox="0 0 100 100" preserveAspectRatio="none" style={hidden ? { opacity: 0 } : undefined}>
        {cfg.crackShadow > 0 && <polyline className="anc-crack-shadow" points={art.shadowPts} pathLength={1} strokeDasharray="1" style={{ opacity: cfg.crackShadow, strokeWidth: `calc(${Math.max(1, cfg.crackEdge) * 2.5} * var(--u))` }} />}
        {cfg.crackEdge > 0 && <polyline className="anc-crack-edge" points={art.pts} pathLength={1} strokeDasharray="1" style={{ opacity: cfg.crackEdgeAlpha, strokeWidth: `calc(${cfg.crackEdge} * var(--u))` }} />}
      </svg>
      <span className="anc-split-shinewrap"><span ref={shineRef} className="anc-split-shine" /></span>
    </span>
  );
}

/** THE SETTLED SPLIT for a RECORD (R-RESULTS-ANCIENT-01): the same cracked face the live button settles on, for a picked
 *  Ancient read off a finished game. No run, no reveal beat, no sound: it is a still picture. Render it inside a
 *  `.heropowerbtn`, over its `.hpb-artwrap`. */
export const AncientSplitStatic = memo(function AncientSplitStatic({ id }: { id: AncientId }) {
  const cfg = useAncCfg();
  return <SplitFace id={id} cfg={cfg} />;
});

/** Fixed pseudo-random numbers in [0, 1): deterministic, so the crack never changes shape between renders. */
const rnd = (i: number, salt: number): number => (((Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453) % 1) + 1) % 1;

/**
 * The crack's zig-zag (in % of the button), its right-side clip polygon, and the Ancient art's fit.
 *
 * JAGGED END TO END (owner 2026-09-25: "the bottom half of it loses the crack aspect"). Every vertex swings the FULL
 * amplitude (never a taper), sides alternate so each segment is a sharp zig, the vertical spacing is irregular, and
 * every long segment gets a small kink so no stretch reads as a smooth line. Only the two end points sit off-circle
 * (beyond the button edge), so nothing near the rim flattens.
 */
function crackGeometry(cfg: AncientsFullConfig, id: AncientId): { pts: string; shadowPts: string; clip: string; fit: CSSProperties } {
  const k = cfg as unknown as Record<string, number>;
  const x0 = cfg.crackX + (k[`${id}Crack`] ?? 0);
  const n = Math.max(2, Math.round(cfg.crackSegs));
  const amp = cfg.crackJag;
  // Irregular row heights spanning -4% .. 104%.
  const weights = Array.from({ length: n }, (_, i) => 0.7 + 0.6 * rnd(i, 1));
  const total = weights.reduce((t, w) => t + w, 0);
  const pts: [number, number][] = [];
  let y = -4;
  for (let i = 0; i <= n; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    pts.push([x0 + side * amp * (0.75 + 0.25 * rnd(i, 2)), y]);
    if (i < n) {
      const h = (108 * weights[i]!) / total;
      // A small kink partway down this zig, off the straight line between its two vertices.
      const t = 0.35 + 0.3 * rnd(i, 3);
      const nextSide = -side;
      const xa = x0 + side * amp * (0.75 + 0.25 * rnd(i, 2));
      const xb = x0 + nextSide * amp * (0.75 + 0.25 * rnd(i + 1, 2));
      pts.push([xa + (xb - xa) * t + (rnd(i, 4) - 0.5) * amp * 0.6, y + h * t]);
      y += h;
    }
  }
  const fmt = (p: [number, number][]): string => p.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
  const clip = `polygon(${pts.map(([x, y]) => `${x.toFixed(2)}% ${y.toFixed(2)}%`).join(', ')}, 102% 102%, 102% -2%)`;
  const X = k[`${id}X`] ?? 0, Y = k[`${id}Y`] ?? 0, S = k[`${id}S`] ?? 1, R = k[`${id}R`] ?? 0;
  const fit: CSSProperties = {
    transform: `translate(calc((var(--hpb-art-x, 0) + ${X}) * var(--u)), calc((var(--hpb-art-y, 0) + ${Y}) * var(--u))) scale(calc(var(--hpb-art-s, 1.03) * ${S})) rotate(${R}deg)`,
  };
  return { pts: fmt(pts), shadowPts: fmt(pts.map(([x, y]) => [x + 1.2, y])), clip, fit };
}


// (THE ANCIENT PILL is removed, owner 2026-12-03: the Ancient's name is on the right of the power tip's title row.)
