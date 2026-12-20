import { ECHO_AGAIN_AFTER_MS } from '../sylusEcho/echoTiming';
import type { MomentKind } from './kinds';

/**
 * Tunable parameters for the combat-replay CHOREOGRAPHY TIMING — the beat clock in `useCombatReplay.ts`. The
 * replay plays the deterministic fight one "beat" at a time (an action + its result events); this config sets
 * how long the clock lingers on each beat type, so the fight's RHYTHM can be tuned by editing the `DEFAULTS`
 * below (a reviewed code change). The scheduler reads `getChoreoConfig()` at each beat. The live DEV
 * Choreography tuner that once wrote these to `localStorage` was removed — a stray slider nudge persisted
 * silently and skewed every later combat's timing (cutting death fades / lunges) with no visible cause.
 *
 * Layering (all multiply/divide cleanly, so they don't fight):
 *   beat hold (ms) = delay[beatType] × `speed` ÷ combatSpeed
 * where `speed` is this dev baseline (was the hardcoded `SPEED = 1.5`) and `combatSpeed` is the player's
 * in-combat speed slider. The floats + final hold divide by combatSpeed only.
 *
 * NOTE — the `attack` (wind-up) beat's hold is NOT taken from `attack` here: it's overridden by the lunge's
 * connection time (windupDur + strikeDur − smackLead, from lungeConfig.ts) so the damage float always lands
 * ON contact however you dial pacing. The `attack` value below is only the extra breather ADDED before a NEW
 * swing that follows an impact (the "don't blur back-to-back attacks" gap). Everything else is a straight
 * linger. So retuning `speed`/the delays never desyncs the impact — that stays welded to the lunge.
 */
export interface ChoreoConfig {
  /** Global tempo baseline — scales every beat hold (higher = slower, more deliberate; was the fixed 1.5). */
  speed: number;
  // Action beats (the wind-up / cast held before its result shows).
  /** Breather added before a NEW swing that follows an impact (see NOTE — not the wind-up hold itself). */
  attack: number;
  /** Start-of-combat effect beat. */
  sc: number;
  /** Summon (a token/minion appears). */
  summon: number;
  /** Buff / stat-gain beat. */
  buff: number;
  /** Reborn (a unit returns). */
  reborn: number;
  /** Improve / ascend beat. */
  improve: number;
  /** Rally beat. */
  rally: number;
  /** Return-to-hand beat. */
  toHand: number;
  /** Max-gold beat. */
  maxGold: number;
  /** HP-grant beat (silent by default). */
  hpGrant: number;
  /** Rossler's Handsome heal beat: long enough for the restoration (`rossler-handsome-heal`) to read on every healed ally. */
  heal: number;
  // Result beats (the impact — how long it reads before the next swing).
  /** Damage lands (recoil + HP drop) — the post-hit read. */
  dmg: number;
  /** Divine-shield absorb. */
  shield: number;
  /** A Resilient Ward's first hit (it drops to a plain Ward) — held like a Ward break. */
  wardDowngrade: number;
  /** Shield gained. */
  shieldUp: number;
  /** Poison tick. */
  poison: number;
  /** Venom consumed. */
  venomLost: number;
  /** A unit dies — the collapse read. */
  death: number;
  /** A damage-meter crossing (`pummelTrigger`: Han Gover / Goldvein) LEADING a moment — only when an `onDamaged`
   *  reactor's event split it off its hit's impact (Hearth Whisperer's `handBuff`); folded into the impact it
   *  never reaches the clock. Tuned equal to `dmg` so the leading crossing (and a death riding in it) holds
   *  like the hit it belongs to, not the bare 300 fallback. */
  pummelTrigger: number;
  /** A next-combat spell's Start of Combat CAST beat (`bankedCast`): the hold between the spell card appearing
   *  and its effect landing, so the card reads first (owner ask 2026-10-07). */
  bankedCast: number;
  /** Sylus making an Echo go off again (`echoAgain`): how long the Echo before it reads before he stirs. The repeat's own
   *  length is fixed (`clock.ts`). */
  echoAgain: number;
  /** VERSUS DUOS: the beat after a board is wiped, before the teammate's board flies in (the fallen board clears). */
  boardFallen: number;
  /** VERSUS DUOS: the teammate's board flying in (`.unit.tagin`, staggered) before the fight goes on. */
  tagIn: number;
  /** DUOS (R-DUOS-FLYIN-01): the unfought teammate board flying into the empty slots after a won fight (the same
   *  `.unit.tagin` entrance), before the damage formation counts them. */
  flyIn: number;
  /** DUOS: a real-time team effect marker (`teamSend`, R-DUOS-RUNES-02). Zero: it is a network cue, never a pause. */
  teamSend: number;
  /** Gold banked for next turn (`bonusGold`, R-COMBAT-GOLD-EVENT-01). Zero: it ticks the Gold pill's forecast, never a pause. */
  bonusGold: number;
  // Overlay lifetimes (divide by combatSpeed only, not by `speed`).
  /** How long a combat damage/heal float lingers before it clears (ms; keep ≥ the floatup CSS anim). */
  floatMs: number;
  /** A killing-blow float clears faster — a lone number over a vanished unit shouldn't hang (ms). */
  deathFloatMs: number;
  /** Hold on the LAST beat (death collapse + float) before the replay reports done (ms). */
  finalHold: number;
  /** Consequence-overlap (ms): a CONSEQUENCE beat (a summon appearing, a Reborn re-forming) starts this many
   *  ms after the preceding beat instead of waiting its full linger, so it rides on the preceding action's
   *  fire-and-forget FX — the death → summon → reborn chain plays NEARLY IN TANDEM. Scaled by combatSpeed only
   *  (not `speed`), like the overlay lifetimes. See `holdMs` (clock.ts). */
  overlapMs: number;
}

const DEFAULTS: ChoreoConfig = {
  speed: 1.5,
  // action beats (ms). `attack` is the lead-in before the next swing's wind-up: 240 × speed 1.5 = 360ms, plus
  // `attackGap` (lungeConfig) after an impact => a 500ms post-impact hold. Was 353 (=529.5ms, hold 869.5) then
  // 300 (=450ms, hold 670) — two passes closing the dead time between swings. The floor here is the attacker's
  // 340ms elastic settle, which plays after contact fire-and-forget: hold below that and the next wind-up
  // starts while the previous attacker is still visibly settling.
  // `toHand` 820 → 410 (owner 2026-07-27): halves the gap into a grant beat AND between consecutive ones, so
  // two Avenge granters read pulse→coalesce, pulse→coalesce at twice the pace. It is not in OVERLAP_INTO, so
  // this delay is the whole spacing; ×`speed` 1.5 it lands at ~615ms per grant, still a clear read for the
  // materialise. The card ITSELF is unaffected — the coalesce FX has its own duration.
  attack: 240, sc: 720, summon: 440, buff: 140, reborn: 640, improve: 520, rally: 720, toHand: 410,
  maxGold: 560, hpGrant: 0,
  heal: 620, // ×speed 1.5 ≈ 930ms: the gather, the halo and the glint land before the next swing
  // result beats (ms)
  dmg: 460, shield: 460, wardDowngrade: 460, shieldUp: 460, poison: 500, venomLost: 500, death: 400,
  pummelTrigger: 460, // = dmg (see the field doc) — a leading crossing reads like the hit it rode in on
  bankedCast: 620, // ×speed 1.5 ≈ 930ms: the cast preview fades in (150) and lingers before the effect behind it lands
  echoAgain: ECHO_AGAIN_AFTER_MS / 1.5, // ×speed 1.5
  boardFallen: 260, // ×speed 1.5 = 390ms (was 380 / 570ms, a long stall after the last death; tightened 2026-11-12): the last death settles, THEN the fallen beat shows (its low hit, veil and dim: channels/duosHandoff.ts)
  teamSend: 0, // a network marker (the gift ships to the teammate), never a pause
  bonusGold: 0, // the Gold pill's forecast ticks (R-COMBAT-GOLD-EVENT-01), never a pause
  // A hold is the wait BEFORE its beat shows. So this is how long the FALLEN board is read before the reserve starts
  // to fly in: 290 ×speed 1.5 = 435 ms, the fallen dim's own length. It was 640 (960 ms), sized for the fly-in, but a
  // lead-in cannot cover what comes after it: that 960 ms was dead air and the fly-in itself got only the next beat's
  // 240 to 360 ms. The 525 ms taken off here is what the clock now holds AFTER the tag-in until the entrance has
  // landed (`clock.ts`, at most 880 - 360 = 520 ms more), so a fight is never longer (R-DUOS-HANDOFF-BEAT-01).
  tagIn: 200, // ×speed 1.5 = 300 ms (`FALLEN_DIM_MS`): the fallen board's read. Was 290 (435 ms) for a dim that is gone.
  flyIn: 640, // = tagIn: the same entrance, so the same hold (the bodies land before the damage formation reads them)
  // overlay lifetimes (ms)
  floatMs: 1500, deathFloatMs: 1000, finalHold: 900,
  // consequence-overlap: a summon/reborn rides on the preceding FX after this short gap (nearly in tandem) —
  // long enough that a Deathrattle's skull/burst reads before its summons pop in.
  overlapMs: 240,
};

export const CHOREO_KEYS = Object.keys(DEFAULTS) as (keyof ChoreoConfig)[];

// Pacing is FIXED at the tuned defaults. The live DEV Choreography tuner (and its `ascent.pacing` localStorage
// override) was removed — an accidental slider nudge used to persist silently and skew every future combat's
// timing (cutting death fades / lunges) with no visible cause. Retune by editing DEFAULTS above: a reviewed,
// committed code change, not a runtime side effect.
const cfg: ChoreoConfig = DEFAULTS;

export function getChoreoConfig(): ChoreoConfig {
  return cfg;
}
/** The per-beat hold (ms) BEFORE the global `speed`/combatSpeed scaling — a typed lookup by beat type
 *  that falls back to 300 for any unlisted type (matches the former `DELAY[type] ?? 300`). */
export function beatDelay(type: string): number {
  const v = (cfg as unknown as Record<string, number>)[type];
  return typeof v === 'number' ? v : 300;
}

/** The pre-scale hold (ms) a moment KIND should reproduce — phase 2 mirrors the representative pacing key so
 *  on-screen timing is byte-identical (the clock actually keys by primary event type; this is the kind-facing
 *  view the score will use from phase 4). damage→dmg, shieldPop→shield, poisonTick→poison, death/rise→death;
 *  ascend/keyword
 *  have no own pacing key today (they fell through beatDelay's 300 default) so they map to a related key with
 *  an intentional value rather than the bare fallback. */
// `keyof ChoreoConfig` (not `string`) so a typo'd/non-existent key is a compile error, not a silent fall to
// the 300 default. NOTE: this and `momentKind` (kinds.ts) encode the kind↔event-type relationship in OPPOSITE
// directions (classify-forward vs hold-lookup-backward) — adding a `MomentKind` variant requires updating both
// (the `Record<MomentKind, …>` here forces this side exhaustively).
// EVERY kind split (see kinds.ts) is pacing-neutral BY CONSTRUCTION: the new kind maps to a key whose VALUE
// equals the one the old kind mapped to, so `holdMsForKind(new) === holdMsForKind(old)`. (The replay clock
// never reads a kind at all — it keys by primary event type — so a split cannot move a beat regardless; these
// mappings keep the kind-facing view honest for when the score takes over the hold in a later phase.)
//   shieldGain ← shieldPop : 'shieldUp' 460 === 'shield' 460
//   venomSpent ← poisonTick: 'venomLost' 500 === 'poison' 500
//   scNarrate  ← scCast    : the same 'sc' key, 720
//   questTrigger/questComplete ← damage: the same 'dmg' key, 460 (they were classified `damage` before)
const KIND_TO_KEY: Record<MomentKind, keyof ChoreoConfig> = {
  attackExchange: 'attack', damage: 'dmg', shieldPop: 'shield', shieldGain: 'shieldUp', poisonTick: 'poison',
  venomSpent: 'venomLost',
  death: 'death', riseDeath: 'death', scCast: 'sc', scNarrate: 'sc',
  summon: 'summon', buffWave: 'buff', reborn: 'reborn', ascend: 'improve', rally: 'rally', shout: 'sc', echoAgain: 'echoAgain',
  toHand: 'toHand', handBuff: 'buff', maxGold: 'maxGold', improve: 'improve', keyword: 'buff', keywordLost: 'buff',
  hpGrant: 'hpGrant', spellProgress: 'hpGrant', reveal: 'summon',
  tribeAura: 'buff', // hold-times like a buff wave — an aura is a buff cue
  questTrigger: 'dmg', questComplete: 'dmg',
  handSummon: 'summon', // the clock holds it by `handSummonBeatMs` (clock.ts); this is the kind-facing view
  minionQuestComplete: 'improve', // QUEST (minion keyword): the clock holds it by `QUEST_FX` (clock.ts), this is the kind-facing view
  bankedCast: 'bankedCast', // its own key: the clock keys by primary event TYPE, and the card needs a real read
  boardFallen: 'boardFallen', tagIn: 'tagIn', flyIn: 'flyIn', // VERSUS DUOS: their own keys (the clock keys by primary event TYPE)
  heal: 'heal', // ROSSLER's Handsome: its own key, the clock keys by primary event TYPE
  pummelTrigger: 'pummelTrigger', // its own key (= dmg): the clock keys by primary event TYPE, so a leading crossing needs a real entry to hold like damage rather than falling to the 300 default
};
export function holdMsForKind(kind: MomentKind): number {
  return beatDelay(KIND_TO_KEY[kind]);
}
