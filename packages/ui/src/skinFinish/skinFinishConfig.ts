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
export const SF_AREAS = ['all', 'highlights', 'subject', 'background'] as const;
export const SF_GLOSS_MOTIONS = ['pointer', 'sweep'] as const;
export const SF_MOTIONS = ['both', 'drift', 'pointer', 'still'] as const;
export const SF_SHAPES = ['pixel', 'star'] as const;

export interface SkinFinishConfig {
  /** Master switch: 0 hides every finish. */
  on: number;
  /** The template last applied (a named starting look, SF_TEMPLATES); 'custom' once nothing matches. Only a label. */
  template: string;
  // THE CARD HOLO (v2): rainbow bars that run with the pointer, glitter flecks, a glare spot, and the lab's tilt
  pk: number;
  pkBlend: (typeof SF_BLENDS)[number];
  /** Where the rainbow and glitter show: all, the bright paint, the subject only, or the background only. */
  pkArea: (typeof SF_AREAS)[number];
  /** How far the rainbow runs across the art as the pointer crosses it. */
  pkTravel: number;
  pkBand: number;
  pkAngle: number;
  pkContrast: number;
  glitter: number;
  glitterSize: number;
  glare: number;
  glareBlend: (typeof SF_BLENDS)[number];
  glareSize: number;
  /** Degrees the lab's preview card turns toward the pointer (the lab only). */
  tilt: number;
  /** The gloss band: follows the pointer (there only while hovered), or a timed sweep. */
  glossMotion: (typeof SF_GLOSS_MOTIONS)[number];
  // HOLO foil (v1, the soft wash)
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

/* v2 (owner 2026-12-02: "something more like a real pokemon holo card", "just the background holo and the subject not",
   "a gloss that is also reactive to mouse"): the Classic holo template. The v1 finishes start at zero and keep the
   owner's v1 tuning underneath, so raising a strength brings that look back. */
export const SF_DEFAULTS: SkinFinishConfig = {
  on: 1, template: 'Classic holo',
  pk: 0.55, pkBlend: 'color-dodge', pkArea: 'background', pkTravel: 35, pkBand: 1.8, pkAngle: 110, pkContrast: 1.5,
  glitter: 0.8, glitterSize: 45, glare: 0.55, glareBlend: 'overlay', glareSize: 130, tilt: 14,
  holo: 0, holoStyle: 'gold', holoBlend: 'overlay', holoArea: 'all', holoMotion: 'pointer', holoSpeed: 3.5, holoAngle: 139, holoBand: 0.75,
  gloss: 0.3, glossMotion: 'pointer', glossBlend: 'overlay', glossCycle: 8, glossWidth: 26, edge: 0.4,
  emboss: 0, embossBlend: 'hard-light',
  sparkle: 0, sparkleCount: 12, sparkleShape: 'star', sparkleSize: 0.75, sparkleSpeed: 2.5,
};

/**
 * TEMPLATES (owner 2026-12-02: "align on some general templates so we can apply them to cards at scale"): a named look
 * is a handful of values laid over the defaults. Picking one in the lab writes them all; any skin could later name a
 * template instead of carrying its own numbers.
 */
export const SF_TEMPLATES: Readonly<Record<string, Partial<SkinFinishConfig>>> = {
  'Classic holo': {},
  'Subject foil': { pkArea: 'subject', glitter: 0.5 },
  'Full foil': { pkArea: 'all', pk: 0.6, glitter: 0.6 },
  'Cosmos': { pkArea: 'background', pk: 0.25, glitter: 1, glitterSize: 30, pkTravel: 45 },
  'Gold accents': { pkArea: 'highlights', pk: 0.9, glitter: 0.35, pkBand: 1.6 },
  'Gloss print': { pk: 0, glitter: 0, glare: 0.35, gloss: 0.45, edge: 0.7, emboss: 0.4 },
  'Embossed foil': { pkArea: 'all', pk: 0.5, glitter: 0.3, emboss: 0.45, edge: 0.6 },
};
export const SF_TEMPLATE_NAMES: readonly string[] = [...Object.keys(SF_TEMPLATES), 'custom'];

/** How many sparkles a card mounts (the count knob shows the first N). */
export const SF_SPARK_MAX = 12;

const KEY = 'ascent.skinfinish.v2'; // v2: the card holo; v1's saved look is left alone under the old key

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
  set('--sf-pk-a', cfg.pk);
  set('--sf-pk-blend', cfg.pkBlend);
  set('--sf-pk-travel', cfg.pkTravel);
  set('--sf-pk-band', cfg.pkBand);
  set('--sf-pk-angle', `${cfg.pkAngle}deg`);
  set('--sf-pk-contrast', cfg.pkContrast);
  set('--sf-glit-a', cfg.glitter);
  set('--sf-glit-size', `${cfg.glitterSize}%`);
  set('--sf-glare-a', cfg.glare);
  set('--sf-glare-blend', cfg.glareBlend);
  set('--sf-glare-size', cfg.glareSize);
  set('--sf-tilt', cfg.tilt);
  root.dataset.sfPkArea = cfg.pkArea;
  root.dataset.sfGloss = cfg.glossMotion;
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
  if (cfg.pk <= 0) off.push('pk');
  if (cfg.glitter <= 0) off.push('glit');
  if (cfg.glare <= 0) off.push('glare');
  if (cfg.holo <= 0) off.push('holo');
  if (cfg.gloss <= 0) off.push('gloss');
  if (cfg.edge <= 0) off.push('edge');
  if (cfg.emboss <= 0) off.push('emboss');
  if (cfg.sparkle <= 0 || cfg.sparkleCount <= 0) off.push('spark');
  root.dataset.sfOff = off.join(' ');
}

export function setSkinFinishValue(key: keyof SkinFinishConfig, value: number | string): void {
  // picking a TEMPLATE writes its whole look; moving any other knob makes the look 'custom'
  const tpl = key === 'template' ? SF_TEMPLATES[String(value)] : undefined;
  cfg = (tpl ? { ...SF_DEFAULTS, ...tpl, template: String(value), tilt: cfg.tilt } : { ...cfg, [key]: value, ...(key === 'template' || key === 'tilt' || key === 'on' ? {} : { template: 'custom' }) }) as SkinFinishConfig;
  try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch { /* private mode */ }
  applySkinFinishVars();
}

export function resetSkinFinishConfig(): void {
  cfg = { ...SF_DEFAULTS };
  try { localStorage.removeItem(KEY); } catch { /* private mode */ }
  applySkinFinishVars();
}

applySkinFinishVars();
