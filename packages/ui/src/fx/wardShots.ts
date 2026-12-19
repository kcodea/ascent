/**
 * A Mirror Sheen shot has three places (the minion, the rune, the enemy) and its own timing, more than a def's two
 * anchors can say. The launcher stages them here, by the pair of minions, right before it plays the def, and the
 * `wardGlass` primitive takes them as it spawns. Apart from both so the beat clock never pulls the primitive into the
 * entry chunk.
 */
/** One shot, in screen px. The launcher fills it once; the two slots may be read again at the burst. */
export interface WardShot {
  /** The minion's own slot, and how far from it the Ward broke (a minion that attacked broke it on the enemy). */
  sx: number; sy: number; offX: number; offY: number;
  /** If the slot moved during the charge: how far the glass still has to slide, from the burst on. */
  slipX: number; slipY: number;
  /** The enemy. */
  tx: number; ty: number;
  /** The rune, and its width on screen. */
  qx: number; qy: number; rune: number;
  /** The card's width on screen. */
  card: number;
  /** How hard it hits: 0.9 for a small hit, up to 1.22. */
  power: number;
  /** When the tendril leaves, ms from this Ward's break. */
  burst: number;
  /** This shot draws the rune's own charge and kick. False for a Ward that joined a charge already running. */
  lead: boolean;
  /** Which share of the glass it carries (`part` of `parts`); `parts` 0 = none, for a second hit off the same Ward. */
  part: number; parts: number;
  /** Another shot lands on the same enemy at the same moment: each flash is dimmed, so two do not white it out. */
  shared: boolean;
  /** Variation, so two Wards breaking together do not throw twin clouds. */
  seed: number;
}

export interface StagedShot extends Partial<WardShot> {
  /** Read once as the tendril leaves: where the two slots are now (a row can close up during the charge). */
  slots?: () => { s: { cx: number; cy: number } | null; t: { cx: number; cy: number } | null };
  /** The rune's badge, which swells and kicks. */
  badge?: HTMLElement | null;
  /** The shot's own clock, kept current by the primitive: the beat clock waits on this, not on a guess. */
  clock?: { t: number };
}
const staged = new Map<string, StagedShot>();
const pairOf = (source?: string | null, target?: string | null): string => `${source ?? ''}>${target ?? ''}`;
export function stageWardShot(source: string, target: string, shot: StagedShot): void { staged.set(pairOf(source, target), shot); }
export function takeWardShot(source?: string | null, target?: string | null): StagedShot {
  const key = pairOf(source, target);
  const shot = staged.get(key) ?? {};
  staged.delete(key);
  return shot;
}
