/**
 * SKIN FINISH (SPIKE, owner 2026-12-02: "i want to test putting holographic sheen over specific minion cosmetics. can
 * we test it on 8bit sylus?", then "what type of finishes and textures we can put on minion art, gloss, embossed edges,
 * sparkles"). The knobs for the four finishes a minion skin's art can wear (SkinFinish.tsx, skinFinish.css):
 * HOLO foil, a GLOSS band (with edges that catch it), a pressed EMBOSS, and SPARKLES.
 *
 * Throwaway test bed: one global look, tuned in the dev menu's "Skin Finish Lab", applied to every skin listed in
 * skinFinish.ts. Every value is written to `:root` as a `--sf-*` custom property (numbers, blend keywords) or a
 * `data-sf-*` attribute (named choices), so moving a slider never re-renders a card.
 */
export const SF_HOLO_STYLES = ['pearl', 'gold', 'opal', 'rainbow'] as const;
export const SF_BLENDS = ['screen', 'color-dodge', 'overlay', 'soft-light', 'hard-light', 'plus-lighter'] as const;
export const SF_AREAS = ['all', 'highlights'] as const;
export const SF_MOTIONS = ['both', 'drift', 'pointer', 'still'] as const;
export const SF_SHAPES = ['pixel', 'star'] as const;

export interface SkinFinishConfig {
  /** Master switch: 0 hides every finish. */
  on: number;
  // HOLO foil
  holo: number;
  holoStyle: (typeof SF_HOLO_STYLES)[number];
  holoBlend: (typeof SF_BLENDS)[number];
  /** Where the foil shows: the whole picture, or only its bright paint (the shine map). */
  holoArea: (typeof SF_AREAS)[number];
  /** drift = a slow sway on its own; pointer = leans with the pointer over the card; both; still. */
  holoMotion: (typeof SF_MOTIONS)[number];
  holoSpeed: number;
  holoAngle: number;
  holoBand: number;
  // GLOSS band
  gloss: number;
  glossBlend: (typeof SF_BLENDS)[number];
  glossCycle: number;
  glossWidth: number;
  /** How brightly the art's edges catch the band as it passes (the edges map). */
  edge: number;
  // EMBOSS
  emboss: number;
  embossBlend: (typeof SF_BLENDS)[number];
  // SPARKLES
  sparkle: number;
  sparkleCount: number;
  sparkleShape: (typeof SF_SHAPES)[number];
  sparkleSize: number;
  sparkleSpeed: number;
}

/* Owner-tuned 2026-12-02 on 8 Bit Sylus (pasted from the lab's Copy values). */
export const SF_DEFAULTS: SkinFinishConfig = {
  on: 1,
  holo: 0.7, holoStyle: 'gold', holoBlend: 'overlay', holoArea: 'all', holoMotion: 'pointer', holoSpeed: 3.5, holoAngle: 139, holoBand: 0.75,
  gloss: 0.28, glossBlend: 'overlay', glossCycle: 8, glossWidth: 26, edge: 0.7,
  emboss: 0.49, embossBlend: 'hard-light',
  sparkle: 1, sparkleCount: 12, sparkleShape: 'star', sparkleSize: 0.75, sparkleSpeed: 2.5,
};

/** How many sparkles a card mounts (the count knob shows the first N). */
export const SF_SPARK_MAX = 12;

const KEY = 'ascent.skinfinish';

let cfg: SkinFinishConfig = (() => {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return { ...SF_DEFAULTS, ...(saved && typeof saved === 'object' ? (saved as Partial<SkinFinishConfig>) : {}) };
  } catch {
    return { ...SF_DEFAULTS };
  }
})();

export function getSkinFinishConfig(): SkinFinishConfig {
  return cfg;
}

export function applySkinFinishVars(): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const set = (k: string, v: string | number): void => root.style.setProperty(k, String(v));
  set('--sf-holo-a', cfg.holo);
  set('--sf-holo-blend', cfg.holoBlend);
  set('--sf-holo-speed', `${cfg.holoSpeed}s`);
  set('--sf-holo-angle', `${cfg.holoAngle}deg`);
  set('--sf-holo-band', cfg.holoBand);
  set('--sf-gloss-a', cfg.gloss);
  set('--sf-gloss-blend', cfg.glossBlend);
  set('--sf-gloss-cycle', `${cfg.glossCycle}s`);
  set('--sf-gloss-w', `${cfg.glossWidth}%`);
  set('--sf-edge-a', cfg.edge);
  set('--sf-emboss-a', cfg.emboss);
  set('--sf-emboss-blend', cfg.embossBlend);
  set('--sf-spark-a', cfg.sparkle);
  set('--sf-spark-n', cfg.sparkleCount);
  set('--sf-spark-size', cfg.sparkleSize);
  set('--sf-spark-speed', cfg.sparkleSpeed);
  root.dataset.sfHolo = cfg.holoStyle;
  root.dataset.sfArea = cfg.holoArea;
  root.dataset.sfMotion = cfg.holoMotion;
  root.dataset.sfShape = cfg.sparkleShape;
  // a finish at zero is not drawn at all (no layer, no animation)
  const off: string[] = [];
  if (!cfg.on) off.push('all');
  if (cfg.holo <= 0) off.push('holo');
  if (cfg.gloss <= 0) off.push('gloss');
  if (cfg.edge <= 0) off.push('edge');
  if (cfg.emboss <= 0) off.push('emboss');
  if (cfg.sparkle <= 0 || cfg.sparkleCount <= 0) off.push('spark');
  root.dataset.sfOff = off.join(' ');
}

export function setSkinFinishValue(key: keyof SkinFinishConfig, value: number | string): void {
  cfg = { ...cfg, [key]: value } as SkinFinishConfig;
  try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch { /* private mode */ }
  applySkinFinishVars();
}

export function resetSkinFinishConfig(): void {
  cfg = { ...SF_DEFAULTS };
  try { localStorage.removeItem(KEY); } catch { /* private mode */ }
  applySkinFinishVars();
}

applySkinFinishVars();
