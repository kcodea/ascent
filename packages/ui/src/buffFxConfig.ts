import { CAPTAIN_ID } from './captainHorn/hornTiming';
import type { DescendPresetCfg } from './descendPresets';

/**
 * Tunable parameters for the BUFF FX — the animation that plays on a minion when something buffs it: the
 * **descend** (a ribbon dropping onto the card) and its **landing pulse**, plus the **wave pacing** used by
 * itemized per-z rewards (Blueprint Cache's "+2/+2 per Attachment", Rune of Spending / Action, Forsaken
 * Speed) on their End-of-Turn beat.
 *
 * Wave pacing (owner ask 2026-07-18): an itemized reward fires one WAVE per unit of its scaler, and every
 * eligible minion is hit inside the same wave (so all the Mechs pulse together). `waveGapMs` is the MINIMUM
 * gap between waves — the old formula divided the beat by the event count, so a big board compressed the
 * steps into an unreadable smear. Waves now hold their spacing; `waveMaxTotalMs` caps the whole run so a
 * huge board still finishes inside its beat (past the cap, the remaining waves land together).
 *
 * Same pattern as the other FX configs: localStorage-persisted, dialed via the DEV "✨ Buff FX" tuner
 * (`BuffFxTuner.tsx`); read at fire time, so edits apply to the NEXT buff. Production ships the DEFAULTS.
 */
export interface BuffFxConfig {
  waveGapMs: number;       // ms — MINIMUM gap between itemized waves (the readability floor)
  waveMaxTotalMs: number;  // ms — cap on the whole wave run; past this, the rest land together
  waveMaxCount: number;    // MAX distinct waves; beyond this they merge (fx/land.ts `maxGroups`)
  startHeight: number;     // px — how far above the card the descend ribbon starts
  dropMs: number;          // ms — the fall
  retractMs: number;       // ms — the ribbon withdrawing after it lands
  baseWidth: number;       // px — ribbon width at the top
  tipWidth: number;        // px — ribbon width at the tip
  coreAlpha: number;       // 0..1 — ribbon opacity (the read is mostly carried by the landing pulse)
  ringCount: number;       // landing pulse: shockwave rings
  ringSize: number;        // px radius
  ringWidth: number;       // px stroke
  ringMs: number;          // ms — ring expand + fade
  coreFlashSize: number;   // px radius — the landing core flash
  coreFlashMs: number;     // ms — core flash lifetime
  sparkCount: number;      // landing sparks
  sparkSpeed: number;      // px/s — spark speed
  sparkSize: number;       // px — spark size
  sparkLife: number;       // ms — spark lifetime
  /** ms — when the Spirit tendril's landing CUE fires, relative to its landing BURST going off: 0 = with the burst,
   *  negative = before it (lead the strike), positive = after. Owner ask 2026-09-17 ("the tendrils have a travel
   *  time, so they should be slightly offset"). */
  spiritSfxOffsetMs: number;
  /** ms — STAGGER between successive Spirit ribbons fired in the same burst (a board-wide buff): the k-th hit
   *  launches k × this later, and its landing cue + stat roll follow its own ribbon. Owner ask 2026-09-17
   *  ("I want each buff that goes out to be slightly offset"). 0 = every hit at once, as before. */
  spiritHitStaggerMs: number;
  /** Undead Aura cue: a second aura sound within this many ms of the last is dropped (a burst in the same few
   *  frames stays one sound); anything slower overlaps freely (owner 2026-09-18: every 0.3 s should overlap). */
  undeadAuraSfxGapMs: number;
  /** A spell's own cast effect (Growth's `growth-effect`): a second play of the SAME def within this many ms of the
   *  last one that sounded plays its visuals but drops its sound, so two Fatecarvers casting Growth on one attack
   *  (or a doubled cast) ring once (owner 2026-09-24: "give it the same behavior as the undead aura sfx timing").
   *  Every phase and every source (player, rune, card). */
  spellCastSfxGapMs: number;
}

const DEFAULTS: BuffFxConfig = {
  // Owner-tuned 2026-09-17 (dialled in the Buff tuner and baked as the shipped values; the descend preset's
  // own numbers no longer feed these; `tunedDescend` still folds them over the preset's colours/blend).
  waveGapMs: 150, waveMaxTotalMs: 900, waveMaxCount: 6,
  startHeight: 71, dropMs: 340, retractMs: 180,
  baseWidth: 81.5, tipWidth: 38.5, coreAlpha: 0.05,
  ringCount: 2, ringSize: 90, ringWidth: 6, ringMs: 500,
  coreFlashSize: 115, coreFlashMs: 470,
  sparkCount: 46, sparkSpeed: 410, sparkSize: 3, sparkLife: 850,
  spiritSfxOffsetMs: 0, // relative to the Spirit def's LANDING BURST (its target-anchored `at`), not the ribbon's arrival
  spiritHitStaggerMs: 90,
  undeadAuraSfxGapMs: 120,
  // Two Fatecarvers' Growths on one attack land in the SAME frame (0 ms apart: both `sc` events sit in one moment
  // and the cue plays them in one loop), so the aura's 120 ms collapses them with room to spare.
  spellCastSfxGapMs: 120,
};

/** Slider bounds for the DEV tuner — [min, max, step] per key. */
export const BUFFFX_RANGES: Partial<Record<keyof BuffFxConfig, [number, number, number]>> = {
  waveGapMs: [0, 600, 10], waveMaxTotalMs: [200, 3000, 50], waveMaxCount: [1, 20, 1],
  startHeight: [0, 300, 5], dropMs: [40, 1200, 10], retractMs: [0, 800, 10],
  baseWidth: [0, 200, 1], tipWidth: [0, 200, 1], coreAlpha: [0, 1, 0.01],
  ringCount: [0, 6, 1], ringSize: [0, 300, 5], ringWidth: [0, 30, 1], ringMs: [0, 1200, 10],
  coreFlashSize: [0, 300, 5], coreFlashMs: [0, 1200, 10],
  sparkCount: [0, 120, 1], sparkSpeed: [0, 900, 10], sparkSize: [1, 24, 1], sparkLife: [100, 2000, 10],
  spiritSfxOffsetMs: [-400, 800, 5],
  spiritHitStaggerMs: [0, 300, 5],
  undeadAuraSfxGapMs: [0, 1000, 10],
  spellCastSfxGapMs: [0, 1000, 10],
};

/** The shipped values, exported so the tuner can mark which controls you have moved away from them. */
export { DEFAULTS as BUFFFX_DEFAULTS };

const KEY = 'ascent.bufffx';
// Dev-only persistence: production always renders the shipped DEFAULTS.
let cfg: BuffFxConfig = (() => {
  if (!import.meta.env.DEV) return { ...DEFAULTS };
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return { ...DEFAULTS, ...(saved && typeof saved === 'object' ? (saved as Partial<BuffFxConfig>) : {}) };
  } catch {
    return { ...DEFAULTS };
  }
})();

export function getBuffFxConfig(): BuffFxConfig {
  return cfg;
}
export function setBuffFxValue(key: keyof BuffFxConfig, value: number): void {
  cfg = { ...cfg, [key]: value };
  try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch { /* ignore */ }
}
export function resetBuffFxConfig(): void {
  cfg = { ...DEFAULTS };
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}

/** The descend preset with the live tuner values folded over it — colors/blend stay with the preset so a
 *  future per-tribe look still works; only the dialed geometry/timing is overridden. */
export function tunedDescend(base: DescendPresetCfg): DescendPresetCfg {
  const c = cfg;
  return {
    ...base,
    startHeight: c.startHeight, dropMs: c.dropMs, retractMs: c.retractMs,
    baseWidth: c.baseWidth, tipWidth: c.tipWidth, coreAlpha: c.coreAlpha,
    pulse: {
      ...base.pulse,
      ringCount: c.ringCount, ringSize: c.ringSize, ringWidth: c.ringWidth, ringMs: c.ringMs,
      coreFlashSize: c.coreFlashSize, coreFlashMs: c.coreFlashMs,
      sparkCount: c.sparkCount, sparkSpeed: c.sparkSpeed, sparkSize: c.sparkSize, sparkLife: c.sparkLife,
    },
  };
}

/** The per-wave gap for an itemized reward with `waveCount` waves: the tuned minimum, squeezed only if the
 *  whole run would exceed `waveMaxTotalMs`. Returns 0 for a single wave (nothing to stagger). */
export function waveGapFor(waveCount: number): number {
  if (waveCount <= 1) return 0;
  const c = cfg;
  return Math.min(c.waveGapMs, Math.floor(c.waveMaxTotalMs / (waveCount - 1)));
}


/**
 * Collapse buff-FX events to ONE per (wave, target). K Brightwing Brokers each capture a source→target tendril
 * to every OTHER minion, so a single buy emits K×(M−1) events — each a per-frame-retessellated ribbon that
 * janks the shop with several Brokers up (owner report). A target's stats jump ONCE (the K buffs are summed in
 * the sim, and the +X/+Y float shows the total), so one tendril per target is the correct read AND cuts the FX
 * K-fold. Keyed by `(fxWave, target)`: untagged buffs (Brightwing — `fxWave` undefined, all share the 'u'
 * bucket) collapse to one tendril per target; tagged itemized-reward events dedupe only within their own wave,
 * so the between-wave stagger survives. Pure + presentation-only — the sim's `recruitBuffFx` is never mutated.
 *
 * WHICH of a key's events survives (owner report 2026-09-09, Earthbreaker): a SOURCE-ATTRIBUTED event (a minion
 * tendril, `sourceUid` set) BEATS a sourceless one (a spell/deathrattle descend). When a minion buffs a unit
 * the SAME action a spell also buffs it — cast a Shop spell with Earthbreaker (Dragons +2/+3) on board and the
 * spell's own buff and Earthbreaker's both land on the Dragon — collapsing to the spell's sourceless descend
 * SWALLOWS Earthbreaker's tendril, which is the more informative read (it shows WHO buffed). So among a key's
 * events we keep the first source-attributed one if any, else the first. Ordering is otherwise preserved.
 *
 * WARHORN CAPTAIN's Shouts (R-CAPTAIN-HORN-01) are each shown, so one Captain's gains to a target are ADDED into one record (the
 * fires with them) and never swallow, or are swallowed by, anyone else's.
 */
export function coalesceBuffFxByTarget<T extends { targetUid: string; fxWave?: number; sourceUid?: string; sourceRuneId?: string; fromRune?: string; fromHeroPower?: true; sourceCardId?: string; shoutFires?: number; core?: { gift: string }; attack?: number; health?: number }>(events: readonly T[]): T[] {
  const best = new Map<string, T>();
  const order: string[] = [];
  for (const ev of events) {
    // A HERO POWER's grant (`fromHeroPower`, Hunch × Bonds) is a separate presentation from the cast that set it off:
    // it keeps its own key, so a stat spell buffing the same minion can never swallow its tendril (owner 2026-09-30,
    // "ancient of bonds doesnt have tendrils": Growth's record won the target and the Bonds ribbon was dropped).
    const horn = ev.sourceCardId === CAPTAIN_ID && ev.shoutFires !== undefined;
    const k = `${horn ? 'u' : ev.fxWave ?? 'u'}:${ev.targetUid}${ev.fromHeroPower ? ':hp' : ''}${ev.fromRune ? ':rune' : ''}${ev.core?.gift === 'mirror' ? ':mirror' : ''}${horn ? `:horn:${ev.sourceUid}` : ''}`;
    const cur = best.get(k);
    if (horn && cur) {
      best.set(k, { ...cur, attack: (cur.attack ?? 0) + (ev.attack ?? 0), health: (cur.health ?? 0) + (ev.health ?? 0), shoutFires: cur.shoutFires! + ev.shoutFires! });
      continue;
    }
    if (cur === undefined) { best.set(k, ev); order.push(k); }
    // Upgrade a sourceless winner to a source-attributed tendril for the same key; a tendril already held stays.
    // A rune-cast buff (`sourceRuneId`) has a source too: its rune's node (owner ruling 2026-09-24).
    else if (cur.sourceUid === undefined && cur.sourceRuneId === undefined && (ev.sourceUid !== undefined || ev.sourceRuneId !== undefined)) best.set(k, ev);
  }
  return order.map((k) => best.get(k)!);
}
