/** Audio config — the single source of truth for levels, buses, and the master limiter. Pure (no Web Audio):
 *  sfx.ts reads it to build/tune the graph; the dev desk edits it; helpers here are unit-tested. */

export type BusName = 'ui' | 'combat' | 'voice' | 'hero' | 'equipment';
export const BUS_NAMES: BusName[] = ['ui', 'combat', 'voice', 'hero', 'equipment'];

export interface CompConfig { threshold: number; knee: number; ratio: number; attack: number; release: number; }
export interface BusConfig { gain: number; comp: CompConfig | null; }
export interface CategoryConfig { bus: BusName; gain: number; }
export interface AudioConfig {
  masterGain: number;
  master: CompConfig;
  buses: Record<BusName, BusConfig>;
  categories: Record<string, CategoryConfig>;
  clips: Record<string, number>;
}

/** Per-category gains — the owner's by-ear mix, exported from the dev SFX desk and pasted here as the shipped
 *  defaults (2026-07-15; `cleave` retuned 0.4 → 0.27 → 0.11 on 2026-07-21; whole-mix rebalance on 2026-07-28
 *  alongside masterGain → 0.61; masterGain → 0.50 in the owner's 2026-09-23 mix). `buff` is a synth-only cue so its gain is inert (see buildCategories) but kept
 *  to match the exported config. */
export const CATEGORY_GAINS: Record<string, number> = {
  buy: 0.5, sell: 0.27, consume: 0.5, runeBreak: 0.35, smack: 0.33, crit: 0.34, attack: 0.29, death: 0.26, shield: 0.37, triple: 0.47, cast: 0.5, maxgold: 0.22, cardlanding: 0.33, shopdeal: 0.08, castspell: 0.68, discover: 0.5, discoverSelect: 0.375, taunt: 0.3,
  reorder: 0.225, deny: 0.5, freeze: 0.31, unfreeze: 0.35, pulse: 0.5, triggerpulse: 0.21, triggerglow: 0.45,
  gemapply: 0.18, rubypower: 0.3, clickthock: 0.39, cardtouch: 0.27, divineshieldbreak: 0.29, rebornshatter: 0.24, rebornsummon: 0.24,
  skullburst: 0.06, inspect: 0.5, upgrade: 0.37, roll: 0.88, combatStart: 0.64, cardVoice: 0.11,
  cardEffect: 0.18, cardDeath: 0.18, heroSelect: 1.4, heroLine: 2.9, heroPower: 0.5, summon: 0.2, buff: 0.46, turncharge: 0.5, turnexplosion: 0.5,
  // gemapply 0.35 -> 0.245 (owner 2026-11-10: "reduce the new gem apply sound level by 30%", the 3-layer Ruby clip).
  // gemapply 0.245 -> 0.18 (owner 2026-11-11, set by ear on the Mixing Desk fader: ".18 is good").
  // heroSelect 0.5 -> 1.3 (owner 2026-10-09, raised in steps: 0.6, 0.9, then "from .9 to 1.3"); -> 1.56 (owner
  // 2026-10-11: "bump the hero voicelines by another 20%"); -> 1.4 (owner 2026-10-12: "reduce the hero voicelines
  // by 10%": 1.56 x 0.9 = 1.404).
  // heroLine (the line said at hero select) left that fader and went 1.4 -> 2.9 (owner 2026-11-25: "make sure the hero select lines are
  // all loud enough / equally loud to match sounds of the travel animations"): -17 LUFS out, like the announcer's. R-LOCATION-12.
  // The final-countdown clock tick at 5..1 left (owner 2026-10-07); the per-tick build rides on top (sfx TURN_TICK_BUILD).
  turntick: 0.5,
  // The crystal fuse appearing at 0:21 (owner 2026-10-27): the owner's magic-twinkle clip (fuseappear.mp3), kept soft.
  fuseappear: 0.35,
  flurrylunge: 0.375, flurryhit: 0.375, cleave: 0.11,
  felSpikeEcho: 0.5, felSpikeEchoLand: 0.5,
  uihover: 0.08,
  // The board's gems (Freeze, End Turn): a starting level, never heard in the game yet.
  boardgem: 0.7,
  // The chat message pop (owner 2026-11-09): a starting level, tune by ear on the desk.
  chatpop: 0.2, // halved (owner 2026-11-09: "reduce the pop sound by 50%")
  // The ACHIEVEMENT toast's chime as it ducks in (owner 2026-11-20, R-ACH-TOAST-01): an ElevenLabs clip, a starting
  // level to tune by ear on the desk.
  achievement: 0.5,
  runeArrival: 0.6,
  // The Duos teammate-ready ding (owner 2026-11-02: "have this louder than the other two"): its own fader, over the
  // rune arrival it plays with (played at half there) and the thud.
  mateready: 1,
  // THE DUOS BEATS (2026-11-10, "make the beats much stronger for duos"): the hand-off's landing thud, the pass's
  // landing, and the team cues. Starting levels, never heard by anyone yet: tune by ear on the desk. (Their `fx/`
  // clips play through the layer's own gain, and their synth notes carry their own level, so these faders move
  // the sourced core clips only.)
  duostag: 0.6, duosfall: 0.5, duospass: 0.4, duoscue: 0.5,
  // Clips that used to ride the generic `ui` fallback (0.6) with no fader of their own — seeded at that exact
  // level so the mix is unchanged; now visible/tunable. `ceremony` bundles the hero-select stingers.
  ceremony: 0.6, auctioneerhp: 0.6, runeselect: 0.6,
  // The launcher emblem's whoosh and boom (owner's clips 2026-12-08). The clips carry their own levels
  // (audio/enterEmblem.ts), so this fader starts at 1.
  launcher: 1,
  // The Gamble die (owner 2026-09-17): one authored cue as the die launches — the Gambler's power and the Gamble spell alike.
  gamble: 0.6,
  // The post-game MEDAL RANK cues (2026-09-20): progress / gate / promotion / medal, one fader. Synth-only until
  // clips land, so the gain is routing-only today (see buildCategories); seeded at the ui fallback level.
  rank: 0.6,
  // The "Good Luck" game-start intro (owner 2026-09-24): the shine sweep + the spark burst, one fader each.
  goodLuckShine: 0.6, goodLuckSpark: 0.45,
  // The RANKED GATE (owner 2026-10-12): the owner's four recorded cues, one fader each, at the ui fallback level.
  gateclose: 0.6, gateslam: 0.6, gaterattle: 0.6, gateopen: 0.6,
  // The cinematic hit: on "Yes, let's go." at first (owner 2026-10-12), on the crystal's shatter since 2026-10-13.
  // 0.6 -> 0.72 on 2026-10-12 (owner: "up the volume of it by about 20%").
  gateintro: 0.72,
  // The gate's CRYSTAL (owner 2026-10-13): its build-up as it forms on the centre diamond, and its shatter
  // under the press. Both his recordings.
  // gateform 0.6 -> 0.42 the same day (owner: "lower the gem building sound by 30%").
  gateform: 0.42, gateshatter: 0.6,
  // The crystal's HUM while the pointer is on it (owner 2026-10-13): a seamless loop, faded in and out.
  gatehum: 0.5,
  // END OF MATCH (owner 2026-10-13): his tone for a 5th to 8th place finish, at the same level as the gate's cues;
  // and, for a 1st to 4th, the gate's cinematic hit (the `gateintro` clip) at that cue's own level.
  placelow: 0.6, placehigh: 0.72,
  // THE FALLING GATE (owner 2026-10-22): the shop <-> combat transition's own recordings, one fader each, tuned by ear the
  // same day. Last pass (owner: "lets reduce the gears sound by 25%, then the entire crank category by another 25%, then
  // reduce the entire sfx for this whole animation by 20%"): gears x0.75, every crank layer x0.75, everything x0.8. Then
  // ("lets reduce by another 20%, and the crank by and additional 20%"): everything x0.8 again, the crank layers x0.8 more.
  // The drop and the impact (the impact layers four thuds at once; the wooden door is the hottest file).
  wipedrop: 0.448, wipethudwood: 0.256, wipethudground: 0.384, wipethudheavy: 0.384, wipethudgrit: 0.32,
  // The poster's page flap: a quiet recording (-26 dB peak), so it sits high.
  wipeposter: 0.544,
  // The crank: the crank recording, gears, metal groan, and the ranked gate's grinding open on its own fader.
  wipecrank: 0.144, wipegears: 0.0972, wipegroan: 0.2016,
  wipegateopen: 0.192,
  // THE RETURN TRIP (owner 2026-10-23): bank clips reused on faders of their own. Starting levels, to tune by ear.
  vistawhoosh: 0.45, vistashimmer: 0.35, vistaportal: 0.5, vistadive: 0.45, vistasparkle: 0.4,
  // …and the owner's own clips through the portal (2026-10-23): the long cartoon woosh and the magic spell.
  vistawoosh: 0.5, vistatitle: 0.54, vistaspell: 0.35, // the title woosh +50%, then +20% (owner 2026-10-23) // the spell -30% (owner 2026-10-23: "lower the level of the magic sound ... by about 30 percent")
  // The Discover ENTRANCE (owner 2026-09-25): the whoosh under the cards' flight, the settle as each arrives, and the
  // sparkle once the set is in. One fader each. (The open cue keeps the existing `discover` fader.)
  discoverWhoosh: 0.5, discoverArrive: 0.4, discoverSparkle: 0.45,
  // The CRATE OPENING (owner 2026-09-28): the hum from the click, the charge pull, the burst crack, the reveal sparkle,
  // the title stamp and the Legendary sting. One fader each; the crate tuner's gains ride on top.
  crateHum: 0.45, crateCharge: 0.5, crateBurst: 0.45, crateReveal: 0.45, crateStamp: 0.5, crateSting: 0.5,
  cratePulse: 0.3, crateWhoosh: 0.45, crateCoin: 0.35,
  // The chest-TIER layer (tiered chests, 2026-10-19): the shimmer, the swirl of wisps pulled in, the burst flourish.
  // One fader each; the per-tier gains in the crate tuner ride on top.
  crateTierShimmer: 0.45, crateTierSwirl: 0.45, crateTierBurst: 0.45,
  // ── Equipment (owner ask 2026-08-31: "add an equipment section for me ... named/titled based on the
  //    card/effect so it is easier to understand what each effect is tied to"). One category PER CLIP, so a
  //    fader moves exactly one sound, and every name says which card it belongs to (see CATEGORY_LABEL).
  //    Seeded at the gains these clips already played at before they had faders of their own.
  eqEquipClang: 0.6, eqSelect: 0.6, eqSheen: 0.6,
  eqUseBloodpot: 0.6, eqUseTitanHammer: 0.6, eqUseBlastPump: 0.6, eqUsePrismaticPick: 0.6, eqUseThymepiece: 0.6, eqUseDeathfibrillator: 0.6, eqUseOther: 0.6,
};

/** Which bus each category feeds (seeded default; reassignable live in the desk). */
export const CATEGORY_BUS: Record<string, BusName> = {
  buy: 'ui', sell: 'ui', consume: 'ui', runeBreak: 'ui', roll: 'ui', freeze: 'ui', unfreeze: 'ui', discover: 'ui', discoverSelect: 'ui', inspect: 'ui',
  clickthock: 'ui', cardtouch: 'ui', reorder: 'ui', upgrade: 'ui', deny: 'ui', pulse: 'ui', uihover: 'ui', boardgem: 'ui', chatpop: 'ui', achievement: 'ui',
  cardlanding: 'ui', shopdeal: 'ui', castspell: 'ui', triple: 'ui', combatStart: 'ui', turncharge: 'ui', turnexplosion: 'ui', turntick: 'ui', fuseappear: 'ui',
  smack: 'combat', crit: 'combat', attack: 'combat', death: 'combat', cast: 'combat', divineshieldbreak: 'combat', rebornshatter: 'combat', rebornsummon: 'combat',
  gemapply: 'combat', rubypower: 'combat', skullburst: 'combat', triggerpulse: 'combat', triggerglow: 'combat', buff: 'combat', maxgold: 'combat',
  summon: 'combat', taunt: 'combat', shield: 'combat', flurrylunge: 'combat', flurryhit: 'combat', cleave: 'combat',
  felSpikeEcho: 'combat', felSpikeEchoLand: 'combat',
  cardVoice: 'voice', cardEffect: 'voice', cardDeath: 'voice',
  heroSelect: 'hero', heroLine: 'hero', heroPower: 'hero',
  runeArrival: 'ui',
  mateready: 'ui',
  // The hand-off and the fallen board are part of the fight (they stop with it); the pass and the team cues are not.
  duostag: 'combat', duosfall: 'combat', duospass: 'ui', duoscue: 'ui',
  // Bus routing is inert today (every bus is gain 1, no comp), so this only changes where they GROUP on the
  // desk, not the sound: the hero-select stingers + the Auctioneer power sit on the hero bus, rune-select on ui.
  ceremony: 'hero', auctioneerhp: 'hero', runeselect: 'ui',
  launcher: 'ui',
  gamble: 'ui',
  rank: 'ui',
  goodLuckShine: 'ui', goodLuckSpark: 'ui',
  gateclose: 'ui', gateslam: 'ui', gaterattle: 'ui', gateopen: 'ui', gateintro: 'ui', gateform: 'ui', gateshatter: 'ui', gatehum: 'ui', placelow: 'ui', placehigh: 'ui',
  wipedrop: 'ui', wipethudwood: 'ui', wipethudground: 'ui', wipethudheavy: 'ui', wipethudgrit: 'ui', wipecrank: 'ui', wipegears: 'ui', wipegroan: 'ui', wipeposter: 'ui', wipegateopen: 'ui',
  vistawhoosh: 'ui', vistashimmer: 'ui', vistaportal: 'ui', vistadive: 'ui', vistasparkle: 'ui', vistawoosh: 'ui', vistaspell: 'ui', vistatitle: 'ui',
  discoverWhoosh: 'ui', discoverArrive: 'ui', discoverSparkle: 'ui',
  crateHum: 'ui', crateCharge: 'ui', crateBurst: 'ui', crateReveal: 'ui', crateStamp: 'ui', crateSting: 'ui',
  cratePulse: 'ui', crateWhoosh: 'ui', crateCoin: 'ui',
  crateTierShimmer: 'ui', crateTierSwirl: 'ui', crateTierBurst: 'ui',
  // All FX-primitive clips imported through the workbench (`fx/<slug>`) share this one desk fader (see
  // `familyOf`). Grouped on the combat bus — the `sound` primitive's own default bus — though playback routes
  // through the layer's chosen bus, so this is where they GROUP on the desk, not what they play through.
  fx: 'combat',
  eqEquipClang: 'equipment', eqSelect: 'equipment', eqSheen: 'equipment',
  eqUseBloodpot: 'equipment', eqUseTitanHammer: 'equipment', eqUseBlastPump: 'equipment',
  eqUsePrismaticPick: 'equipment', eqUseDuelingRubettas: 'equipment', eqUseThymepiece: 'equipment', eqUseDeathfibrillator: 'equipment', eqUseOther: 'equipment',
};

/**
 * Human names for the desk. A category KEY has to be a stable identifier (it is persisted in the saved config
 * and in the exported tuning), while the fader needs to say what it is tied to — so the two are separate, and
 * a category with no label simply shows its key, exactly as every existing one does.
 */
export const CATEGORY_LABEL: Record<string, string> = {
  boardgem: 'Board gems: Freeze and End Turn (hover, press, release)',
  achievement: 'Achievement unlocked chime (the toast ducking in)',
  runeArrival: 'Rune arrival — implosion on the badge',
  mateready: 'Duos — teammate ready ding',
  duostag: 'Duos — hand-off (the teammate board lands)',
  duosfall: 'Duos — a board has fallen',
  duospass: 'Duos — pass sent / pass received',
  duoscue: 'Duos — team cues (view swap, teammate joins, team out, team result)',
  ceremony: 'Ceremony — hero-select stingers',
  launcher: 'Launcher — the emblem whoosh and boom on entering',
  auctioneerhp: 'Auctioneer — hero power',
  runeselect: 'Rune select — frame clang',
  gamble: 'Gamble — die roll (power + spell)',
  rank: 'Rank screen — progress / gate / promotion / medal',
  goodLuckShine: 'Good Luck intro — shine sweep',
  goodLuckSpark: 'Good Luck intro — spark burst',
  gateclose: 'Ranked gate: grinding shut',
  gateslam: 'Ranked gate: the slam',
  gaterattle: 'Ranked gate: the shudder',
  gateopen: 'Ranked gate: grinding open',
  gateintro: 'Ranked gate: the hit as the crystal shatters',
  gateform: 'Ranked gate: the crystal building up',
  gateshatter: 'Ranked gate: the crystal shattering',
  gatehum: 'Ranked gate: the crystal humming under the pointer (loop)',
  placelow: 'End of match: the tone for a 5th to 8th place finish',
  placehigh: 'End of match: the hit for a 1st to 4th place finish',
  discoverWhoosh: 'Discover entrance — whoosh under the flight',
  discoverArrive: 'Discover entrance — settle as a card arrives',
  discoverSparkle: 'Discover entrance — sparkle once the set is in',
  crateHum: 'Crate opening: hum while it opens',
  crateCharge: 'Crate opening: charge pull',
  crateBurst: 'Crate opening: burst crack',
  crateReveal: 'Crate opening: reveal sparkle',
  crateStamp: 'Crate opening: title stamp',
  crateSting: 'Crate opening: Legendary sting',
  cratePulse: 'Crate opening: heartbeat tick',
  crateWhoosh: 'Crate opening: whoosh under the reveal',
  crateCoin: 'Crate opening: coin clinks',
  crateTierShimmer: 'Chest opening: tier shimmer',
  crateTierSwirl: 'Chest opening: tier swirl of wisps',
  crateTierBurst: 'Chest opening: tier burst flourish',
  fx: 'FX clips — imported sound-primitive layers',
  eqEquipClang: 'Equip clang — any Equip minion',
  eqSelect: 'Equipment slot — swap',
  eqSheen: 'Equipment slot — art sheen',
  eqUseBloodpot: 'Bloodpot — use (Alchemist Frank)',
  eqUseTitanHammer: 'Titan Hammer — use',
  eqUseBlastPump: 'Blast Pump — use (Blast Surveyor)',
  eqUsePrismaticPick: 'Prismatic Pick — Choose One opens (Picksy)',
  eqUseDuelingRubettas: "Dual Rubetta's — use (Kaura L'roft)",
  eqUseThymepiece: 'Thymepiece — use (Thymes)',
  eqUseDeathfibrillator: 'Deathfibrillator — use (EMS)',
  eqUseOther: 'Equipment use — any without its own fader',
};

/**
 * An Equipment's `useSfxId` → the mixer category its clip is charged to. Keyed by CLIP, not by Equipment,
 * because the clip is what the fader moves; an Equipment that names a clip already listed here shares its
 * fader. Anything unlisted lands on `eqUseOther`, which is a visible prompt to give it a name rather than a
 * silent fallback.
 */
export const EQUIPMENT_CLIP_CATEGORY: Record<string, string> = {
  bloodpot: 'eqUseBloodpot',
  titanhammer: 'eqUseTitanHammer',
  blastpump: 'eqUseBlastPump',
  prismaticpick: 'eqUsePrismaticPick',
  duelingrubettas: 'eqUseDuelingRubettas',
  thymepiece: 'eqUseThymepiece',
  deathfibrillator: 'eqUseDeathfibrillator',
};
export const equipmentClipCategory = (clipId: string): string => EQUIPMENT_CLIP_CATEGORY[clipId] ?? 'eqUseOther';

const UNMAPPED: CategoryConfig = { bus: 'ui', gain: 0.6 };

function buildCategories(): Record<string, CategoryConfig> {
  const out: Record<string, CategoryConfig> = {};
  // Union both maps: every category carries a tuned gain; a category in CATEGORY_BUS with no CATEGORY_GAINS
  // entry falls back to unity. NB: for a SYNTH-only cue (e.g. `buff`) the category gain is *inert* — its
  // loudness is the cue's own literal synth vol; the category gain only scales SOURCED clips. So for a synth
  // cue the category is effectively routing-only (which bus its fader controls), and its gain is cosmetic.
  const keys = new Set([...Object.keys(CATEGORY_GAINS), ...Object.keys(CATEGORY_BUS)]);
  for (const key of keys) {
    out[key] = { bus: CATEGORY_BUS[key] ?? 'ui', gain: CATEGORY_GAINS[key] ?? 1 };
  }
  return out;
}

export const DEFAULT_AUDIO_CONFIG: AudioConfig = {
  masterGain: 0.5,
  master: { threshold: -6, knee: 0, ratio: 20, attack: 0.001, release: 0.25 },
  buses: { ui: { gain: 1, comp: null }, combat: { gain: 1, comp: null }, voice: { gain: 1, comp: null }, hero: { gain: 1, comp: null }, equipment: { gain: 1, comp: null } },
  categories: buildCategories(),
  // rubywhoosh 1 -> 0.2 of the `rubypower` group (owner 2026-11-11: "reduce the woosh to .2"); the strikes stay at 1.
  // Two hero lines recorded about 1 dB hotter than the rest (all the others measure -20.2 LUFS within 0.4).
  clips: { rubywhoosh: 0.2, 'heroes/gambler': 0.88, 'heroes/cindy': 0.91 },
};

/** Deep-merge a saved (partial) config over the defaults: saved scalars/entries win; missing fields filled. */
export function mergeConfig(base: AudioConfig, saved: Partial<AudioConfig> | null | undefined): AudioConfig {
  const s = saved ?? {};
  return {
    masterGain: s.masterGain ?? base.masterGain,
    master: { ...base.master, ...(s.master ?? {}) },
    buses: {
      ui: { ...base.buses.ui, ...(s.buses?.ui ?? {}) },
      combat: { ...base.buses.combat, ...(s.buses?.combat ?? {}) },
      voice: { ...base.buses.voice, ...(s.buses?.voice ?? {}) },
      hero: { ...base.buses.hero, ...(s.buses?.hero ?? {}) },
      // A config saved before the Equipment bus existed has no entry for it — the defaults fill it in, which
      // is exactly what this merge is for.
      equipment: { ...base.buses.equipment, ...(s.buses?.equipment ?? {}) },
    },
    categories: { ...base.categories, ...(s.categories ?? {}) },
    clips: { ...base.clips, ...(s.clips ?? {}) },
  };
}

/** The category's bus (unmapped → ui). */
export function busOf(cfg: AudioConfig, category: string): BusName {
  return (cfg.categories[category] ?? UNMAPPED).bus;
}

/** category gain × optional per-clip override (unmapped category → 0.6). */
export function effectiveGain(cfg: AudioConfig, category: string, clipKey?: string): number {
  const g = (cfg.categories[category] ?? UNMAPPED).gain;
  const o = clipKey != null ? (cfg.clips[clipKey] ?? 1) : 1;
  return g * o;
}
