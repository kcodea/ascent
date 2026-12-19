/**
 * THE PICKED OPTION'S WISPS AND MOTES (owner 2026-12-11: "when one is selected, can we have wisps and motes floating up (reference
 * the motes effects we have on tier 6 medallions)"; aura.css). Drawn inside the picked top-nav section and the picked tab of every
 * tab row, behind its word. Fixed lanes (% across the tab), paces and starts, so the set never changes between renders. `d` is
 * negative: every one is already mid-flight when the tab lights.
 */
import type { CSSProperties, ReactNode } from 'react';
import './aura.css';

const MOTES: readonly { x: number; t: number; d: number; c: 0 | 1 }[] = [
  { x: 22, t: 3.0, d: 0, c: 0 }, { x: 68, t: 3.4, d: -0.4, c: 0 }, { x: 44, t: 2.7, d: -0.9, c: 1 }, { x: 82, t: 3.2, d: -1.3, c: 0 },
  { x: 14, t: 3.5, d: -1.7, c: 0 }, { x: 56, t: 2.9, d: -2.0, c: 0 }, { x: 34, t: 3.3, d: -2.4, c: 0 }, { x: 74, t: 2.8, d: -1.1, c: 1 },
  { x: 50, t: 3.6, d: -2.9, c: 0 }, { x: 90, t: 3.1, d: -2.2, c: 0 },
];
const WISPS: readonly { x: number; t: number; d: number; sw: 1 | -1 }[] = [
  { x: 28, t: 4.2, d: 0, sw: 1 }, { x: 62, t: 4.8, d: -1.3, sw: -1 }, { x: 46, t: 4.5, d: -2.6, sw: 1 }, { x: 78, t: 5.0, d: -3.7, sw: -1 },
];

// A WIDE strip (a whole panel header, not one tab): more of each, spread evenly, so a long line is not left thin.
const WIDE_MOTES: typeof MOTES = Array.from({ length: 26 }, (_, i) => {
  const t = Math.round((3.1 + 0.5 * Math.sin(i * 2.4)) * 100) / 100;
  return { x: 3 + ((i * 37) % 95), t, d: -Math.round((i / 26) * t * 100) / 100, c: i % 6 === 2 ? 1 : 0 };
});
const WIDE_WISPS: typeof WISPS = Array.from({ length: 10 }, (_, i) => {
  const t = Math.round((4.6 + 0.4 * Math.sin(i * 1.7)) * 100) / 100;
  return { x: 5 + ((i * 29) % 91), t, d: -Math.round((i / 10) * t * 100) / 100, sw: i % 2 ? -1 : 1 };
});

export function PhAura({ wide = false }: { wide?: boolean } = {}): ReactNode {
  const wisps = wide ? WIDE_WISPS : WISPS;
  const motes = wide ? WIDE_MOTES : MOTES;
  return (
    <span className="phk-aura" aria-hidden="true">
      {wisps.map((w, i) => <i key={`w${i}`} className="na-wisp" style={{ '--x': `${w.x}%`, '--t': `${w.t}s`, '--d': `${w.d}s`, '--sw': w.sw } as CSSProperties} />)}
      {motes.map((m, i) => <i key={`m${i}`} className={`na-mote c${m.c}`} style={{ '--x': `${m.x}%`, '--t': `${m.t}s`, '--d': `${m.d}s` } as CSSProperties} />)}
    </span>
  );
}
