/**
 * Tiny synthesized sound bank (Web Audio) — no asset files, all generated on the
 * fly. Each effect is a short oscillator blip with a quick gain envelope. Muting
 * persists in localStorage. The context is created lazily and resumed on the
 * first call (which happens inside a user gesture, satisfying autoplay policy).
 *
 * Routing: every sound flows through a CATEGORY bus (ui/combat/voice/hero) → an
 * optional per-bus compressor → the master limiter → a tunable master-gain node →
 * the mute bus → destination. Levels/buses/limiter dials all live in `audioConfig`
 * (see ./audio/config); this file just builds + tunes the graph from that config.
 */

import { forkBaseId } from '@game/core';
import { installAudioUnlock, needsResume } from './audioUnlock';
import {
  DEFAULT_AUDIO_CONFIG,
  mergeConfig,
  effectiveGain,
  busOf,
  BUS_NAMES,
  equipmentClipCategory,
  type AudioConfig,
  type BusName,
  type CompConfig,
  type CategoryConfig,
} from './audio/config';
import { shopDealVariation } from './shopDeal';
import { getShopDealConfig } from './shopDealConfig';
import { familyOf } from './audio/clipFamily';
import { FLASHOVER_FUSE_MIX } from './flashoverFuse/fuseSound';
import { requestAssetTask } from './artPreload';
import type { Lane } from './assetQueue';
import { LITE_ART } from './phoneArt';
import { browserIdle } from './idleWork';
import { audioBufferBytes, createPlayStats, PHONE_AUDIO_LRU_BYTES, PHONE_AUDIO_MAX_RATE, PHONE_AUDIO_PREFETCH_DELAY_MS, PHONE_DECODE_GAP_MS, pacedQueue, phoneDecodeRate, phoneMonoView } from './audio/phoneAudio';
import { CUT_COIL, CUT_OPEN, CUT_STRIKE, type CutCue } from './cleanCut/cutSound';
import { REBIRTH_BACK, REBIRTH_BURN } from './rebirthReturn/rebirthSound';
import { RISE_GIVEN_LATER, RISE_GIVEN_MIX, RISE_LEVEL, RISE_SLAM } from './riseReturn/riseSound';
import { EXECUTE_GAIN_MIX, EXECUTE_KILL_MIX } from './executeFx/executeSound';
import type { ClipIndex, PrewarmScene } from './audio/clipIndex';
import { createClipLru, desktopLruCapBytes } from './audio/clipLru';
import { createPackedClips, createPlainClips } from './audio/packedClips';
import { crumb, crumbOnce, registerCrashProbe } from './crashLog';
import { createPickPressLatch } from './pickPressLatch';
import { SCENES } from './audio/scenes';
import { slugify, isValidSlug, saveSound } from './fx/defStore';
import { getBuffFxConfig } from './buffFxConfig';
import { buildAudioFilterChain, curveVaries, applyAudioCurve, reverbImpulse, sharedReverbEligible, type FxFilterCtx } from './fx/audioFilters';
import { getGoodLuckIntroConfig, goodLuckTail } from './goodLuck/goodLuckIntroConfig';
import { masterOutput } from './audio/master';
import { combatHeld } from './combatHold';
import { isEntered } from './entered';
import { createSkipWhir, type SkipWhir } from './audio/skipWhir';
import { ENTER_EMBLEM_TAIL_S, playEnterEmblemSound, prepareEnterEmblemSound } from './audio/enterEmblem';
import { scheduleTailFade, scheduleSkipFade, SKIP_FADE_S, type TailOpts } from './audio/tailFade';
import { WARD_GROUP_MS, WARD_MIX, WARD_MIXES, wardGroupLevel, type WardCue } from './fx/wardMix';
import { WRAP_MIX } from './dawnclawWrap/wrapMix';
import { WHIP_CLIPS, type WhipCue } from './spinWhip/whipMix';
import { GRIM_SKULL_MIX } from './grimSkull/skullMix';
import { AXE_THROW } from './gallowsAxe/axeMix';
import { STUDY_CLIPS, studyMix } from './studyCast/studyMix';
import { PICKY_MIX } from './pickyChoice/pickyMix';
import { LANTERN_CLIPS } from './lanternCast/lanternMix';
import { CORE_CLIPS } from './coreShard/coreShardMix';
import { SCROLL_CLIPS } from './storyScroll/storyScrollMix';
import { BOOK_CLIPS } from './bookClap/bookMix';
import { PORTAL_MIX } from './swapPortal/portalMix';
import { GIFT_BOOM, GIFT_FUSE } from './jensenGift/giftMix';
import { shopStirMix, stirLevel, type StirCue } from './shopStir/stirMix';
import { fightStirMix } from './shopStirFight/fightMix';
import { HORNS_AGAIN, HORNS_FULL, pileLevel, type HornsCue } from './rachelHorns/hornsMix';
import { TRIBE_MIX, tribeLevel } from './tribeBuff/tribeMix';
import type { TribeLook } from './tribeBuff/tribeTiming';
import { RAKE_CLIPS, type RakeCue } from './redRake/rakeTiming';
import {
  duosBoardFallenCue, duosFlyInCue, duosLockedInCue, duosMateJoinedCue, duosPassReceiveCue, duosPassSendCue, duosPlacementToneAs,
  duosTagInCue, duosTeamOutCue, duosTeamResultCue, duosViewSwapCue, type DuosCueLayer, type DuosSide,
} from './audio/duosCues';

export { SCENES };

let ctx: AudioContext | null = null;
let muted = (() => {
  try {
    return localStorage.getItem('ascent.muted') === '1';
  } catch {
    return false;
  }
})();

// --- Audio config (levels + buses + limiter) — the single source of truth, read to build/tune the graph.
// Loaded from localStorage (with a one-time migration of the old per-key gains + master volume) over defaults.
const cfg: AudioConfig = mergeConfig(DEFAULT_AUDIO_CONFIG, readSavedConfig());
const busNodes = new Map<BusName, { input: GainNode; comp: DynamicsCompressorNode | null }>();
let masterGain: GainNode | null = null;
// Passive AnalyserNode taps for the desk's meters — keyed 'master' + each bus name. Connecting an analyser
// doesn't alter the audio path (it's a read-only fork), so these are pure telemetry (see meterLevel).
const analysers = new Map<string, AnalyserNode>();

/** Read the saved config, migrating the legacy `ascent.sfxvol` (per-category gains) + `ascent.vol` (master) keys
 *  the first time (before `ascent.audiocfg` exists). Returns a partial config to merge over the defaults. */
function readSavedConfig(): Partial<AudioConfig> | null {
  try {
    return resetMasterOnce(readSavedConfigRaw());
  } catch {
    return null;
  }
}
/** THE DEFAULT MIX, once (owner ask 2026-09-24: every Audio slider starts at the 50 mark). The Game-sounds slider IS
 *  `masterGain` (identity curve, see audio/volumeCurve.ts), stored inside the whole mixer config, so instead of a new
 *  key the first load after the change drops a saved `masterGain` (the default, 0.5, applies) and writes the cleaned
 *  config back; `MIX_RESET_KEY` records that it ran, so a player's later choice sticks. Nothing else in the config is
 *  touched (the mixing desk's per-category levels stay as tuned). A function-local key, not a module const: this
 *  runs while `cfg` initialises at the top of the module, before a later `const` would exist. */
function resetMasterOnce(saved: Partial<AudioConfig> | null): Partial<AudioConfig> | null {
  const MIX_RESET_KEY = 'ascent.audiomix.v2';
  try {
    if (localStorage.getItem(MIX_RESET_KEY) === '1') return saved;
    localStorage.setItem(MIX_RESET_KEY, '1');
    if (!saved || !('masterGain' in saved)) return saved;
    const rest: Partial<AudioConfig> = { ...saved };
    delete rest.masterGain;
    if (localStorage.getItem('ascent.audiocfg')) localStorage.setItem('ascent.audiocfg', JSON.stringify(rest));
    return rest;
  } catch {
    return saved;
  }
}
function readSavedConfigRaw(): Partial<AudioConfig> | null {
  try {
    const raw = localStorage.getItem('ascent.audiocfg');
    if (raw) return JSON.parse(raw) as Partial<AudioConfig>;
    const gains = JSON.parse(localStorage.getItem('ascent.sfxvol') ?? 'null');
    const vol = parseFloat(localStorage.getItem('ascent.vol') ?? '');
    const mig: Partial<AudioConfig> = {};
    if (gains && typeof gains === 'object')
      mig.categories = Object.fromEntries(
        Object.entries(gains).map(([k, g]) => [k, { bus: DEFAULT_AUDIO_CONFIG.categories[k]?.bus ?? 'ui', gain: Number(g) }]),
      );
    if (Number.isFinite(vol)) mig.masterGain = vol;
    return Object.keys(mig).length ? mig : null;
  } catch {
    return null;
  }
}
function persistConfig(): void {
  try {
    localStorage.setItem('ascent.audiocfg', JSON.stringify(cfg));
  } catch {
    /* ignore */
  }
}

export function getVolume(): number {
  return cfg.masterGain;
}
export function setVolume(v: number): void {
  cfg.masterGain = Math.min(1, Math.max(0, v));
  const a = audio();
  if (a && masterGain) masterGain.gain.setTargetAtTime(cfg.masterGain, a.currentTime, 0.01);
  persistConfig();
}

/** True while the tab is backgrounded — we suppress sound then, so a pile-up doesn't blast on tab-in. Also true behind
 *  the desktop launcher until the player clicks Enter Ascent (`entered.ts`): the game makes no sound before it. Every
 *  new-sound guard in this file reads this one check. The music (music.ts) does not, by design. */
const silentNow = (): boolean => (typeof document !== 'undefined' && document.hidden) || !isEntered();

/** Timestamp (ms) of the last trigger-pulse sound — used to dedupe simultaneous pulses (see triggerPulse). */
let lastTriggerPulse = 0;
/** Timestamp (ms) of the last trigger-glow sound — dedupes simultaneous glows (see triggerGlow). */
let lastTriggerGlow = 0;
/** Timestamp (ms) of the last shield-break sound — dedupes shields breaking on the same beat. */
let lastGemApply = 0;
let lastRubyPower = 0;
let lastRubyWhoosh = 0;
let lastRubyStrike = 0;
let lastShieldBreak = 0;
let wardGroupAt = -Infinity;
let wardGroupN = 0;
let wardWhooshAt = -Infinity;
let wardWhooshN = 0;
/** Timestamps (ms) of the last reborn shatter / summon sounds — dedupe simultaneous reborns on a beat. */
let lastRebornShatter = 0;
let lastRebornSummon = 0;
let lastRiseSlam = -1e9;
let lastRebirthBurn = -1e9, lastRebirthBack = -1e9;
let lastExecuteGain = -1e9;
/** Timestamp (ms) of the last Deathrattle skull-burst sound — dedupes simultaneous shatters on a beat. */
let lastSkullBurst = 0;

// A master limiter every sound routes through, so overlapping clips (landing + voiceline + summon, etc.)
// can never sum past full scale and hard-clip the output. Configured limiter-style (from `cfg.master`): catch
// anything above the threshold with a high ratio + fast attack, so peaks are tamed transparently for short SFX.
let master: DynamicsCompressorNode | null = null;

// A master mute bus (masterGain → bus → destination) whose gain is snapped to 0 to kill ALL audio at once —
// used by the Skip-combat fade, which cuts the replay short and must silence everything instantly (a
// replacement one-shot will play in its place later). `audioSuspended` also gates NEW sounds from scheduling
// while suspended, so nothing sneaks in during the fade; `resumeAudio()` restores the bus for the next fight.
let bus: GainNode | null = null;
let audioSuspended = false;
/** Listeners for `stopAllAudio` — the ANNOUNCER (announcer.ts) registers here so a Skip cancels its queue and the
 *  playing line, which sit on their own gain outside the mute bus. Registered from Game.tsx (no import cycle). */
const stopHooks = new Set<() => void>();
export function onStopAllAudio(cb: () => void): () => void {
  stopHooks.add(cb);
  return () => { stopHooks.delete(cb); };
}
/** Kill all audio immediately (Skip-combat): ramp the master bus to 0 and block new sounds until resumed. */
export function stopAllAudio(): void {
  audioSuspended = true;
  const a = audio();
  if (a && bus) { bus.gain.cancelScheduledValues(a.currentTime); bus.gain.setTargetAtTime(0, a.currentTime, 0.008); }
  for (const cb of stopHooks) { try { cb(); } catch { /* a hook must never break the skip */ } }
}
/** The game's (lazily created) AudioContext, for the lobby MUSIC (music.ts) to route its streamed tracks through
 *  its own gains → destination. Deliberately NOT through the SFX master / mute bus: the music must never be
 *  ducked by a Skip's `stopAllAudio`, the Game-sounds slider or the sound mute. Null when Web Audio is missing. */
export function audioContext(): AudioContext | null {
  return audio();
}
/* ── SKIP TURBO AUDIO (R-SKIP-TURBO-01, owner 2026-10-22) ──────────────────────────────────────────────────────
   A Skip fast-forwards the fight instead of cutting it. The game's sounds would pile into noise at 20×, so they
   CROSSFADE with a fast-forward whir (audio/skipWhir.ts) on one dial, the turbo amount (0 = the player's speed,
   1 = full Skip speed): the mute bus follows `turboSfxGain(amount)` and the whir follows `amount`. So as the
   Skip brakes for the deciding hit the whir winds down and the game fades back in, instead of snapping back
   loud and all at once ("they come back in loud and suddenly and all at once", owner 2026-10-22). New sounds
   stay blocked only while the race is fast enough that they would be noise (`TURBO_SFX_BLOCK`). */
let skipWhir: SkipWhir | null = null;
/** Above this turbo amount new game sounds are not scheduled at all (they would be a wall of noise). */
export const TURBO_SFX_BLOCK = 0.45;
/** The game-sounds bus level at a turbo amount: silent at and above `TURBO_SFX_BLOCK`, easing back up to full as
 *  the speed comes down (squared, so the last stretch of the brake brings most of the level back). */
export function turboSfxGain(amount: number): number {
  if (amount >= TURBO_SFX_BLOCK) return 0;
  const t = 1 - Math.max(0, amount) / TURBO_SFX_BLOCK;
  return t * t;
}
/** Start a Skip's audio: cancel the announcer (its lines would land out of step), start the whir silent. */
export function beginSkipTurboAudio(): void {
  for (const cb of stopHooks) { try { cb(); } catch { /* a hook must never break the skip */ } }
  const a = audio();
  if (!a || skipWhir) return;
  const out = a.createGain();
  // The game-sounds volume and the sound mute, but NOT the mute bus: the whir is what plays while that is ducked.
  out.gain.value = muted ? 0 : cfg.masterGain;
  out.connect(masterOutput(a));
  skipWhir = createSkipWhir(a, out);
}
/**
 * Fetch and decode the emblem's two clips ahead of time (at Enter). Never throws.
 */
export function prepareEnterEmblem(): void {
  try {
    const a = audio();
    if (a) void prepareEnterEmblemSound(a);
  } catch { /* no audio */ }
}
/**
 * The whoosh and boom under the launcher's emblem (audio/enterEmblem.ts). Follows the game-sounds volume and the
 * sound mute. Never throws: a logo must not depend on its sound.
 */
export function playEnterEmblem(): void {
  try {
    const a = audio();
    if (!a || muted) return;
    const out = a.createGain();
    out.gain.value = effectiveGain(cfg, 'launcher', 'launcher/enter-boom');
    out.connect(busInput(a, 'launcher'));
    playEnterEmblemSound(a, out);
    setTimeout(() => { try { out.disconnect(); } catch { /* gone */ } }, ENTER_EMBLEM_TAIL_S * 1000 + 200);
  } catch { /* no audio: the emblem plays silent */ }
}
/** Per frame while a Skip races: crossfade the game sounds against the whir. */
export function setSkipTurboAudio(amount: number): void {
  audioSuspended = amount >= TURBO_SFX_BLOCK;
  skipWhir?.set(amount);
  const a = audio();
  if (a && bus) bus.gain.setTargetAtTime(turboSfxGain(amount), a.currentTime, 0.08);
}
/** The Skip landed (or the fight was left): the whir stops, the game sounds finish fading in (never a snap). */
export function endSkipTurboAudio(): void {
  skipWhir?.stop();
  skipWhir = null;
  audioSuspended = false;
  const a = audio();
  if (a && bus) bus.gain.setTargetAtTime(1, a.currentTime, 0.12);
}

/** Un-mute the master bus + allow sounds again (called when the fight is left / a new fight begins). */
export function resumeAudio(): void {
  skipWhir?.stop(); // a fight left mid-Skip never leaves the whir running
  skipWhir = null;
  audioSuspended = false;
  const a = audio();
  if (a && bus) { bus.gain.cancelScheduledValues(a.currentTime); bus.gain.setTargetAtTime(1, a.currentTime, 0.008); }
}

/** Apply a limiter/compressor config's dials to a DynamicsCompressorNode. */
function applyComp(node: DynamicsCompressorNode, c: CompConfig): void {
  node.threshold.value = c.threshold;
  node.knee.value = c.knee;
  node.ratio.value = c.ratio;
  node.attack.value = c.attack;
  node.release.value = c.release;
}

/** The node a category's sounds connect to: its bus input (if built), else the master limiter, else destination. */
function busInput(a: AudioContext, category: string): AudioNode {
  return epochInput(a, busTarget(a, category));
}
/** The STABLE node a category's bus feeds (its bus input, else the master limiter, else destination): what
 *  `busInput` wraps in the current hard-stop epoch. The shared tail reverbs are keyed by it (they outlive epochs). */
function busTarget(a: AudioContext, category: string): AudioNode {
  const b = busNodes.get(busOf(cfg, category));
  return b ? b.input : (master ?? masterOutput(a));
}

/* ── THE COMBAT HARD STOP (R-COMBAT-HARDSTOP-01, owner 2026-10-30) ────────────────────────────────────────────────
   Every sound reaches its bus through an EPOCH gain: one small GainNode per bus, shared by every voice started in the
   current epoch. `hardStopSfx()` (the End Combat / Return to Shop gem) fades the whole epoch to silence in a few ms
   and opens a fresh one, so EVERYTHING already playing or already scheduled on the audio clock (a delayed cue, a
   reverb tail, a hero-attack voice, an FX layer's sound) is cut at the click, with no call site having to keep a
   handle, while anything started after it (the wipe, the shop) plays on the new epoch untouched. One extra node per
   bus per fight: no per-frame cost. The hold (combatHold.ts) then drops NEW non-`ui` sounds until the shop is back. */
let epochGains = new Map<AudioNode, GainNode>();
/** The fade that cuts an epoch: short enough to read as a stop, long enough not to click. */
export const HARD_STOP_FADE_S = 0.025;
function epochInput(a: AudioContext, target: AudioNode): AudioNode {
  let g = epochGains.get(target);
  if (!g) {
    g = a.createGain();
    g.connect(target);
    epochGains.set(target, g);
  }
  return g;
}
/** A new sound of this category is dropped while the combat hold is on: everything but the `ui` bus (the gem's own
 *  pulse, the return wipe, the end gate and the placement tone ride `ui`). */
function heldBack(category: string): boolean {
  return combatHeld() && busOf(cfg, category) !== 'ui';
}
/** Cut every sound the fight started (see above), stop a Skip's whir, and cancel the announcer's queue + line. Does
 *  not touch the Skip mute bus or the music. Safe with no AudioContext (nothing has played yet). */
export function hardStopSfx(): void {
  skipWhir?.stop();
  skipWhir = null;
  const a = ctx;
  const old = epochGains;
  epochGains = new Map();
  if (a && old.size) {
    const t = a.currentTime;
    for (const g of old.values()) {
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(g.gain.value, t);
      g.gain.linearRampToValueAtTime(0, t + HARD_STOP_FADE_S);
    }
    // Let go of the old epoch once it is silent: its voices end into nothing and are collected.
    setTimeout(() => { for (const g of old.values()) { try { g.disconnect(); } catch { /* already */ } } }, HARD_STOP_FADE_S * 1000 + 200);
  }
  for (const cb of stopHooks) { try { cb(); } catch { /* a hook must never break the stop */ } }
}
/** Test/diagnostic: how many epoch gains the current epoch holds (one per bus a sound has used). */
export function epochGainCount(): number {
  return epochGains.size;
}

/** The STABLE node an FX `sound` layer's bus feeds (its bus input, else the master limiter, else destination). The
 *  shared effect reverbs are keyed by it (R-PERF-SHARED-FX-REVERB-01); `playFxSound` wraps it in the current epoch. */
export function fxBusTarget(a: AudioContext, bus: BusName): AudioNode {
  return busNodes.get(bus)?.input ?? master ?? masterOutput(a);
}
/** How long (s) a finished `sound` play's OWN chain can still ring: a per-play reverb's tail (none when it rode the
 *  shared convolver) plus a feedback delay's audible repeats, capped. 0 = nothing rings, release at once. */
export function fxChainRingSeconds(p: Record<string, unknown> | undefined, sharedReverb: boolean): number {
  if (!p) return 0;
  let s = 0;
  if (p.reverbOn === true && !sharedReverb) s += (typeof p.reverb_size === 'number' ? p.reverb_size : 1.8) + 0.5;
  if (p.delayOn === true) {
    const time = (typeof p.delay_time === 'number' ? p.delay_time : 250) / 1000;
    const fb = Math.min(0.95, Math.max(0, typeof p.delay_feedback === 'number' ? p.delay_feedback : 0.35));
    // Repeats until the echo is 60 dB down.
    const repeats = fb > 0 ? Math.ceil(Math.log(0.001) / Math.log(fb)) : 1;
    s += Math.min(12, time * (repeats + 1));
  }
  return s;
}

/** Callbacks for the moment the AudioContext first exists (perf 2026-10-10): the FX sound layer uses it to
 *  pre-build its reverb convolvers on idle time instead of on the first reverb'd fire (`prewarmConvolvers`). */
const audioReadyListeners: Array<(a: AudioContext) => void> = [];
export function onAudioContextReady(cb: (a: AudioContext) => void): void {
  if (ctx) cb(ctx);
  else audioReadyListeners.push(cb);
}

/** The context was built ahead of the first gesture (`warmAudioGraph`) and the SFX bank's decode still waits for the
 *  first real use: the bank lands when it always did (the first gesture), never during the boot. */
let bankPending = false;

/**
 * `warm` (the boot's idle build, `warmAudioGraph`): build the context and its graph and stop there. No resume (there is
 * no gesture yet: the first one resumes it, audioUnlock.ts) and no SFX bank decode (see `bankPending`).
 */
function audio(warm = false): AudioContext | null {
  try {
    const isNew = !ctx;
    ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (!warm && needsResume(ctx.state)) void ctx.resume().catch(() => { /* no gesture yet: audioUnlock retries on the next */ });
    if (!warm && !isNew && bankPending) {
      bankPending = false;
      setTimeout(prefetchSamples, 0); // the first real use of a context built ahead: the bank's decode starts now, as before
    }
    if (isNew && audioReadyListeners.length) {
      const created = ctx;
      // After this call returns (the graph below is built first), never inside the caller's sound play.
      setTimeout(() => { for (const cb of audioReadyListeners.splice(0)) { try { cb(created); } catch { /* best-effort */ } } }, 0);
    }
    if (isNew) {
      master = ctx.createDynamicsCompressor();
      applyComp(master, cfg.master); // engage when stacked sounds sum past threshold — single clips at playback
                                     // gain sit well below, so they pass untouched; only loud stacks limit.
      bus = ctx.createGain();
      bus.gain.value = audioSuspended ? 0 : 1; // the master mute bus (see stopAllAudio) — silences the whole mix
      masterGain = ctx.createGain();
      masterGain.gain.value = cfg.masterGain;  // the Settings-slider master volume (was a per-play multiply)
      master.connect(masterGain);
      masterGain.connect(bus);
      bus.connect(masterOutput(ctx)); // → the Settings MASTER volume (audio/master.ts) → destination
      // Category buses: each an input gain → optional per-bus comp → master limiter. Sounds route in by category.
      for (const b of BUS_NAMES) {
        const input = ctx.createGain();
        input.gain.value = cfg.buses[b].gain;
        let comp: DynamicsCompressorNode | null = null;
        if (cfg.buses[b].comp) {
          comp = ctx.createDynamicsCompressor();
          applyComp(comp, cfg.buses[b].comp!);
          input.connect(comp);
          comp.connect(master);
        } else {
          input.connect(master);
        }
        busNodes.set(b, { input, comp });
      }
      // Meter taps: a passive analyser on the master limiter + on each bus input (read-only forks; they
      // don't touch the audio path). fftSize 256 → a small time-domain buffer, plenty for a peak meter.
      const tap = (key: string, node: AudioNode): void => {
        const an = ctx!.createAnalyser();
        an.fftSize = 256;
        node.connect(an);
        analysers.set(key, an);
      };
      tap('master', master);
      for (const b of BUS_NAMES) tap(b, busNodes.get(b)!.input);
      // Decode the resident SFX bank once the context exists (first user gesture), on the NEXT task: queueing the
      // samples inside the gesture cost ~10 ms of the first menu click's frame (perf 2026-10-09). The clip this click
      // plays is unaffected: a play of an unloaded sample asks for it itself.
      // A PHONE waits a moment and then decodes one clip at a time (R-TOUCH-PLAY-MEMORY-01, audio/phoneAudio.ts):
      // its first touch is usually Play, and the bank must not land in the same second as the mode home.
      if (warm) bankPending = true;
      else setTimeout(prefetchSamples, LITE_ART ? PHONE_AUDIO_PREFETCH_DELAY_MS : 0);
      crumb(warm ? 'audio built ahead' : 'audio unlocked', { sampleRate: ctx.sampleRate });
    }
    return ctx;
  } catch {
    return null;
  }
}

/**
 * THE AUDIO GRAPH IS BUILT BEFORE THE FIRST CLICK, NOT IN IT (perf, the Duos audit of 2026-11-09). The context, its
 * limiter, buses and meters used to be created inside the first gesture of a session (48 ms of that click's task,
 * measured on START), and the reverb convolvers in the tasks right behind it (13 to 33 ms each). This builds the context
 * on idle time during the boot instead. Built before a gesture it starts suspended, which every path already handles:
 * the first gesture resumes it (audioUnlock.ts), and so does the first sound (`audio()`). Nothing plays differently:
 * same graph, same nodes, the SFX bank still decodes from the first gesture.
 *
 * Desktop only. A phone keeps building it on its first touch (`LITE_ART`): iOS is strict about how a context is
 * unlocked (R-TOUCH-AUDIO-01) and that path is not one to change without a device in hand.
 */
export function warmAudioGraph(): void {
  if (ctx || LITE_ART) return;
  audio(true);
}
/** How long the boot's audio build waits for an idle moment before it runs anyway (ms). */
const AUDIO_WARM_TIMEOUT_MS = 2500;
if (typeof window !== 'undefined' && typeof document !== 'undefined' && import.meta.env.MODE !== 'test' && !LITE_ART) {
  browserIdle.schedule(warmAudioGraph, AUDIO_WARM_TIMEOUT_MS);
}

// Warm the audio context + start decoding the mp3 SFX on the FIRST user gesture anywhere (a click/keypress),
// not lazily on the first SOUND. Without this, the first real sound (e.g. the first buy) was a silent/synth
// fallback while the context resumed + samples decoded — so sourced clips only "kicked in" after a later
// action (a hero power, etc.) happened to warm things up. Now they're ready by the first buy/play.
// iOS (R-TOUCH-AUDIO-01, audioUnlock.ts): also on touchend / click (the gestures iOS accepts), kept for the page's life,
// plus a resume on returning to the page and after an iOS interruption.
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  installAudioUnlock(window, document, (create) => (create ? audio() : ctx));
}

// --- Sampled SFX (mp3 files in ./audio) — decoded into AudioBuffers and played through the same context, so
//     they overlap cleanly (each play is a fresh BufferSource) and sit alongside the synth blips. Decoded
//     lazily; the synth blip is the fallback until a sample's buffer is ready (or if decoding fails). ---
// Top-level clips (keyed by bare name, e.g. `roll`) + per-card clips in ./audio/cards/ (keyed `cards/<cardId>`,
// played by sfx.cardVoice on the `play` action — a unique voiceline/SFX layered over the general landing sound).
const SAMPLE_URLS = {
  ...import.meta.glob('./audio/*.mp3', { eager: true, query: '?url', import: 'default' }),
  ...import.meta.glob('./audio/*.wav', { eager: true, query: '?url', import: 'default' }), // wav decodes natively too
  ...import.meta.glob('./audio/cards/*.mp3', { eager: true, query: '?url', import: 'default' }),
  ...import.meta.glob('./audio/heroes/*.mp3', { eager: true, query: '?url', import: 'default' }),
  // .mp4 too (2026-08-21): some hero-line exports arrive as AAC-in-mp4 and Chromium's decodeAudioData handles
  // the container fine — re-exporting to mp3 is preferred but must not gate a voiceline shipping.
  ...import.meta.glob('./audio/heroes/*.mp4', { eager: true, query: '?url', import: 'default' }),
  ...import.meta.glob('./audio/ceremony/*.mp3', { eager: true, query: '?url', import: 'default' }), // hero-select ceremony stingers (🎭 tuner owns their timing/volume)
  ...import.meta.glob('./audio/fx/*.mp3', { eager: true, query: '?url', import: 'default' }), // `sound` primitive imports → `fx/<slug>`
  ...import.meta.glob('./audio/fx/*.wav', { eager: true, query: '?url', import: 'default' }),
} as Record<string, string>;
/** The decoded clips. A phone keeps them at 16 bits and builds the float buffer on play (R-PHONE-AUDIO-PACKED-01). */
const buffers = LITE_ART ? createPackedClips((c, n, rate) => ctx!.createBuffer(c, n, rate)) : createPlainClips();
/** Plays that found their clip decoded vs missed it (audio/phoneAudio.ts `createPlayStats`). */
const playStats = createPlayStats();
/** A play asked for a clip that is not decoded yet: count the miss (only for a clip the bank has: a card with no
 *  voice file asks for one on every play and that is not a miss) and ask for it. */
function missSample(name: string): void {
  if (clipNamesInBank().includes(name)) playStats.miss(name, !isResidentClip(name));
  loadSample(name);
}
const loadingSamples = new Set<string>();
const sampleAttempts = new Map<string, number>();
const sampleTaskKey = new Map<string, string>();
// Key = path under ./audio/ minus extension: `./audio/roll.mp3` → `roll`, `./audio/cards/karthus.mp3` → `cards/karthus`.
const sampleName = (path: string): string => path.replace(/^\.\/audio\//, '').replace(/\.(mp3|wav|mp4)$/, '');

// --- Imported `sound` FX clips (the `sound` primitive). Written to disk under audio/fx/<slug>.<ext> by the dev
//     endpoint (committed → bundled for every player), decoded into a buffer in-session so they play the moment
//     they import, and their {slug → ext} persisted so a RELOAD can re-fetch them off `/__fx/sound` until a
//     dev-server restart lets the glob catch up. Keyed by the clip id `fx/<slug>`. ---
const FX_IMPORTS_KEY = 'ascent.fximports.v1';
const importedFxExt: Map<string, 'wav' | 'mp3'> = (() => {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(FX_IMPORTS_KEY) : null;
    const o = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    return new Map(Object.entries(o).filter(([, e]) => e === 'wav' || e === 'mp3') as [string, 'wav' | 'mp3'][]);
  } catch { return new Map(); }
})();
function persistFxImports(): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(FX_IMPORTS_KEY, JSON.stringify(Object.fromEntries(importedFxExt)));
  } catch { /* a blocked/full store costs the post-reload re-fetch, never the import itself */ }
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error('Could not read the file.'));
    r.readAsDataURL(file);
  });
}

/**
 * Fetch + decode one sample THROUGH THE ASSET QUEUE (art pop-in fix 2026-09-29). The whole bank used to fire
 * ~430 fetches the moment the player first clicked, which on a remote connection took the bandwidth the shop's
 * card art needed. Now the bank prefetch rides the `audio` lane (behind the art on screen and the run's early
 * cards), and a sound actually asked for (`lane: 'now'`) jumps the queue — a re-request only ever raises it.
 */
function loadSample(name: string, lane: Lane = 'now'): void {
  const a = audio();
  if (!a || buffers.has(name)) return;
  if (loadingSamples.has(name)) { requestAssetTask(sampleTaskKey.get(name) ?? `sfx:${name}`, lane, () => Promise.resolve()); return; }
  const entry = Object.entries(SAMPLE_URLS).find(([p]) => sampleName(p) === name);
  // A just-imported fx clip isn't in the frozen glob until a restart; in DEV fall back to the serve route so a
  // reload can still re-fetch it off disk (`importedFxExt` remembers which ext it was written as).
  let url = entry?.[1];
  if (url === undefined && name.startsWith('fx/') && import.meta.env?.DEV) {
    const ext = importedFxExt.get(name.slice(3));
    if (ext) url = `/__fx/sound/${name.slice(3)}.${ext}`;
  }
  if (url === undefined) return;
  loadingSamples.add(name);
  const src = url;
  // One queue key per ATTEMPT: a failed fetch leaves the sample loadable again on its next play, as before.
  const key = `sfx:${name}#${(sampleAttempts.get(name) ?? 0) + 1}`;
  sampleAttempts.set(name, (sampleAttempts.get(name) ?? 0) + 1);
  sampleTaskKey.set(name, key);
  const fail = (): void => { loadingSamples.delete(name); };
  if (LITE_ART) {
    // A PHONE (R-TOUCH-AUDIO-QUALITY-01): the queue slot covers only the FETCH; the decode waits its turn on the
    // phone's one-at-a-time decoder OUTSIDE the queue, so a run of queued decodes never holds the art's slots.
    requestAssetTask(key, lane, () =>
      fetch(src)
        .then((r) => r.arrayBuffer())
        .then((ab) => {
          void phoneDecode(() => phoneDecodeCtx(a).decodeAudioData(ab)
            .then((buf) => { keepBuffer(name, monoView(buf)); loadingSamples.delete(name); }, fail), lane === 'now');
        }, fail));
    return;
  }
  requestAssetTask(key, lane, () =>
    fetch(src)
      .then((r) => r.arrayBuffer())
      .then((ab) => a.decodeAudioData(ab))
      .then((buf) => { keepBuffer(name, buf); loadingSamples.delete(name); })
      .catch(fail));
}

/**
 * Import a WAV/MP3 as a `sound` FX clip: decode it into a buffer NOW (so it plays immediately, no wait on the
 * write or the glob), write it to `audio/fx/<slug>.<ext>` through the dev endpoint (committed → bundled for all
 * players), and remember it so a reload can re-fetch it. Returns the clip id `fx/<slug>` to write into the
 * layer's `clip` param. Rejects with a readable Error the caller should surface.
 */
export async function importFxSound(file: File): Promise<{ id: string; label: string }> {
  const a = audio();
  if (!a) throw new Error('Audio is not available here.');
  const isWav = file.type === 'audio/wav' || file.type === 'audio/x-wav' || /\.wav$/i.test(file.name);
  const isMp3 = file.type === 'audio/mpeg' || file.type === 'audio/mp3' || /\.mp3$/i.test(file.name);
  if (!isWav && !isMp3) throw new Error('Only WAV or MP3 files can be imported.');
  const ext: 'wav' | 'mp3' = isWav ? 'wav' : 'mp3';
  const slug = slugify(file.name.replace(/\.[^.]+$/, ''));
  if (!isValidSlug(slug)) throw new Error(`'${file.name}' doesn't make a usable name (letters, digits and dashes).`);
  const dataUrl = await readAsDataUrl(file);
  const buf = await a.decodeAudioData(await file.arrayBuffer()); // decode NOW so it plays this session
  const id = `fx/${slug}`;
  buffers.set(id, buf);
  importedFxExt.set(slug, ext);
  persistFxImports();
  const saved = await saveSound(slug, dataUrl, ext);
  if (!saved.ok) throw new Error(saved.error);
  return { id, label: slug };
}

/**
 * PHONES (mobile memory pass, owner 2026-10-18: "the iPhone crashes a lot"). A decoded AudioBuffer is raw float PCM,
 * about 24x its mp3: the whole ~520-clip bank decodes to roughly 400 MB (stereo, 96 kHz), which on an iPhone is most of
 * what iOS lets a tab use. So a phone holds the CORE bank (the top-level UI / shop / combat clips, the hero-select
 * ceremony, and the FX clips every game plays) for the whole session, and the per-card, per-hero and other FX clips
 * in an LRU capped at `LITE_AUDIO_BYTES`. Since R-TOUCH-PLAY-MEMORY-01 (pressing Play crashed an iPhone) a phone waits
 * a moment after the first touch, decodes one clip at a time and keeps it mono (audio/phoneAudio.ts). Since
 * R-TOUCH-AUDIO-QUALITY-01 (owner 2026-10-23, "the sound effects were all terrible/not loaded") it decodes at the
 * context's own rate (not 32 kHz), and decodes the clips the game will need next AHEAD of their first play
 * (`prewarmSfx`, fed by audio/phonePrewarm.ts), so a card's or hero's first sound is not silent.
 *
 * DESKTOP (R-AUDIO-MEMORY-02, 2026-10-29) used to decode and keep the WHOLE bank from the first click: 519 clips,
 * 488 MB at a 96 kHz context. It now keeps the same resident set as a phone and the rest in the same kind of LRU
 * (audio/clipLru.ts), prewarmed the same way, with a desktop-sized cap (`desktopLruCapBytes`). Unlike a phone it keeps
 * stereo at the context's own rate, decodes without pacing, and starts the bank at once.
 */
export const LITE_AUDIO_BYTES = PHONE_AUDIO_LRU_BYTES;
/** A phone decodes one clip at a time (R-TOUCH-PLAY-MEMORY-01): no burst of decodes in flight together. Paced
 *  (R-AUDIO-MEMORY-01): a short pause after each, so the stereo garbage each mono fold leaves is collected before the
 *  next lands; a clip a play is asking for (`lane: 'now'`) jumps the queue and skips the pause. */
const phoneDecode = pacedQueue(PHONE_DECODE_GAP_MS);
/** A phone decodes at the context's own rate (R-TOUCH-AUDIO-QUALITY-01), so a play needs no second resample. Only a
 *  context above 48 kHz decodes through an OfflineAudioContext at 48 kHz (decodeAudioData resamples to its context's
 *  rate, with a proper filter); the live context plays a buffer of any rate. */
let phoneDecoder: BaseAudioContext | null = null;
function phoneDecodeCtx(a: AudioContext): BaseAudioContext {
  if (phoneDecoder) return phoneDecoder;
  try {
    const OAC = window.OfflineAudioContext || (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext }).webkitOfflineAudioContext;
    phoneDecoder = OAC && a.sampleRate > PHONE_AUDIO_MAX_RATE ? new OAC(1, 1, phoneDecodeRate(a.sampleRate)) : a;
  } catch { phoneDecoder = a; }
  return phoneDecoder;
}
/** A phone keeps clips mono (R-TOUCH-PLAY-MEMORY-01): half the bytes. This is a VIEW over one reused buffer
 *  (R-PERF-AUDIO-FOLD-01), only for `keepBuffer`, whose phone store packs it before it returns. */
function monoView(buf: AudioBuffer): AudioBuffer {
  if (buf.numberOfChannels < 2) return buf;
  const chans: Float32Array[] = [];
  for (let c = 0; c < buf.numberOfChannels; c++) chans.push(buf.getChannelData(c));
  const mono = phoneMonoView(chans);
  return { numberOfChannels: 1, length: buf.length, sampleRate: buf.sampleRate, duration: buf.duration, getChannelData: () => mono } as unknown as AudioBuffer;
}
/** Every decoded clip held right now, in MB (the crash log's breadcrumbs read it). */
registerCrashProbe('audio', () => decodedAudioMB());
// The phone measurement (`npm run perf:phone-run`) reads the play stats and the decoded total off the page.
if (typeof window !== 'undefined') {
  (window as unknown as { __ascentSfx?: () => unknown }).__ascentSfx = () => ({ ...playStats.stats, decodedMB: decodedAudioMB(), clips: buffers.size, rate: ctx?.sampleRate ?? 0, lruMB: clipLru.bytes() / 1048576, lruClips: clipLru.size(), evictions: clipLru.evictions(), bankReadyMs });
}
export function decodedAudioMB(): number {
  return buffers.bytes() / 1048576;
}
/** The top-level clips + the hero-select ceremony. Exported for its test. */
export const isCoreSample = (name: string): boolean => !name.includes('/') || name.startsWith('ceremony/');
/** Every clip name in the bank (`roll`, `cards/x`, `heroes/x`, `fx/x`). */
let allClipNames: string[] | null = null;
const clipNamesInBank = (): string[] => (allClipNames ??= Object.keys(SAMPLE_URLS).map(sampleName));
let clipNameSet: ReadonlySet<string> | undefined;
/** A card's own clip `cards/<id><suffix>`, or, for a Season 1 fork (`s6_<base>`) with no clip of its own, its base card's
 *  (R-S6-FORK-BASE-01): the fork keeps its base's voice, effect and death sounds until it is given its own. */
export function cardClipName(cardId: string, suffix = ''): string {
  const own = `cards/${cardId}${suffix}`;
  const base = forkBaseId(cardId);
  if (base === cardId || (clipNameSet ??= new Set(clipNamesInBank())).has(own)) return own;
  return `cards/${base}${suffix}`;
}
/** Which clips a game needs (audio/clipIndex.ts). Loaded (it reads every FX def and binding) when the bank starts.
 *  Null until then. */
let clipIndex: ClipIndex | null = null;
let clipIndexModule: typeof import('./audio/clipIndex') | null = null;
/** Held for the whole session (phone and desktop): the core bank plus the FX clips every game plays. */
const isResidentClip = (name: string): boolean => isCoreSample(name) || !!clipIndex?.common.has(name);
/** Every other clip: least recently played dropped past the cap, never while it sounds (audio/clipLru.ts). */
const clipLru = createClipLru(buffers, {
  capBytes: () => (LITE_ART ? LITE_AUDIO_BYTES : desktopLruCapBytes(ctx?.sampleRate ?? 48000)),
  isResident: isResidentClip,
  sizeOf: audioBufferBytes,
  onEvict: (k) => { reversedBuffers.delete(k); }, // its reversed copy goes with it (R-AUDIO-MEMORY-01): it must not outlive the clip
});
/** Hold a decoded clip (a non-resident one joins the LRU). */
function keepBuffer(name: string, buf: AudioBuffer): void {
  clipLru.keep(name, buf);
  playStats.ready(name);
  if (residentLeft > 0 && isResidentClip(name) && --residentLeft === 0) bankReadyMs = Math.round(performance.now() - bankStartedAt);
}
/** A play used this clip: it becomes the most recently used. */
function touchBuffer(name: string): void { clipLru.touch(name); }
/** A play holds its clip until the source ends, so a sounding clip is never dropped. */
function holdWhilePlaying(name: string, src: AudioBufferSourceNode): void {
  clipLru.playStarted(name);
  src.addEventListener('ended', () => clipLru.playEnded(name), { once: true });
}
/** The resident bank's progress, for the measurement (`__ascentSfx`): ms from its start to its last clip decoded. */
let residentLeft = 0;
let bankStartedAt = 0;
let bankReadyMs = 0;

/** The lane a phone's sounds ride: after the title's art, ahead of the background art stream (R-TOUCH-AUDIO-QUALITY-01). */
const PHONE_SFX_LANE: Lane = 'chrome';
/** The lane the RESIDENT bank rides: on desktop the `audio` lane the whole bank always rode (it starts at the first
 *  click, before any game art streams). The prewarm rides `PHONE_SFX_LANE` on both: a card a roll just offered can be
 *  bought and played within a second, so its clips go ahead of the background art stream (R-AUDIO-MEMORY-02). */
const SFX_LANE: Lane = LITE_ART ? PHONE_SFX_LANE : 'audio';

function prefetchSamples(): void {
  // Phone and desktop prefetch the resident bank only (core + the FX every game plays); the rest is decoded ahead of
  // use by `prewarmSfx` (R-TOUCH-PLAY-MEMORY-01, R-TOUCH-AUDIO-QUALITY-01; desktop since R-AUDIO-MEMORY-02).
  bankStartedAt = performance.now();
  void import('./audio/clipIndex').then((m) => {
    clipIndexModule = m;
    clipIndex = m.shippedClipIndex(clipNamesInBank());
  }, () => { /* no index: the core bank alone, every other clip on demand */ }).finally(() => {
    prefetchStarted = true;
    const resident = clipNamesInBank().filter(isResidentClip);
    residentLeft = resident.filter((n) => !buffers.has(n)).length;
    for (const name of resident) loadSample(name, SFX_LANE);
    if (pendingScene) { const sc = pendingScene; pendingScene = null; prewarmSfx(sc); }
  });
}

/** Heard only on the way INTO a match: the location gate forming and breaking, and the hero pick's song and reveal. The
 *  gate's other cues play again at the end of the match, and the ceremony's wooshes elsewhere, so those stay. */
export const ENTRY_CLIPS: readonly string[] = ['gateform', 'gateshatter', 'ceremony/asiansong', 'ceremony/ceremonyrevealsound'];
/** A phone's match is under way (R-PHONE-AUDIO-ENTRY-01): let go of the entry clips and of the lines of heroes this
 *  scene does not need. A clip still sounding stays until the next scene. A play of a released clip decodes it again. */
function releaseEntryClips(scene: PrewarmScene): void {
  if (!clipIndex || !clipIndexModule) return;
  for (const c of ENTRY_CLIPS) if (!clipLru.sounding(c)) { buffers.delete(c); reversedBuffers.delete(c); }
  const needed = new Set(clipIndexModule.prewarmList(clipIndex, scene));
  for (const c of clipNamesInBank()) if (c.startsWith('heroes/') && !needed.has(c) && !clipIndex.common.has(c)) clipLru.drop(c);
}

/** A scene asked for before the bank started (no context yet, or inside the post-Play delay). */
let pendingScene: PrewarmScene | null = null;
let prefetchStarted = false;
/**
 * PREWARM (R-TOUCH-AUDIO-QUALITY-01; desktop too since R-AUDIO-MEMORY-02): decode, ahead of their first play, the
 * clips this scene will need: the hero's lines, the cards on the board, in the hand, in the Shop and in the fight, the
 * heroes on offer, and the hero-attack clips (audio/clipIndex.ts `prewarmList`). Queued behind the resident bank
 * (on a phone one decode at a time), never creating the audio context. Returns how many it queued.
 */
export function prewarmSfx(scene: PrewarmScene): number {
  if (!ctx || !prefetchStarted || !clipIndex || !clipIndexModule) { pendingScene = scene; return 0; }
  if (LITE_ART) {
    if (scene.underWay) releaseEntryClips(scene);
    else for (const c of ENTRY_CLIPS) loadSample(c, PHONE_SFX_LANE); // back before the next match asks for them
  }
  const list = clipIndexModule.prewarmList(clipIndex, scene, (c) => buffers.has(c) || loadingSamples.has(c));
  for (const c of list) loadSample(c, PHONE_SFX_LANE);
  return list.length;
}

// Variant families: a logical clip (e.g. `smack`) can be backed by N numbered files (`smack1.mp3`…`smackN.mp3`);
// one is picked at random per play so a repeated action doesn't sound identical (buy/sell do the same, hard-coded).
// Built once from the glob so dropping in another `smack5.mp3` — or removing one — needs no code change. Only
// bare `<letters><digits>` top-level names group (so `cards/…`, `heroes/…`, and digit-less names like
// `combatStart` are never treated as families).
const variantFamilies = (() => {
  const groups = new Map<string, string[]>();
  for (const path of Object.keys(SAMPLE_URLS)) {
    const m = /^([a-zA-Z]+)\d+$/.exec(sampleName(path));
    if (m) (groups.get(m[1]) ?? groups.set(m[1], []).get(m[1])!).push(m.input);
  }
  return groups;
})();
/** Pick a random variant of a clip family (`smack` → `smack2`), or the bare name if it has no numbered files. */
function pickVariant(base: string): string {
  const list = variantFamilies.get(base);
  return list && list.length ? list[Math.floor(Math.random() * list.length)] : base;
}

/** The first real card voiceline clip present (a `cards/*` sample, excluding `.effect`/`.death` variants), or
 *  undefined if none has been recorded yet. Used by playScene to fill a scene step's `arg: '__first__'`. */
function firstCardClip(): string | undefined {
  return Object.keys(SAMPLE_URLS).map(sampleName).find((n) => n.startsWith('cards/') && !n.endsWith('.effect') && !n.endsWith('.death'));
}

/** Play a decoded sample (fresh BufferSource → overlaps fine) at its CATEGORY's effective gain, routed into that
 *  category's bus. Returns false if its buffer isn't ready yet, so the caller can fall back to a synth blip while
 *  the sample finishes decoding. `delay` (s) schedules the start later on the audio clock (sample-accurate) —
 *  used to stagger a token's clip after the summon cue. `onNodes` hands back the live source+gain so the caller
 *  can later fade/stop a long clip (see `stopTurnCharge`) — Web Audio sources are otherwise fire-and-forget. */
function playSample(name: string, category: string, delay = 0, onNodes?: (nodes: PlayNodes) => void, slice?: ClipSlice): boolean {
  if (silentNow() || audioSuspended || heldBack(category)) return false; // backgrounded, hard-muted by a Skip-combat fade, or held by the combat hard stop
  const a = audio();
  if (!a || muted) return false;
  const buf = buffers.get(name);
  if (!buf) { missSample(name); return false; }
  playStats.hit();
  touchBuffer(name);
  const src = a.createBufferSource();
  src.buffer = buf;
  const g = a.createGain();
  g.gain.value = effectiveGain(cfg, category, name);
  src.connect(g).connect(busInput(a, category));
  const when = a.currentTime + Math.max(0, delay);
  if (slice) src.start(when, Math.max(0, slice.offset), Math.max(0, slice.duration));
  else src.start(when);
  holdWhilePlaying(name, src);
  // Let go of the finished voice (R-AUDIO-VOICE-RELEASE-01): a source that has ended is otherwise left wired into its
  // bus until the collector finds it, and older WebKit kept finished-but-connected nodes alive for the session.
  src.addEventListener('ended', () => { try { src.disconnect(); g.disconnect(); } catch { /* already */ } }, { once: true });
  onNodes?.({ src, gain: g });
  return true;
}
/** Play one of the Ward mixes (`fx/wardMix.ts`), `delayMs` from now, on the effect's own `speed`. False when its clips are not
 *  decoded yet. `queued` collects what has not sounded yet, so a Ward broken while it forms can drop the rest. */
function playWardMix(mix: readonly WardCue[], category: string, level: number, speed: number, delayMs: number, queued?: Array<() => void>): boolean {
  let any = false;
  const s = speed > 0 ? speed : 1;
  for (const c of mix) {
    const start = (delayMs + c.at) / s - c.lead; // the picture runs on `speed`, a clip does not
    const wait = Math.max(0, start) / 1000;
    const late = Math.max(0, -start) / 1000;
    any = playSample(c.clip, category, wait, ({ src, gain }) => {
      src.playbackRate.value = c.rate;
      gain.gain.value *= c.gain * level;
      const at = src.context.currentTime + wait;
      queued?.push(() => { if (src.context.currentTime < at) { try { src.stop(); } catch { /* already over */ } } });
    }, late > 0 ? { offset: late * c.rate, duration: 60 } : undefined) || any;
  }
  return any;
}
/** The chat pop's pitch shifts, in semitones (subtle: a few steps either side of the clip's own pitch). */
const CHAT_POP_SEMITONES = [-3, -2, -1, 0, 1, 2, 3] as const;
/** The Ruby landing's reverb (owner 2026-11-10: "a satisfying echoey reverb"): wet send level (0 to 1) and tail
 *  length in seconds. Raise MIX for more echo, SEC for a longer, roomier tail. */
const RUBY_REVERB_MIX = 0.29;
const RUBY_REVERB_SEC = 2.2;
/** The Ruby landing's random pitch (owner 2026-11-10: "semitones randomized to a degree"): each play picks a shift
 *  anywhere within ± this many semitones, at least RUBY_PITCH_MIN_STEP away from the last one so two gems in a
 *  row never sound identical. */
const RUBY_PITCH_RANGE = 1.75;
const RUBY_PITCH_MIN_STEP = 0.5;
let lastRubySemi = 0;
function randomRubySemitones(): number {
  let semi = 0;
  for (let i = 0; i < 6; i++) {
    semi = (Math.random() * 2 - 1) * RUBY_PITCH_RANGE;
    if (Math.abs(semi - lastRubySemi) >= RUBY_PITCH_MIN_STEP) break;
  }
  lastRubySemi = semi;
  return semi;
}
let lastChatPopSemi: number | null = null;
interface PlayNodes { src: AudioBufferSourceNode; gain: GainNode; }
/** The Good Luck intro's spark clip (an FX-workbench import, also the Stellar Lens sparkle). */
const GOOD_LUCK_SPARK_CLIP = 'fx/djartmusic-christmas-sparkle-whoosh-1-275404';
/** Play only a window of a clip (seconds into the file, and for how long). */
interface ClipSlice { offset: number; duration: number; }
/**
 * THE GATE CRYSTAL'S HUM (owner 2026-10-13): the one LOOPING clip in the bank, played for as long as the pointer is
 * on the armed crystal. `gatehum.mp3` was built from the owner's 15.7 s recording (a hum that swells about every
 * 1.3 s): four whole swells, cut between two of its quiet points, the wrap cross-faded (140 ms, equal power) so
 * the end flows into the start, then padded with a quarter second of ITSELF on each side. So any 5.22 s window of
 * the file is a seamless loop, and the few tens of ms an MP3 decoder may shift the audio by cannot open a gap.
 * These are that window, in seconds into the decoded file.
 */
const GATE_HUM_LOOP = { start: 0.25, end: 5.47 };
/** The hum now sounding: its source and the gain its fades ride. Null when it is silent. */
let gateHumNodes: PlayNodes | null = null;
/** Fade the hum out over `ms` and stop it. Safe when it is not playing. Never creates an audio context. */
function stopGateHum(ms: number): void {
  const a = ctx;
  const nodes = gateHumNodes;
  gateHumNodes = null;
  if (!a || !nodes) return;
  try {
    const t = a.currentTime;
    const fade = Math.max(0.01, ms / 1000);
    nodes.gain.gain.cancelScheduledValues(t);
    nodes.gain.gain.setValueAtTime(nodes.gain.gain.value, t);
    nodes.gain.gain.linearRampToValueAtTime(0.0001, t + fade);
    nodes.src.stop(t + fade + 0.02);
  } catch { /* already ended / stopped */ }
}
/** The ranked gate's cues (`sfx.gate`). Each plays on the fader `gate<cue>`. */
export type GateCue = 'intro' | 'close' | 'slam' | 'rattle' | 'open' | 'form' | 'shatter';
/** The clip behind each gate cue: the owner's own recordings, every one (`shatter` and the `form` build-up arrived
 *  2026-10-13; `intro` is the cinematic hit he first put on the press of "Yes, let's go." and then moved to the
 *  crystal's shatter, where it plays with `shatter`). */
const GATE_CLIP: Record<GateCue, string> = {
  intro: 'gateintro', close: 'gateclose', slam: 'gateslam', rattle: 'gaterattle', open: 'gateopen',
  form: 'gateform', shatter: 'gateshatter',
};
/** THE PLACEMENT TONES (owner 2026-10-13). 5th to 8th: his recorded tone ("apply this tone when ending the match in
 *  5th through 8th place", `placelow`). 1st to 4th: the gate's cinematic hit ("use the start match tone we moved to
 *  when clicking the crystal if you placed 1st through 4th", the `gateintro` clip), on its OWN fader (`placehigh`)
 *  so the end of a match and the crystal's shatter can be mixed apart. Null for anything that is not a place. */
const placementTone = (placement: number): { clip: string; category: string } | null => (
  placement >= 1 && placement <= 4 ? { clip: 'gateintro', category: 'placehigh' }
    : placement >= 5 && placement <= 8 ? { clip: 'placelow', category: 'placelow' }
      : null);

/** Cues that fire on a PRESS skip their file's silent lead-in, so the sound lands with the press: `gateintro`
 *  opens on 49 ms of dead silence and `gateshatter` on 26 ms (both measured in 10 ms windows). A duration past the
 *  clip's end simply plays it out. */
const GATE_SLICE: Partial<Record<GateCue, ClipSlice>> = {
  intro: { offset: 0.045, duration: 60 },
  shatter: { offset: 0.024, duration: 60 },
};
/**
 * THE FALLING GATE (owner 2026-10-22: "i have new impact sounds i want to use so they are different from the gate
 * sounds"): the shop <-> combat transition's own recorded cues, `audio/wipe*.mp3`, every clip on its own desk fader.
 * Each moment LAYERS clips (all start together), and each layer skips its file's silent lead-in (`offset`, measured
 * off the recordings) so every hit lands on the frame:
 *  - drop:   the door whoosh as the gate starts to fall (it swells to its peak at 0.4 s, just before the 0.45 s fall lands)
 *  - impact: four thuds as one hit (wooden door, ground body, heavy object fall, body grit), and the poster's page
 *            flap as it is knocked swinging on its nail (its peak lands on the poster's first swing)
 *  - crank:  as it is winched up: a slice of the crank recording, the gears, the loud part of the metal groan and the
 *            ranked gate's grind, every one cut at 1.5 s with a 0.2 s fade-out (`duration` / `fadeMs`)
 */
/** `category`: the fader a layer plays on (default: the clip's own). `reverb`: a wet send of that much (0 to 1) into a
 *  short convolution tail, through the soft-tail voice (`playTailedSample`). */
/** One clip of a transition moment. `fadeInMs` ramps it up from silence as it starts; `fadeMs` (with `duration`) takes it
 *  out over the end of its slice. */
interface WipeLayer { clip: string; category?: string; offset?: number; duration?: number; fadeMs?: number; fadeInMs?: number; reverb?: number; delay?: number }
/** The crank's reverb tail length (owner 2026-10-22: "a slight amount of reverb ... specifically the cranking part").
 *  Pre-built once audio starts (`warmWipeGate`), so the first crank never builds an impulse on its own frame. */
const WIPE_CRANK_REVERB_SEC = 1.2;
type WipeGateCue = 'drop' | 'impact' | 'crank';
/**
 * THE RETURN TRIP'S SOUNDS (owner 2026-10-23: "we have a lot of sounds in our inventory already, can you find some whoosh
 * and magical sounds for the return to shop animation?"): clips already in the bank, each on a fader of its own (`vista*`):
 *  - arrive: as the vista fades in, the ceremony's airy whoosh (it peaks at 0.25 s, the fade's length) and, a beat
 *            later, the Good Luck intro's shine (a sparkly glint as the scene and the sky text appear)
 *  - portal: as the gem charges and bursts, the trigger glow chime, and a whoosh that BUILDS for 0.6 s, so
 *            it rises out of the burst and peaks halfway through the dive
 *  - dive:   the glittering part of the sparkle whoosh (the slice the Good Luck intro uses), trailing you through the door
 * THROUGH THE PORTAL (owner 2026-10-23, his own clips): "add this sound when wooshing through the doorway" (a long cartoon
 * woosh, loudest 0.9 s in) and "i want this to be the sound of passing through the portal ... we may need to fade this in
 * and out" (a magic spell, loudest 0.6 to 1.0 s in). Both are lined up so their loudest point lands as you pass through the
 * door (82% of the 450 ms dive, the edge bloom's moment): the woosh starts with the gem's burst 0.25 s into its build, so it
 * rises out of the burst; the spell starts with the dive 0.45 s in, fades up over 0.2 s, and fades out over 0.6 s as the
 * Shop comes up.
 */
/* - title: RETURNING / TO SHOP springing out (owner 2026-10-23: "lets add a subtle woosh sound to the return to shop text
 *            springing out", his clip): its first 0.1 s skipped so its peak (0.4 s in) lands with the title's fullest
 *            swell (0.3 s after it starts growing), cut at 1 s with a soft fade (the file holds only its first 1.3 s: a phone kept all of it). */
type VistaTripCue = 'arrive' | 'portal' | 'dive' | 'title';
const VISTA_TRIP_LAYERS: Record<VistaTripCue, readonly WipeLayer[]> = {
  arrive: [{ clip: 'ceremony/woosh2', category: 'vistawhoosh' }, { clip: 'equipmentsheen', category: 'vistashimmer', delay: 0.2 }],
  // (The rune-select implosion played here first; its heavy thud was swapped for the glow chime, owner 2026-10-23: "there a
  // big thudding sound that i dont like, can we replace that with something else?")
  portal: [{ clip: 'triggerglow', category: 'vistaportal' }, { clip: 'fx/whoosh-03', category: 'vistadive' },
    { clip: 'fx/alexis_gaming_cam-woosh-long-cartoon-370386', category: 'vistawoosh', offset: 0.25 }],
  dive: [{ clip: 'fx/djartmusic-christmas-sparkle-whoosh-1-275404', category: 'vistasparkle', offset: 1.1, duration: 0.9, fadeMs: 250 },
    { clip: 'fx/soumages-magic-spell-333896', category: 'vistaspell', offset: 0.45, duration: 1.5, fadeInMs: 200, fadeMs: 600 }], // the file holds only its first 2.1 s: a phone kept all 6.8 s of it
  title: [{ clip: 'fx/stereogenicstudio-swish-swoosh-woosh-sfx-39-357160', category: 'vistatitle', offset: 0.1, duration: 1, fadeMs: 300 }],
};
/**
 * The menu's trip INTO the pack shop (PackShopEntry.tsx) plays only the title's swish and the woosh into the doorway: none of
 * the trip's magic (owner 2026-11-27: "theres some magic sparkle sound effects that occur that relate to the magic effects. i
 * just want the sounds related to the title showing, and the woosh of entering the doorway"). The same layers as Recruit's.
 */
const SHOP_TRIP_LAYERS: Record<'title' | 'enter', readonly WipeLayer[]> = {
  title: VISTA_TRIP_LAYERS.title,
  enter: VISTA_TRIP_LAYERS.portal.filter((l) => l.clip !== 'triggerglow'),
};
const WIPE_GATE_LAYERS: Record<WipeGateCue, readonly WipeLayer[]> = {
  drop: [{ clip: 'wipedrop' }],
  impact: [
    { clip: 'wipethudwood', offset: 0.27 }, { clip: 'wipethudground', offset: 0.07 },
    { clip: 'wipethudheavy', offset: 0.07 }, { clip: 'wipethudgrit', offset: 0.2 },
    { clip: 'wipeposter', offset: 0.05 },
  ],
  crank: [
    // EVERY crank layer is cut at 1.5 s with a 0.2 s fade-out (owner 2026-10-22: a 0.55 s cut was too sharp; "change the
    // cut to .85 seconds with a .2 second fade out", then "lets increase the cut to 1.5 seconds"): full level to 1.3 s,
    // silent by 1.5 s. (The gears clip is only 1.3 s, so it simply plays out.) And a 20% reverb on every crank layer
    // (owner: "lets add a slight amount of reverb to it too. specifically the cranking part ... im talking a mix of 20%"),
    // raised to 40% the same day (owner: "increase the reverb to 40%").
    { clip: 'wipecrank', offset: 0.9, duration: 1.5, fadeMs: 200, reverb: 0.4 }, { clip: 'wipegears', duration: 1.5, fadeMs: 200, reverb: 0.4 },
    { clip: 'wipegroan', offset: 2.9, duration: 1.5, fadeMs: 200, reverb: 0.4 },
    // …and the ranked gate's own grinding open, back on top (owner 2026-10-22: "add the gate crank sound back on top of
    // everything else? just have it a bit lowered"), on its OWN fader so lowering it here leaves the ranked gate alone.
    // Its grind runs about 2 s (owner: "it lingers for a long time after its done cranking up"): it takes the same
    // 1.5 s cut and 0.2 s fade as the rest of the crank.
    { clip: 'gateopen', category: 'wipegateopen', duration: 1.5, fadeMs: 200, reverb: 0.4 },
  ],
};
/** One layer: from its offset, for its duration (or to the end), its last `fadeMs` eased away on the audio clock. */
function playWipeLayer(l: WipeLayer): void {
  const slice = l.offset !== undefined || l.duration !== undefined ? { offset: l.offset ?? 0, duration: l.duration ?? 60 } : undefined;
  const delay = Math.max(0, l.delay ?? 0);
  if (l.reverb) {
    playTailedSample(l.clip, l.category ?? l.clip, 1, delay, { fadeOutMs: l.fadeMs ?? 0, reverbMix: l.reverb, reverbSec: WIPE_CRANK_REVERB_SEC }, slice);
    return;
  }
  const fadeOut = Boolean(l.fadeMs && l.duration), fadeIn = Boolean(l.fadeInMs && l.fadeInMs > 0);
  playSample(l.clip, l.category ?? l.clip, delay, fadeOut || fadeIn ? (({ src, gain }) => {
    const a = ctx;
    if (!a) return;
    try {
      const start = a.currentTime + delay, level = gain.gain.value, inSec = fadeIn ? l.fadeInMs! / 1000 : 0;
      if (fadeIn) {
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(level, start + inSec);
      }
      if (fadeOut) {
        const fade = l.fadeMs! / 1000;
        const from = start + Math.max(inSec, l.duration! - fade);
        gain.gain.setValueAtTime(level, from);
        gain.gain.linearRampToValueAtTime(0.0001, from + fade);
        src.stop(from + fade + 0.02);
      }
    } catch { /* the fades are a nicety: the slice then simply plays as cut */ }
  }) : undefined, slice);
}
/** A tailed play with every dial off: the clip's own end, no reverb (the old behaviour, for bare calls). */
const NO_TAIL: TailOpts = { fadeOutMs: 0, reverbMix: 0, reverbSec: 0 };

/**
 * ONE SHARED REVERB PER (destination bus, tail length) for the soft-tail voice (R-PERF-SHARED-TAIL-REVERB-01, perf
 * degradation hunt 2026-10-30: "performance degrades over a game, worse on phones"). A ConvolverNode costs ~40-60 MB
 * of renderer memory at a 96 kHz context (its partitioned impulse plus FFT and accumulation buffers) and ~6 ms of main
 * thread to build (the impulse is partitioned and FFT'd when its `buffer` is set). The falling gate's crank used to build
 * FOUR of them on every fight, right as the gate lifted (each crank layer has a 40% reverb): a 155 MB allocate-and-free
 * and ~25 ms of main thread on every combat start. Convolution is linear, so the sum of every play's send through ONE
 * convolver is exactly the sum of their separate tails: each play keeps its own send (level, envelope, mix) and the
 * shared node, built once, rings into the same bus the play's dry signal goes to.
 */
const sharedTailReverbs = new WeakMap<AudioNode, Map<number, { conv: ConvolverNode; out: AudioNode | null }>>();
/** The shared convolver for `bus` (a STABLE bus node, `busTarget`) and this tail length, ringing into `out` (the
 *  bus's CURRENT hard-stop epoch input, R-COMBAT-HARDSTOP-01). A hard stop leaves the node ringing into the silenced old
 *  epoch, so a stopped fight's tails are cut with everything else; the next play re-points it at the live epoch. */
export function sharedTailReverb(a: AudioContext, bus: AudioNode, seconds: number, out: AudioNode = bus): ConvolverNode {
  let byLen = sharedTailReverbs.get(bus);
  if (!byLen) { byLen = new Map(); sharedTailReverbs.set(bus, byLen); }
  let e = byLen.get(seconds);
  if (!e) {
    const conv = a.createConvolver();
    conv.buffer = reverbImpulse(a, seconds, 0.55); // cached per (length, damping, rate)
    if (LITE_ART) crumbOnce('reverb built');
    e = { conv, out: null };
    byLen.set(seconds, e);
  }
  if (e.out !== out) {
    if (e.out) { try { e.conv.disconnect(); } catch { /* already */ } }
    e.conv.connect(out);
    e.out = out;
  }
  return e.conv;
}
/** Tests: how many shared tail reverbs exist for a destination. */
export const sharedTailReverbCount = (dest: AudioNode): number => sharedTailReverbs.get(dest)?.size ?? 0;

/** A handle on a scheduled clip, so a skipped moment can silence a sound it had already queued. */
export interface SfxHandle { stop: () => void; }

/**
 * Play a clip through the soft-tail voice (see ./audio/tailFade): a fade over the clip's last `fadeOutMs`, a
 * light convolution tail after it, and a handle whose `stop()` fades the whole voice in `SKIP_FADE_S` instead of
 * cutting it. Same gating + category routing as `playSample`. Every node is disconnected once the tail has rung
 * out (natural end) or the skip fade has landed, so nothing piles up. Returns null when nothing was queued.
 */
function playTailedSample(name: string, category: string, vol: number, delay: number, tail: TailOpts, slice?: ClipSlice, rate = 1, reverse = false): SfxHandle | null {
  if (silentNow() || audioSuspended || heldBack(category)) return null;
  const a = audio();
  if (!a || muted) return null;
  const buf = buffers.get(name);
  if (!buf) { missSample(name); return null; }
  playStats.hit();
  touchBuffer(name);
  const src = a.createBufferSource();
  // Reversed: the cached reversed copy (Web Audio has no negative playbackRate); a slice is a window of THAT copy.
  src.buffer = reverse ? reversedBuffer(a, name, buf) : buf;
  const r = Number.isFinite(rate) && rate > 0 ? rate : 1;
  if (r !== 1) src.playbackRate.value = r;
  const level = a.createGain();
  level.gain.value = effectiveGain(cfg, category, name) * vol;
  const env = a.createGain();
  const out = a.createGain();
  const dest = busInput(a, category);
  src.connect(level).connect(env).connect(out).connect(dest);
  const nodes: AudioNode[] = [src, level, env, out];
  const reverbSec = Math.max(0, tail.reverbSec);
  // The reverb send: this play's own (post-envelope) level into the ONE shared convolver for its bus and tail length.
  let send: GainNode | null = null;
  // A phone plays the clip dry (R-MOBILE-GAME-MEMORY-01): every tail length keeps its own 30 to 60 MB convolver.
  if (!LITE_ART && tail.reverbMix > 0 && reverbSec > 0) {
    send = a.createGain();
    send.gain.value = tail.reverbMix;
    env.connect(send).connect(sharedTailReverb(a, busTarget(a, category), reverbSec, dest));
    nodes.push(send); // only the send is this play's: the shared convolver is never disconnected
  }
  const when = a.currentTime + Math.max(0, delay);
  const offset = slice ? Math.max(0, slice.offset) : 0;
  const playDur = slice ? Math.min(Math.max(0, slice.duration), Math.max(0, buf.duration - offset)) : buf.duration;
  // A pitched voice plays the same slice of the file in 1/rate of the time; the fade is timed in wall seconds.
  scheduleTailFade(env.gain, when, playDur / r, Math.max(0, tail.fadeOutMs) / 1000);
  if (slice) src.start(when, offset, playDur);
  else src.start(when);
  holdWhilePlaying(name, src);

  let released = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const release = (): void => {
    if (released) return;
    released = true;
    if (timer !== null) clearTimeout(timer);
    for (const n of nodes) { try { n.disconnect(); } catch { /* already */ } }
  };
  // Natural end: let the reverb ring out past the source's end, then let go of the whole graph.
  const releaseAfterTail = (): void => { timer = setTimeout(release, reverbSec * 1000 + 60); };
  src.onended = releaseAfterTail;
  let stopped = false;
  return {
    stop: () => {
      if (stopped || released) return;
      stopped = true;
      try {
        const landAt = scheduleSkipFade(out.gain, a.currentTime);
        if (send) scheduleSkipFade(send.gain, a.currentTime); // the send fades with the voice (the shared tail rings out)
        src.onended = null;
        src.stop(landAt + 0.01);
      } catch { /* already stopped */ }
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(release, SKIP_FADE_S * 1000 + 60);
    },
  };
}

/**
 * Play any clip once through the soft-tail voice, charged to `category`'s mixer fader: the DISCOVER ENTRANCE's
 * cues (owner 2026-09-25), each tunable to any clip, window, gain and fade. `startMs`/`lenMs` cut a window of the
 * clip (0 length = to its end); `delayMs` schedules on the audio clock. Null when nothing was queued (muted,
 * hidden, not decoded yet: the decode is kicked so the next play has it).
 */
export function playTailedClip(
  clip: string, category: string,
  opts: { gain?: number; delayMs?: number; startMs?: number; lenMs?: number; tail?: TailOpts; rate?: number; reverse?: boolean } = {},
): SfxHandle | null {
  const vol = opts.gain ?? 1;
  if (!clip || !(vol > 0)) return null;
  const start = Math.max(0, opts.startMs ?? 0) / 1000;
  const len = Math.max(0, opts.lenMs ?? 0) / 1000;
  const slice: ClipSlice | undefined = start > 0 || len > 0 ? { offset: start, duration: len > 0 ? len : 1e6 } : undefined;
  return playTailedSample(clip, category, vol, Math.max(0, opts.delayMs ?? 0) / 1000, opts.tail ?? NO_TAIL, slice, opts.rate ?? 1, opts.reverse ?? false);
}

/** Two seconds of brown noise per AudioContext, built once (the rumble loops it). */
let rumbleNoise: { ctx: AudioContext; buf: AudioBuffer } | null = null;
function brownNoise(a: AudioContext): AudioBuffer {
  if (rumbleNoise?.ctx === a) return rumbleNoise.buf;
  const len = Math.floor(a.sampleRate * 2);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  // Presentation noise, not gameplay: the Math.random ban covers core/content/sim only.
  for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
  // Cross-fade the loop seam so the loop never clicks.
  const x = Math.floor(a.sampleRate * 0.05);
  for (let i = 0; i < x; i++) { const k = i / x; d[len - x + i] = d[len - x + i]! * (1 - k) + d[i]! * k; }
  rumbleNoise = { ctx: a, buf };
  return buf;
}

/**
 * A SYNTH GROUND RUMBLE (the Quake hero attack, 2026-09-28): looped brown noise through a high-pass (no sub mud below
 * `lowHz`) and a low-pass whose cutoff OPENS as it builds (a far tremor into a near roar), on `category`'s fader. The
 * level builds over `buildMs`, holds `holdMs`, then dies over `tailMs`. Returns a handle whose `stop()` fades it in
 * `SKIP_FADE_S`; null when nothing was queued (muted, hidden, suspended, no Web Audio).
 */
export function playRumble(category: string, o: { gain: number; buildMs: number; holdMs: number; tailMs: number; lowHz: number; highHz: number; delayMs?: number }): SfxHandle | null {
  if (silentNow() || audioSuspended || heldBack(category) || !(o.gain > 0)) return null;
  const a = audio();
  if (!a || muted) return null;
  const src = a.createBufferSource();
  src.buffer = brownNoise(a);
  src.loop = true;
  const hp = a.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = Math.max(15, o.lowHz); hp.Q.value = 0.7;
  const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.9;
  const env = a.createGain();
  const out = a.createGain();
  out.gain.value = effectiveGain(cfg, category, 'rumble') * o.gain;
  src.connect(hp).connect(lp).connect(env).connect(out).connect(busInput(a, category));
  const t0 = a.currentTime + Math.max(0, o.delayMs ?? 0) / 1000;
  const b = Math.max(0.01, o.buildMs / 1000), h = Math.max(0, o.holdMs / 1000), tl = Math.max(0.05, o.tailMs / 1000);
  const hi = Math.max(o.lowHz + 20, o.highHz);
  lp.frequency.setValueAtTime(Math.max(o.lowHz + 10, hi * 0.35), t0);
  lp.frequency.exponentialRampToValueAtTime(hi, t0 + b);
  lp.frequency.setValueAtTime(hi, t0 + b + h);
  lp.frequency.exponentialRampToValueAtTime(Math.max(o.lowHz + 10, hi * 0.4), t0 + b + h + tl);
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(0.3, t0 + Math.min(0.06, b));
  env.gain.exponentialRampToValueAtTime(1, t0 + b);
  env.gain.setValueAtTime(1, t0 + b + h);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + b + h + tl);
  const end = t0 + b + h + tl + 0.05;
  src.start(t0);
  src.stop(end);
  let done = false;
  const release = (): void => { if (done) return; done = true; for (const n of [src, hp, lp, env, out]) { try { n.disconnect(); } catch { /* already */ } } };
  src.onended = release;
  return {
    stop: () => {
      if (done) return;
      try {
        const landAt = scheduleSkipFade(out.gain, a.currentTime);
        src.onended = null;
        src.stop(landAt + 0.01);
        setTimeout(release, SKIP_FADE_S * 1000 + 60);
      } catch { release(); }
    },
  };
}

/**
 * A SYNTH SWIRL TONE (the Arcana hero attack's Tier IV vortex, 2026-09-28): two detuned oscillators (a triangle and a
 * soft sawtooth a fifth up) gliding from `lowHz` to `highHz` over `buildMs`, through a band-pass that opens with them,
 * with a tremolo whose rate climbs from 5 to 20 Hz (the vortex spinning up), on `category`'s fader. It swells to its
 * peak exactly at `buildMs` (the explosion) and is cut in 60 ms there, so the blast lands on silence. Returns a handle
 * whose `stop()` fades it in `SKIP_FADE_S`; null when nothing was queued (muted, hidden, suspended, no Web Audio).
 */
export function playSwirlTone(category: string, o: { gain: number; buildMs: number; lowHz: number; highHz: number; delayMs?: number }): SfxHandle | null {
  if (silentNow() || audioSuspended || heldBack(category) || !(o.gain > 0)) return null;
  const a = audio();
  if (!a || muted) return null;
  const t0 = a.currentTime + Math.max(0, o.delayMs ?? 0) / 1000;
  const b = Math.max(0.05, o.buildMs / 1000);
  const lo = Math.max(40, o.lowHz), hi = Math.max(lo + 20, o.highHz);
  const o1 = a.createOscillator(); o1.type = 'triangle';
  const o2 = a.createOscillator(); o2.type = 'sawtooth'; o2.detune.value = 7;
  const mix2 = a.createGain(); mix2.gain.value = 0.35;
  const bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.4;
  const trem = a.createGain(); trem.gain.value = 0.7;
  const lfo = a.createOscillator(); lfo.type = 'sine';
  const lfoAmt = a.createGain(); lfoAmt.gain.value = 0.3;
  const env = a.createGain();
  const out = a.createGain();
  out.gain.value = effectiveGain(cfg, category, 'swirl') * o.gain;
  o1.connect(bp); o2.connect(mix2).connect(bp);
  bp.connect(trem).connect(env).connect(out).connect(busInput(a, category));
  lfo.connect(lfoAmt).connect(trem.gain);
  o1.frequency.setValueAtTime(lo, t0); o1.frequency.exponentialRampToValueAtTime(hi, t0 + b);
  o2.frequency.setValueAtTime(lo * 1.5, t0); o2.frequency.exponentialRampToValueAtTime(hi * 1.5, t0 + b);
  bp.frequency.setValueAtTime(lo * 1.2, t0); bp.frequency.exponentialRampToValueAtTime(hi * 1.6, t0 + b);
  lfo.frequency.setValueAtTime(5, t0); lfo.frequency.exponentialRampToValueAtTime(20, t0 + b);
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(0.25, t0 + Math.min(0.15, b * 0.3));
  env.gain.exponentialRampToValueAtTime(1, t0 + b);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + b + 0.06);
  const end = t0 + b + 0.1;
  for (const n of [o1, o2, lfo]) { n.start(t0); n.stop(end); }
  let done = false;
  const release = (): void => { if (done) return; done = true; for (const n of [o1, o2, mix2, bp, trem, lfo, lfoAmt, env, out]) { try { n.disconnect(); } catch { /* already */ } } };
  o1.onended = release;
  return {
    stop: () => {
      if (done) return;
      try {
        const landAt = scheduleSkipFade(out.gain, a.currentTime);
        o1.onended = null;
        for (const n of [o1, o2, lfo]) n.stop(landAt + 0.01);
        setTimeout(release, SKIP_FADE_S * 1000 + 60);
      } catch { release(); }
    },
  };
}

/**
 * A SYNTH STEEL HUM (the Phantom Blades hero attack's Tier IV greatsword, 2026-09-28): a struck-metal ring built from
 * four sine partials at a bell's inharmonic ratios (1, 2.76, 5.4, 8.93), each doubled a few cents sharp so it BEATS
 * like a blade still singing, gliding up by `rise` (x the pitch) over `buildMs` under a tremolo that tightens from 6
 * to 22 Hz (the sword straining against its hold), on `category`'s fader. It swells to its peak exactly at `buildMs`
 * (the loose) and is cut in 50 ms there, so the crack of the loose lands on silence. Returns a handle whose `stop()`
 * fades it in `SKIP_FADE_S`; null when nothing was queued (muted, hidden, suspended, no Web Audio).
 */
export function playSteelHum(category: string, o: { gain: number; buildMs: number; hz: number; rise: number; delayMs?: number }): SfxHandle | null {
  if (silentNow() || audioSuspended || heldBack(category) || !(o.gain > 0)) return null;
  const a = audio();
  if (!a || muted) return null;
  const t0 = a.currentTime + Math.max(0, o.delayMs ?? 0) / 1000;
  const b = Math.max(0.05, o.buildMs / 1000);
  const f0 = Math.max(40, o.hz), f1 = f0 * Math.max(1, o.rise);
  const trem = a.createGain(); trem.gain.value = 0.72;
  const lfo = a.createOscillator(); lfo.type = 'sine';
  const lfoAmt = a.createGain(); lfoAmt.gain.value = 0.28;
  const env = a.createGain();
  const out = a.createGain();
  out.gain.value = effectiveGain(cfg, category, 'steelhum') * o.gain;
  const partials: [number, number][] = [[1, 1], [2.76, 0.5], [5.4, 0.22], [8.93, 0.1]];
  const oscs: OscillatorNode[] = [];
  const mixes: GainNode[] = [];
  for (const [ratio, g] of partials) {
    for (const cents of [0, 6]) {
      const osc = a.createOscillator(); osc.type = 'sine'; osc.detune.value = cents;
      const mix = a.createGain(); mix.gain.value = g * 0.22;
      osc.frequency.setValueAtTime(f0 * ratio, t0);
      osc.frequency.exponentialRampToValueAtTime(f1 * ratio, t0 + b);
      osc.connect(mix).connect(trem);
      oscs.push(osc); mixes.push(mix);
    }
  }
  trem.connect(env).connect(out).connect(busInput(a, category));
  lfo.connect(lfoAmt).connect(trem.gain);
  lfo.frequency.setValueAtTime(6, t0); lfo.frequency.exponentialRampToValueAtTime(22, t0 + b);
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(0.3, t0 + Math.min(0.08, b * 0.3));
  env.gain.exponentialRampToValueAtTime(1, t0 + b);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + b + 0.05);
  const end = t0 + b + 0.09;
  for (const n of [...oscs, lfo]) { n.start(t0); n.stop(end); }
  let done = false;
  const release = (): void => { if (done) return; done = true; for (const n of [...oscs, ...mixes, trem, lfo, lfoAmt, env, out]) { try { n.disconnect(); } catch { /* already */ } } };
  oscs[0]!.onended = release;
  return {
    stop: () => {
      if (done) return;
      try {
        const landAt = scheduleSkipFade(out.gain, a.currentTime);
        oscs[0]!.onended = null;
        for (const n of [...oscs, lfo]) n.stop(landAt + 0.01);
        setTimeout(release, SKIP_FADE_S * 1000 + 60);
      } catch { release(); }
    },
  };
}

/**
 * A SYNTH RAGE GROWL (the Enraged Strike hero attack's windup, 2026-09-28): two detuned sawtooths gliding from `lowHz` to
 * `highHz` over `buildMs`, roughened by a fast amplitude flutter (18 to 34 Hz: a throat growl, not a hum), through a
 * high-pass at 70 Hz (no sub mud: the owner rejects boomy) and a low-pass that OPENS as it builds (a muffled rumble into
 * a snarl), on `category`'s fader. It swells to its peak exactly at `buildMs` (the drive) and is cut in 50 ms there, so
 * the whoosh and the hit land on silence. Returns a handle whose `stop()` fades it in `SKIP_FADE_S`; null when nothing
 * was queued (muted, hidden, suspended, no Web Audio).
 */
export function playRageTone(category: string, o: { gain: number; buildMs: number; lowHz: number; highHz: number; delayMs?: number }): SfxHandle | null {
  if (silentNow() || audioSuspended || heldBack(category) || !(o.gain > 0)) return null;
  const a = audio();
  if (!a || muted) return null;
  const t0 = a.currentTime + Math.max(0, o.delayMs ?? 0) / 1000;
  const b = Math.max(0.05, o.buildMs / 1000);
  const lo = Math.max(30, o.lowHz), hi = Math.max(lo + 10, o.highHz);
  const o1 = a.createOscillator(); o1.type = 'sawtooth'; o1.detune.value = -9;
  const o2 = a.createOscillator(); o2.type = 'sawtooth'; o2.detune.value = 11;
  const hp = a.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 70; hp.Q.value = 0.7;
  const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 3;
  const flutter = a.createGain(); flutter.gain.value = 0.65;
  const lfo = a.createOscillator(); lfo.type = 'square';
  const lfoAmt = a.createGain(); lfoAmt.gain.value = 0.35;
  const env = a.createGain();
  const out = a.createGain();
  out.gain.value = effectiveGain(cfg, category, 'ragetone') * o.gain * 0.5;
  o1.connect(hp); o2.connect(hp);
  hp.connect(lp).connect(flutter).connect(env).connect(out).connect(busInput(a, category));
  lfo.connect(lfoAmt).connect(flutter.gain);
  for (const osc of [o1, o2]) { osc.frequency.setValueAtTime(lo, t0); osc.frequency.exponentialRampToValueAtTime(hi, t0 + b); }
  lp.frequency.setValueAtTime(280, t0); lp.frequency.exponentialRampToValueAtTime(2200, t0 + b);
  lfo.frequency.setValueAtTime(18, t0); lfo.frequency.exponentialRampToValueAtTime(34, t0 + b);
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(0.3, t0 + Math.min(0.12, b * 0.3));
  env.gain.exponentialRampToValueAtTime(1, t0 + b);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + b + 0.05);
  const end = t0 + b + 0.09;
  for (const n of [o1, o2, lfo]) { n.start(t0); n.stop(end); }
  let done = false;
  const release = (): void => { if (done) return; done = true; for (const n of [o1, o2, hp, lp, flutter, lfo, lfoAmt, env, out]) { try { n.disconnect(); } catch { /* already */ } } };
  o1.onended = release;
  return {
    stop: () => {
      if (done) return;
      try {
        const landAt = scheduleSkipFade(out.gain, a.currentTime);
        o1.onended = null;
        for (const n of [o1, o2, lfo]) n.stop(landAt + 0.01);
        setTimeout(release, SKIP_FADE_S * 1000 + 60);
      } catch { release(); }
    },
  };
}

/** Two seconds of sparse crackle (random clicks of random size) per AudioContext, built once. */
let crackleNoise: { ctx: AudioContext; buf: AudioBuffer } | null = null;
function crackleBuffer(a: AudioContext): AudioBuffer {
  if (crackleNoise?.ctx === a) return crackleNoise.buf;
  const len = Math.floor(a.sampleRate * 2);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  // Presentation noise, not gameplay: the Math.random ban covers core/content/sim only.
  for (let i = 0; i < len; i++) {
    if (Math.random() < 0.0016) {
      const amp = 0.25 + Math.random() * 0.75, n = 20 + Math.floor(Math.random() * 90);
      for (let j = 0; j < n && i + j < len; j++) d[i + j]! += amp * (Math.random() * 2 - 1) * Math.exp(-j / (n * 0.3));
    }
  }
  crackleNoise = { ctx: a, buf };
  return buf;
}

/**
 * A SYNTH EMBER CRACKLE (the Enraged Strike's embers and smouldering foe, 2026-09-28): sparse clicks through a high-pass
 * (a dry fire crackle, all top end), fading over `durMs`, on `category`'s fader. Returns a handle whose `stop()` fades
 * it in `SKIP_FADE_S`; null when nothing was queued (muted, hidden, suspended, no Web Audio).
 */
export function playEmberCrackle(category: string, o: { gain: number; durMs: number; delayMs?: number }): SfxHandle | null {
  if (silentNow() || audioSuspended || heldBack(category) || !(o.gain > 0)) return null;
  const a = audio();
  if (!a || muted) return null;
  const src = a.createBufferSource();
  src.buffer = crackleBuffer(a);
  src.loop = true;
  const hp = a.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1400; hp.Q.value = 0.6;
  const env = a.createGain();
  const out = a.createGain();
  out.gain.value = effectiveGain(cfg, category, 'crackle') * o.gain;
  src.connect(hp).connect(env).connect(out).connect(busInput(a, category));
  const t0 = a.currentTime + Math.max(0, o.delayMs ?? 0) / 1000;
  const dur = Math.max(0.1, o.durMs / 1000);
  env.gain.setValueAtTime(1, t0);
  env.gain.setValueAtTime(1, t0 + dur * 0.3);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.start(t0, Math.random() * 1.5);
  src.stop(t0 + dur + 0.05);
  let done = false;
  const release = (): void => { if (done) return; done = true; for (const n of [src, hp, env, out]) { try { n.disconnect(); } catch { /* already */ } } };
  src.onended = release;
  return {
    stop: () => {
      if (done) return;
      try {
        const landAt = scheduleSkipFade(out.gain, a.currentTime);
        src.onended = null;
        src.stop(landAt + 0.01);
        setTimeout(release, SKIP_FADE_S * 1000 + 60);
      } catch { release(); }
    },
  };
}

/**
 * The Poison Darts' synth buffers, one set per AudioContext, built once: a second of HISS (white noise, for the acid
 * sizzle) and two seconds of BUBBLING (short sine "bloops" that glide upward and pop, scattered at random, for the
 * toxic fizz). Presentation noise, not gameplay: the Math.random ban covers core/content/sim only. `warmPoisonSynths`
 * builds them ahead of time (the runner calls it while the damage formation plays), so no cue pays for the build.
 */
let poisonNoise: { ctx: AudioContext; hiss: AudioBuffer; bubbles: AudioBuffer } | null = null;
function poisonBuffers(a: AudioContext): { hiss: AudioBuffer; bubbles: AudioBuffer } {
  if (poisonNoise?.ctx === a) return poisonNoise;
  const sr = a.sampleRate;
  const hiss = a.createBuffer(1, Math.floor(sr), sr);
  const h = hiss.getChannelData(0);
  for (let i = 0; i < h.length; i++) h[i] = Math.random() * 2 - 1;
  const bubbles = a.createBuffer(1, Math.floor(sr * 2), sr);
  const b = bubbles.getChannelData(0);
  const n = 70;
  for (let k = 0; k < n; k++) {
    const start = Math.floor(Math.random() * (b.length - sr * 0.08));
    const len = Math.floor(sr * (0.018 + Math.random() * 0.04));
    const f0 = 260 + Math.random() * 520, f1 = f0 * (1.6 + Math.random() * 0.9);
    const amp = 0.3 + Math.random() * 0.6;
    let ph = 0;
    for (let j = 0; j < len && start + j < b.length; j++) {
      const u = j / len;
      ph += (2 * Math.PI * (f0 + (f1 - f0) * u * u)) / sr;
      // A bloop: a quick swell and a decay (a bubble rising and popping).
      const env = Math.sin(Math.PI * Math.min(1, u * 1.3)) * Math.exp(-u * 2.2);
      b[start + j]! += amp * env * Math.sin(ph);
    }
  }
  poisonNoise = { ctx: a, hiss, bubbles };
  return poisonNoise;
}

/** Build the Poison Darts' synth buffers now (idempotent), so the first sizzle or fizz never pays for them. */
export function warmPoisonSynths(): void {
  try { const a = audio(); if (a) poisonBuffers(a); } catch { /* no audio here */ }
}

/**
 * A SYNTH ACID SIZZLE (the Poison Darts hero attack, 2026-09-28): a burst of hiss through a high band-pass, roughened by
 * a fast flutter (it spits, never a steady whoosh), fading over `durMs`, on `category`'s fader. A wet splash's tail.
 * Returns a handle whose `stop()` fades it in `SKIP_FADE_S`; null when nothing was queued (muted, hidden, suspended, no
 * Web Audio).
 */
export function playAcidSizzle(category: string, o: { gain: number; durMs: number; delayMs?: number }): SfxHandle | null {
  if (silentNow() || audioSuspended || heldBack(category) || !(o.gain > 0)) return null;
  const a = audio();
  if (!a || muted) return null;
  const src = a.createBufferSource();
  src.buffer = poisonBuffers(a).hiss;
  src.loop = true;
  const bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.9;
  const hp = a.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2200; hp.Q.value = 0.5;
  const flutter = a.createGain(); flutter.gain.value = 0.55;
  const lfo = a.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 38;
  const lfoAmt = a.createGain(); lfoAmt.gain.value = 0.45;
  const env = a.createGain();
  const out = a.createGain();
  out.gain.value = effectiveGain(cfg, category, 'sizzle') * o.gain * 0.6;
  src.connect(bp).connect(hp).connect(flutter).connect(env).connect(out).connect(busInput(a, category));
  lfo.connect(lfoAmt).connect(flutter.gain);
  const t0 = a.currentTime + Math.max(0, o.delayMs ?? 0) / 1000;
  const dur = Math.max(0.06, o.durMs / 1000);
  bp.frequency.setValueAtTime(5200, t0); bp.frequency.exponentialRampToValueAtTime(3000, t0 + dur);
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(1, t0 + 0.012);
  env.gain.exponentialRampToValueAtTime(0.35, t0 + dur * 0.35);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.start(t0, Math.random() * 0.8);
  lfo.start(t0);
  src.stop(t0 + dur + 0.05); lfo.stop(t0 + dur + 0.05);
  let done = false;
  const release = (): void => { if (done) return; done = true; for (const n of [src, bp, hp, flutter, lfo, lfoAmt, env, out]) { try { n.disconnect(); } catch { /* already */ } } };
  src.onended = release;
  return {
    stop: () => {
      if (done) return;
      try {
        const landAt = scheduleSkipFade(out.gain, a.currentTime);
        src.onended = null;
        src.stop(landAt + 0.01); lfo.stop(landAt + 0.01);
        setTimeout(release, SKIP_FADE_S * 1000 + 60);
      } catch { release(); }
    },
  };
}

/**
 * A SYNTH TOXIC FIZZ (the Poison Darts' Tier IV swell, 2026-09-28): the bubbling buffer played faster and faster (more
 * bubbles, higher) through a band-pass gliding from `lowHz` to `highHz`, under a rising hiss, swelling to its peak
 * exactly at `buildMs` (the implosion's suck) and cut in 50 ms there, so the suck and the burst land on silence. On
 * `category`'s fader. Returns a handle whose `stop()` fades it in `SKIP_FADE_S`; null when nothing was queued.
 */
export function playToxicFizz(category: string, o: { gain: number; buildMs: number; lowHz: number; highHz: number; delayMs?: number }): SfxHandle | null {
  if (silentNow() || audioSuspended || heldBack(category) || !(o.gain > 0)) return null;
  const a = audio();
  if (!a || muted) return null;
  const bufs = poisonBuffers(a);
  const t0 = a.currentTime + Math.max(0, o.delayMs ?? 0) / 1000;
  const b = Math.max(0.05, o.buildMs / 1000);
  const lo = Math.max(60, o.lowHz), hi = Math.max(lo + 20, o.highHz);
  const bub = a.createBufferSource(); bub.buffer = bufs.bubbles; bub.loop = true;
  const hiss = a.createBufferSource(); hiss.buffer = bufs.hiss; hiss.loop = true;
  const bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.1;
  const hhp = a.createBiquadFilter(); hhp.type = 'highpass'; hhp.frequency.value = 3000;
  const hissAmt = a.createGain();
  const env = a.createGain();
  const out = a.createGain();
  out.gain.value = effectiveGain(cfg, category, 'fizz') * o.gain;
  bub.connect(bp).connect(env);
  hiss.connect(hhp).connect(hissAmt).connect(env);
  env.connect(out).connect(busInput(a, category));
  bub.playbackRate.setValueAtTime(0.8, t0); bub.playbackRate.exponentialRampToValueAtTime(2.6, t0 + b);
  bp.frequency.setValueAtTime(lo * 1.6, t0); bp.frequency.exponentialRampToValueAtTime(hi * 2, t0 + b);
  hissAmt.gain.setValueAtTime(0.02, t0); hissAmt.gain.exponentialRampToValueAtTime(0.18, t0 + b);
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(0.3, t0 + Math.min(0.12, b * 0.3));
  env.gain.exponentialRampToValueAtTime(1, t0 + b);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + b + 0.05);
  const end = t0 + b + 0.09;
  bub.start(t0, Math.random() * 1.5); hiss.start(t0, Math.random() * 0.8);
  bub.stop(end); hiss.stop(end);
  let done = false;
  const release = (): void => { if (done) return; done = true; for (const n of [bub, hiss, bp, hhp, hissAmt, env, out]) { try { n.disconnect(); } catch { /* already */ } } };
  bub.onended = release;
  return {
    stop: () => {
      if (done) return;
      try {
        const landAt = scheduleSkipFade(out.gain, a.currentTime);
        bub.onended = null;
        bub.stop(landAt + 0.01); hiss.stop(landAt + 0.01);
        setTimeout(release, SKIP_FADE_S * 1000 + 60);
      } catch { release(); }
    },
  };
}

/** Two seconds of white noise per AudioContext, built once (the frost wind loops it). */
let whiteNoiseBuf: { ctx: AudioContext; buf: AudioBuffer } | null = null;
function whiteNoise(a: AudioContext): AudioBuffer {
  if (whiteNoiseBuf?.ctx === a) return whiteNoiseBuf.buf;
  const len = Math.floor(a.sampleRate * 2);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  // Presentation noise, not gameplay: the Math.random ban covers core/content/sim only.
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const x = Math.floor(a.sampleRate * 0.05);
  for (let i = 0; i < x; i++) { const k = i / x; d[len - x + i] = d[len - x + i]! * (1 - k) + d[i]! * k; }
  whiteNoiseBuf = { ctx: a, buf };
  return buf;
}

/**
 * A SYNTH FROST WIND (the Frost hero attack's nova, 2026-09-28): looped white noise through two RESONANT band-passes a
 * fifth apart whose centres glide from `lowHz` to `highHz` over `buildMs` with a slow wobble (a freezing howl, not a
 * hiss), high-passed at 180 Hz (never boomy), on `category`'s fader. It swells to its peak exactly at `buildMs` (the
 * release), then trails off over `tailMs` as the wave rolls away. Returns a handle whose `stop()` fades it in
 * `SKIP_FADE_S`; null when nothing was queued (muted, hidden, suspended, no Web Audio).
 */
export function playFrostWind(category: string, o: { gain: number; buildMs: number; tailMs: number; lowHz: number; highHz: number; delayMs?: number }): SfxHandle | null {
  if (silentNow() || audioSuspended || heldBack(category) || !(o.gain > 0)) return null;
  const a = audio();
  if (!a || muted) return null;
  const t0 = a.currentTime + Math.max(0, o.delayMs ?? 0) / 1000;
  const b = Math.max(0.05, o.buildMs / 1000), tl = Math.max(0.05, o.tailMs / 1000);
  const lo = Math.max(60, o.lowHz), hi = Math.max(lo + 20, o.highHz);
  const src = a.createBufferSource(); src.buffer = whiteNoise(a); src.loop = true;
  const hp = a.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 180; hp.Q.value = 0.7;
  const bp1 = a.createBiquadFilter(); bp1.type = 'bandpass'; bp1.Q.value = 9;
  const bp2 = a.createBiquadFilter(); bp2.type = 'bandpass'; bp2.Q.value = 12;
  const mix2 = a.createGain(); mix2.gain.value = 0.55;
  const lfo = a.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 3.2;
  const lfoAmt = a.createGain(); lfoAmt.gain.value = 40;
  const env = a.createGain();
  const out = a.createGain();
  out.gain.value = effectiveGain(cfg, category, 'frostwind') * o.gain * 2.2;
  src.connect(hp);
  hp.connect(bp1).connect(env);
  hp.connect(bp2).connect(mix2).connect(env);
  env.connect(out).connect(busInput(a, category));
  lfo.connect(lfoAmt); lfoAmt.connect(bp1.detune); lfoAmt.connect(bp2.detune);
  bp1.frequency.setValueAtTime(lo, t0); bp1.frequency.exponentialRampToValueAtTime(hi, t0 + b);
  bp1.frequency.exponentialRampToValueAtTime(Math.max(lo, hi * 0.6), t0 + b + tl);
  bp2.frequency.setValueAtTime(lo * 1.5, t0); bp2.frequency.exponentialRampToValueAtTime(hi * 1.5, t0 + b);
  bp2.frequency.exponentialRampToValueAtTime(Math.max(lo, hi * 0.9), t0 + b + tl);
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(0.25, t0 + Math.min(0.15, b * 0.3));
  env.gain.exponentialRampToValueAtTime(1, t0 + b);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + b + tl);
  const end = t0 + b + tl + 0.05;
  src.start(t0); lfo.start(t0);
  src.stop(end); lfo.stop(end);
  let done = false;
  const release = (): void => { if (done) return; done = true; for (const n of [src, hp, bp1, bp2, mix2, lfo, lfoAmt, env, out]) { try { n.disconnect(); } catch { /* already */ } } };
  src.onended = release;
  return {
    stop: () => {
      if (done) return;
      try {
        const landAt = scheduleSkipFade(out.gain, a.currentTime);
        src.onended = null;
        src.stop(landAt + 0.01); lfo.stop(landAt + 0.01);
        setTimeout(release, SKIP_FADE_S * 1000 + 60);
      } catch { release(); }
    },
  };
}

/**
 * A SYNTH ICE CRACKLE (the Frost hero attack's freezing ground and encasement, 2026-09-28): the sparse crackle played
 * FAST (tighter, glassier clicks) through a high-pass at 2.6 kHz and a bright peak at 5 kHz, its rate climbing from 1.3x
 * to 2.2x while it swells over `durMs` (ice creeping and straining), cut in 40 ms at the end so the shatter lands on
 * silence, on `category`'s fader. Returns a handle whose `stop()` fades it in `SKIP_FADE_S`; null when nothing was queued.
 */
export function playIceCrackle(category: string, o: { gain: number; durMs: number; delayMs?: number }): SfxHandle | null {
  if (silentNow() || audioSuspended || heldBack(category) || !(o.gain > 0)) return null;
  const a = audio();
  if (!a || muted) return null;
  const src = a.createBufferSource();
  src.buffer = crackleBuffer(a);
  src.loop = true;
  const hp = a.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2600; hp.Q.value = 0.7;
  const pk = a.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 5000; pk.Q.value = 1.2; pk.gain.value = 8;
  const env = a.createGain();
  const out = a.createGain();
  out.gain.value = effectiveGain(cfg, category, 'icecrackle') * o.gain * 1.6;
  src.connect(hp).connect(pk).connect(env).connect(out).connect(busInput(a, category));
  const t0 = a.currentTime + Math.max(0, o.delayMs ?? 0) / 1000;
  const dur = Math.max(0.1, o.durMs / 1000);
  src.playbackRate.setValueAtTime(1.3, t0); src.playbackRate.linearRampToValueAtTime(2.2, t0 + dur);
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(0.35, t0 + Math.min(0.1, dur * 0.2));
  env.gain.exponentialRampToValueAtTime(1, t0 + dur);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.04);
  src.start(t0, Math.random() * 1.5);
  src.stop(t0 + dur + 0.08);
  let done = false;
  const release = (): void => { if (done) return; done = true; for (const n of [src, hp, pk, env, out]) { try { n.disconnect(); } catch { /* already */ } } };
  src.onended = release;
  return {
    stop: () => {
      if (done) return;
      try {
        const landAt = scheduleSkipFade(out.gain, a.currentTime);
        src.onended = null;
        src.stop(landAt + 0.01);
        setTimeout(release, SKIP_FADE_S * 1000 + 60);
      } catch { release(); }
    },
  };
}

/**
 * A SYNTH CHOIR "AHH" (the Holy hero attack, 2026-09-28): a major chord (root, fifth, octave, tenth), each note two
 * sawtooths detuned a few cents apart with a slow shared vibrato, shaped through a parallel bank of "ah" formant
 * band-passes (730 / 1090 / 2440 Hz) and a low-pass that OPENS as it swells, high-passed at 120 Hz (no mud), on
 * `category`'s fader. It swells to its peak at `buildMs`, gliding up by `rise` (x the pitch; 1 = steady), holds
 * `holdMs`, then dies over `tailMs`. Stands in for a real choir swell until the owner supplies one. Returns a handle whose
 * `stop()` fades it in `SKIP_FADE_S`; null when nothing was queued (muted, hidden, suspended, no Web Audio).
 */
export function playHolyChoir(category: string, o: { gain: number; hz: number; buildMs: number; holdMs: number; tailMs: number; rise: number; delayMs?: number }): SfxHandle | null {
  if (silentNow() || audioSuspended || heldBack(category) || !(o.gain > 0)) return null;
  const a = audio();
  if (!a || muted) return null;
  const t0 = a.currentTime + Math.max(0, o.delayMs ?? 0) / 1000;
  const b = Math.max(0.05, o.buildMs / 1000), h = Math.max(0, o.holdMs / 1000), tl = Math.max(0.08, o.tailMs / 1000);
  const f0 = Math.max(60, o.hz), f1 = f0 * Math.max(0.5, o.rise);
  const hp = a.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 120; hp.Q.value = 0.7;
  const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.6;
  const formants: [number, number, number][] = [[730, 7, 1], [1090, 8, 0.55], [2440, 9, 0.28]];
  const fnodes: AudioNode[] = [];
  const fsum = a.createGain(); fsum.gain.value = 1;
  const pre = a.createGain(); pre.gain.value = 1;
  for (const [fq, q, g] of formants) {
    const bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = fq; bp.Q.value = q;
    const bg = a.createGain(); bg.gain.value = g * 2.2;
    pre.connect(bp).connect(bg).connect(fsum);
    fnodes.push(bp, bg);
  }
  // a little of the dry voice, so it is not all vowel
  const dry = a.createGain(); dry.gain.value = 0.12; pre.connect(dry).connect(fsum);
  const vib = a.createOscillator(); vib.type = 'sine'; vib.frequency.value = 5.2;
  const vibAmt = a.createGain(); vibAmt.gain.value = 7;
  vib.connect(vibAmt);
  const env = a.createGain();
  const out = a.createGain();
  out.gain.value = effectiveGain(cfg, category, 'choir') * o.gain * 0.35;
  fsum.connect(hp).connect(lp).connect(env).connect(out).connect(busInput(a, category));
  const oscs: OscillatorNode[] = [];
  const mixes: GainNode[] = [];
  for (const [ratio, g] of [[1, 1], [1.5, 0.7], [2, 0.55], [2.5, 0.35]] as const) {
    for (const cents of [-8, 8]) {
      const osc = a.createOscillator(); osc.type = 'sawtooth'; osc.detune.value = cents;
      vibAmt.connect(osc.detune);
      const mix = a.createGain(); mix.gain.value = g * 0.18;
      osc.frequency.setValueAtTime(f0 * ratio, t0);
      osc.frequency.exponentialRampToValueAtTime(f1 * ratio, t0 + b);
      osc.connect(mix).connect(pre);
      oscs.push(osc); mixes.push(mix);
    }
  }
  lp.frequency.setValueAtTime(1300, t0); lp.frequency.exponentialRampToValueAtTime(5200, t0 + b);
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(0.25, t0 + Math.min(0.2, b * 0.35));
  env.gain.exponentialRampToValueAtTime(1, t0 + b);
  env.gain.setValueAtTime(1, t0 + b + h);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + b + h + tl);
  const end = t0 + b + h + tl + 0.05;
  for (const n of [...oscs, vib]) { n.start(t0); n.stop(end); }
  let done = false;
  const release = (): void => { if (done) return; done = true; for (const n of [...oscs, ...mixes, ...fnodes, pre, dry, fsum, vib, vibAmt, hp, lp, env, out]) { try { n.disconnect(); } catch { /* already */ } } };
  oscs[0]!.onended = release;
  return {
    stop: () => {
      if (done) return;
      try {
        const landAt = scheduleSkipFade(out.gain, a.currentTime);
        oscs[0]!.onended = null;
        for (const n of [...oscs, vib]) n.stop(landAt + 0.01);
        setTimeout(release, SKIP_FADE_S * 1000 + 60);
      } catch { release(); }
    },
  };
}

/**
 * A SYNTH BELL STRIKE (the Holy hero attack's smites and slam, 2026-09-28): a struck bell from sine partials at a
 * church bell's ratios (the hum an octave down, the prime, the minor third, the fifth, the nominal and the bright upper
 * partials), each with its own decay (the high ones die first, so it rings down into its hum), plus a short bright
 * strike transient, on `category`'s fader. `decayMs` is the prime's ring. Stands in for a real bell / crystalline strike
 * until the owner supplies one. Returns a handle whose `stop()` fades it in `SKIP_FADE_S`; null when nothing was queued.
 */
export function playBellStrike(category: string, o: { gain: number; hz: number; decayMs: number; delayMs?: number }): SfxHandle | null {
  if (silentNow() || audioSuspended || heldBack(category) || !(o.gain > 0)) return null;
  const a = audio();
  if (!a || muted) return null;
  const t0 = a.currentTime + Math.max(0, o.delayMs ?? 0) / 1000;
  const f = Math.max(80, o.hz);
  const dec = Math.max(0.1, o.decayMs / 1000);
  const out = a.createGain();
  out.gain.value = effectiveGain(cfg, category, 'bell') * o.gain * 0.3;
  out.connect(busInput(a, category));
  const partials: [number, number, number][] = [
    [0.5, 0.4, 1.5], [1, 1, 1], [1.19, 0.4, 0.8], [1.5, 0.45, 0.7], [2, 0.5, 0.6], [2.74, 0.28, 0.42], [3.01, 0.22, 0.36], [4.1, 0.14, 0.26], [5.43, 0.09, 0.2],
  ];
  const oscs: OscillatorNode[] = [];
  const gains: GainNode[] = [];
  let end = t0;
  for (const [ratio, amp, dk] of partials) {
    const osc = a.createOscillator(); osc.type = 'sine'; osc.frequency.value = f * ratio;
    const g = a.createGain();
    const d = dec * dk;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(amp, t0 + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
    osc.connect(g).connect(out);
    osc.start(t0); osc.stop(t0 + d + 0.02);
    end = Math.max(end, t0 + d + 0.02);
    oscs.push(osc); gains.push(g);
  }
  // The strike: a bright, very short transient on top.
  const st = a.createOscillator(); st.type = 'triangle'; st.frequency.value = f * 6.8;
  const sg = a.createGain();
  sg.gain.setValueAtTime(0.0001, t0); sg.gain.exponentialRampToValueAtTime(0.35, t0 + 0.002); sg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.04);
  st.connect(sg).connect(out);
  st.start(t0); st.stop(t0 + 0.05);
  let done = false;
  const release = (): void => { if (done) return; done = true; for (const n of [...oscs, ...gains, st, sg, out]) { try { n.disconnect(); } catch { /* already */ } } };
  const longest = oscs[0]!;
  longest.onended = release;
  void end;
  return {
    stop: () => {
      if (done) return;
      try {
        const landAt = scheduleSkipFade(out.gain, a.currentTime);
        longest.onended = null;
        for (const n of [...oscs, st]) { try { n.stop(landAt + 0.01); } catch { /* already */ } }
        setTimeout(release, SKIP_FADE_S * 1000 + 60);
      } catch { release(); }
    },
  };
}

// The end-of-turn CHARGE build (`turncharge`) is a long (~25–40s) clip. Web Audio sources are fire-and-forget, so
// we keep a handle to the live nodes and ramp them down when the turn ends early (End Turn pressed / a new charge
// starts) — otherwise the build keeps playing under combat. See `stopTurnCharge` + `sfx.turnCharge`.
let turnChargeNodes: PlayNodes | null = null;
/** The fade-in when the build restarts mid-clip (a resume from a held shop clock), so the cut-in never clicks. */
const TURN_CHARGE_RESUME_FADE_S = 0.06;
/** How the final-countdown ticks BUILD from FIVE (`from`) to ONE (`to`): a volume multiplier on the `turntick` fader
 *  and a playback rate. Linear across the five ticks. The rate stays 1: each second has its own recorded tick
 *  (`turntick-5` … `turntick-1`), so they play as recorded; raise `rateTo` to add a pitch rise on top. */
export const TURN_TICK_BUILD = { volFrom: 0.7, volTo: 1, rateFrom: 1, rateTo: 1 };
/** The clip for second `n` (5 → 1): FIVE plays `turntick-5`, ONE plays `turntick-1` (hyphenated, so the numbered
 *  random-variant grouping never treats them as one family). */
export function turnTickClip(n: number): string {
  return `turntick-${Math.max(1, Math.min(5, Math.round(n)))}`;
}
/** The level of the tick for second `n` (5 → 1). Anything outside the count clamps to its nearest end. */
export function turnTickLevel(n: number): { vol: number; rate: number } {
  const step = Math.max(0, Math.min(1, (5 - n) / 4));
  const b = TURN_TICK_BUILD;
  return { vol: b.volFrom + (b.volTo - b.volFrom) * step, rate: b.rateFrom + (b.rateTo - b.rateFrom) * step };
}
/** The Undead Aura surge clip's live nodes while it plays — the cue NEVER overlaps itself (owner 2026-09-16:
 *  "make it so it can only play once at a time"): a rise that lands while the clip is still ringing is skipped,
 *  not stacked and not restarted. Cleared on the clip's natural end. */
/** When the last Undead Aura cue STARTED (performance.now ms) — the overlap guard is a short gap, not exclusivity. */
let undeadAuraLastAt = -Infinity;
/** When each SUMMON clip last rang (the general `summon` pop, and each token's own voiceline). A mass summon (a
 *  rune filling the board, a Discover plus its Shout token, a combat Echo spray) rings each clip ONCE per burst:
 *  the Undead Aura rule, keyed per clip (owner 2026-09-24: "a mass summon should not stack sounds, so apply the
 *  same gap idea per clip"). The gap is the spell-cast burst gap (`spellCastSfxGapMs`, 120 ms). */
const summonClipLastAt = new Map<string, number>();
export function summonClipAllowed(clip: string): boolean {
  const now = typeof performance === 'undefined' ? Date.now() : performance.now();
  const last = summonClipLastAt.get(clip);
  if (last !== undefined && now - last < getBuffFxConfig().spellCastSfxGapMs) return false;
  summonClipLastAt.set(clip, now);
  return true;
}
/** Forget the summon clip times (tests). */
export function resetSummonSfxGate(): void { summonClipLastAt.clear(); }
/** Fade out + stop the currently-playing turn-charge build (if any) over `ms`. No-op if none is playing. */
export function stopTurnCharge(ms = 300): void {
  const a = ctx;                    // never CREATE a context just to stop
  const nodes = turnChargeNodes;
  turnChargeNodes = null;
  if (!a || !nodes) return;
  try {
    const t = a.currentTime;
    nodes.gain.gain.cancelScheduledValues(t);
    nodes.gain.gain.setValueAtTime(nodes.gain.gain.value, t);
    nodes.gain.gain.linearRampToValueAtTime(0.0001, t + ms / 1000);
    nodes.src.stop(t + ms / 1000 + 0.02);
  } catch { /* already ended / stopped */ }
}

interface ToneOpts {
  freq: number;
  dur: number;
  type?: OscillatorType;
  vol?: number;
  slideTo?: number;
  delay?: number;
  category?: string;
}

// The synth `vol` is the oscillator's OWN level (unaffected by category gain — those scale the sourced clips);
// only the ROUTING goes through the category's bus. The master-gain node applies the Settings-slider volume.
function tone({ freq, dur, type = 'sine', vol = 0.18, slideTo, delay = 0, category = 'ui' }: ToneOpts): void {
  if (silentNow() || audioSuspended || heldBack(category)) return; // backgrounded, hard-muted by a Skip-combat fade, or held
  const a = audio();
  if (!a || muted) return;
  const t0 = a.currentTime + delay;
  const osc = a.createOscillator();
  const gain = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t0 + dur);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(Math.max(0.0001, vol), t0 + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(busInput(a, category));
  osc.start(t0);
  osc.stop(t0 + dur + 0.03);
}

/**
 * A SOFT AIRY SLIDE (the party home's side panel leaving and coming back): the shared brown noise through a band-pass whose
 * centre glides from `from` to `to` Hz, swelling in and dying away over `dur` seconds. Same guards and routing as `tone`.
 */
function softWhoosh({ from, to, dur, vol, delay = 0, category = 'ui' }: { from: number; to: number; dur: number; vol: number; delay?: number; category?: string }): void {
  if (silentNow() || audioSuspended || heldBack(category)) return;
  const a = audio();
  if (!a || muted) return;
  const t0 = a.currentTime + delay;
  const src = a.createBufferSource();
  src.buffer = brownNoise(a);
  const bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.9;
  bp.frequency.setValueAtTime(from, t0);
  bp.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
  const gain = a.createGain();
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + dur * 0.4);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(bp).connect(gain).connect(busInput(a, category));
  src.start(t0, 0.1);
  src.stop(t0 + dur + 0.03);
}

const chord = (freqs: number[], opts: Omit<ToneOpts, 'freq' | 'delay'>, step = 0.06): void =>
  freqs.forEach((f, i) => tone({ ...opts, freq: f, delay: i * step }));

/** Seconds the summoned token's own voiceline waits after the general summon cue, so the summon SFX
 *  gets room to land first (a slight overlap is intended). Tune by ear. */
const SUMMON_VOICE_LEAD = 0.3;

// The consume "eat" cue is de-duplicated across callers: several minions can be consumed on ONE beat (or one
// eater devours several fodder), each firing `playFodderEat` separately — the owner wants that to read as a
// SINGLE gulp, not a stack. A short cooldown collapses any consumes within one beat/frame into one play.
let lastConsumeAt = -Infinity;
const CONSUME_SFX_COOLDOWN_MS = 140;

/**
 * THE CONSUME MIX (R-FX-CONSUME-SHARDS-01, owner 2026-12-18: "i want the sound from the artifact exactly as is!"). The
 * approved page's own cue sheet: [ms after the Consume fires, clip, level, speed, start offset (s), reversed, low-pass Hz].
 * Every clip is one the game already had. Do not retune a line: the whole mix rides the `consume` fader instead.
 */
export const CONSUME_MIX: ReadonlyArray<readonly [at: number, clip: string, gain: number, rate: number, from: number, reverse: boolean, lowpass: number]> = [
  [0, 'runeselectimplosion', 0.5, 1.35, 0, false, 0], [145, 'flurrylunge', 0.5, 1.25, 0.15, false, 0],
  [160, 'triggerglow', 0.45, 1.1, 0, false, 0], [180, 'rebornshatter', 0.6, 1.1, 0, false, 0],
  [280, 'fuseappear', 0.35, 0.9, 0.15, false, 3000], [390, 'spirittendril', 0.6, 1, 0.3, true, 4500],
  [460, 'consume', 1, 1, 0, false, 0], [592, 'smack3', 0.55, 0.85, 0, false, 0],
];
/** A chain of bites (Hydraskus at End of Turn) softens each repeat, the gulp most: the page's own duck, by bite number. */
export const CONSUME_DUCK = { mix: [1, 0.85, 0.75, 0.7], gulp: [1, 0.6, 0.45, 0.4], withinMs: 1600 } as const;
let consumeChain = 0;
let lastConsumeMixAt = -Infinity;

// THE PICK CUE plays on the PRESS of an offer's option (a Discover card, a Choose One option, a Rune), in place of
// the generic click thock (owner 2026-09-24: "i want the click sound replaced by this new sound"). The press arms
// this latch and the pick it leads to consumes it, so the cue never plays twice (see `pickPressLatch.ts`).
const pickLatch = createPickPressLatch();
function playPickSelect(): void {
  if (playSample('discover-select', 'discoverSelect')) return;
  chord([659, 988, 1319], { dur: 0.14, type: 'triangle', vol: 0.09, category: 'discoverSelect' }, 0.04);
}

/** Two pass cues of one kind closer than this play once (N effect sends on one beat = one whoosh, not N). */
export const DUOS_PASS_GAP_MS = 140;
const duosCueLastAt = new Map<string, number>();
/** One voice per Duos cue kind: false while the last one of `key` started under `gapMs` ago. */
function duosCueGate(key: string, gapMs: number): boolean {
  const now = typeof performance === 'undefined' ? Date.now() : performance.now();
  const last = duosCueLastAt.get(key);
  if (last !== undefined && now - last < gapMs) return false;
  duosCueLastAt.set(key, now);
  return true;
}
/** Forget the Duos cue times (tests). */
export function resetDuosCueGate(): void { duosCueLastAt.clear(); }
/** Play a Duos cue's layers (`audio/duosCues.ts`): its `fx` clips on the fader's bus, its core clips on the fader, its
 *  notes through the synth. A clip that is not decoded yet is skipped (and asked for), never stood in for. */
function playDuosCue(layers: readonly DuosCueLayer[], category: string): void {
  const bus = busOf(cfg, category);
  for (const l of layers) {
    if (l.kind === 'fx') {
      playFxSound(l.clip, { gain: l.gain, bus, ...(l.rate !== undefined ? { rate: l.rate } : {}), ...(l.delayMs ? { delayMs: l.delayMs } : {}),
        ...(l.fadeOutMs ? { fadeOutMs: l.fadeOutMs } : {}), ...(l.startOffsetMs ? { startOffsetMs: l.startOffsetMs } : {}), ...(l.endOffsetMs ? { endOffsetMs: l.endOffsetMs } : {}) });
    } else if (l.kind === 'sample') {
      playSample(l.clip, category, Math.max(0, l.delayMs ?? 0) / 1000, (n) => { n.gain.gain.value *= Math.max(0, l.gain); });
    } else {
      tone({ freq: l.freq, dur: l.durMs / 1000, type: l.type, vol: l.vol, delay: Math.max(0, l.delayMs ?? 0) / 1000, category, ...(l.slideTo !== undefined ? { slideTo: l.slideTo } : {}) });
    }
  }
}

/**
 * LIEUTENANT THANE'S CLANG (R-THANE-CLANG-01), one swing: [ms after the Rally, clip, level, seconds into the clip, seconds
 * played, fade in ms]. The owner's picks (2026-12-18): the metal swoosh for the swing and the heavy clang, once, for the blow.
 */
const THANE_CLANG_MIX: ReadonlyArray<readonly [number, string, number, number, number, number]> = [
  [0, 'equipmentsheen', 1.75, 0, 0.9, 0], // the gold running up the blade
  [75, 'fx/metal-woosh', 0.68, 0, 0.75, 0],
  [288, 'fx/lode-clang', 0.52, 0, 0.8, 0],
  [265, 'fx/rune-buff-trail-cast', 0.34, 0.86, 0.75, 50], // the wave
];
const THANE_HIT = { clip: 'fx/ancient-tendril-fortune-hit', gain: 0.45, sec: 1, lead: 35 } as const;
let lastThaneClangAt = -Infinity;
/** SOUND THE HORN (R-CAPTAIN-HORN-01): the approved mix "Soft thump, bright ting", and no horn. A short hit as the light leaves
 *  (loudest at 200 ms), and one bright ting as it reaches the Dwarves (loudest at 360). `[ms at 1x, clip, gain, rate, seconds]`. */
const CAPTAIN_HORN_MIX = [[172, 'equipclang', 0.183, 1.45, 0.4], [340, 'fx/evolve-land', 0.202, 1, 0]] as const;
let lastCaptainHornAt = -Infinity;
/** When each Lightning Horns play was heard (performance.now), newest last (R-RACHEL-HORNS-01). */
let rachelHornsHeard: number[] = [];
/** When each Shop buff was heard (performance.now), newest last (R-SHOP-STIR-01). */
let shopStirHeard: number[] = [];
/** When each tribe buff was heard (performance.now), newest last (R-TRIBE-BUFF-01). */
let tribeBuffsHeard: number[] = [];
let redRakesHeard: number[] = [];
/** DRAKKO'S SECOND BEAT (R-DRAKKO-BEAT-01), "Ba-dum": one drum twice, soft then harder and lower. [ms, level, rate]. At the level of the game's
 *  other special effects, about -26 dB (owner 2026-12-19: "in line with some of the sound effects that exist already today"). */
const DRAKKO_BEAT = { clip: 'fx/warhost-drum', hits: [[0, 0.134, 1.1], [115, 0.223, 0.9]] as const } as const;
let lastDrakkoBeatAt = -Infinity;
/**
 * SYLUS'S ECHO AGAIN (R-SYLUS-ECHO-AGAIN-01), the owner's "Wraith" (2026-12-19): [ms after he stirs, clip, level, rate]. The rise at
 * half its first level (owner), and the surge timed so its LOUDEST moment (380 ms into the clip) is the Echo going off again.
 * Both then came down together (x0.70, owner 2026-12-19: the new effects "feel a bit loud"), from -23.1 to -26.2 dB, the level of
 * the game's other special effects. Move them together: the balance between the two is approved.
 */
export const ECHO_AGAIN_MIX: ReadonlyArray<readonly [number, string, number, number]> = [
  [0, 'fx/rise-wraith', 0.28, 0.9],
  [235, 'undeadaurabuff', 0.553, 1.1],
];
let lastEchoAgainAt = -Infinity;
/**
 * CHRONOS, DRAWING IN TIME (R-CHRONOS-DRAW-01), the owner's "Drawn in" (2026-12-20): before each repeat he adds, a soft swell
 * of air that peaks as the repeat starts, and four quiet clock ticks as the second selves come home. No held note and no hum
 * (owner: "I do not like the hum sound at all"). `[clip, gain]` and `[clip, gain, rate]`: the page's levels x .358, each clip
 * evened out as the page did (.17 / its loudness), then x1.3, measured leaving the game at about -27 dB, the quiet end of the
 * -20 to -27 of the game's other special effects.
 */
export const CHRONOS_DRAW_MIX = {
  swell: ['fx/ch-draw', 0.283],
  ticks: [['turntick-1', 0.0554, 1], ['turntick-2', 0.0679, 1.12], ['turntick-3', 0.0917, 1.24], ['turntick-4', 0.1187, 1.36]],
} as const;
let lastChronosDrawAt = -Infinity;

/** One layer of a mix: a sample, its gain and playback rate, an optional cut (seconds) and start after the cue (ms). */
interface MixLayer { name: string; gain: number; rate: number; len?: number; at?: number }
/**
 * CHARGE + DECOY sounds (R-CHARGE-01 / R-DECOY-01). Candidate "A" is wired, all game clips: Charge is the concept's
 * "Flare" mix; Decoy is the trigger glow pitched low and warm plus a soft swish as the wind-up turns onto it (clips the
 * game already decodes, so the phone audio budget does not move). Candidates B (other
 * game clips) and C (new ElevenLabs clips) were rendered for the owner to audition (see the PR); swap one in here.
 */
export const CHARGE_DECOY_MIX: { charge: Record<'build' | 'flare' | 'swish' | 'deflect', MixLayer>; decoy: MixLayer[] } = {
  charge: {
    build: { name: 'triggerglow', gain: 0.8, rate: 1.2 },
    flare: { name: 'shieldgain', gain: 1, rate: 1.2 },
    swish: { name: 'fx/metal-woosh', gain: 0.6, rate: 1.3 },
    deflect: { name: 'fx/lode-clang', gain: 0.8, rate: 1.25 },
  },
  decoy: [{ name: 'triggerglow', gain: 0.45, rate: 0.85 }, { name: 'fx/flurry-whoosh', gain: 0.25, rate: 1.4, at: 60 }],
};
// FLASHOVER'S FUSE (R-FX-FLASHOVER-FUSE-01): its mix is `FLASHOVER_FUSE_MIX` (flashoverFuse/fuseSound.ts).
let lastFlashoverFuseAt = -Infinity;
let lastDawnclawCallAt = -Infinity;

export const sfx = {
  buy: () => {
    // One of the 2 sourced buy clips at random (buy1/buy2); synth blip until they decode / if absent.
    if (playSample(`buy${1 + Math.floor(Math.random() * 2)}`, 'buy')) return;
    tone({ freq: 540, dur: 0.07, type: 'square', vol: 0.1, category: 'buy' });
    tone({ freq: 820, dur: 0.09, type: 'square', vol: 0.08, delay: 0.05, category: 'buy' });
  },
  // Rejected action (can't afford, board/hand full, timer up) — the sourced "deny" clip; synth "wrong"
  // double-buzz fallback until it decodes / if absent.
  deny: () => {
    if (playSample('deny', 'deny')) return;
    tone({ freq: 200, dur: 0.12, type: 'square', vol: 0.13, slideTo: 150, category: 'deny' });
    tone({ freq: 150, dur: 0.17, type: 'square', vol: 0.12, slideTo: 96, delay: 0.085, category: 'deny' });
  },
  // Freeze the tavern — the sourced "freezetavern" clip; falls back to the roll sweep until it decodes.
  freeze: () => {
    if (playSample('freezetavern', 'freeze')) return;
    [0, 0.04, 0.08].forEach((d, i) => tone({ freq: 380 + i * 60, dur: 0.05, type: 'square', vol: 0.06, delay: d, category: 'freeze' }));
  },
  // Unfreeze the tavern — the sourced "unfreezetavern" clip; synth descending sweep fallback.
  unfreeze: () => {
    if (playSample('unfreezetavern', 'unfreeze')) return;
    [0, 0.04, 0.08].forEach((d, i) => tone({ freq: 560 - i * 60, dur: 0.05, type: 'square', vol: 0.06, delay: d, category: 'unfreeze' }));
  },
  // Inspect a card (right-click → enlarged overlay) — the sourced "inspect" clip; soft synth ping fallback.
  inspect: () => {
    if (playSample('inspect', 'inspect')) return;
    tone({ freq: 880, dur: 0.07, type: 'sine', vol: 0.08, slideTo: 1100, category: 'inspect' });
  },
  // A MINION lands on the board — the sourced "cardlanding" clip at the smack level; synth slide until it
  // decodes / if absent. Drop the clip at `packages/ui/src/audio/cardlanding.mp3`.
  play: () => {
    if (playSample('cardlanding', 'cardlanding')) return;
    tone({ freq: 260, dur: 0.13, type: 'triangle', vol: 0.2, slideTo: 150, category: 'cardlanding' });
  },
  // One card LANDS in the shop's refresh deal: a soft thud with a random pitch / volume nudge so a row of them
  // never machine-guns. No synth fallback: silent until the clip decodes. Clip: `audio/shopdeal.mp3`.
  shopDealTick: () => {
    const v = shopDealVariation(getShopDealConfig());
    playSample('shopdeal', 'shopdeal', 0, ({ src, gain }) => { src.playbackRate.value = v.rate; gain.gain.value *= v.gain; });
  },
  // A SPELL is cast from hand — kept distinct from a minion landing. The sourced "castspell" clip; synth
  // slide fallback until it decodes / if absent.
  castSpell: () => {
    if (playSample('castspell', 'castspell')) return;
    tone({ freq: 300, dur: 0.13, type: 'triangle', vol: 0.18, slideTo: 170, category: 'castspell' });
  },
  sell: () => {
    // One of the 4 sourced sell clips at random (sell1–sell4); synth blip until they finish decoding.
    if (playSample(`sell${1 + Math.floor(Math.random() * 4)}`, 'sell')) return;
    tone({ freq: 700, dur: 0.07, type: 'square', vol: 0.09, category: 'sell' });
    tone({ freq: 1040, dur: 0.11, type: 'square', vol: 0.07, delay: 0.06, category: 'sell' });
  },
  // Refresh / reroll the tavern — the sourced "roll" clip; synth ascending blip fallback until it decodes.
  roll: () => {
    if (playSample('roll', 'roll')) return;
    [0, 0.04, 0.08].forEach((d, i) => tone({ freq: 380 + i * 60, dur: 0.05, type: 'square', vol: 0.06, delay: d, category: 'roll' }));
  },
  // HERO DUEL: the tally number travelling to the attack pill, and the moment it lands on the pill (owner ask
  // 2026-08-25). Volume is a ⚔️ Hero Duel tuner dial, applied on top of the `attack` mix via the node gain.
  tallyTravel: (vol = 1) => { playSample('TallyTravel', 'attack', 0, (n) => { n.gain.gain.value *= Math.max(0, vol); }); },
  attackPillAdd: (vol = 1) => { playSample('AttackPillAdd', 'attack', 0, (n) => { n.gain.gain.value *= Math.max(0, vol); }); },
  tallyImpact: (vol = 1, delay = 0) => { playSample('tallyimpact', 'attack', Math.max(0, delay) / 1000, (n) => { n.gain.gain.value *= Math.max(0, vol); }); },
  // ANCIENTS meter fill (owner 2026-09-26: the tally-counter clip was "far too loud and delayed and distracting"):
  // a very soft, short synth glint that starts on the same frame as the fill sweep (no sample decode / lead-in).
  ancientFillTick: (vol = 1) => {
    const v = Math.max(0, vol);
    if (v <= 0) return;
    tone({ freq: 1320, slideTo: 1760, dur: 0.09, type: 'sine', vol: 0.035 * v });
  },
  tallyCounter: (vol = 1) => { playSample('tallycounter', 'attack', 0, (n) => { n.gain.gain.value *= Math.max(0, vol); }); },
  // BLAST hero attack (2026-09-28): the volley leaving the hero (the flurry gust) and a soft smack under the impact,
  // each at a Blast-tuner gain on the `attack` mix. Existing clips only; silent until they decode (layered flavour).
  blastFire: (vol = 1) => { if (vol > 0) playSample('flurrylunge', 'attack', 0, (n) => { n.gain.gain.value *= vol; }); },
  blastSmack: (vol = 1) => { if (vol > 0) playSample(pickVariant('smack'), 'attack', 0, (n) => { n.gain.gain.value *= vol; }); },
  // A shop minion (or Tavern Fodder) is CONSUMED — the sourced "consume" clip; low synth gulp fallback until it
  // decodes / if absent. Drop the clip at `packages/ui/src/audio/consume.mp3`. De-duped by a short cooldown so
  // several consumes on one beat play a SINGLE gulp (owner ask 2026-08-18) — see `CONSUME_SFX_COOLDOWN_MS`.
  consume: () => {
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (now - lastConsumeAt < CONSUME_SFX_COOLDOWN_MS) return; // simultaneous consumes → one gulp
    lastConsumeAt = now;
    if (playSample('consume', 'consume')) return;
    tone({ freq: 200, dur: 0.16, type: 'triangle', vol: 0.13, slideTo: 80, category: 'consume' });
  },
  // SHARD STREAM's sound (`CONSUME_MIX`), all eight cues laid on the audio clock at once. Consumes that fire together
  // play it once, as the gulp always did. Returns a handle: a Consume that is called off takes its sound with it.
  /** Boot: have the mix decoded before the first Consume. */
  warmConsume: (): void => { for (const c of CONSUME_MIX) loadSample(c[1]); },
  consumeStream: (): SfxHandle | null => {
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (now - lastConsumeMixAt < CONSUME_SFX_COOLDOWN_MS) return null;
    if (silentNow() || audioSuspended || heldBack('consume')) return null;
    const a = audio();
    if (!a || muted) return null;
    consumeChain = now - lastConsumeMixAt < CONSUME_DUCK.withinMs ? Math.min(consumeChain + 1, 3) : 0;
    lastConsumeMixAt = now;
    // The page ran its whole mix through one compressor at 0.85; here that rides the player's `consume` fader. Measured: the
    // gulp in it is as loud as the old gulp was alone (within 1 dB), so it needs no trim.
    const comp = a.createDynamicsCompressor(), out = a.createGain();
    out.gain.value = 0.85 * effectiveGain(cfg, 'consume', 'consume');
    comp.connect(out).connect(busInput(a, 'consume'));
    const srcs: AudioBufferSourceNode[] = [];
    let lastEnd = 0;
    for (const [at, clip, gain, rate, from, reverse, lowpass] of CONSUME_MIX) {
      const buf = buffers.get(clip);
      if (!buf) { missSample(clip); continue; }
      playStats.hit();
      touchBuffer(clip);
      const src = a.createBufferSource(), level = a.createGain();
      src.buffer = reverse ? reversedBuffer(a, clip, buf) : buf;
      src.playbackRate.value = rate;
      level.gain.value = gain * (clip === 'consume' ? CONSUME_DUCK.gulp : CONSUME_DUCK.mix)[consumeChain]!;
      if (lowpass) {
        const f = a.createBiquadFilter();
        f.type = 'lowpass'; f.frequency.value = lowpass;
        src.connect(f).connect(level);
      } else src.connect(level);
      level.connect(comp);
      src.start(a.currentTime + at / 1000, from);
      holdWhilePlaying(clip, src);
      srcs.push(src);
      lastEnd = Math.max(lastEnd, at + Math.max(0, buf.duration - from) / rate * 1000);
    }
    const release = (): void => { try { comp.disconnect(); out.disconnect(); } catch { /* already */ } };
    const timer = setTimeout(release, lastEnd + 400);
    return {
      stop: () => {
        clearTimeout(timer);
        scheduleSkipFade(out.gain, a.currentTime);
        setTimeout(() => { for (const n of srcs) { try { n.stop(); } catch { /* ended */ } } release(); }, SKIP_FADE_S * 1000 + 60);
      },
    };
  },
  warmDrakkoBeat: (): void => { loadSample(DRAKKO_BEAT.clip); },
  /** Drakko's heart, once for each Shout he makes go off again. Two at the same moment sound once. */
  drakkoBeat: (speed = 1): SfxHandle | null => {
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (now - lastDrakkoBeatAt < 60) return null;
    lastDrakkoBeatAt = now;
    const voices = DRAKKO_BEAT.hits.map(([at, gain, rate]) => playFxSound(DRAKKO_BEAT.clip, { gain, rate, delayMs: at / speed })).filter((v) => v !== null);
    return voices.length ? { stop: () => { for (const v of voices) v.stop(); } } : null;
  },
  /** One Echo called back by Sylus. Two at the same moment sound once. The skull brings its own burst (`pixiFx.deathrattle`). */
  echoAgain: (speed = 1): SfxHandle | null => {
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (now - lastEchoAgainAt < 60) return null;
    lastEchoAgainAt = now;
    const voices = ECHO_AGAIN_MIX.map(([at, clip, gain, rate]) => playFxSound(clip, { gain, rate, delayMs: at / speed })).filter((v) => v !== null);
    return voices.length ? { stop: () => { for (const v of voices) v.stop(); } } : null;
  },
  warmEchoAgain: (): void => { for (const m of ECHO_AGAIN_MIX) loadSample(m[1]); },
  /** Boot: have Chronos's swell and ticks decoded before his first repeat. */
  warmChronosDraw: (): void => { loadSample(CHRONOS_DRAW_MIX.swell[0]); for (const t of CHRONOS_DRAW_MIX.ticks) loadSample(t[0]); },
  /** One run of repeats Chronos draws in: `[ms from now at 1x, clip, gain, rate]` (`drawSounds`). Two at the same moment sound once. */
  chronosDraw: (cues: ReadonlyArray<readonly [number, string, number, number]>, speed = 1): SfxHandle | null => {
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (now - lastChronosDrawAt < 60) return null;
    lastChronosDrawAt = now;
    const voices = cues.map(([at, clip, gain, rate]) => playFxSound(clip, { gain, rate, delayMs: Math.max(0, at) / speed })).filter((v) => v !== null);
    return voices.length ? { stop: () => { for (const v of voices) v.stop(); } } : null;
  },
  /** Boot: have Thane's five sounds decoded before his first Rally. */
  warmThaneClang: (): void => { for (const c of [...THANE_CLANG_MIX.map((m) => m[1]), THANE_HIT.clip]) loadSample(c); },
  /** One swing of Thane's sword and its hits (`hits`: ms at 1x, one per ally struck; the farther ally is softer). A second
   *  swing (`again`) is quieter. Two Thanes swinging in the same moment sound once. */
  thaneClang: (hits: readonly number[], speed = 1, again = false): SfxHandle | null => {
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (now - lastThaneClangAt < 60) return null;
    lastThaneClangAt = now;
    const vol = again ? 0.7 : 1, voices: FxSoundHandle[] = [];
    const cue = (at: number, clip: string, gain: number, from: number, sec: number, fadeInMs: number): void => {
      const len = buffers.seconds(clip);
      const v = playFxSound(clip, { gain: gain * vol, delayMs: Math.max(0, at) / speed, startOffsetMs: from * 1000, endOffsetMs: Math.max(0, len - from - sec) * 1000, fadeInMs, fadeOutMs: Math.min(250, sec * 400) });
      if (v) voices.push(v);
    };
    for (const c of THANE_CLANG_MIX) cue(...c);
    [...hits].sort((a, b) => a - b).forEach((at, i) => cue(at - THANE_HIT.lead, THANE_HIT.clip, THANE_HIT.gain * (i > 0 ? 0.75 : 1), 0, THANE_HIT.sec, 0));
    return voices.length ? { stop: () => { for (const v of voices) v.stop(); } } : null;
  },
  /** Boot: have the Clean Cut's sounds decoded before Brakka first swings. A phone does it when Brakka is in play. */
  warmCleanCut: (): void => { if (!LITE_ART) for (const c of [...CUT_COIL, ...CUT_STRIKE, ...CUT_OPEN]) loadSample(c[1]); },
  /** Brakka coils. */
  cleanCutCoil: (speed = 1): SfxHandle | null => playCut(CUT_COIL, 0, speed),
  /** …kicks off and draws the line. Called `lead` ms (at 1x) before the kick: whatever should already be sounding starts part way in. */
  cleanCutStrike: (lead: number, speed = 1): SfxHandle | null => playCut(CUT_STRIKE, lead, speed),
  /** …and the cards let go. Nothing sounds as the halves close (owner 2026-12-20: no clang). */
  cleanCutOpen: (speed = 1): SfxHandle | null => playCut(CUT_OPEN, 0, speed),
  /** One more ally joins a swing that has already begun: only its own hit, `at` ms from now. */
  thaneClangHit: (at: number): SfxHandle | null => playFxSound(THANE_HIT.clip, { gain: THANE_HIT.gain * 0.75, delayMs: Math.max(0, at - THANE_HIT.lead), fadeOutMs: 250 }),
  /** Boot: have the fuse's four sounds decoded before the first one. */
  warmFlashoverFuse: (): void => { for (const m of FLASHOVER_FUSE_MIX) loadSample(m[1]); },
  /** One fuse burst at this playback speed. Many Dragons lit at once (Matriarch) ring once: a second burst inside 120 ms is
   *  silent. */
  flashoverFuse: (speed = 1): SfxHandle | null => {
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (now - lastFlashoverFuseAt < 120) return null;
    lastFlashoverFuseAt = now;
    const voices: FxSoundHandle[] = [];
    for (const [at, clip, gain] of FLASHOVER_FUSE_MIX) {
      const v = playFxSound(clip, { gain, delayMs: at / speed });
      if (v) voices.push(v);
    }
    return voices.length ? { stop: () => { for (const v of voices) v.stop(); } } : null;
  },
  /** One Echo of Grim's, from the moment the purple skull bursts. `lands`: his shards have someone to strike. */
  grimSkull: (speed = 1, lands = true): SfxHandle | null => {
    const voices: FxSoundHandle[] = [];
    GRIM_SKULL_MIX.forEach(([at, clip, gain, rate], i) => {
      if (i === GRIM_SKULL_MIX.length - 1 && !lands) return;
      const v = playFxSound(clip, { gain, rate, delayMs: at / speed });
      if (v) voices.push(v);
    });
    return voices.length ? { stop: () => { for (const v of voices) v.stop(); } } : null;
  },
  /** One call of Dawnclaw's, however many neighbours it reaches (R-DAWNCLAW-WRAP-01). Two in the same moment sound once. */
  dawnclawCall: (speed = 1): SfxHandle | null => {
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (now - lastDawnclawCallAt < 60) return null;
    lastDawnclawCallAt = now;
    const voices = WRAP_MIX.map(([at, clip, gain, rate]) => playFxSound(clip, { gain, rate, delayMs: at / speed })).filter((v) => v !== null);
    return voices.length ? { stop: () => { for (const v of voices) v.stop(); } } : null;
  },
  /** Boot: Spinetail's Spin Whip, decoded before the first one. A phone does it when he is in play. */
  warmSpinWhip: (): void => { if (!LITE_ART) for (const c of WHIP_CLIPS) loadSample(c); },
  /** One fire of Spinetail's Shout (R-SPINETAIL-WHIP-01): arrows as the needles leave, a thump as each lands, soft puffs and a pulse as they burst. */
  spinWhip: (cues: readonly WhipCue[], speed = 1): SfxHandle | null => {
    const voices = cues.map(([at, clip, gain, rate]) => playFxSound(clip, { gain, rate, delayMs: at / speed })).filter((v) => v !== null);
    return voices.length ? { stop: () => { for (const v of voices) v.stop(); } } : null;
  },
  /** Boot: Gallows' axe, decoded before the first throw. A phone does it when he is in play. */
  warmGallowsAxe: (): void => { if (!LITE_ART) for (const c of AXE_THROW) loadSample(c[1]); },
  /** Gallows throws his axe. `lead` (0 or less): how late it is called, so its thud still lands on the hit. */
  gallowsAxe: (lead: number, speed = 1): SfxHandle | null => playCut(AXE_THROW, Math.min(0, lead), speed),
  /** Boot: Picky Dragon's clips, decoded before his first Rally. A phone does it when he is in play. */
  warmPicky: (): void => { if (!LITE_ART) for (const c of PICKY_MIX) loadSample(c[1]); },
  /** Picky Dragon picks (R-PICKY-SAME-AGAIN-01). `lead`: ms until the picture's own zero (below 0: how late it is). */
  pickyChoice: (lead: number, speed = 1): SfxHandle | null => playCut(PICKY_MIX, lead, speed),
  /** Boot: Quick Study's four clips, decoded before the first cast. */
  warmStudyCast: (): void => { if (!LITE_ART) for (const c of STUDY_CLIPS) loadSample(c); },
  /** Quick Study burns up (R-FX-QUICK-STUDY-01). `lead`: ms until the card catches; `hits`: when its fire lands, from that moment. */
  studyCast: (lead: number, hits: readonly number[], speed = 1): SfxHandle | null => playCut(studyMix(hits), lead, speed),
  /** Boot: Lantern of Souls' clips, decoded before the first cast. */
  warmLanternCast: (): void => { if (!LITE_ART) for (const c of LANTERN_CLIPS) loadSample(c); },
  /** Lantern of Souls sets the souls free (R-FX-LANTERN-SOULS-01). `lead`: ms until the picture's own zero. */
  lanternCast: (lead: number, mix: readonly CutCue[], speed = 1): SfxHandle | null => playCut(mix, lead, speed),
  warmStoryScroll: (): void => { for (const c of SCROLL_CLIPS) loadSample(c); },
  /** Fable's adventure scrolls open, or the picked one flies to Fable (R-FX-STORY-SCROLL-01). */
  storyScroll: (mix: readonly CutCue[], speed: number): SfxHandle | null => playCut(mix, 0, speed),
  /** The first Core on screen: its clips, decoded before the first Shard. */
  warmCoreShard: (): void => { for (const c of CORE_CLIPS) loadSample(c); },
  /** A Shard goes into Nexus's Core, or it awakens (R-FX-CORE-SHARD-01). `lead`: ms until the picture's own zero. */
  coreShard: (lead: number, mix: readonly CutCue[]): SfxHandle | null => playCut(mix, lead, 1),
  /** Front to Back's sounds decoded ahead (R-FX-FRONT-TO-BACK-01). A phone decodes them as they are first needed. */
  warmBookClap: (): void => { if (!LITE_ART) for (const c of BOOK_CLIPS) loadSample(c); },
  /** The book opens and claps shut, `lead` ms (at 1x) from now. */
  bookClap: (lead: number, mix: readonly CutCue[], speed = 1): SfxHandle | null => playCut(mix, lead, speed),
  /** Boot: a Swap's clips, decoded before the first one. */
  warmSwapPortal: (): void => { if (!LITE_ART) for (const c of PORTAL_MIX) loadSample(c[1]); },
  /** Two minions trade places through their portals (R-FX-SWAP-PORTAL-01). */
  swapPortal: (): SfxHandle | null => playCut(PORTAL_MIX, 0, 1),
  /** Boot: Jensen & Fi's dynamite, decoded before the first one is thrown. A phone does it when they are in play. */
  warmGift: (): void => { if (!LITE_ART) for (const c of [...GIFT_FUSE, ...GIFT_BOOM]) loadSample(c[1]); },
  /** Jensen & Fi's dynamite, from the moment the purple skull bursts: thrown, lit, dropped on the killer. */
  giftFuse: (speed = 1): SfxHandle | null => playCut(GIFT_FUSE, 0, speed),
  /** …and it goes off. */
  giftBoom: (speed = 1): SfxHandle | null => playCut(GIFT_BOOM, 0, speed),
  /** AN OVERFLOW PAID OUT (R-SQUATIMUS-WRAITHS-01), "Grave magic", from the moment the bodies leap (`graveMix`). */
  graveMagic: (speed: number, mix: readonly CutCue[]): SfxHandle | null => playCut(mix, 0, speed),
  /** RAD RACHEL'S LIGHTNING HORNS (R-RACHEL-HORNS-01), "Electric, softer", once per play: `again` = the lightning sent down the
   *  line while her horns are still up (only a quieter zap). Plays close together are softened and thinned (`pileLevel`). */
  rachelHorns: (speed = 1, again = false): SfxHandle | null => {
    const now = typeof performance !== 'undefined' ? performance.now() : 0, level = pileLevel(rachelHornsHeard, now);
    if (level <= 0) return null;
    rachelHornsHeard = [...rachelHornsHeard.filter((t) => now - t < 1000), now];
    const voices = (again ? HORNS_AGAIN : HORNS_FULL).flatMap(([at, clip, gain, rate, from, sec]: HornsCue) => {
      const len = buffers.seconds(clip), tail = sec > 0 ? { endOffsetMs: Math.max(0, len - from - sec) * 1000, fadeOutMs: (sec / rate) * 400 } : {};
      return playFxSound(clip, { gain: gain * level, rate, delayMs: at / speed, startOffsetMs: from * 1000, ...tail }) ?? [];
    });
    return voices.length ? { stop: () => { for (const v of voices) v.stop(); } } : null;
  },
  /** Boot: have the Shop buffs' sounds decoded before the first one. */
  warmShopStir: (): void => { if (!LITE_ART) for (const c of [...shopStirMix(), ...fightStirMix(true)]) loadSample(c[1]); },
  /** A SHOP BUFF (R-SHOP-STIR-01): one buff's cues. Buffs close together are softened, two in the same moment sound once. */
  shopStir: (cues: readonly StirCue[], speed = 1): SfxHandle | null => {
    const now = typeof performance !== 'undefined' ? performance.now() : 0, level = stirLevel(shopStirHeard, now);
    if (level <= 0) return null;
    shopStirHeard = [...shopStirHeard.filter((t) => now - t < 1000), now];
    const voices = cues.flatMap(([at, clip, gain, rate, from, sec]) => {
      const len = buffers.seconds(clip), tail = sec > 0 ? { endOffsetMs: Math.max(0, len - from - sec) * 1000, fadeOutMs: (sec / rate) * 400 } : {};
      return playFxSound(clip, { gain: gain * level, rate, delayMs: Math.max(0, at) / speed, startOffsetMs: from * 1000, ...tail }) ?? [];
    });
    return voices.length ? { stop: () => { for (const v of voices) v.stop(); } } : null;
  },
  warmTribeBuffs: (): void => { if (!LITE_ART) for (const mix of Object.values(TRIBE_MIX)) for (const c of mix) loadSample(c[2]); },
  /** A TRIBE'S BUFF (R-TRIBE-BUFF-01), once per play however many allies it reaches; `hit`: when the first of them is (ms at 1x).
   *  Plays close together are softened and thinned (`tribeLevel`). */
  tribeBuff: (look: TribeLook, speed = 1, hit = 0): SfxHandle | null => {
    const now = typeof performance !== 'undefined' ? performance.now() : 0, level = tribeLevel(tribeBuffsHeard, now);
    if (level <= 0) return null;
    tribeBuffsHeard = [...tribeBuffsHeard.filter((t) => now - t < 1000), now];
    const voices = TRIBE_MIX[look].flatMap(([from, at, clip, gain, rate, into, sec]) => {
      const len = buffers.seconds(clip), tail = sec > 0 ? { endOffsetMs: Math.max(0, len - into - sec) * 1000, fadeOutMs: (sec / rate) * 400 } : {};
      return playFxSound(clip, { gain: gain * level, rate, delayMs: Math.max(0, at + (from === 'hit' ? hit : 0)) / speed, startOffsetMs: into * 1000, ...tail }) ?? [];
    });
    return voices.length ? { stop: () => { for (const v of voices) v.stop(); } } : null;
  },
  /** Boot: have Red Rake's three sounds decoded before the first cast. */
  warmRedRake: (): void => { if (!LITE_ART) for (const c of RAKE_CLIPS) loadSample(c); },
  /** RED RAKE (R-FX-RED-RAKE-01), "Slice and axe": ONE set of sounds for a whole cast, however many minions it damages
   *  (`rakeCues`). Casts close together are softened and thinned (`pileLevel`), and two in the same moment are heard once. */
  redRake: (cues: readonly RakeCue[], speed = 1): SfxHandle | null => {
    const now = typeof performance !== 'undefined' ? performance.now() : 0, level = pileLevel(redRakesHeard, now);
    if (level <= 0) return null;
    redRakesHeard = [...redRakesHeard.filter((t) => now - t < 1000), now];
    const voices = cues.flatMap(([at, clip, gain, rate, from]) => playFxSound(clip, { gain: gain * level, rate, delayMs: at / speed, startOffsetMs: from * 1000, fadeInMs: from > 0 ? 15 : 0 }) ?? []);
    return voices.length ? { stop: () => { for (const v of voices) v.stop(); } } : null;
  },
  warmCaptainHorn: (): void => { for (const m of CAPTAIN_HORN_MIX) loadSample(m[1]); },
  /** One Shout of Warhorn Captain, however many Dwarves it reaches (`heard`: any at all, else no ting). Two Captains in the same
   *  moment sound once. */
  captainHorn: (speed = 1, heard = true): SfxHandle | null => {
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (now - lastCaptainHornAt < 60) return null;
    lastCaptainHornAt = now;
    const voices = CAPTAIN_HORN_MIX.slice(0, heard ? 2 : 1).flatMap(([at, clip, gain, rate, sec]) => {
      const tail = sec > 0 ? { endOffsetMs: Math.max(0, (buffers.seconds(clip)) - sec * rate) * 1000, fadeOutMs: sec * 400 } : {};
      return playFxSound(clip, { gain, rate, delayMs: at / speed, ...tail }) ?? [];
    });
    return voices.length ? { stop: () => { for (const v of voices) v.stop(); } } : null;
  },
  // The locked 3rd rune slot's chains SHATTER (a hero/rune enabled a 3rd rune). Sourced `rune-chain-break` clip;
  // SILENT until the owner drops `packages/ui/src/audio/rune-chain-break.mp3` (no synth fallback — a placeholder
  // tone under a shatter FX reads worse than nothing while the take is pending).
  runeChainBreak: () => { playSample('rune-chain-break', 'runeBreak'); },
  // A specific card's unique voiceline/SFX — drop `audio/cards/<cardId>.mp3` and it plays when that card is
  // played, LAYERED over the general landing/cast sound. Silent (no fallback) if the card has no clip.
  cardVoice: (cardId: string) => { playSample(cardClipName(cardId), 'cardVoice'); },
  // A specific card's EFFECT proc SFX — drop `audio/cards/<cardId>.effect.mp3` and it plays when that card's
  // signature effect fires (its Battlecry landing in the shop today; combat procs later), LAYERED over the
  // action. Silent (no fallback) if the card has no effect clip.
  cardEffect: (cardId: string) => { if (cardId === 'sp_dragonflame') sfx.dragonflame(); else playSample(cardClipName(cardId, '.effect'), 'cardEffect'); },
  // MULTICAST DROP IN (R-FX-MULTICAST-DROP-01, owner-picked mix "E Reveal", 2026-12-18): a shimmer (the audible 2 s of
  // `reveal-shimmer`, mono, so it fits the phone audio budget) as the copy of the
  // spell starts down, a small glass pop as it lands again. Each further extra cast pops a little higher.
  multicastDrop: () => { playSample('fx/multicast-shimmer', 'cardEffect', 0, ({ src, gain }) => { src.playbackRate.value = 1.2; gain.gain.value *= 0.5; }); },
  multicastHit: (k = 0) => { playSample('fx/glass-pop', 'cardEffect', 0, ({ src, gain }) => { src.playbackRate.value = 1.3 + 0.08 * Math.min(6, Math.max(0, k)); gain.gain.value *= 0.45; }); },
  // SMART REFRESHES (R-S6-SMART-REFRESH-FX-01): one airy whoosh as the threads leave the button, and ONE "DING" as the
  // first card is reached, however many cards change (Mike, 2026-12-28).
  warmHelpfulRefresh: (): void => { for (const c of ['fx/rise-wisp', 'rubyding']) loadSample(c); },
  // Levels are what is heard (a slice near -22 dB, like the game's other effects), and they sit with the Shop's sounds.
  helpfulRefresh: (): SfxHandle | null => playFxSound('fx/rise-wisp', { gain: 0.35, rate: 1.1, bus: 'ui' }),
  helpfulRefreshLand: (): SfxHandle | null => playFxSound('rubyding', { gain: 3.4, rate: 0.85, bus: 'ui' }), // the clip is a very quiet recording of a clear bell
  // SUNMANE'S SOLAR WAVE (R-FX-SUNMANE-WAVE-01): the concept's round 5 mix, one clip a cue (`sunWave/wavePlan.ts`
  // `waveCues` gives each gain and rate). Sunmane's call on the launch, a soft whoosh as the ring leaves, a punch per
  // Beast it reaches.
  solarWave: (clip: 'vo' | 'whoosh' | 'punch', g: number, rate: number) => {
    const name = clip === 'vo' ? 'fx/vo-b2-sunmane' : clip === 'whoosh' ? 'fx/flurry-whoosh' : 'fx/combo-punch';
    playSample(name, 'cardEffect', 0, ({ src, gain }) => { src.playbackRate.value = rate; gain.gain.value *= g; });
  },
  // CHARGE "Flare" + DECOY "Warm Outline" (R-CHARGE-01 / R-DECOY-01, owner picks 2026-12-19). The wired mix is
  // `CHARGE_DECOY_MIX` below (the candidates the owner auditions are rendered from the same table). Charge: a build as
  // the cone lights, the flare and a metal swish at the release, a clang as the hit back meets the cone (the swing's own
  // wind-up and smack already play). Decoy: a soft warm cue and a light swish as the wind-up turns onto it.
  chargeFlare: (clip: 'build' | 'flare' | 'swish' | 'deflect') => {
    const m = CHARGE_DECOY_MIX.charge[clip];
    if (m) playSample(m.name, 'cardEffect', 0, ({ src, gain }) => { src.playbackRate.value = m.rate; gain.gain.value *= m.gain; }, m.len ? { offset: 0, duration: m.len } : undefined);
  },
  decoyWarm: () => {
    for (const m of CHARGE_DECOY_MIX.decoy) playSample(m.name, 'cardEffect', (m.at ?? 0) / 1000, ({ src, gain }) => { src.playbackRate.value = m.rate; gain.gain.value *= m.gain; }, m.len ? { offset: 0, duration: m.len } : undefined);
  },
  /** Every clip the Charge and Decoy mixes use (warmed at boot). */
  chargeDecoyClips: (): string[] => [...new Set([...Object.values(CHARGE_DECOY_MIX.charge).map((m) => m.name), ...CHARGE_DECOY_MIX.decoy.map((m) => m.name)])],
  // A specific card's DEATH SFX — drop `audio/cards/<cardId>.death.mp3` and it plays when that minion dies in
  // combat, LAYERED over the general death sound. Silent (no fallback) if the card has no death clip.
  cardDeath: (cardId: string) => { playSample(cardClipName(cardId, '.death'), 'cardDeath'); },
  // DRAGONFLAME's cast sound, for the shop half of the spell (the combat half rides the `sc` event's `spellId`
  // in `useCombatReplay`). Named in `BINDING_SFX` so the binding fires it WITH the def and the two cannot
  // drift apart — a spell has no `onPlay` effect, so `store.ts`'s per-card effect hook (minions only) never
  // reaches it. It plays the same `cards/sp_dragonflame.effect.mp3` clip both phases use, on the same fader.
  // The clip swells in over its first 130 ms; the breath is on the card by then, so it starts past that, faded in, and
  // plays a touch faster, as the owner heard it on the concept page (R-DRAGONFLAME-BREATH-01).
  dragonflame: () => {
    playSample('cards/sp_dragonflame.effect', 'cardEffect', 0, ({ src, gain }) => {
      const g = gain.gain, now = src.context.currentTime, to = g.value;
      src.playbackRate.value = 1.1;
      g.setValueAtTime(0, now);
      g.linearRampToValueAtTime(to, now + 0.02);
    }, { offset: 0.13, duration: 2 });
  },
  // GROWTH's seeds (R-GROWTH-SEEDS-01): the throw, a shimmer in flight, and two rising pops as they land. The mix the owner
  // heard on the concept page. One per burst, like every spell cast (`spellCastSoundAllowed` decides at the call).
  growthSeeds: () => {
    const at = (clip: string, delay: number, vol: number, rate: number): void => {
      playSample(clip, 'cardEffect', delay, ({ src, gain }) => { src.playbackRate.value = rate; gain.gain.value *= vol; });
    };
    at('fx/whoosh-03', 0.04, 0.7, 1.5);
    at('fx/quest-shimmer', 0.1, 0.5, 1.3);
    at('fx/glass-pop', 0.315, 0.5, 0.85);
    at('fx/glass-pop', 0.36, 0.45, 1.06);
  },
  // WAKING RIFT's stars (R-WAKING-RIFT-STARFALL-01): a rise, one high thump per blue star down the row, one low thump per gold star, a
  // boom under the gold. The mix the owner heard on the concept page. `n` = how many minions the stars land on.
  riftStars: (n: number) => {
    const at = (clip: string, delay: number, vol: number, rate: number): void => {
      playSample(clip, 'cardEffect', Math.max(0, delay), ({ src, gain }) => { src.playbackRate.value = rate; gain.gain.value *= vol; });
    };
    at('fx/whoosh-03', 0, 0.5, 1.6); // the page's `stars-rise`, swapped for a clip already held (same budget reason as below)
    for (let j = 0; j < Math.min(7, n); j++) {
      // The concept page used `blue-impact-hit` here. It is a long clip, and holding it for every game put a phone's audio
      // working set over its budget (phoneAudioQuality.test.ts), so the blue hit is the gold star's thump played higher.
      at('fx/sonic-thump', 0.165 + j * 0.04, 0.45, 1.5 + 0.05 * j);
      at('fx/sonic-thump', 0.465 + j * 0.04, 0.6, 0.85 + 0.04 * j);
    }
    at('fx/stars-boom', 0.47, 0.6, 1);
  },
  /** WICKED GRIN (R-IMP-GRIN-01): just a snicker, as the face comes up (owner 2026-12-18: "can you make one thats just a
   *  snicker", then "snicker 3 is good"). Made for this, not a reused clip. One for each burst of grins (`grinFx.ts`). */
  impSnicker: () => { playSample('fx/imp-snicker', 'cardEffect', 0.11, ({ gain }) => { gain.gain.value *= 0.7; }); },
  // A hero is CHOSEN in Hero Select — drop `audio/heroes/<heroId>.mp3` and it plays, LAYERED over the generic
  // pulse. Silent (no fallback) if the hero has no clip.
  heroSelect: (heroId: string) => { playSample(`heroes/${heroId}`, 'heroLine'); },
  /** How long that line is (s), or null when the hero has none or it has not decoded yet. */
  heroLineSeconds: (heroId: string): number | null => buffers.seconds(`heroes/${heroId}`) || null,
  // A HERO CEREMONY stinger (audio/ceremony/*). `vol` is the 🎭 tuner's per-sound slider — a literal multiplier
  // on top of the category gain, applied via the live gain node. Missing/undecoded clips stay silent (§15's
  // audio-never-blocks rule): the ceremony's timeline is visual-driven either way.
  ceremony: (name: string, vol = 1) => { playSample(`ceremony/${name}`, 'ceremony', 0, ({ gain }) => { gain.gain.value *= vol; }); },
  // A hero POWER activates — drop `audio/heroes/<heroId>.power.mp3` and it plays, LAYERED over the generic
  // pulse. Silent (no fallback) if the hero has no power clip.
  heroPower: (heroId: string) => { playSample(`heroes/${heroId}.power`, 'heroPower'); },
  // MAGICIAN'S MAGIC HAT sends a copy (owner 2026-11-12): one of his five spoken lines, `audio/heroes/magician.pass<n>.mp3`
  // (n = 1..5; replace a file to swap a line). A VOICE line, so it rides the Hero Select fader like every hero's spoken
  // line (the clips are levelled to the same target). Which line, and that it plays once per copy on every screen that
  // sees the send, is `versus/hatLines.ts`. Silent if the clip is missing.
  magicianPass: (line: number) => { playSample(`heroes/magician.pass${line}`, 'heroSelect'); },
  // CINDY'S GOLDEN GRATITUDE is armed (owner 2026-11-14, R-DUOS-CINDY-01): her spoken line, `audio/heroes/cindy.gratitude.mp3`,
  // heard by Cindy and her teammate (once per arm on each screen: `versus/gratitudeVoice.ts`). A VOICE line, so it rides
  // the Hero Select fader. Silent if the clip is missing.
  cindyGratitude: () => { playSample('heroes/cindy.gratitude', 'heroSelect'); },
  // A token is summoned — a general "summon" pop (sourced `summon` clip; synth rising blip fallback) LAYERED
  // with the summoned token's own cards/<tokenId>.mp3 voiceline if present. Fires on battlecry summons
  // (recruit, from store.ts) and combat summons (deathrattles etc., from useCombatReplay.ts).
  summon: (tokenId?: string) => {
    if (summonClipAllowed('summon') && !playSample('summon', 'summon')) tone({ freq: 300, dur: 0.12, type: 'triangle', vol: 0.1, slideTo: 520, category: 'summon' });
    // Let the summon cue land first, THEN the summoned token's own voiceline (slight overlap is fine).
    if (tokenId && summonClipAllowed(`cards/${tokenId}`)) playSample(`cards/${tokenId}`, 'cardVoice', SUMMON_VOICE_LEAD);
  },
  // A Discover choice opens — the sourced "discover" clip; synth shimmer until it decodes / if absent.
  discover: () => {
    if (playSample('discover', 'discover')) return;
    chord([523, 784, 1046], { dur: 0.16, type: 'triangle', vol: 0.1, category: 'discover' }, 0.05);
  },
  // A choice is COMMITTED from any offer — a Discover pick, a Rune bought, a Choose One option (owner ask
  // 2026-08-19). Sourced `discover-select` clip; a soft synth confirm chord falls back until it decodes. Silent
  // when the option's press already played it (see `pickPress`).
  discoverSelect: () => {
    if (pickLatch.consume()) return;
    playPickSelect();
  },
  /** An offer's option was PRESSED: play the pick cue now, instead of the click thock, and arm the pick that
   *  follows to stay silent. Fired by Game.tsx's press listener for `[data-pick-sfx]` elements. */
  pickPress: () => {
    playPickSelect();
    pickLatch.arm();
  },
  // A friendly minion is GIVEN Taunt — the sourced "taunt" clip; synth thunk until it decodes / if absent.
  taunt: () => {
    if (playSample('taunt', 'taunt')) return;
    tone({ freq: 220, dur: 0.14, type: 'square', vol: 0.12, slideTo: 160, category: 'taunt' });
  },
  // A card is repositioned (warband / shop reorder) — the sourced "reordercard" clip; synth tick fallback.
  reorder: () => {
    if (playSample('reordercard', 'reorder')) return;
    tone({ freq: 440, dur: 0.05, type: 'square', vol: 0.07, category: 'reorder' });
  },
  // Tavern Up — the sourced "tavernupgrade" clip; synth rising triad fallback until it decodes / if absent.
  upgrade: () => {
    if (playSample('tavernupgrade', 'upgrade')) return;
    chord([392, 523, 659], { dur: 0.14, type: 'triangle', vol: 0.12, category: 'upgrade' }, 0.07);
  },
  /**
   * EQUIPPING — the metallic clang when a minion grants its Equipment (owner ask 2026-08-28).
   *
   * `delay` is passed straight to `playSample`, which schedules on the AUDIO clock rather than a timer — so
   * the clang stays locked to the visual it is timed against even when the main thread is busy. That is why
   * the tuner dials milliseconds here instead of the caller wrapping this in a `setTimeout`.
   *
   * Synth fallback is a short metallic ping, so the cue still reads if the clip has not decoded yet.
   */
  equipClang: (delay = 0) => {
    if (playSample('equipclang', 'eqEquipClang', delay / 1000)) return;
    tone({ freq: 2100, dur: 0.12, type: 'square', vol: 0.09, slideTo: 900, category: 'eqEquipClang' });
  },
  /**
   * USING an Equipment — the clip the Equipment itself names (`useSfxId`), so a new one brings its own sound
   * without touching this file. `delay` schedules on the audio clock, as `equipClang` does, so the cue stays
   * locked to the visual it is timed against.
   */
  /**
   * Picking a different Equipment from the selector rail (owner ask 2026-08-28). `vol` is the Equipment Slot
   * tuner's dial, applied ON TOP of the clip's category + per-clip gains rather than replacing them — so the
   * UI bus still governs it and the dial only decides how this one reads against the slot's other sounds.
   */
  equipmentSelect: (vol = 1) => {
    if (vol <= 0) return;
    if (playSample('equipmentselect', 'eqSelect', 0, ({ gain }) => { gain.gain.value *= vol; })) return;
    tone({ freq: 880, dur: 0.06, type: 'triangle', vol: 0.08 * vol, category: 'eqSelect' });
  },
  /**
   * The sheen sweeping the Equipment art when the slot's picture CHANGES (owner ask 2026-08-29). `vol` is the
   * Equipment Slot tuner's dial, multiplied on top of the clip's category + per-clip gains rather than
   * replacing them; `delay` schedules on the AUDIO clock so it cannot drift from the visual sweep.
   */
  equipmentSheen: (vol = 1, delay = 0) => {
    if (vol <= 0) return;
    if (playSample('equipmentsheen', 'eqSheen', Math.max(0, delay) / 1000, ({ gain }) => { gain.gain.value *= vol; })) return;
    tone({ freq: 1500, dur: 0.14, type: 'sine', vol: 0.06 * vol, slideTo: 2400, category: 'eqSheen' });
  },
  /**
   * THE RANKED GATE (owner 2026-10-12: "two gates slide in with a grinding motion and sound and slam shut ... they
   * shudder and open again"). The owner's recorded cues (`audio/gate*.mp3`), each on its own fader of the same
   * name. `delay` (ms) schedules on the audio clock. No synth stand-in: a late beep over a gate reads worse than
   * silence, and the sequence is visual-driven either way (the audio-never-blocks rule).
   */
  gate: (cue: GateCue, delay = 0, fade?: { atMs: number; overMs: number }): void => {
    // The press cues skip their files' silent lead-ins (`GATE_SLICE`; owner 2026-10-12: "there seems to be a slight
    // delay before i hear the sound").
    const delaySec = Math.max(0, delay) / 1000;
    playSample(GATE_CLIP[cue], `gate${cue}`, delaySec, fade && (({ src, gain }) => {
      // AN EARLY FADE (the build-up cue): from `atMs` into the clip its level eases away over about `overMs`, on
      // the audio clock, instead of running at full strength to the clip's own end. An exponential ease (a third
      // of `overMs` as its time constant is about -26 dB by the end), then the source is stopped.
      const a = ctx;
      if (!a) return;
      try {
        const from = a.currentTime + delaySec + Math.max(0, fade.atMs) / 1000;
        const over = Math.max(0.05, fade.overMs / 1000);
        gain.gain.setValueAtTime(gain.gain.value, from);
        gain.gain.setTargetAtTime(0.0001, from, over / 3);
        src.stop(from + over * 1.6);
      } catch { /* the fade is a nicety: the clip then simply plays out */ }
    }), GATE_SLICE[cue]);
  },
  /**
   * THE CRYSTAL'S HUM, on or off (see `GATE_HUM_LOOP`). On: the loop starts and fades up over `fadeMs`; a second
   * "on" while it plays does nothing. Off: it fades out over `fadeMs` and stops (the shatter passes a short fade,
   * so the hum is gone under the break). Like every cue it is silent while the bank is muted, the tab is hidden or
   * the clip is not decoded yet (it then only starts its load): a hum that came in late would be worse than none.
   */
  gateHum: (on: boolean, fadeMs = 180): void => {
    if (!on) { stopGateHum(fadeMs); return; }
    if (gateHumNodes) return;
    if (silentNow() || audioSuspended) return;
    const a = audio();
    if (!a || muted) return;
    const buf = buffers.get('gatehum');
    if (!buf) { loadSample('gatehum'); return; }
    const src = a.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.loopStart = GATE_HUM_LOOP.start;
    src.loopEnd = Math.min(GATE_HUM_LOOP.end, buf.duration);
    const g = a.createGain();
    const t = a.currentTime;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(effectiveGain(cfg, 'gatehum', 'gatehum'), t + Math.max(0.01, fadeMs / 1000));
    src.connect(g).connect(busInput(a, 'gatehum'));
    src.start(t, GATE_HUM_LOOP.start);
    gateHumNodes = { src, gain: g };
  },
  /** Fetch + decode the four gate cues NOW (the ranked confirmation calls this as it opens), so the first gate of a
   *  session is never silent: `playSample` on a clip that is not decoded yet only starts its load. */
  /** The falling gate's cues (`WIPE_GATE_LAYERS`): every layer of the moment at once. */
  wipeGate: (cue: WipeGateCue): void => { for (const l of WIPE_GATE_LAYERS[cue]) playWipeLayer(l); },
  /** The return trip's cues (`VISTA_TRIP_LAYERS`): every layer of the moment at once. */
  vistaTrip: (cue: VistaTripCue): void => { for (const l of VISTA_TRIP_LAYERS[cue]) playWipeLayer(l); },
  /** The pack shop trip's cues (`SHOP_TRIP_LAYERS`): the title's swish, and the woosh into the doorway. */
  shopTrip: (cue: 'title' | 'enter'): void => { for (const l of SHOP_TRIP_LAYERS[cue]) playWipeLayer(l); },
  /** Fetch + decode the falling gate's clips now (Recruit, on mount), so the first End Turn of a session is not silent. */
  warmWipeGate: (): void => {
    for (const ls of [...Object.values(WIPE_GATE_LAYERS), ...Object.values(VISTA_TRIP_LAYERS)]) for (const l of ls) loadSample(l.clip);
    // The crank's tail: its impulse AND its shared convolver(s), one per bus the crank layers play on, built once now
    // (R-PERF-SHARED-TAIL-REVERB-01) so no fight ever builds one as the gate lifts.
    if (LITE_ART) return; // no reverb on a phone (R-MOBILE-GAME-MEMORY-01)
    onAudioContextReady((a) => {
      // On idle time (R-PERF-SHOP-OPEN-01): Recruit mounts as a game opens its Shop, the busiest frame there is.
      const warmCrank = (): void => {
        reverbImpulse(a, WIPE_CRANK_REVERB_SEC, 0.55);
        for (const l of WIPE_GATE_LAYERS.crank) if (l.reverb) sharedTailReverb(a, busTarget(a, l.category ?? l.clip), WIPE_CRANK_REVERB_SEC, busInput(a, l.category ?? l.clip));
      };
      // The Ruby landing's tail too (R-PERF-SHARED-FX-REVERB-01): its 2.2 s convolver was built by the FIRST Ruby of a
      // session, mid-game (~6 ms of main thread at 96 kHz). Desktop builds it now, on idle time; a phone keeps the
      // lazy path (a convolver is ~70 MB there, and many runs never land a Ruby).
      if (!LITE_ART) {
        const warmRuby = (): void => {
          reverbImpulse(a, RUBY_REVERB_SEC, 0.55);
          sharedTailReverb(a, busTarget(a, 'gemapply'), RUBY_REVERB_SEC, busInput(a, 'gemapply'));
        };
        const ric = (globalThis as unknown as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
        if (typeof ric === 'function') { ric(warmCrank, { timeout: 2000 }); ric(warmRuby, { timeout: 5000 }); }
        else { setTimeout(warmCrank, 250); setTimeout(warmRuby, 500); }
      }
    });
  },
  /** `entry` false: a match under way, where a phone has let go of the entry-only cues (R-PHONE-AUDIO-ENTRY-01). */
  warmGate: (entry = true): void => { for (const clip of [...Object.values(GATE_CLIP), 'combatStart', 'gatehum', 'placelow']) if (entry || !LITE_ART || !ENTRY_CLIPS.includes(clip)) loadSample(clip); }, // + the End Turn cue "Yes" plays, the hum, and the end-of-match tone
  /**
   * THE PLACEMENT TONES (owner 2026-10-13): the sound of the result. 1st to 4th plays the gate's cinematic hit;
   * 5th to 8th his recorded tone (`audio/placelow.mp3`). One fader each. `delay` (ms) schedules on the audio
   * clock, so it can be set off behind the end-game gate's shut doors and land as they part (placementTone.ts).
   * Not a place: nothing plays. No synth stand-in.
   */
  placementTone: (placement: number, delay = 0): void => {
    const tone = placementTone(placement);
    // The hit's file opens on 49 ms of silence (`GATE_SLICE.intro`); skipped here as it is under the crystal.
    if (tone) playSample(tone.clip, tone.category, Math.max(0, delay) / 1000, undefined, tone.clip === GATE_CLIP.intro ? GATE_SLICE.intro : undefined);
  },
  /** The clip and fader a finishing place plays, or null (the tests' and placementTone.ts's read of the table). */
  placementToneOf: (placement: number): { clip: string; category: string } | null => placementTone(placement),
  /**
   * THE "GOOD LUCK" INTRO — the shine sweeping the words left to right (owner ask 2026-09-24: "it needs a sound
   * effect"). The Equipment art-sheen clip: the same light-across-gold sweep, already in the owner's mix.
   * `vol` is the Good Luck tuner's dial on top of the category gain; `delay` (ms) schedules on the AUDIO clock
   * so it lands with the WAAPI sweep. Returns a handle so a skip can silence it (null if nothing was queued).
   */
  goodLuckShine: (vol = 1, delay = 0, tail: TailOpts = NO_TAIL): SfxHandle | null => {
    if (vol <= 0) return null;
    // No synth stand-in: a late beep over the words reads worse than silence.
    return playTailedSample('equipmentsheen', 'goodLuckShine', vol, Math.max(0, delay) / 1000, tail);
  },
  /**
   * THE "GOOD LUCK" INTRO — the soft sparkle as the gold sparks burst. The owner's sparkle-whoosh clip, cut to
   * the same bright window the Stellar Lens FX plays (1.1 s to 2.0 s of the file), so only the glitter tail
   * rings, not the whoosh. Same `vol` / `delay` / handle contract as `goodLuckShine`.
   */
  goodLuckSpark: (vol = 1, delay = 0, tail: TailOpts = NO_TAIL): SfxHandle | null => {
    if (vol <= 0) return null;
    // The window ends at 2.0 s while the sparkle is still loud (about 10 dB under its peak), so without the
    // tail's fade + reverb it stops dead: the owner's "ends abruptly" (2026-09-24).
    return playTailedSample(GOOD_LUCK_SPARK_CLIP, 'goodLuckSpark', vol, Math.max(0, delay) / 1000, tail, { offset: 1.1, duration: 0.9 });
  },
  /**
   * The rune lock-in clang — the gold frame slamming shut on the chosen rune (owner ask 2026-08-29).
   *
   * `delay` schedules on the AUDIO clock rather than a `setTimeout`, so the clang cannot drift away from the
   * clamp it is supposed to be the sound of. That pairing is the whole point: this is not a generic
   * confirmation beep, it is the noise the frame makes on contact, and a sound that lands 40ms late reads as
   * a second event.
   */
  /**
   * THE ARRIVAL (owner ask 2026-08-31): the implosion that plays on the rune's BADGE once the ceremony has
   * faded and the board is back — the moment the rune becomes a thing you own rather than a thing you picked.
   *
   * Its own clip and its own fader, not a second use of `runeSelect`: that one is the clang of the frame
   * clamping shut mid-ceremony, and the two now play seconds apart on different parts of the screen.
   */
  runeSelectImplosion: (vol = 1, delay = 0) => {
    if (vol <= 0) return;
    if (playSample('runeselectimplosion', 'runeArrival', Math.max(0, delay) / 1000, ({ gain }) => { gain.gain.value *= vol; })) return;
    tone({ freq: 1180, dur: 0.22, type: 'sine', vol: 0.09 * vol, slideTo: 380, category: 'runeArrival' });
  },
  /**
   * THE DUOS TEAMMATE-READY DING (owner 2026-11-02: "can we layer this in, cut out the empty space of it first, then have
   * this louder than the other two sounds"): the owner's ding clip (`mateready.mp3`, trimmed to its strike and ring),
   * on its own fader, layered over the rune arrival and the thud when the teammate readies up (versus/mateReadySlam.ts).
   */
  mateReadyDing: (vol = 1, delay = 0) => {
    if (vol <= 0) return;
    if (playSample('mateready', 'mateready', Math.max(0, delay) / 1000, ({ gain }) => { gain.gain.value *= vol; })) return;
    tone({ freq: 1760, dur: 0.3, type: 'sine', vol: 0.1 * vol, slideTo: 1720, category: 'mateready' });
  },
  // ── THE DUOS BEATS (2026-11-10, owner: "make the beats much stronger for duos"). What each one plays is data in
  //    `audio/duosCues.ts` (the team motif, the clips, the timings); here they are only routed. Built from clips the
  //    bank already had plus the synth: no new audio files. Not heard by anyone yet; the levels are starting points.
  /** THE TAG-IN: the teammate's board flies in. `landMs`: when its last body lands (already speed-scaled). */
  duosTagIn: (side: DuosSide, lands: readonly number[]) => { playDuosCue(duosTagInCue(side, lands), 'duostag'); },
  /** The fly-in after a won fight: the same entrance, lighter. */
  duosFlyIn: (side: DuosSide, lands: readonly number[]) => { playDuosCue(duosFlyInCue(side, lands), 'duostag'); },
  /** A board has fallen (the beat before the hand-off). */
  duosBoardFallen: (side: DuosSide) => { playDuosCue(duosBoardFallenCue(side), 'duosfall'); },
  /** A pass leaves for the teammate. ONE voice: several sends on one beat (a board of gift effects) ring once. */
  duosPassSend: () => { if (duosCueGate('send', DUOS_PASS_GAP_MS)) playDuosCue(duosPassSendCue(), 'duospass'); },
  /** A pass arrives in my hand; the card forms `landMs` from now. One voice, as the send. */
  duosPassReceive: (landMs = 0) => { if (duosCueGate('receive', DUOS_PASS_GAP_MS)) playDuosCue(duosPassReceiveCue(landMs), 'duospass'); },
  /** Onto the teammate's screen (`true`) or back to mine. */
  duosViewSwap: (toMate: boolean) => { if (duosCueGate('swap', 90)) playDuosCue(duosViewSwapCue(toMate), 'duoscue'); },
  /** My teammate joined the party. */
  duosMateJoined: () => { if (duosCueGate('joined', 600)) playDuosCue(duosMateJoinedCue(), 'duoscue'); },
  /** Both teammates are locked in and the round is closing. */
  duosLockedIn: () => { if (duosCueGate('locked', 1500)) playDuosCue(duosLockedInCue(), 'duoscue'); },
  /** My team is out of the match: the end screen's low tone, and the motif falling under it. */
  duosTeamOut: () => {
    if (!duosCueGate('out', 2000)) return;
    sfx.placementTone(8);
    playDuosCue(duosTeamOutCue(), 'duoscue');
  },
  /** The team's final place (1 to 4) comes into view: the end screen's tone for that half of the table, and the motif. */
  duosTeamResult: (placement: number) => {
    if (!duosCueGate('result', 2000)) return;
    sfx.placementTone(duosPlacementToneAs(placement));
    playDuosCue(duosTeamResultCue(placement), 'duoscue');
  },
  runeSelect: (vol = 1, delay = 0) => {
    if (vol <= 0) return;
    if (playSample('runeselect', 'runeselect', Math.max(0, delay) / 1000, ({ gain }) => { gain.gain.value *= vol; })) return;
    tone({ freq: 620, dur: 0.16, type: 'triangle', vol: 0.1 * vol, slideTo: 940, category: 'runeselect' });
  },
  /**
   * The Auctioneer's Pulse landing on the minion it calls back (owner-authored clip, 2026-08-30).
   *
   * Hero-power specific rather than the generic `pulse`: the Pulse is a bespoke moment with its own authored
   * FX (`auctioneer-hp`), and a sound is half of what makes a hero power feel like that hero's.
   */
  auctioneerPower: (vol = 1) => {
    if (vol <= 0) return;
    if (playSample('auctioneerhp', 'auctioneerhp', 0, ({ gain }) => { gain.gain.value *= vol; })) return;
    tone({ freq: 480, dur: 0.2, type: 'triangle', vol: 0.1 * vol, slideTo: 760, category: 'auctioneerhp' });
  },
  equipmentUse: (clipId: string, delay = 0) => {
    // PER-CLIP category (owner ask 2026-08-31), so the desk shows one named fader per Equipment rather than a
    // single `equip` lump — `equipmentClipCategory` is the map, and an unlisted clip lands on `eqUseOther`,
    // which reads as a prompt to name it.
    const cat = equipmentClipCategory(clipId);
    if (playSample(clipId, cat, delay / 1000)) return;
    tone({ freq: 520, dur: 0.18, type: 'sine', vol: 0.1, slideTo: 300, category: cat });
  },
  // A CHAT MESSAGE pops in (owner 2026-11-09: the floraphonic "happy pop", trimmed to its 0.1 s, "randomize its pitch's
  // semitones, so multiple at once will have subtly different pops"): a random whole-semitone shift each play, never the
  // same shift twice running. A long lobby message pops once per bubble it shows as (`chatSpeech.noteChatSaid`). No
  // synth fallback: a missing clip is silent.
  chatPop: () => {
    let semi = CHAT_POP_SEMITONES[Math.floor(Math.random() * CHAT_POP_SEMITONES.length)]!;
    if (semi === lastChatPopSemi) semi = CHAT_POP_SEMITONES[(CHAT_POP_SEMITONES.indexOf(semi) + 1) % CHAT_POP_SEMITONES.length]!;
    lastChatPopSemi = semi;
    playSample('chatpop', 'chatpop', 0, (n) => { n.src.playbackRate.value = 2 ** (semi / 12); });
  },
  // An ACHIEVEMENT toast ducks in (owner 2026-11-20, R-ACH-TOAST-01): a short golden chime (audio/achievement.mp3, made
  // with ElevenLabs). A core clip, so it is decoded with the bank; a soft rising triad stands in until it is.
  achievement: () => {
    if (playSample('achievement', 'achievement')) return;
    chord([784, 988, 1175, 1568], { dur: 0.22, type: 'triangle', vol: 0.08, category: 'achievement' }, 0.07);
  },
  // THE SIDE PANEL CLOSES AND OPENS (owner 2026-12-11: "lets add a soft slide and \"lock in\" sound effect for the side bar sliding
  // out and into place"). The slide: one airy pass falling as the panel leaves (`outSec`), one rising as it comes back (`inSec`).
  panelSlide: (outSec: number, inSec: number) => {
    softWhoosh({ from: 1500, to: 480, dur: outSec, vol: 0.5, category: 'pulse' });
    softWhoosh({ from: 520, to: 1700, dur: inSec, vol: 0.55, delay: outSec, category: 'pulse' });
  },
  // The lock-in as it lands: a low soft thunk with a small bright latch on top.
  panelLock: () => {
    tone({ freq: 170, dur: 0.14, type: 'sine', vol: 0.05, slideTo: 72, category: 'pulse' });
    tone({ freq: 1250, dur: 0.05, type: 'triangle', vol: 0.011, slideTo: 820, category: 'pulse' });
    tone({ freq: 2100, dur: 0.07, type: 'sine', vol: 0.0075, slideTo: 1500, delay: 0.035, category: 'pulse' });
  },
  // Choosing a hero / pressing the hero-power button — the sourced "pulse" clip; synth ping fallback.
  pulse: () => {
    if (playSample('pulse', 'pulse')) return;
    tone({ freq: 1400, dur: 0.1, type: 'sine', vol: 0.12, slideTo: 1900, category: 'pulse' });
  },
  // A trigger medallion releases its energy pulse (an effect officially fired). DEDUPED: many units can
  // pulse on the same combat beat / EOT step — a short throttle collapses simultaneous calls into one
  // play so the audio never stacks. The sourced "triggerpulse" clip; soft synth swell fallback.
  triggerPulse: () => {
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (now - lastTriggerPulse < 70) return; // one play per ~frame of simultaneous pulses
    lastTriggerPulse = now;
    if (playSample('triggerpulse', 'triggerpulse')) return;
    tone({ freq: 660, dur: 0.16, type: 'triangle', vol: 0.11, slideTo: 1180, category: 'triggerpulse' });
  },
  // A trigger medallion GLOWS (progress only — a multi-turn cadence card ticked toward firing but didn't
  // release, e.g. Frontdrake's per-turn countdown). DEDUPED like triggerPulse: many units can tick on the
  // same EOT step, so a short throttle collapses simultaneous calls into one play. Sourced "triggerglow"
  // clip; soft synth tick fallback.
  triggerGlow: () => {
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (now - lastTriggerGlow < 70) return; // one play per ~frame of simultaneous glows
    lastTriggerGlow = now;
    if (playSample('triggerglow', 'triggerglow')) return;
    tone({ freq: 520, dur: 0.12, type: 'triangle', vol: 0.08, slideTo: 760, category: 'triggerglow' });
  },
  // A mouse click on the empty board (the table surface, not a card/control) — a short tactile "thock".
  // Sourced "clickthock" clip; soft synth tick fallback until it decodes / if absent.
  clickThock: () => {
    if (playSample('clickthock', 'clickthock')) return;
    tone({ freq: 180, dur: 0.05, type: 'square', vol: 0.07, slideTo: 120, category: 'clickthock' });
  },
  // Pressing any card — shop, hand, or board — a soft "card touch". Sourced "cardtouch" clip; soft synth
  // tick fallback until it decodes / if absent.
  cardTouch: () => {
    if (playSample('cardtouch', 'cardtouch')) return;
    tone({ freq: 330, dur: 0.05, type: 'sine', vol: 0.07, slideTo: 260, category: 'cardtouch' });
  },
  // Hovering an interactive UI element — menu buttons, hero-select cards, Discover options (wired via a single
  // delegated pointerover listener in Game.tsx, which excludes the in-game shop/combat HUD controls). Sourced
  // "uihover" clip; soft synth blip fallback until it decodes / if absent. NOT time-throttled — the listener's
  // per-target enter dedupe already collapses repeats on the same element, so each element you pass over ticks
  // exactly once (a fast sweep across a row fires each one, which is the responsive feel we want).
  uiHover: () => {
    if (playSample('uihover', 'uihover')) return;
    tone({ freq: 1250, dur: 0.035, type: 'sine', vol: 0.05, slideTo: 1600, category: 'uihover' });
  },
  // A Divine Shield is DESTROYED in combat (the bubble cracks + shatters) — the sourced clip; synth crash
  // fallback. DEDUPED: a single beat can break several shields (Cleave / simultaneous), so a short throttle
  // collapses them into one play.
  shieldBreak: () => {
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (now - lastShieldBreak < 60) return;
    lastShieldBreak = now;
    if (playSample('divineshieldbreak', 'divineshieldbreak')) return;
    tone({ freq: 900, dur: 0.18, type: 'square', vol: 0.12, slideTo: 200, category: 'divineshieldbreak' });
  },
  /** A WARD BURSTS (R-FX-WARD-SNAP-01): glass pops, layered. One per beat, however many burst on it. */
  wardBreak: () => {
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (now - lastShieldBreak < 60) return;
    if (playWardMix(WARD_MIXES[WARD_MIX].break, 'divineshieldbreak', 1, 1, 0)) lastShieldBreak = now;
    else sfx.shieldBreak();
  },
  /** A Resilient Ward loses its orange layer: a lighter break. */
  wardCrack: () => {
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (now - lastShieldBreak < 60) return;
    if (playWardMix(WARD_MIXES[WARD_MIX].crack, 'divineshieldbreak', 1, 1, 0)) lastShieldBreak = now;
    else sfx.shieldBreak();
  },
  /** A WARD ARRIVES, on its effect's clock: the light lands, then the shield snaps down into place. A group rings once, or twice
   *  when one minion gave them. Returns a stop for whatever has not sounded yet. */
  wardGain: (o: { given?: boolean; own?: boolean; resilient?: boolean; speed?: number; delay?: number } = {}): (() => void) => {
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (now - wardGroupAt > WARD_GROUP_MS) { wardGroupAt = now; wardGroupN = 0; }
    const level = wardGroupLevel(wardGroupN++, o.given === true);
    const queued: Array<() => void> = [];
    if (level > 0 && !playWardMix(o.own ? WARD_MIXES[WARD_MIX].own : WARD_MIXES[WARD_MIX].gain(o.given === true, o.resilient === true, level < 1), 'shield', level, o.speed ?? 1, o.delay ?? 0, queued) && level === 1) sfx.shield();
    return () => { for (const stop of queued) stop(); };
  },
  /** The shots that carry a Ward leave their giver `delay` ms from now. */
  wardWhoosh: (speed = 1, delay = 0) => {
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (now - wardWhooshAt > WARD_GROUP_MS) { wardWhooshAt = now; wardWhooshN = 0; }
    const level = wardGroupLevel(wardWhooshN++, true);
    if (level > 0) playWardMix(WARD_MIXES[WARD_MIX].whoosh, 'shield', level, speed, delay);
  },
  /**
   * A RUBY lands on a minion — one play per gem, so the ear carries the same count the eye does. A gilded
   * Frenzied Excavator is a cascade of 2-stacks (see docs/fx-vocabulary.md) and must SOUND like two per unit.
   *
   * Throttled at 20ms, not the 60ms `shieldBreak` uses: 60 would swallow the second hit of a stack, since the
   * stack `beat` is itself 60. This floor only collapses gems that land in the SAME frame, which is never a
   * count the player could have heard anyway.
   */
  gemApply: () => {
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (now - lastGemApply < 20) return;
    lastGemApply = now;
    // Three layered clips (owner 2026-11-10): BREAK + TONE + DING, all on the `gemapply` fader, each with its own
    // channel fader in the SFX Mixer so the blend can be tuned by ear. Every play gets an echoey reverb tail and a
    // random pitch (one shared shift for all three layers, so the blend stays in tune with itself).
    const rate = 2 ** (randomRubySemitones() / 12);
    const tail: TailOpts = { fadeOutMs: 0, reverbMix: RUBY_REVERB_MIX, reverbSec: RUBY_REVERB_SEC };
    const hit = (['rubybreak', 'rubytone', 'rubyding'] as const).map((c) => playTailedSample(c, 'gemapply', 1, 0, tail, undefined, rate));
    if (hit.some(Boolean)) return;
    tone({ freq: 1180, dur: 0.1, type: 'triangle', vol: 0.09, slideTo: 1560, category: 'gemapply' });
  },
  // YOUR RUBIES GOT STRONGER (owner 2026-11-10: "we will use one of these four sounds at random whenever gems are
  // upgraded alongside this woosh sound"): the whoosh plus ONE of the four pickaxe strikes, picked at random, on the
  // `rubypower` fader (each clip has its own channel fader in the Mixer). Throttled so a burst of procs is one hit.
  rubyPower: () => {
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (now - lastRubyPower < 60) return;
    lastRubyPower = now;
    playSample('rubywhoosh', 'rubypower');
    playSample(pickVariant('rubystrike'), 'rubypower');
  },
  // The two halves on their own, so the cue can start the whoosh AHEAD of the hit (owner 2026-11-11). Each has its
  // own throttle: a burst of procs is one whoosh and one strike.
  rubyWhoosh: () => {
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (now - lastRubyWhoosh < 60) return;
    lastRubyWhoosh = now;
    playSample('rubywhoosh', 'rubypower');
  },
  rubyStrike: () => {
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (now - lastRubyStrike < 60) return;
    lastRubyStrike = now;
    playSample(pickVariant('rubystrike'), 'rubypower');
  },
  // A Reborn aura SHATTERS in combat (the unit dies + its spirit releases). Deduped like shieldBreak.
  rebornShatter: () => {
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (now - lastRebornShatter < 60) return;
    lastRebornShatter = now;
    if (playSample('rebornshatter', 'rebornshatter', 0, (n) => { n.gain.gain.value *= RISE_LEVEL.shatter; })) return;
    tone({ freq: 520, dur: 0.22, type: 'sine', vol: 0.11, slideTo: 160, category: 'rebornshatter' });
  },
  // A Reborn unit RE-FORMS (the rebirth/resummon). Its own clip, distinct from the generic summon. Deduped.
  rebornSummon: () => {
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (now - lastRebornSummon < 60) return;
    lastRebornSummon = now;
    if (playSample('rebornsummon', 'rebornsummon', 0, (n) => { n.gain.gain.value *= RISE_LEVEL.summon; })) return;
    tone({ freq: 300, dur: 0.26, type: 'sine', vol: 0.12, slideTo: 620, category: 'rebornsummon' });
  },
  /** The slam under a Rise's return, loudest `inMs` of real time from now. Bodies that return together share one. */
  riseSlam: (inMs: number): SfxHandle | null => {
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (Math.abs(now + inMs - lastRiseSlam) < 120) return null;
    lastRiseSlam = now + inMs;
    return playCut(RISE_SLAM, inMs, 1);
  },
  /** EXECUTE (R-FX-EXECUTE-THROUGH-01), both mixes in `executeFx/executeSound.ts`: given (from the light leaving), and the kill, whose hit is
   *  `leadMs` (at 1x) from now. Several at once ring once. */
  executeGain: (speed = 1): SfxHandle | null => {
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (now - lastExecuteGain < 60) return null;
    lastExecuteGain = now;
    return playCut(EXECUTE_GAIN_MIX, 0, speed);
  },
  executeKill: (leadMs: number, speed = 1): SfxHandle | null => playCut(EXECUTE_KILL_MIX, leadMs, speed),
  warmExecute: (): void => { if (!LITE_ART) for (const c of [...EXECUTE_GAIN_MIX, ...EXECUTE_KILL_MIX]) loadSample(c[1]); },
  /** REBIRTH (R-REBIRTH-FX-01, `rebirthReturn/rebirthSound.ts`): it catches fire as it dies, and its return, landing `leadMs` (at 1x) from now.
   *  Several at once ring once. */
  rebirthBurn: (speed = 1): SfxHandle | null => {
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (now - lastRebirthBurn < 120) return null;
    lastRebirthBurn = now;
    return playCut(REBIRTH_BURN, 0, speed);
  },
  rebirthBack: (leadMs: number, speed = 1): SfxHandle | null => {
    const lands = (typeof performance !== 'undefined' ? performance.now() : 0) + leadMs / speed;
    if (Math.abs(lands - lastRebirthBack) < 120) return null;
    lastRebirthBack = lands;
    return playCut(REBIRTH_BACK, leadMs, speed);
  },
  warmRebirth: (): void => { if (!LITE_ART) for (const c of [...REBIRTH_BURN, ...REBIRTH_BACK]) loadSample(c[1]); },
  warmRiseSlam: (): void => { if (!LITE_ART) for (const c of RISE_SLAM) loadSample(c[1]); },
  /** The two souls that bring a Rise, as they leave and as they land. `index`: which of several at once. */
  riseGiven: (part: 'leave' | 'land', index: number, speed: number): void => {
    for (const [at, clip, gain, rate] of RISE_GIVEN_MIX[part]) playFxSound(clip, { gain: gain * (index > 0 ? RISE_GIVEN_LATER : 1), rate, delayMs: at / speed });
  },
  warmRiseGiven: (): void => { if (!LITE_ART) for (const c of [...RISE_GIVEN_MIX.leave, ...RISE_GIVEN_MIX.land]) loadSample(c[1]); },
  // A Deathrattle skull SHATTERS into bone (the pixiFx.deathrattle burst) — the sourced "skullburst" clip;
  // synth magic-burst fallback until it decodes. DEDUPED: several Deathrattle units can burst near-together,
  // so a short throttle collapses simultaneous shatters into one play.
  skullBurst: () => {
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (now - lastSkullBurst < 60) return;
    lastSkullBurst = now;
    if (playSample('skullburst', 'skullburst')) return;
    tone({ freq: 900, dur: 0.18, type: 'sawtooth', vol: 0.12, slideTo: 200, category: 'skullburst' });
    tone({ freq: 1400, dur: 0.14, type: 'triangle', vol: 0.07, delay: 0.02, slideTo: 500, category: 'skullburst' });
  },
  // SILENT (owner 2026-11-06: "theres this default "click" sound ... i want to remove it, but dont remove the thocky click"):
  // the synthesized square-wave beep that menu controls played on top of the delegated press thock (Game.tsx). The press
  // still thocks; the call sites stay so a future cue can be wired here in one place.
  tick: () => {},
  // The end-of-turn CHARGE GLYPH starts charging (20s left, or turn start on short early waves) — fires once per
  // turn when the glyph lights. The sourced "turncharge" clip; synth rising-hum fallback until it decodes / if
  // absent. Drop the clip at `packages/ui/src/audio/turncharge.mp3`.
  // The UNDEAD AURA SURGE — the owner's `undead aura buff.mp3` (`audio/undeadaurabuff.mp3`), fired beside the
  // `undead-aura-buff` FX on every rise of the run-wide Undead Aura, shop and combat alike. Exclusive: while one
  // instance is still playing, further rises are silent (no overlap, no restart). No synth fallback — the surge
  // is an authored cue, and a placeholder tone under the authored FX would read as a different effect.
  // The SPIRIT TENDRIL — the owner's `spirit tendril.mp3` (`audio/spirittendril.mp3`), one cue PER MINION HIT by a
  // Spirit's buff ribbon (owner 2026-09-17: "this SHOULD play for each minion hit with a buff"). Fired from the one
  // shared buff-other path (`fireBuffFx`) so shop, Start / End of Turn beats and combat all play it; scheduled to
  // land WITH the ribbon (`delayMs` = the ribbon's travel time). Deliberately allowed to overlap — a board-wide
  // Spirit buff is several hits, and each one sounds. No synth fallback (an authored cue).
  spiritTendril: (delayMs = 0) => { playSample('spirittendril', 'buff', Math.max(0, delayMs) / 1000); },
  // The GAMBLE DIE — the owner's `GambleSFX.mp3` (`audio/gamblesfx.mp3`), fired the moment a die LAUNCHES: the
  // Gambler's power roll on the button and the Gamble spell's throw across the table both use it (one shared
  // `DiceRoll`, one shared cue). Once per roll; the landing keeps its `onLand` hook for a future clip. No synth
  // fallback — an authored cue.
  gamble: () => { playSample('gamblesfx', 'gamble'); },
  undeadAura: () => {
    // Overlap is allowed (owner 2026-09-18: a rise every 0.3 s should stack); only a burst of triggers inside the
    // same few frames collapses to one sound — `undeadAuraSfxGapMs` in the Buff tuner (default 120 ms).
    const now = performance.now();
    if (now - undeadAuraLastAt < getBuffFxConfig().undeadAuraSfxGapMs) return;
    undeadAuraLastAt = now;
    playSample('undeadaurabuff', 'buff');
  },
  /** `offsetSec` = how far into the build to start: the seconds of the charge window already gone, so the build
   *  stays locked to the shop clock across a hold / resume or a mid-window light (R-TIMER-SYNC-01). A mid-clip
   *  start fades in over a few ms so it never clicks. */
  turnCharge: (offsetSec = 0) => {
    stopTurnCharge(80); // never stack: quickly cut any build still ringing from a prior turn before the new one
    const at = Math.max(0, offsetSec);
    const len = buffers.seconds('turncharge');
    if (at > 0 && len > 0 && at >= len) return; // already past the end of the build: nothing left to play
    const slice = at > 0 && len > 0 ? { offset: at, duration: len - at } : undefined;
    if (playSample('turncharge', 'turncharge', 0, (n) => {
      turnChargeNodes = n;
      n.src.onended = () => { if (turnChargeNodes?.src === n.src) turnChargeNodes = null; }; // clear on natural end
      if (slice) {
        const t = n.src.context.currentTime;
        const level = n.gain.gain.value;
        n.gain.gain.setValueAtTime(0.0001, t);
        n.gain.gain.linearRampToValueAtTime(level, t + TURN_CHARGE_RESUME_FADE_S);
      }
    }, slice)) return;
    if (at === 0) tone({ freq: 150, dur: 0.7, type: 'sawtooth', vol: 0.1, slideTo: 480, category: 'turncharge' });
  },
  /** THE FINAL COUNTDOWN TICK (owner ask 2026-10-07: "a big clock tick sound happens on each second, essentially
   *  signaling FIVE, FOUR, THREE, TWO, ONE"). Fired by the shop clock's own tick as it reaches 5, 4, 3, 2 and 1, so
   *  a held clock holds the count too; the end-of-turn explosion still owns 0:00. `n` is the second just reached:
   *  each tick BUILDS (louder from FIVE to ONE, see `TURN_TICK_BUILD`). Each second has its OWN tick, sliced from the
   *  owner's clock recording: `audio/turntick-5.wav` for FIVE … `turntick-1.wav` for ONE, each trimmed to start on
   *  its attack so it lands exactly on the second. A synth tock stands in while a clip decodes. */
  turnTick: (n: number) => {
    const { vol, rate } = turnTickLevel(n);
    if (playTailedSample(turnTickClip(n), 'turntick', vol, 0, NO_TAIL, undefined, rate)) return;
    tone({ freq: 880 * rate, dur: 0.09, type: 'triangle', vol: 0.2 * vol, slideTo: 420 * rate, category: 'turntick' });
  },
  /** THE CRYSTAL FUSE APPEARS (owner 2026-10-27: "a sound effect when the gem first emerges ... nothing crazy"; then
   *  his own pick, a magic twinkle, `audio/fuseappear.mp3`), on its own `fuseappear` fader. Lands with the appear
   *  flash and sparkles; the charge build still starts at 0:20. */
  fuseAppear: () => {
    if (playSample('fuseappear', 'fuseappear')) return;
    tone({ freq: 1500, dur: 0.14, type: 'sine', vol: 0.05, slideTo: 2400, category: 'fuseappear' });
  },
  /** Start fetching the tick clip ahead of the count, so FIVE never falls back to the synth on a cold bank. */
  warmTurnTick: () => { for (let n = 1; n <= 5; n++) loadSample(turnTickClip(n)); },
  /** THE LOBBY REVEAL (2026-10-31): decode its clips while the launch curtain covers the run build, so the first lock's thud is never late. */
  warmClips: (names: readonly string[]): void => { for (const n of names) loadSample(n); },
  // The turn timer hits ZERO — the last instant the shop is usable (actions lock); syncs with the charge glyph's
  // completion flash. A heavier "end-turn explosion" than the charge build. Sourced "turnexplosion" clip; synth
  // boom fallback until it decodes. Drop the clip at `packages/ui/src/audio/turnexplosion.mp3`.
  turnExplode: () => {
    if (playSample('turnexplosion', 'turnexplosion')) return;
    tone({ freq: 90, dur: 0.5, type: 'sawtooth', vol: 0.16, slideTo: 40, category: 'turnexplosion' });
  },
  // End Turn → Face the Omen — the sourced "combatStart" clip; synth low sawtooth down-slide fallback.
  combatStart: () => {
    if (playSample('combatStart', 'combatStart')) return;
    tone({ freq: 200, dur: 0.45, type: 'sawtooth', vol: 0.16, slideTo: 90, category: 'combatStart' });
  },
  // A unit begins its attack — the wind-up. Sourced "windup" clip; synth sawtooth blip fallback until it decodes
  // / if absent. Fired at the start of every attack event (see choreo/channels/sfx.ts).
  attack: () => {
    if (playSample('windup', 'attack')) return;
    tone({ freq: 320, dur: 0.08, type: 'sawtooth', vol: 0.1, slideTo: 130, category: 'attack' });
  },
  // A Start-of-Combat effect firing (Ember Whelp's scorch, Blaster, etc.) — a magic "zap", distinct from the
  // physical smack so SC damage doesn't read as a melee hit. REUSES the `pulse` sourced clip, but on its own
  // `cast` category (combat bus) so it can be leveled independently of the hero-power pulse; synth zap fallback
  // until it decodes / if absent.
  cast: () => {
    if (playSample('pulse', 'cast')) return;
    tone({ freq: 1040, dur: 0.14, type: 'sawtooth', vol: 0.085, slideTo: 360, category: 'cast' });
    tone({ freq: 1500, dur: 0.1, type: 'triangle', vol: 0.05, delay: 0.02, slideTo: 900, category: 'cast' });
  },
  // Impact in combat — one of the sourced strike clips (`smack1`…`smackN`) at random so repeated hits don't
  // sound identical; synth thud until they decode. Fired frame-accurately from the lunge's GSAP timeline
  // (see playAttackLunge) so it lands on contact.
  hit: () => {
    if (playSample(pickVariant('smack'), 'smack')) return;
    tone({ freq: 170, dur: 0.12, type: 'square', vol: 0.15, slideTo: 80, category: 'smack' });
  },
  // FLURRY (W) — a windfury attacker's wind cues, layered OVER the normal attack on EVERY swing (both hits):
  // `flurryLunge` fires just after the wind-up ends (the gust as the strike launches; from the lunge channel),
  // and `flurryHit` fires alongside the smack when a hit lands. Sourced clips (no synth fallback — they're
  // additive flavour, not load-bearing, so silence until decode is fine). Own categories on the combat bus.
  flurryLunge: () => { playSample('flurrylunge', 'flurrylunge'); },
  flurryHit: () => { playSample('flurryhit', 'flurryhit'); },
  // CLEAVE (C) — the rake landing. Layered OVER the smack (the hit is still a hit), fired from the impact
  // channel alongside the gash. Sourced clip, no synth fallback: it's flavour on top of a sound that
  // already plays, so silence until it decodes is fine. Own category on the combat bus.
  // NB the SAMPLE is `cleave2` while the CATEGORY stays `cleave` — the category is the mixer channel and is
  // referenced in audio/config.ts, so swapping the take must not rename it or the level/bus wiring is lost.
  cleave: () => { playSample('cleave2', 'cleave'); },
  // A CRITICAL STRIKE lands (Commander Impala's CR keyword — this swing dealt DOUBLE damage). REPLACES the smack
  // with its own clip so the doubled hit reads distinctly; sourced "crit" clip, synth crack fallback until it
  // decodes / if absent. Fired in place of `hit` from the impact channel when the attack event is a crit.
  critHit: () => {
    if (playSample('crit', 'crit')) return;
    tone({ freq: 240, dur: 0.16, type: 'square', vol: 0.18, slideTo: 90, category: 'crit' });
  },
  // A unit DIES in combat — the sourced "death" clip; synth low sine-drop fallback until it decodes / if absent.
  // Fired from the combat SFX channel on a real (non-Rise) death; the unit's own cards/<id>.death.mp3 voiceline
  // still layers over this.
  death: () => {
    if (playSample('death', 'death')) return;
    tone({ freq: 130, dur: 0.26, type: 'sine', vol: 0.2, slideTo: 48, category: 'death' });
  },
  // A unit GAINS a Ward / Divine Shield during combat (the protective bubble pops onto it) — the sourced
  // "shieldgain" clip; synth rising-sine chime fallback. Counterpart to shieldBreak. Fired on `shieldUp` events
  // (Start-of-Combat grants, Avenge shields, Ward transfers, Mech grants) from the combat SFX channel.
  shield: () => {
    if (playSample('shieldgain', 'shield')) return;
    tone({ freq: 760, dur: 0.18, type: 'sine', vol: 0.11, slideTo: 1300, category: 'shield' });
  },
  // Fel Spikes' Echo LAUNCHES its spike volley (the projectile pixi fires) — ONE cue per volley, however many
  // targets it sprays at once. Fired the instant the volley launches (see `scheduleEchoVolleys`). Sourced
  // "fel-spike-echo" clip; synth descending zap fallback until it decodes / if absent.
  felSpikeEcho: () => {
    if (playSample('fel-spike-echo', 'felSpikeEcho')) return;
    tone({ freq: 320, dur: 0.16, type: 'sawtooth', vol: 0.12, slideTo: 90, category: 'felSpikeEcho' });
  },
  // Fel Spikes' Echo volley CONNECTS — ONE cue per volley as its spikes land, played only when the volley
  // actually dealt damage (a number fired); see `scheduleEchoVolleys`. Sourced "fel-spike-echo-land" clip; synth
  // tick fallback.
  felSpikeEchoLand: () => {
    if (playSample('fel-spike-echo-land', 'felSpikeEchoLand')) return;
    tone({ freq: 200, dur: 0.09, type: 'square', vol: 0.08, slideTo: 70, category: 'felSpikeEchoLand' });
  },
  buff: () => {
    tone({ freq: 480, dur: 0.09, type: 'triangle', vol: 0.12, category: 'buff' });
    tone({ freq: 720, dur: 0.12, type: 'triangle', vol: 0.1, delay: 0.06, category: 'buff' });
  },
  // Soulsman's Avenge raises your max Gold — REUSES the sell clip (one of sell1–selN at random) per owner
  // request, on its own `maxgold` category (combat bus) so it levels independently of the shop sell; synth rising
  // coin-shimmer fallback until it decodes / if absent.
  maxGold: () => {
    if (playSample(pickVariant('sell'), 'maxgold')) return;
    chord([784, 1046, 1318, 1568], { dur: 0.11, type: 'triangle', vol: 0.1, category: 'maxgold' }, 0.045);
  },
  // You make a triple (3 copies → a golden) — the sourced "triplereward" clip; synth rising arpeggio fallback.
  triple: () => {
    if (playSample('triplereward', 'triple')) return;
    chord([523, 659, 784, 1046], { dur: 0.13, type: 'triangle', vol: 0.12, category: 'triple' }, 0.06);
  },
  // The round WON / LOST verdict chimes (`win` / `lose`) were REMOVED 2026-09-23 (owner ask, with the lobby
  // background music): the replay's end plays no sting; the music runs through the verdict uninterrupted.
  // ── MEDAL RANK cues (post-game rank screen, 2026-09-20) — four MODEST cues on the `rank` fader: the bar
  //    starting to move, the promotion gate unlocking, a division promotion, a medal promotion. Each tries an
  //    authored clip first (`rankprogress` / `rankgate` / `rankpromote` / `rankmedal`, none committed yet) and
  //    falls back to a short synth so the screen is never silent. A demotion plays only the progress cue (the
  //    blueprint: factual, no punitive spectacle).
  rankProgress: () => {
    if (playSample('rankprogress', 'rank')) return;
    tone({ freq: 420, dur: 0.16, type: 'triangle', vol: 0.07, slideTo: 620, category: 'rank' });
  },
  rankGate: () => {
    if (playSample('rankgate', 'rank')) return;
    chord([659, 988], { dur: 0.22, type: 'triangle', vol: 0.1, category: 'rank' }, 0.09);
  },
  rankPromote: () => {
    if (playSample('rankpromote', 'rank')) return;
    chord([523, 659, 784], { dur: 0.24, type: 'triangle', vol: 0.11, category: 'rank' }, 0.08);
  },
  rankMedal: () => {
    if (playSample('rankmedal', 'rank')) return;
    chord([523, 659, 784, 1046, 1318], { dur: 0.3, type: 'triangle', vol: 0.12, category: 'rank' }, 0.09);
  },
} as const;

// --- Dev SFX mixer bridge (DEV only). SfxMixer.tsx still edits per-CATEGORY gains through these until it's
//     rewritten (T4) to drive the full audioConfig (buses + limiter). Bridged onto `cfg.categories` here so the
//     existing mixer keeps working; changes persist the whole config. ---
/** The category keys, in mixer order. */
export const SFX_KEYS = Object.keys(DEFAULT_AUDIO_CONFIG.categories);
export function getSampleVolumes(): Record<string, number> {
  return Object.fromEntries(Object.entries(cfg.categories).map(([k, c]) => [k, c.gain]));
}
export function setSampleVolume(key: string, v: number): void {
  const prev = cfg.categories[key] ?? { bus: 'ui' as BusName, gain: 0.6 };
  cfg.categories[key] = { ...prev, gain: Math.min(1, Math.max(0, v)) };
  persistConfig();
}

/** Play a sourced clip by its category key (for the dev SFX mixer's preview button). */
const SFX_PREVIEW: Record<string, () => void> = {
  buy: sfx.buy, sell: sfx.sell, smack: sfx.hit, crit: sfx.critHit, attack: sfx.attack, death: sfx.death, shield: sfx.shield, triple: sfx.triple, cast: sfx.cast, maxgold: sfx.maxGold, cardlanding: sfx.play, shopdeal: () => sfx.shopDealTick(), castspell: sfx.castSpell,
  discover: sfx.discover, discoverSelect: sfx.discoverSelect, taunt: sfx.taunt, reorder: sfx.reorder, deny: sfx.deny, freeze: sfx.freeze,
  unfreeze: sfx.unfreeze, pulse: sfx.pulse, triggerpulse: sfx.triggerPulse, triggerglow: sfx.triggerGlow, clickthock: sfx.clickThock, cardtouch: sfx.cardTouch, gemapply: sfx.gemApply, rubypower: sfx.rubyPower, divineshieldbreak: sfx.shieldBreak, rebornshatter: sfx.rebornShatter, rebornsummon: sfx.rebornSummon, skullburst: sfx.skullBurst, inspect: sfx.inspect, upgrade: sfx.upgrade, roll: sfx.roll,
  uihover: sfx.uiHover, chatpop: sfx.chatPop, achievement: sfx.achievement,
  // Equipment — each preview plays the clip its fader actually governs.
  eqEquipClang: () => sfx.equipClang(),
  eqSelect: () => sfx.equipmentSelect(),
  eqSheen: () => sfx.equipmentSheen(),
  eqUseBloodpot: () => sfx.equipmentUse('bloodpot'),
  eqUseTitanHammer: () => sfx.equipmentUse('titanhammer'),
  eqUseBlastPump: () => sfx.equipmentUse('blastpump'),
  eqUsePrismaticPick: () => sfx.equipmentUse('prismaticpick'),
  eqUseDuelingRubettas: () => sfx.equipmentUse('duelingrubettas'),
  eqUseThymepiece: () => sfx.equipmentUse('thymepiece'),
  eqUseDeathfibrillator: () => sfx.equipmentUse('deathfibrillator'),
  runeArrival: () => sfx.runeSelectImplosion(),
  duostag: () => sfx.duosTagIn('player', [240, 290, 340, 390]), duosfall: () => sfx.duosBoardFallen('player'),
  duospass: () => sfx.duosPassReceive(360), duoscue: () => sfx.duosMateJoined(),
  goodLuckShine: () => { sfx.goodLuckShine(1, 0, goodLuckTail(getGoodLuckIntroConfig(), 'shine')); },
  goodLuckSpark: () => { sfx.goodLuckSpark(1, 0, goodLuckTail(getGoodLuckIntroConfig(), 'spark')); },
  vistawhoosh: () => playWipeLayer(VISTA_TRIP_LAYERS.arrive[0]!), vistashimmer: () => playWipeLayer({ ...VISTA_TRIP_LAYERS.arrive[1]!, delay: 0 }),
  vistaportal: () => playWipeLayer(VISTA_TRIP_LAYERS.portal[0]!), vistadive: () => playWipeLayer(VISTA_TRIP_LAYERS.portal[1]!),
  vistasparkle: () => playWipeLayer(VISTA_TRIP_LAYERS.dive[0]!),
  vistawoosh: () => playWipeLayer(VISTA_TRIP_LAYERS.portal[2]!), vistaspell: () => playWipeLayer(VISTA_TRIP_LAYERS.dive[1]!),
  vistatitle: () => playWipeLayer(VISTA_TRIP_LAYERS.title[0]!),
  wipedrop: () => sfx.wipeGate('drop'), wipethudwood: () => playWipeLayer(WIPE_GATE_LAYERS.impact[0]!), wipethudground: () => playWipeLayer(WIPE_GATE_LAYERS.impact[1]!),
  wipethudheavy: () => playWipeLayer(WIPE_GATE_LAYERS.impact[2]!), wipethudgrit: () => playWipeLayer(WIPE_GATE_LAYERS.impact[3]!), wipeposter: () => playWipeLayer(WIPE_GATE_LAYERS.impact[4]!),
  wipecrank: () => playWipeLayer(WIPE_GATE_LAYERS.crank[0]!), wipegears: () => playWipeLayer(WIPE_GATE_LAYERS.crank[1]!), wipegroan: () => playWipeLayer(WIPE_GATE_LAYERS.crank[2]!), wipegateopen: () => playWipeLayer(WIPE_GATE_LAYERS.crank[3]!),
  gateclose: () => sfx.gate('close'), gateslam: () => sfx.gate('slam'), gaterattle: () => sfx.gate('rattle'), gateopen: () => sfx.gate('open'), gateintro: () => sfx.gate('intro'), gateform: () => sfx.gate('form'), gateshatter: () => sfx.gate('shatter'),
  gatehum: () => { sfx.gateHum(true); window.setTimeout(() => sfx.gateHum(false), 2600); },
  placelow: () => sfx.placementTone(8), placehigh: () => sfx.placementTone(1),
  felSpikeEcho: sfx.felSpikeEcho, felSpikeEchoLand: sfx.felSpikeEchoLand,
  combatStart: sfx.combatStart,
  // cardVoice is per-card; preview plays whichever card clip is present (first one found), or nothing.
  cardVoice: () => {
    const first = Object.keys(SAMPLE_URLS).map(sampleName).find((n) => n.startsWith('cards/') && !n.endsWith('.effect') && !n.endsWith('.death'));
    if (first) playSample(first, 'cardVoice');
  },
  // The per-card / per-hero categories are keyed by id at call time; the mixer preview plays whichever clip of
  // that category is present in the tree (first found), or nothing if none has been recorded yet.
  cardEffect: () => {
    const first = Object.keys(SAMPLE_URLS).map(sampleName).find((n) => n.startsWith('cards/') && n.endsWith('.effect'));
    if (first) playSample(first, 'cardEffect');
  },
  cardDeath: () => {
    const first = Object.keys(SAMPLE_URLS).map(sampleName).find((n) => n.startsWith('cards/') && n.endsWith('.death'));
    if (first) playSample(first, 'cardDeath');
  },
  heroSelect: () => {
    const first = Object.keys(SAMPLE_URLS).map(sampleName).find((n) => n.startsWith('heroes/') && !n.endsWith('.power'));
    if (first) playSample(first, 'heroSelect');
  },
  heroPower: () => {
    const first = Object.keys(SAMPLE_URLS).map(sampleName).find((n) => n.startsWith('heroes/') && n.endsWith('.power'));
    if (first) playSample(first, 'heroPower');
  },
  summon: () => sfx.summon(),
};
export function previewSfx(key: string): void {
  SFX_PREVIEW[key]?.();
}

// --- Mixing-desk API — the full audioConfig surface (buses + master limiter + categories) the rebuilt SfxMixer
//     drives, plus live meters/gain-reduction telemetry off the analyser taps and the test-scene player. ---
export function getAudioConfig(): AudioConfig {
  return cfg;
}
/** Set a bus's fader gain — live-ramps the running node + persists. */
export function setBusGain(b: BusName, v: number): void {
  cfg.buses[b].gain = v;
  const a = audio();
  busNodes.get(b)?.input.gain.setTargetAtTime(v, a?.currentTime ?? 0, 0.01);
  persistConfig();
}
/** Temporarily DUCK every sound bus except `keep` to `factor` × its fader (ramped, never persisted); `duckSfxBuses(1)`
 *  restores the faders. For a presentation beat that must hold its breath (the Ancients awakening). */
export function duckSfxBuses(factor: number, keep: BusName | null = null, tauMs = 120): void {
  const a = audio();
  if (!a) return;
  const k = Math.min(1, Math.max(0, factor));
  for (const [b, node] of busNodes) {
    if (b === keep) continue;
    node.input.gain.cancelScheduledValues(a.currentTime);
    node.input.gain.setTargetAtTime(cfg.buses[b].gain * k, a.currentTime, Math.max(0.005, tauMs / 1000));
  }
}
/** Set one master-limiter dial (threshold/knee/ratio/attack/release) — live on the node + persists. */
export function setMasterComp(k: keyof CompConfig, v: number): void {
  cfg.master[k] = v;
  if (master) master[k].value = v; // keyof CompConfig ⊂ the node's AudioParam keys, so master[k] is an AudioParam
  persistConfig();
}
/** Patch a category's routing/gain (creating it with sane defaults if new) — persists. */
export function setCategory(cat: string, patch: Partial<CategoryConfig>): void {
  const prev: CategoryConfig = cfg.categories[cat] ?? { bus: 'ui', gain: 0.6 };
  cfg.categories[cat] = { ...prev, ...patch };
  persistConfig();
}
/** Every committed clip's sample-name (`heroes/keshi`, `TallyTravel`, `buy1`), sorted — the desk derives one
 *  channel fader per clip from the audio glob, so a newly-dropped file appears on the board with no code. */
export function clipNames(): string[] {
  const names = new Set(Object.keys(SAMPLE_URLS).map(sampleName));
  // Imported fx clips that aren't in the frozen glob yet (imported this session, or before a restart) still
  // belong in the picker — they resolve via the in-session buffer or the `/__fx/sound` fallback.
  for (const slug of importedFxExt.keys()) names.add(`fx/${slug}`);
  return [...names].sort();
}
/** A clip's per-clip channel gain: a multiplier ON TOP of its category's group fader (1 = untouched). */
export function clipGain(clip: string): number {
  return cfg.clips[clip] ?? 1;
}
/** Set a clip's per-clip channel gain (the `clips` multiplier) — persists. Exactly 1 clears the override so the
 *  config stays sparse (only moved clips are stored). */
export function setClipGain(clip: string, v: number): void {
  if (v === 1) delete cfg.clips[clip]; else cfg.clips[clip] = v;
  persistConfig();
}
/** Play ONE exact clip at its category's effective gain — the desk's per-clip ▶ (silent until decoded). */
export function previewClip(clip: string): void {
  playSample(clip, familyOf(clip));
}
/**
 * The decoded AudioBuffer for an FX clip, or null if it isn't decoded yet (this kicks the decode, so the
 * caller can re-read once it lands). The workbench's waveform strip reads its samples + duration to draw the
 * clip and place the trim handles.
 */
export function getFxClipBuffer(clip: string): AudioBuffer | null {
  if (!clip) return null;
  const buf = buffers.get(clip);
  if (!buf) { loadSample(clip); return null; }
  return buf;
}
/** Preview a clip's TRIMMED window (the workbench ▶): plays `[startOffsetMs, duration − endOffsetMs]` through
 *  the FX sound path, so the audition matches exactly what the effect will play. */
export function previewFxClip(clip: string, startOffsetMs = 0, endOffsetMs = 0): void {
  playFxSound(clip, { startOffsetMs, endOffsetMs });
}
/** Peak level 0..1 for a meter key ('master' | bus name). */
export function meterLevel(key: string): number {
  const an = analysers.get(key);
  if (!an) return 0;
  const buf = new Uint8Array(an.fftSize);
  an.getByteTimeDomainData(buf);
  let peak = 0;
  for (const v of buf) peak = Math.max(peak, Math.abs(v - 128) / 128);
  return peak;
}
/** Master limiter gain-reduction as a 0..~1 bar value. */
export function gainReduction(): number {
  // `reduction` is a plain readonly number (dB, ≤ 0) on the modern node — NOT an AudioParam.
  return master ? -master.reduction / 20 : 0;
}
/** The current config serialized (for the desk's export/copy button). */
export function exportConfig(): string {
  return JSON.stringify(cfg, null, 2);
}
/** Fire a named test scene's steps on the wall clock, filling `arg: '__first__'` with the first card clip. */
export function playScene(id: string): void {
  const scene = SCENES.find((s) => s.id === id);
  if (!scene) return;
  const first = firstCardClip();
  for (const step of scene.steps) {
    window.setTimeout(() => {
      const fn = (sfx as unknown as Record<string, (arg?: string) => void>)[step.cue];
      if (fn) fn(step.arg === '__first__' ? first : step.arg);
    }, step.delay);
  }
}

// --- FX SOUND primitive play path. A def's `sound` layer plays a clip through the SAME graph as every other
//     sound (→ chosen bus → per-bus comp → master limiter → master volume → mute → out), so it automatically
//     obeys the master volume, mute and skip-combat fade, and the mixing desk's per-bus fader still governs it.
//     Per-layer Web Audio FILTERS (EQ/comp/reverb/…) insert between the source and the bus in a later PR; this
//     PR is level + pitch + fades + reverse + loop + per-fire jitter + bus routing. ---
export interface FxSoundOpts {
  /** Playback level (0..~2), 1 = the clip's own level (still scaled by bus/master). */
  gain?: number;
  /** Playback rate — pitch AND speed together (1 = original). */
  rate?: number;
  fadeInMs?: number;
  fadeOutMs?: number;
  loop?: boolean;
  /** Skip this many ms into the clip before it starts. */
  startOffsetMs?: number;
  /** Stop this many ms before the clip's END (0 = play to the end). With `startOffsetMs` this trims the clip
   *  to the window `[startOffsetMs, duration − endOffsetMs]`. */
  endOffsetMs?: number;
  reverse?: boolean;
  /** Wait this many ms (on the audio clock) after the call before the clip starts. */
  delayMs?: number;
  bus?: BusName;
  /** Randomly drop the level by up to this fraction per fire (0..1) — so repeats aren't identical. */
  gainVar?: number;
  /** Randomly shift the pitch by up to ±this fraction per fire (0..1). */
  pitchVar?: number;
  /** The `sound` layer's full param bag — `buildAudioFilterChain` reads the Filter Lab keys (eqOn, comp_*, …)
   *  off it to splice a per-fire EQ/comp/distortion/delay/pan chain between the source and the fader. */
  filterParams?: Record<string, unknown>;
}
/** A live FX sound the caller can stop/fade — Web Audio sources are otherwise fire-and-forget. */
export interface FxSoundHandle {
  stop(fadeMs?: number): void;
  ended(): boolean;
}

// Reversed copies of decoded buffers, built on demand and cached (Web Audio has no negative playbackRate).
const reversedBuffers = new Map<string, AudioBuffer>();
function reversedBuffer(a: AudioContext, name: string, buf: AudioBuffer): AudioBuffer {
  const cached = reversedBuffers.get(name);
  if (cached) return cached;
  const rev = a.createBuffer(buf.numberOfChannels, buf.length, buf.sampleRate);
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const s = buf.getChannelData(c);
    const d = rev.getChannelData(c);
    for (let i = 0, n = s.length; i < n; i++) d[i] = s[n - 1 - i];
  }
  reversedBuffers.set(name, rev);
  return rev;
}

/** One part of Brakka's Clean Cut, `lead` ms (at 1x) ahead of its own moment. */
function playCut(cues: readonly CutCue[], lead: number, speed: number): SfxHandle | null {
  const voices: FxSoundHandle[] = [];
  for (const [at, clip, gain, rate, from, sec, fadeOutMs] of cues) {
    const wait = at + lead, skip = from + (Math.max(0, -wait) / 1000) * rate, len = buffers.seconds(clip);
    const v = playFxSound(clip, { gain, rate, delayMs: Math.max(0, wait) / speed, startOffsetMs: skip * 1000, endOffsetMs: Math.max(0, len - from - sec) * 1000, fadeInMs: wait < 0 ? 15 : 0, fadeOutMs });
    if (v) voices.push(v);
  }
  return voices.length ? { stop: () => { for (const v of voices) v.stop(); } } : null;
}

/**
 * Play a clip for the `sound` FX primitive. Returns `null` if the clip's buffer isn't decoded yet (it kicks the
 * decode; the caller retries next tick), or if audio is muted / suspended / backgrounded. Presentation-only:
 * `Math.random` for per-fire variance is fine here (this file is UI, not the seeded engine).
 */
export function playFxSound(clip: string, opts: FxSoundOpts = {}): FxSoundHandle | null {
  if (silentNow() || audioSuspended || (combatHeld() && (opts.bus ?? 'combat') !== 'ui')) return null;
  const a = audio();
  if (!a || muted || !clip) return null;
  const buf = buffers.get(clip);
  if (!buf) { missSample(clip); return null; } // not decoded yet — caller retries
  playStats.hit();
  touchBuffer(clip);
  const src = a.createBufferSource();
  src.buffer = opts.reverse ? reversedBuffer(a, clip, buf) : buf;
  const pitchJit = opts.pitchVar ? 1 + (Math.random() * 2 - 1) * opts.pitchVar : 1;
  src.playbackRate.value = Math.max(0.0625, (opts.rate ?? 1) * pitchJit);
  src.loop = !!opts.loop;
  const gainJit = opts.gainVar ? 1 - Math.random() * opts.gainVar : 1; // only DOWN, so it never exceeds the set level
  const level = Math.max(0, (opts.gain ?? 1) * gainJit);
  const g = a.createGain();
  const busStable = fxBusTarget(a, opts.bus ?? 'combat');
  const busIn = epochInput(a, busStable);
  const t0 = a.currentTime + Math.max(0, (opts.delayMs ?? 0) / 1000);
  const offset = Math.max(0, (opts.startOffsetMs ?? 0) / 1000);
  const endTrim = Math.max(0, (opts.endOffsetMs ?? 0) / 1000);
  // The trimmed window in the buffer's own time: [offset, duration − endTrim]. End-offset 0 plays to the clip's
  // end (the pre-trim behaviour). A looped clip repeats just this window.
  const clipLen = Math.max(0, buf.duration - offset - endTrim);
  if (src.loop && clipLen > 0) { src.loopStart = offset; src.loopEnd = offset + clipLen; }
  // The play window (one trimmed length, rate-adjusted) — the domain every over-time curve maps onto, and
  // reused by the one-shot fade-out below.
  const playDur = clipLen / src.playbackRate.value;
  const fireCtx: FxFilterCtx = { t0, durSec: playDur, oneShot: !src.loop }; // a one-shot may pool its reverb (audioFilters.ts)
  // ...or, when nothing but this fader sat after its convolver, send into the ONE shared convolver for its impulse
  // (R-PERF-SHARED-FX-REVERB-01): the wet then skips the fader, so the send is given the fader's level and fades.
  let reverbSend: GainNode | null = null;
  const fadeInS = Math.max(0, (opts.fadeInMs ?? 0) / 1000);
  const fadeOutS = Math.max(0, (opts.fadeOutMs ?? 0) / 1000);
  const sharedReverb = !src.loop && playDur > 0 && sharedReverbEligible(opts.filterParams);
  if (sharedReverb) {
    fireCtx.shared = { bus: busStable, out: busIn, level, fadeInSec: fadeInS, fadeOutSec: fadeOutS, onSend: (n) => { reverbSend = n; } };
  }
  // Channel strip: source → [Filter Lab inserts] → fader (g) → [Level-curve gain] → bus. `g` (level, fades,
  // jitter) is the fader; the Filter Lab dials automate on the fireCtx window. No enabled filters → straight in.
  const chain = buildAudioFilterChain(a, opts.filterParams, fireCtx);
  if (chain) { src.connect(chain.input); chain.output.connect(g); } else { src.connect(g); }
  // Clip Level over time: a unity gain after the fader that rides `gainCurve`, added ONLY when the curve
  // actually varies — so an un-automated sound keeps the plain `g → bus` path and allocates nothing extra.
  let tail: AudioNode = g;
  const gainCurve = (opts.filterParams as Record<string, unknown> | undefined)?.gainCurve;
  if (playDur > 0 && curveVaries(gainCurve)) {
    const gAuto = a.createGain();
    applyAudioCurve(gAuto.gain, 1, gainCurve, fireCtx);
    g.connect(gAuto); tail = gAuto;
  }
  tail.connect(busIn);
  const fadeIn = Math.max(0, (opts.fadeInMs ?? 0) / 1000);
  if (fadeIn > 0) {
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, level), t0 + fadeIn);
  } else {
    g.gain.setValueAtTime(Math.max(0.0001, level), t0);
  }
  // One-shot fade-out: schedule a ramp to end just as the (rate-adjusted) clip finishes.
  const fadeOut = Math.max(0, (opts.fadeOutMs ?? 0) / 1000);
  if (fadeOut > 0 && !src.loop) {
    const outStart = t0 + Math.max(fadeIn, playDur - fadeOut);
    g.gain.setValueAtTime(Math.max(0.0001, level), outStart);
    g.gain.exponentialRampToValueAtTime(0.0001, outStart + fadeOut);
  }
  // Third arg = the buffer-time length to play, so the End offset actually stops the clip early. Omitted when
  // there's no end trim, so a full clip keeps the exact prior behaviour (play to the natural end).
  if (endTrim > 0) src.start(t0, offset, clipLen); else src.start(t0, offset);
  holdWhilePlaying(clip, src);
  let isEnded = false;
  // RELEASE THE FINISHED VOICE (R-AUDIO-VOICE-RELEASE-01): once the clip has ended and whatever still rings inside
  // this play's own chain has died (a per-play reverb's tail, a feedback delay's repeats), unhook it from the bus.
  // A chain with neither is let go at once; the shared reverb's tail lives in the shared node, not here.
  const ringS = chain ? fxChainRingSeconds(opts.filterParams, sharedReverb) : 0;
  const releaseVoice = (): void => {
    const s = reverbSend as GainNode | null;
    try { src.disconnect(); } catch { /* already */ }
    try { s?.disconnect(); } catch { /* already */ }
    const drop = (): void => { try { tail.disconnect(); } catch { /* already */ } };
    if (ringS > 0) setTimeout(drop, ringS * 1000 + 100); else drop();
  };
  src.onended = () => { isEnded = true; releaseVoice(); };
  return {
    stop(fadeMs = 60) {
      if (isEnded) return;
      const now = a.currentTime;
      const f = Math.max(0, fadeMs / 1000);
      const s = reverbSend as GainNode | null;
      if (s) {
        // Close this play's send into the shared reverb with the same fade: what it already fed rings out.
        try {
          s.gain.cancelScheduledValues(now);
          s.gain.setValueAtTime(Math.max(0.0001, s.gain.value), now);
          s.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.01, f));
        } catch { /* already gone */ }
      }
      try {
        g.gain.cancelScheduledValues(now);
        g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), now);
        g.gain.linearRampToValueAtTime(0.0001, now + f);
        src.stop(now + f + 0.02);
      } catch { /* already stopped */ }
    },
    ended() { return isEnded; },
  };
}

export function isMuted(): boolean {
  return muted;
}
export function toggleMute(): boolean {
  muted = !muted;
  try {
    localStorage.setItem('ascent.muted', muted ? '1' : '0');
  } catch {
    /* ignore */
  }
  return muted;
}
