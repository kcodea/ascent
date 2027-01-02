/// <reference types="vite/client" />
import { Container, type Renderer } from 'pixi.js';
import { perfMonitor } from '../perfMonitor';
import { pixiFx } from '../pixiFx';
import { breathe } from '../dragonBreath/breathFx';
import { throwSeeds } from '../growthSeeds/seedFx';
import { throwLob } from '../oonaLob/lobFx';
import { dropStars } from '../riftStars/starFx';
import { isLook, type Look, type LookId, LOOKS } from '../moveFx/looks';
import { tribeColour } from '../moveFx/combatLooks';
import { type Colour, nearestColour } from '../moveFx/moveMesh';
import { gearEnds } from '../moveFx/gearFx';
import { drawLooksOnce, type LookEnd, MAX_SPEED, playLook, travels } from '../moveFx/moveFx';
import { sfx } from '../sfx';
import { fxSlowRate } from '../replay/replayRate';
import { type CoinPay, payCoins, printedGold } from '../aleSigns/coinFx';
import { combatHeld } from '../combatHold';
import { driveLayerHeads, type FxAnchors } from './anchors';
import { unitFrameRead } from './unitFrameReads';
import { partsUsedByLayers, readUnitPartPoints, withUnitParts, type UnitElementLike } from './anchorParts';
import type { FxAnchorPart, FxDef, FxSlot } from './def';
import type { StoredFxDef, StoredFxLayer } from './defStore';
import { anchorsForUnits, unitSelector } from './combatAnchors';
import { getDef, listDefs, refreshDefs } from './fxDefs';
import { admit, culledTotal, expectedLoad, fxScene, livePlaysSnapshot, rampMsOf, registerLivePlay, thinDef } from './fxBudget';
import { getFxBudgetConfig, resetFxBudgetConfig, setFxBudgetValue } from './fxBudgetConfig';
import { fxPoolSize } from './fxRuntime';
import { createPlayer } from './player';
import { playLifetimeMs } from './playLifetime';
import { hasPrimitives } from './registry';
import { scaleDef, type FxScaleAxes } from './scaleDef';
import { hasParticleLayer, joinFilterGroup, sharedFilterParams, stripFilters, type FilterGroupSeat } from './sharedFilters';
import { stageScale } from '../stage';
import type { FxHeadSink } from './anchors';
import { recolorDef } from './recolorDef';
import { holdStat, revealStat } from './statHold';
import { rapidPlay } from './rapidPlay';
import { PHONE_GPU } from '../phoneDiag';
import { LIVE_DRAG } from '../liveDrag';
import { whenLinksDrained } from './backgroundLink';
import { FX_LEDGER_ON, fxNote, fxOutcome, fxRequest, rendererContextLost } from '../fxLedger';

/**
 * Play a COMMITTED def once, in the real game, and clean itself up. The runtime half of the workbench →
 * game bridge.
 *
 * ── the gap this closes ──────────────────────────────────────────────────────────────────────────────
 * Every shipped `pixiFx` effect is fire-and-forget: the controller's own ticker owns it end to end. An
 * `FxPlayer` is the exact opposite — it hands the CALLER a `update(dtMs)` the caller must pump every frame,
 * which until now only the workbench did (see `fx/ui/Workbench.tsx`'s build effect, whose per-frame updater
 * this module is the headless, self-retiring distillation of). `playDef` is the missing "fire this def at
 * these anchors and forget it": it owns the container, the player, the per-frame updater and the teardown,
 * so a call site in combat looks like every other one-shot FX call.
 *
 * ── when are anchors sampled? ONCE, at fire time ─────────────────────────────────────────────────────
 * `anchors` is a SNAPSHOT the caller takes at the moment of firing, and it is held, unchanged, for the
 * effect's whole life. Deliberate, and the consequence is worth stating plainly: **a unit that moves after
 * the effect starts does NOT drag the effect with it.** A lunging attacker fires its impact where the
 * impact happened, not wherever the card has slid to 200ms later.
 *
 * Why a snapshot and not a live re-read:
 *   • Re-resolving anchors per frame means `getBoundingClientRect()` per frame, which is a documented
 *     anti-pattern in this repo (CLAUDE.md, "don't read layout per frame") — it forces a synchronous layout
 *     flush on every tick of every live effect, and combat fires several at once.
 *   • A combat moment is an EVENT at a point in time. Its geometry is the geometry it had when it fired;
 *     following the card afterwards is a different (and mostly wrong-looking) effect.
 *   • `travel` still animates: `resolveAnchor` interpolates the source→target arc from the snapshot using
 *     the fire's own progress, so a ribbon still whips between the two units — it just uses the positions
 *     they had when the moment fired.
 * A caller that genuinely needs an effect to track a moving unit wants a different primitive (a persistent,
 * attached one), not a per-frame anchor re-read here.
 *
 * ── production ───────────────────────────────────────────────────────────────────────────────────────
 * This PLAYS in production. It did not always: the def registry was DEV-gated at its `import.meta.glob` and
 * the primitives loaded only behind a DEV-gated dynamic import, so `canPlayDefs()` was permanently false for
 * players. The owner un-gated both (2026-07-29) — authored defs are now part of the shipped game, at a
 * measured +151,602 B raw / +34,206 B gzipped of total JS — of which only +17,829 B raw / +4,868 B gzipped is
 * in the main chunk; the primitives and their GLSL are the rest, in their own lazily-fetched chunk.
 *
 * Playback needs THREE things true, and all three now hold in prod: the registry is populated (`fxDefs.ts`),
 * the primitives are registered, and something has actually CALLED `ensureDefsReady()` — `Game.tsx` does it on
 * mount, un-gated. That third one is easy to lose: without the call the primitives never register,
 * `canPlayDefs()` stays false, and every binding is silently inert even though the bytes shipped.
 *
 * What is still DEV-only is AUTHORING: saving a def (`defStore.ts`), the imported-art glob
 * (`shapeLibrary.ts`), the `window.__fx` handle at the bottom of this file, and the workbench UI under
 * `DevMenu`. Playback ships; the tool does not.
 *
 * Nothing in here throws. A miss (unknown id, no renderer, no playable layers) is `null`, which the caller
 * treats as "no FX for this moment" and moves on.
 */

/** A head sink that maps SCREEN anchors into an effect container scaled by `k` (see the scaled-stage note in
 *  `playDefInner`). `k === 1` hands back the sink itself: the exact pre-stage path. */
export function stageSink(sink: FxHeadSink, k: number): FxHeadSink {
  if (k === 1) return sink;
  const inv = 1 / k;
  return {
    setHead: (i, x, y) => sink.setHead(i, x * inv, y * inv),
    ...(sink.setAim ? { setAim: (i: number, sx: number, sy: number, tx: number, ty: number) => sink.setAim!.call(sink, i, sx * inv, sy * inv, tx * inv, ty * inv) } : {}),
  };
}

export interface PlayDefOptions extends FxScaleAxes {
  /** Playback rate multiplier (e.g. the combat-speed dial). Non-finite or ≤ 0 falls back to 1 — a paused
   *  fire-and-forget effect would never retire, so "0" is treated as caller error rather than honoured. */
  speed?: number;
  /** Play on the WALL clock even while a Skip races the FX clock (R-SKIP-TURBO-01 `pixiFx.setTimeScale`). For UI
   *  chrome effects that are not part of the fight, like the Skip diamond's own `skip-sparks` (R-SKIP-DIAMOND-01),
   *  which fire on the very click that starts the race. Off by default: fight effects race with the fight. */
  realTime?: boolean;
  /* `scale` / `intensity` / `time` come from `FxScaleAxes` — the per-call geometric, quantity and temporal
   * multipliers. All default to 1, and 1 is an EXACT no-op (the def object is not even copied). Only params
   * that declare an `axis` in their spec respond, and each is clamped to its own slider range, so scaling is
   * NOT linear at the extremes. See `scaleDef.ts` and `FxParamMeta.axis`.
   *
   * `time` and `speed` are NOT the same dial and must not be confused: `speed` rescales this player's clock
   * (everything, motion included, runs slower and covers the same ground), while `time` stretches the def's
   * temporal frame with the velocities held, so particles travel further. `time` also moves `def.duration`,
   * which is what `fireProgress` and every `travel` layer's arc are measured against — so a stretched def's
   * arc still completes exactly at its (stretched) end. Note the interaction with the two safety caps: a
   * large `time` on a long def can push a play past `player.ts`'s `FIRE_TIMEOUT_MS` (10s of SIMULATED time)
   * or this module's `PLAY_TIMEOUT_MS` (15s of wall clock), which force-retire it. Nothing in the library is
   * within an order of magnitude of that. */
  /** The colour set one of the board's own effects plays in (`moveFx/`). Only those read it. */
  colour?: Colour;
  /** It starts this many ms late, on the effects' own clock. Only the board's own effects read it. */
  wait?: number;
  /** One that can stand still stands until this says so (`moveFx`'s `rest`). Only the board's own effects read it. */
  until?: () => boolean;
  /** The giver, when its card is already gone: a copy of it (`LookEnd.still`). Only the board's own effects read it. */
  giver?: LookEnd;
  /** The card it plays on, when that is already gone: a copy of it (`LookEnd.still`). Only the board's own effects read it. */
  on?: LookEnd;
  /** Called EXACTLY once when the effect retires — whether it played out naturally or was cancelled — and
   *  after teardown has finished, so the callback sees a fully cleaned-up world. */
  onDone?: () => void;
  /**
   * The units this moment is about. Optional, and only `react` layers read it (see `FxContext.uids`): a
   * Pixi layer already has everything it needs in `anchors`, which is why this is a separate channel rather
   * than something derived from them — a screen point cannot be turned back into the card that was there.
   *
   * A caller that already computed `anchorsForUnits(a, b)` should pass the same two uids here; omitting
   * them leaves a react layer falling back to the first player unit, which is right for a preview and wrong
   * for a real moment.
   */
  uids?: { source?: string | null; target?: string | null };
  /** Every minion an untargeted Equipment lands on, by uid (`equipReach`). Read by the effects that run to each of them. */
  reach?: readonly string[];
  /**
   * Who sent it, for an effect that lands ON its target yet still comes from somewhere (`buffedOn`: Runebind's thread, R-FX-SPELL-LOOKS-01).
   * There `source` is the target's own place. Only the move-made looks read it; every other effect ignores it.
   */
  origin?: { x: number; y: number; uid?: string | null };
  /**
   * Which recipient this copy is, when a moment plays the def on several units. Drives `FxLayer.stagger` —
   * see that field. Omitted = 0, so a single-target fire is unaffected.
   */
  index?: number;
  /**
   * Play the def as a continuous LOOP (the workbench's Loop) instead of a single pass, and exempt the play
   * from the `PLAY_TIMEOUT_MS` wall-clock cap. A looping play never finishes on its own, so the CALLER OWNS
   * teardown: `playDef` returns its `retire` fn and the caller MUST call it (a leaked looping player runs for
   * the whole session). Used for a persistent card treatment (Cia's enchant), not for a combat moment — a
   * moment must stay one-shot so it can't outlive its beat. The per-cycle player clock still resets each loop,
   * so the player's own `FIRE_TIMEOUT_MS` (per fireOnce pass) is not a factor.
   */
  loop?: boolean;
  /**
   * Make the effect FOLLOW a moving target: called every frame to re-read the anchor point, so the head
   * rides a card as the shop reorders it (Cia's enchant treatment — owner 2026-08-20). The returned point
   * replaces `source`/`target`/`cursor` for that frame; returning `null` HIDES the effect for the frame
   * (the card is mid-drag or briefly out of the DOM) WITHOUT ending the play — retirement stays caller-owned
   * via the returned `retire`, exactly as `loop` requires. The emitter's velocity inheritance turns the
   * moving head into a natural drift, which is why the head follows rather than the whole particle cloud
   * being rigidly translated (which reads as pasted-on).
   *
   * This is the ONE sanctioned per-frame `getBoundingClientRect` in the FX path: it is bounded to the
   * handful of Enchanted shop offers, and it is precisely what the retired `ciaEnchantedFx` foil did. Do not
   * reach for it for a combat moment — those snapshot their anchors for a reason (see the module header).
   * `follow` implies a caller-owned lifetime, so pair it with `loop` (or your own `retire` call).
   */
  follow?: () => { x: number; y: number } | null;
  /**
   * SHARE THE DEF'S FILTERS with every other live play of the same def that passes the same key (perf report
   * 2026-09-30, `sharedFilters.ts`): the plays draw with their per-layer filters off, inside one group container
   * that carries the filters once, so N plays cost one pass per filter instead of N (times the cycles a seamless
   * loop keeps draining). Only for many simultaneous, spatially separate plays of one def with time-invariant
   * filters (the milestone-badge loops); a def whose filters animate is declined and plays as before.
   */
  shareFilters?: string;
  /**
   * A per-frame TARGET anchor for a one-shot whose destination may move during the flight — King Oona's banana
   * landing where a summoned Beast ENDS UP while later summons keep sliding it over (owner 2026-09-24). Only
   * `target` is replaced; `source`/`cursor` stay the fire-time snapshot, and the play still retires on its own.
   *
   * NOT a layout read: the getter must be arithmetic only (see `fx/settledSlot.ts`'s `createSettlingPoint`,
   * which eases toward a goal the CALLER re-measures once per beat). The snapshot rule in the module header
   * stands — this exists so a caller that measures on its own clock can steer an in-flight travel.
   */
  target?: () => { x: number; y: number } | null;
  /**
   * RIDE THE UNITS for the length of a one-shot: each frame the source / target anchors AND their anchor parts
   * (the medallion, a badge) are re-read from where `uids` are drawn right now, so the effect stays on a card that
   * is MOVING while it plays (owner 2026-11-19: Crownvein's Rally effect "is not coming from the medallion ...
   * its pulsing in the center of the card": the rallier leans back in its wind-up, so a fire-time snapshot of its
   * slot's medallion sits on the middle of the pulled-back card).
   *
   * This IS a layout read per frame (one rect per unit plus one per part the def uses), for one short play:
   * the same cost class as `followSource`. Use it only where the unit genuinely moves during the effect. A unit
   * that leaves the board keeps its last snapshot. The play still retires on its own. Ignored with `follow`.
   */
  trackUnits?: boolean;
  /**
   * A per-call PALETTE recolor: a 4-stop rim→core palette (`0xRRGGBB` numbers) written onto every
   * palette-bearing layer before the def plays, so ONE committed def can fire in a caller-chosen colour — the
   * milestone celebration plays the single bound `rune-select-implosion` in each tier's colour this way. It is
   * a UNIFORM, whole-def swap (see `recolorDef` for the boundary it keeps: a global colour axis in the family
   * of `scale`/`intensity`, NOT a per-layer param channel). Omitted or empty = the def's authored colours, an
   * exact no-op — the def object is not even copied.
   */
  recolor?: readonly number[];
  /** One of `moveFx/`'s approved effects in the colour of what plays it (a medal, a rune), by name. A def ignores it. */
  lookColour?: Colour;
  /** One of `moveFx/`'s effects that LAST (`Look.lasts`, played with `loop`): draws nothing while this is true. A def has `follow` for it. */
  hidden?: () => boolean;
  /** With `recolor`: also tint each recoloured layer's GLOW FILTER (`glow_color`) to the palette's core stop, so an
   *  authored glow does not keep its old colour round the new one (see `recolorDef`). Off = exact old behaviour. */
  recolorGlow?: boolean;
  /**
   * A VOLUME multiplier for this play's Sound layers, on the def's own authored `gain`: `1` (or omitted) is an
   * exact no-op, `0.5` half, `0` silent. Used by a card binding's per-card volume (see `FxBinding.gain`) so the
   * same sound def can sit at a different level on each card without editing the shared def. Non-Sound layers
   * are untouched.
   */
  gain?: number;
  /**
   * Play the def WITHOUT its Sound layers — the visuals only. Used when the same sound already rang a moment ago
   * (two Fatecarvers casting Growth on one attack: owner 2026-09-24, "it only plays the sound effect one time"),
   * so a burst of identical casts reads as several effects under ONE sound. Omitted/false = an exact no-op.
   */
  muteSound?: boolean;
  /** Golden Ale's row only: the Gold this cast pays, one coin each (R-FX-GOLDEN-ALE-01). Absent = what is printed on it. */
  coins?: CoinPay;
  /** Play ONLY the def's Sound layers: its picture is drawn by other code (Growth's seeds, R-GROWTH-SEEDS-01). */
  soundOnly?: boolean;
  /**
   * Force this play into a specific canvas SLOT, overriding the def's own `slot`. The library's preview uses
   * `'above'` so any def renders in the above-modal canvas and shows over the browser window.
   */
  slot?: FxSlot;
  /**
   * A whole-play OPACITY multiplier (0..1) on the play's container: `1` (or omitted) is an exact no-op, `0.5`
   * draws every layer at half strength. A single container `alpha` (multiplied into world alpha by Pixi, no
   * filter, no extra pass), so it costs nothing per frame. Used by the Runeforge entrance's dust-opacity dial.
   */
  alpha?: number;
  /**
   * ONE LIVE PLAY PER KEY (perf 2026-10-22, the Cave Cutter hand-buff pile-up): at most one live play of this def
   * carries a given key (a hand card's uid). A second fire on the key while the first is younger than `coalesceMs`
   * is the same moment and spawns nothing (`playDef` returns null); an older one is retired and the new play starts
   * fresh, so a chain of buffs refreshes the cue on a card instead of stacking copies of it. Omitted = no dedupe.
   */
  dedupeKey?: string;
  /** With `dedupeKey`: how young (ms) a same-key play must be for a new fire to be dropped rather than refresh it. */
  coalesceMs?: number;
}

/**
 * The ABSOLUTE wall-clock ceiling on one play.
 *
 * Since 2026-09-17 a play's real ceiling is its own honest end — `playLifetimeMs(def)` (duration + the
 * longest particle life, or a layer's authored tail if longer, plus a grace), divided by the play's `speed`
 * — and THIS is only the outer bound on that: `min(PLAY_TIMEOUT_MS, lifetime / speed)`. A stuck play (a
 * layer whose `isComplete()` never arrives) is now retired within a second or two of where the def says it
 * ends, instead of holding an updater, a container and a live GPU-backed particle layer for 15 s. Nothing
 * authored is cut: `playLifetimeMs` sits AT the def's true completion, never inside it (see that module).
 *
 * `player.ts` separately caps a fire at `FIRE_TIMEOUT_MS` of SIMULATED time. Neither covers the clock
 * itself failing to advance — simulated time moves at `dtMs * speed` — which is why both ceilings here are
 * measured in real elapsed ms.
 */
export const PLAY_TIMEOUT_MS = 15_000;

// ─── pure helpers (unit-tested without a renderer) ─────────────────────────────────────────────────────

/**
 * PURE: the layers of a stored def that will actually render — i.e. every layer the author did not MUTE.
 *
 * Mute is AUTHORING state, but it round-trips into the saved JSON (`StoredFxLayer.muted`, see `defStore.ts`)
 * because silently un-muting a layer the author had isolated loses their working state. The workbench is the
 * only thing that honours the flag today (it re-applies it via `FxPlayer.setLayerMuted` on every rebuild), so
 * without this filter a def saved mid-isolation would come back with the muted layer RENDERING in the game —
 * the def would look different in play than it did in the tool that authored it.
 *
 * Filtering here (rather than calling `setLayerMuted` per index like the workbench does) also removes an
 * index-alignment hazard: `driveLayerHeads` addresses layers by index, and `playDef` hands it the very same
 * filtered array it built the player from, so the two can't drift.
 */
export function playableLayers(def: StoredFxDef): StoredFxLayer[] {
  return def.layers.filter((l) => l.muted !== true);
}

/** PURE: the runtime `FxDef` a stored def plays as — its authoring-only fields dropped, muted layers gone. */
export function playableDef(def: StoredFxDef): FxDef {
  return { id: def.id, duration: def.duration, layers: playableLayers(def) };
}

/**
 * Scale every Sound layer's `gain` by `mul` — a per-play VOLUME (see `PlayDefOptions.gain`), used so a card
 * binding can sit the same sound at a different level per card without editing the shared def. Clones only
 * when it changes something: `mul` of `1`/undefined, or a def with no Sound layer, returns the def by identity
 * (an exact no-op). Never mutates the shared def.
 */
export function gainScaledDef(def: FxDef, mul: number | undefined, muteSound = false): FxDef {
  // Muted (`PlayDefOptions.muteSound`): the Sound layers are dropped outright rather than played at zero gain, so
  // no clip is decoded or scheduled for a play that must stay silent.
  if (muteSound && def.layers.some((l) => l.primitive === 'sound')) return { ...def, layers: def.layers.filter((l) => l.primitive !== 'sound') };
  if (mul === undefined || mul === 1 || !def.layers.some((l) => l.primitive === 'sound')) return def;
  return {
    ...def,
    layers: def.layers.map((l) =>
      l.primitive === 'sound'
        ? { ...l, params: { ...l.params, gain: (typeof l.params.gain === 'number' ? l.params.gain : 1) * mul } }
        : l,
    ),
  };
}

/**
 * A `trackUnits` play's anchors for THIS frame: each end's centre and parts re-read live off its unit. An end
 * whose unit is gone (or has no box) keeps the fire-time snapshot, so a dying source never throws the effect.
 */
function trackedAnchors(
  anchors: FxAnchors,
  uids: { source?: string | null; target?: string | null } | undefined,
  parts: readonly FxAnchorPart[],
): FxAnchors {
  if (typeof document === 'undefined' || !uids) return anchors;
  const out: FxAnchors = { ...anchors, parts: { ...anchors.parts } };
  for (const end of ['source', 'target'] as const) {
    const uid = uids[end];
    // Both ends on one card (a trigger's effect on itself): read it once.
    if (end === 'target' && uid && uid === uids.source) {
      out.target = out.source;
      if (out.parts!.source) out.parts!.target = out.parts!.source;
      continue;
    }
    const read = uid ? unitFrameRead(unitSelector(uid), pixiFx.frameId?.()) : null;
    const r = read?.rect;
    if (!read || !r || !(r.width > 0) || !(r.height > 0)) continue;
    out[end] = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    if (parts.length) out.parts![end] = readUnitPartPoints(read.parts, parts, true);
  }
  return out;
}

/**
 * The live centre of the SOURCE unit for a def-authored `followSource` play (see `FxDef.followSource`): the
 * card's own rect, or — while it is being dragged — the floating `.dragcard` clone's, so the effect rides the
 * card instead of sticking to the parked drag-origin slot (mirrors `milestoneBadgeFx`'s badge-follow). Returns
 * `null` when the unit has no layout box this frame, which hides the effect for that frame without ending the
 * caller-owned loop. DOM-guarded so a headless import never throws.
 */
export function liveSourcePoint(uid: string | null | undefined): { x: number; y: number } | null {
  if (!uid || typeof document === 'undefined') return null;
  const frame = pixiFx.frameId?.();
  const read = unitFrameRead(unitSelector(uid), frame);
  if (!read) return null;
  // The `.card[data-uid]` IS the element `unitSelector` matches, and `.dragsrc` rides that same class list
  // while this card is the drag origin (Card.tsx). Its slot copy is parked/dimmed then, so follow the clone.
  const src = read.el.classList.contains('dragsrc') ? unitFrameRead(`${LIVE_DRAG} .card`, frame) : read;
  const r = src?.rect;
  if (!r || !(r.width > 0) || !(r.height > 0)) return null;
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

/**
 * PURE: a fire's 0..1 progress, for `resolveAnchor`'s `travel` interpolation.
 *
 * Clamped at both ends because neither is hypothetical: a fire deliberately runs PAST `def.duration` (an
 * unbounded layer plays to true completion — see `player.ts`'s `firing` branch), and a zero-duration def
 * would otherwise divide by zero. Anything non-finite collapses to 1 (the arc's end) rather than poisoning
 * every layer's head with NaN.
 */
export function fireProgress(timeMs: number, durationMs: number): number {
  if (!(durationMs > 0)) return 1;
  const t = timeMs / durationMs;
  if (!Number.isFinite(t)) return 1;
  return t < 0 ? 0 : t > 1 ? 1 : t;
}

/**
 * PURE: the `createPlayer` loop options a stored def resolves to for one play.
 *
 * Extracted rather than inlined so it is unit-testable with no renderer: `playDef` returns `null` before it
 * ever reaches `createPlayer` in the headless test env (see the "no renderer → null" tests below), so a spy
 * on `createPlayer` never fires there. This reads `stored.loopMode`/`loopJoinMs` on the exact same
 * omitted-means-default terms as `stored.seed`/`stored.slot` elsewhere in this file: a def saved before these
 * fields existed (or one that never touched them) falls back to `'playOut'` / `0` — today's play-out-then-
 * repeat behaviour, unchanged. `loop` is the CALLER's decision (`opts.loop`); this only decides HOW a looping
 * play crosses its boundary.
 */
export function loopOptionsFrom(
  stored: Pick<StoredFxDef, 'loopMode' | 'loopJoinMs'>,
  loop: boolean,
): { loop: boolean; loopMode: 'playOut' | 'seamless'; loopJoinMs: number } {
  return {
    loop,
    loopMode: stored.loopMode ?? 'playOut',
    loopJoinMs: stored.loopJoinMs ?? 0,
  };
}

/** The four teardown steps of one play, in order. Named rather than an anonymous list so `createRetire`
 *  reads as the lifecycle it is, and so a test can assert each ran exactly once. */
export interface FxPlayTeardown {
  removeUpdater(): void;
  destroyPlayer(): void;
  unmountLayer(): void;
  destroyContainer(): void;
  /** The caller's completion callback, invoked last (after teardown). */
  onDone?: () => void;
}

export interface FxRetire {
  /** Tear down, at most once. Safe to call from anywhere, any number of times. */
  retire(): void;
  /** Whether teardown has already run. `pixiFx.addUpdater` documents that each frame iterates a SNAPSHOT of
   *  the updater list, so a just-removed updater can still be invoked once more within the same frame — it
   *  checks this and bails instead of ticking a destroyed player. */
  retired(): boolean;
}

/**
 * Build the ONE idempotent teardown for a play.
 *
 * Extracted (rather than inlined into `playDef`) precisely because idempotence is the contract most likely
 * to break and least likely to be noticed: the cancel fn and natural completion are two independent paths
 * into the same teardown, and a double-free of a Pixi container is a crash, not a warning. As a pure
 * function over four callbacks it is provable in a unit test with no renderer, no WebGL and no mocking.
 */
export function createRetire(t: FxPlayTeardown): FxRetire {
  let done = false;
  return {
    retire(): void {
      if (done) return;
      done = true;
      t.removeUpdater();
      t.destroyPlayer();
      t.unmountLayer();
      t.destroyContainer();
      t.onDone?.();
    },
    retired: () => done,
  };
}

// ─── readiness ─────────────────────────────────────────────────────────────────────────────────────────

/**
 * Whether a def can play AT ALL right now: the primitives are registered and the overlay has a live
 * renderer.
 *
 * Both halves are true in a normal production session once `ensureDefsReady()` has resolved (see the module
 * header); both are false headless, and false for the window before that promise settles. So this is the one
 * call a caller needs to decide "defs, or the hand-written FX path". It is deliberately NOT a promise — a
 * per-moment call site must not await anything.
 */
export function canPlayDefs(): boolean {
  // `hasPrimitives()` (a Map `.size` read), NOT `listPrimitives().length` — the latter spreads and sorts the
  // whole registry on every call, and this sits on the cue runner's per-moment path for all 25 moment kinds.
  const ok = hasPrimitives() && pixiFx.renderer !== null;
  // The FX ledger (R-PHONE-PERFLOG-01): a moment that asked and was told no. One constant check when the log is off.
  if (!ok && FX_LEDGER_ON) fxNote(hasPrimitives() ? 'defs:no-renderer' : 'defs:no-primitives', 'defs-unavailable');
  return ok;
}

/** Memoised so N callers awaiting readiness share ONE dynamic import. A failed import is not retried: the
 *  path is static, so a second attempt resolves the same way. */
let readying: Promise<void> | null = null;

/**
 * Await def-playing readiness — i.e. register the built-in primitives. Un-gated: this is what makes authored
 * defs play for PLAYERS, so it must run in production too. `Game.tsx` calls it on mount.
 *
 * Still a DYNAMIC import, for a reason that survived the un-gate: the primitives self-register via a top-level
 * function CALL, a side effect Rollup cannot prove away, so a static import would pull the whole set (GLSL
 * shader source included) into the ENTRY chunk. Keeping it dynamic puts them in their own chunk, fetched
 * alongside the game rather than ahead of first paint.
 *
 * Resolves (never rejects) in every case: already-ready, just-loaded, and load-failed — where it warns and
 * leaves `canPlayDefs()` false, so every call site falls back to the hand-written FX path.
 */
export function ensureDefsReady(): Promise<void> {
  // The pre-warm is scheduled off the SAME memoised import, but deliberately NOT inside the `!hasPrimitives()`
  // branch below. In DEV the workbench can register the primitives before `Game.tsx` ever calls this, and then
  // that branch is skipped entirely — which is precisely how the first version of this shipped a pre-warm that
  // never ran. Hanging it off the (idempotent, module-cached) import instead means it happens exactly once per
  // session on every path.
  readying ??= import('./primitives').then(
    (mod) => {
      // The def registry caches its parse on the FIRST read, and a def parsed before the primitives registered has
      // every layer dropped (`fxDefs.ts`, "ORDER MATTERS"). Plenty of readers run at mount (a hook measuring a def's
      // length, the aim line, a tendril lookup), so on a slow first load one of them can land ahead of this chunk and
      // leave EVERY def empty for the whole session: `playDef` then declines each one as "empty" and no authored
      // effect draws (found 2026-11-29: reproduced on a cold dev load, FX ledger `empty` on every def). Parse again
      // now that the primitives exist. One cache drop, once per session.
      refreshDefs();
      schedulePrewarm(mod.fxPrewarmSteps, mod.slotPrewarmSteps);
    },
    (e: unknown) => {
      console.warn('[fx] could not load the def primitives — defs will not play:', e);
      // Forget the failure so the next call tries again (R-PHONE-RESUME-01): the first fetch after iOS wakes the page
      // can fail outright, and a cached rejection kept every def effect dark for the rest of the session.
      readying = null;
    },
  );
  return hasPrimitives() ? Promise.resolve() : readying;
}

/** FX program warm-ups still linking (one per GL context whose queue has not drained). */
let prewarmsRunning = 0;
let prewarmWaiters: Array<() => void> = [];
function settlePrewarmWaiters(): void {
  const w = prewarmWaiters;
  prewarmWaiters = [];
  for (const fn of w) fn();
}
/**
 * Resolves once the board FX layer's shader warm-up has finished: the main canvas's renderer is up and every
 * program-link step queued for it (and for any slot canvas brought up alongside it) has run. The boot splash waits
 * on this on desktop (`bootWarm.ts`, R-PERF-BOOT-WARM-01) so the links (64-145 ms each) land behind it instead of
 * on the title's first frames. Never rejects; the caller caps the wait.
 */
export function whenFxPrewarmed(): Promise<void> {
  return new Promise<void>((resolve) => {
    const check = (): void => {
      if (pixiFx.rendererFor('over') && prewarmsRunning === 0) void whenLinksDrained().then(drawLooksOnce).catch(() => undefined).then(resolve);
      else prewarmWaiters.push(check);
    };
    void ensureDefsReady().then(() => {
      if (pixiFx.rendererFor('over')) { check(); return; }
      const off = pixiFx.onRendererReady((_r, slot) => { if (slot === 'over') { off(); window.setTimeout(check, 0); } });
    });
  });
}

/** How long to keep waiting for the overlay's renderer before giving up on pre-warming, and how often to
 *  look. A few seconds is far longer than `pixiFx.attach()` has ever taken; the cap is only there so a
 *  session where the overlay never initialises (no WebGL) doesn't hold a timer forever. */
/**
 * Pay the FX shader links off the play path, once per GL context.
 *
 * Hangs off `pixiFx.onRendererReady` — NOT a poll. The first version polled `pixiFx.renderer` and gave up
 * after 8 s; the board (and so the renderer) only mounts after the title screen, the mode pick and the hero
 * ceremony, so in real play the poll always expired first and the warm-up never ran. Every session's first
 * fire then compiled its programs synchronously: the 0.6–0.8 s first-play freeze measured 2026-09-01.
 *
 * The main canvas gets the pooled set; a slot canvas (its own context, its own program cache — and the one
 * the landing FX actually plays on) gets a link-only set of the same programs. Both are spread one link per
 * macrotask so the mount frame is not the one that absorbs them all. Each new context — a re-attach after
 * `detach()` included — is warmed again, because its predecessor's programs died with it.
 */
function schedulePrewarm(
  steps: (renderer: Renderer | null) => Array<() => void | Promise<void>>,
  slotSteps: (renderer: Renderer | null) => Array<() => void | Promise<void>>,
): void {
  if (typeof window === 'undefined') return;
  pixiFx.onRendererReady((renderer, slot) => {
    const queue = slot === 'over' ? steps(renderer) : slotSteps(renderer);
    prewarmsRunning += 1;
    const next = (): void => {
      const step = queue.shift();
      if (!step) { prewarmsRunning -= 1; if (prewarmsRunning === 0) settlePrewarmWaiters(); return; }
      // A context torn down mid-queue (a fast detach) is skipped; every warm is best-effort anyway and
      // already swallows a failed link.
      // Labelled (perf 2026-10-10): each step is ONE blocking program link (30-800 ms cold), and unlabelled they
      // showed up in the perf monitor as anonymous long tasks blamed on whatever input came last.
      const again = (): void => { window.setTimeout(next, 0); };
      const waits = pixiFx.rendererFor(slot) === renderer ? perfMonitor.measure(`fx:prewarm:${slot}`, step) : undefined;
      if (waits) void waits.then(again, again); // a picture still decoding: the next step waits its turn
      else again();
    };
    window.setTimeout(next, 0);
    if (slot !== 'over' || PHONE_GPU) return; // a phone brings them up as the run starts (PixiFxLayer)
    // Bring the under / above canvases up ONLY if something committed actually wants them. A page whose defs
    // are all `over` never creates a second GL context — the lazy half of "lazy on first use" — while a page
    // that will need one has it long before the first combat, so no fire is ever dropped waiting on init.
    // Their warm-up arrives through this same listener when they come up.
    if (listDefs().some((d) => d.slot === 'under')) void pixiFx.ensureUnderSlot();
    if (listDefs().some((d) => d.slot === 'above')) void pixiFx.ensureAboveSlot();
  });
}

// ─── the bridge ────────────────────────────────────────────────────────────────────────────────────────

/**
 * Fire a committed def ONCE at `anchors`. Returns a cancel fn, or `null` if it couldn't play.
 *
 * `null` (never a throw) means: no def with that id, no live renderer, or nothing left to render once muted
 * layers are removed. The caller treats it as "no FX for this moment".
 *
 * The returned fn cancels early; it is the SAME idempotent teardown natural completion runs, so calling it
 * after the effect has already finished is a safe no-op. Callers never tick anything — this registers its
 * own `pixiFx` updater and removes it the moment the play is over.
 *
 * `anchors` is a snapshot held for the effect's life — see the module header for why.
 */
/**
 * Shift every layer that declares a `stagger` by `stagger × index`.
 *
 * Returns the def BY IDENTITY when there is nothing to do — index 0, or no layer staggering — so the common
 * single-target fire allocates nothing, matching `scaleDef`'s exact-no-op contract.
 *
 * The shift lands on `at` rather than on the player's clock because `at` is what every other part of the
 * system already means by "when this layer starts": the timeline, the inspector's At slider, and
 * `layerStateOf` all read it. A parallel offset would be a second source of truth for one number.
 */
function staggerLayers<T extends { layers: readonly { at: number; stagger?: number }[] }>(def: T, index: number): T {
  if (index === 0 || !def.layers.some((l) => (l.stagger ?? 0) !== 0)) return def;
  return {
    ...def,
    layers: def.layers.map((l) => ((l.stagger ?? 0) === 0 ? l : { ...l, at: l.at + (l.stagger ?? 0) * index })),
  };
}

export function playDef(id: string, anchors: FxAnchors, opts: PlayDefOptions = {}): (() => void) | null {
  // PER-EFFECT ATTRIBUTION (owner ask 2026-08-29: "i want the perf hud to be so good that it points at cards
  // or mechanics or effects that are causing slowdowns").
  //
  // This is the ONE chokepoint every authored effect passes through, so timing it here attributes the SPAWN
  // cost of a fire to the def by name — `fx:titan-hammer` rather than a generic `fx:tendril` tally. That
  // turns "some effect is expensive" into "this effect is expensive", which is the difference between a lead
  // and a fix.
  //
  // What it measures is the SPAWN, not the effect's whole life: the particles keep costing frames after this
  // returns, and that ongoing cost shows up in the FX counters instead. A shader compile, a texture upload
  // and a big allocation all land here, which is exactly where the 160 ms collision freeze of §3b lived.
  //
  // Free when the monitor is off — `measure` is a bare passthrough with no clock reads (see perfMonitor).
  if (FX_LEDGER_ON) fxRequest(`def:${id}`); // the FX ledger (R-PHONE-PERFLOG-01); its outcome is noted in playDefInner
  // THE COMBAT HARD STOP (R-COMBAT-HARDSTOP-01): after End Combat / Return to Shop is pressed, nothing from the fight
  // may draw, so a late combat timer finds no effect to start (released before the shop is shown, combatHold.ts).
  if (combatHeld()) return null;
  // DRAGONFLAME is drawn by its own code (R-DRAGONFLAME-BREATH-01), whoever cast it and in whatever phase.
  if (id === 'dragonflame') return perfMonitor.measure(`fx:${id}`, () => playBreath(anchors, opts));
  // GROWTH is drawn by its own code too (R-GROWTH-SEEDS-01): seeds from whatever cast it to every minion on that side.
  if (id === 'growth-effect') return perfMonitor.measure(`fx:${id}`, () => playSeeds(anchors, opts));
  // …and WAKING RIFT (R-WAKING-RIFT-STARFALL-01): a blue star, then a gold one, drops on every minion of the caster's side.
  if (id === 'waking-rift-fx') return perfMonitor.measure(`fx:${id}`, () => playStarfall(anchors, opts));
  // …and KING OONA'S BANANA (R-OONA-BANANA-01): it tumbles end over end from her cannon and bursts on the Beast.
  if (id === 'oona-banana' && !opts.soundOnly) return perfMonitor.measure(`fx:${id}`, () => playBanana(anchors, opts) ?? playDefInner(id, anchors, opts));
  // …and GOLDEN ALE (R-FX-GOLDEN-ALE-01): the sign on its mug pays out in coins that fly to the Gold counter.
  if (id === 'coin-ale') return perfMonitor.measure(`fx:${id}`, () => playPayout(anchors, opts) ?? playDefInner(id, anchors, opts));
  // …and THE BOARD'S OWN EFFECTS (R-FX-BOARD-LOOKS-01): the Shop's buttons, Gold, the clock and the pointer.
  if (isLook(id) && !opts.soundOnly) return perfMonitor.measure(`fx:${id}`, () => (sameMoment(id, opts) ? null : playBoardLook(id, anchors, opts) ?? playDefInner(id, anchors, opts)));
  return perfMonitor.measure(`fx:${id}`, () => playDefInner(id, anchors, opts));
}

/** The look that plays under each `dedupeKey`. A new fire within `coalesceMs` is the same moment and plays nothing; a later one takes its place. */
const keyedLooks = new Map<string, { at: number; cancel: () => void }>();
function sameMoment(id: LookId, opts: PlayDefOptions): boolean {
  const had = opts.dedupeKey === undefined ? undefined : keyedLooks.get(`${id}|${opts.dedupeKey}`);
  if (!had) return false;
  if (performance.now() - had.at < (opts.coalesceMs ?? 0)) return true;
  had.cancel();
  return false;
}

/** One of the board's own effects, at the place asked for, or on that minion and wherever it goes. Null when it cannot be drawn. */
function playBoardLook(id: LookId, anchors: FxAnchors, opts: PlayDefOptions): (() => void) | null {
  const look: Look = LOOKS[id], src = anchors.source;
  const at = look.self ? src ?? anchors.target ?? anchors.cursor : anchors.target ?? src ?? anchors.cursor;
  if (!at || typeof document === 'undefined') return null;
  const card = (uid: string | null | undefined): Element | null => (uid ? document.querySelector(unitSelector(uid)) : null);
  // A moment with one end names the unit at that end only.
  const uid = look.self ? opts.uids?.source : opts.uids?.target ?? (src && src.x === at.x && src.y === at.y ? opts.uids?.source : null);
  // Who sends it, for a look that travels or moves its giver. A giver standing where it lands sends nothing.
  const by = opts.origin ?? (src ? { ...src, uid: opts.uids?.source } : null);
  const from = by && travels(id) && Math.hypot(by.x - at.x, by.y - at.y) > 4 ? { x: by.x, y: by.y, card: card(by.uid) } : undefined;
  // A Skip races the effects' clock: the look keeps up with it, cards included. Too fast to see: nothing is drawn, the old effect neither. One that lasts outlives a Skip and keeps its own time.
  const speed = (opts.speed ?? 1) * (fxSlowRate() || 1) * (opts.realTime || look.lasts ? 1 : pixiFx.getTimeScale());
  if (speed > MAX_SPEED && pixiFx.renderer !== null) { opts.onDone?.(); return () => {}; }
  const gear = gearEnds(id, anchors.source, opts.reach);
  if (gear?.to?.length === 0) { opts.onDone?.(); return () => undefined; } // an Equipment that landed on nobody
  const on = card(uid);
  const tribe = look.tribe ? tribeColour((on?.matches('.card') ? on : on?.querySelector('.card'))?.getAttribute('data-tribe') ?? undefined) : undefined;
  const key = opts.dedupeKey === undefined ? null : `${id}|${opts.dedupeKey}`;
  const cancel = playLook(id, {
    to: [opts.on ?? { x: at.x, y: at.y, card: on }], from: from && opts.giver ? opts.giver : from, ...gear, ...(opts.until ? { until: opts.until } : {}),
    speed, scale: opts.scale, intensity: opts.intensity, hidden: opts.hidden, front: opts.slot === 'over', wait: (opts.wait ?? 0) + (look.stagger ?? 0) * (opts.index ?? 0),
    onEnd: () => { if (key) keyedLooks.delete(key); opts.onDone?.(); },
    ...(opts.colour ?? opts.lookColour ? { colour: opts.colour ?? opts.lookColour } : tribe ? { colour: tribe } : opts.recolor?.[0] !== undefined ? { colour: nearestColour(opts.recolor[0]) } : {}),
  });
  if (!cancel) return null;
  if (key) keyedLooks.set(key, { at: performance.now(), cancel });
  // The authored def's own Sound layers, as they were.
  if (!opts.muteSound && getDef(id)?.layers.some((l) => l.primitive === 'sound')) playDefInner(id, anchors, { ...opts, onDone: undefined, soundOnly: true });
  if (FX_LEDGER_ON) fxOutcome(`def:${id}`, 'started');
  return cancel;
}

/** Golden Ale's coins, from where it was cast. Null when they cannot be drawn: the authored def plays instead. */
function playPayout(anchors: FxAnchors, opts: PlayDefOptions): (() => void) | null {
  const at = anchors.source ?? anchors.cursor ?? anchors.camera;
  const cancel = at ? payCoins(at, opts.coins ?? { gold: printedGold('wo_mine') }, (opts.speed ?? 1) * (fxSlowRate() || 1)) : null;
  if (cancel && FX_LEDGER_ON) fxOutcome('def:coin-ale', 'started');
  return cancel;
}

/** The row a cast lands on: the enemy's when the caster stands in it, or when the cast's camera was moved onto it. */
function castRow(anchors: FxAnchors, opts: PlayDefOptions): { row: Element | null; theirs: boolean; minions: Element[] } {
  const uid = opts.uids?.source;
  const el = uid ? document.querySelector(unitSelector(uid)) : null;
  const theirs = el ? el.closest('[data-zone="tavern"]') !== null : (anchors.camera?.y ?? Infinity) < window.innerHeight / 2 - 24;
  const row = document.querySelector(`[data-zone="${theirs ? 'tavern' : 'warband'}"] .row`);
  const minions = row ? Array.from(row.querySelectorAll('[data-uid]')).filter((m) => m.parentElement?.closest('[data-uid]') == null) : [];
  return { row, theirs, minions };
}

/** Waking Rift's stars: one cast drops a blue star, then a gold one, on every minion of the caster's side, down the row. */
function playStarfall(anchors: FxAnchors, opts: PlayDefOptions): (() => void) | null {
  if (typeof document === 'undefined') return null;
  const { minions } = castRow(anchors, opts);
  const cancel = dropStars(minions, (opts.speed ?? 1) * (fxSlowRate() || 1));
  // The sound: Waking Rift's own clip (the def's Sound layer, as authored) with the stars' mix over it.
  if (cancel && !opts.muteSound) { playDefInner('waking-rift-fx', anchors, { ...opts, soundOnly: true }); sfx.riftStars(minions.length); }
  if (FX_LEDGER_ON) fxOutcome('def:waking-rift-fx', cancel ? 'started' : 'no-renderer');
  return cancel;
}

/** Growth's seeds. They leave the cast's `source` (the release point, the caster's body, the rune's node) and land on every
 *  minion of the caster's side: the enemy's row when the caster stands in it, or when the cast's camera was moved onto it. */
function playSeeds(anchors: FxAnchors, opts: PlayDefOptions): (() => void) | null {
  const at = anchors.source ?? anchors.cursor ?? anchors.camera;
  if (!at || typeof document === 'undefined') return null;
  const { row, theirs, minions } = castRow(anchors, opts);
  // A source standing on the row throws its seeds out over the middle of the table, so they do not run through its neighbours.
  const r = row?.getBoundingClientRect();
  const onRow = r ? at.y > r.top + r.height * 0.15 && at.y < r.bottom - r.height * 0.15 : false;
  const cancel = throwSeeds(at, minions, onRow ? (theirs ? 1 : -1) : 0, (opts.speed ?? 1) * (fxSlowRate() || 1));
  // The sound: Growth's own clip (the def's Sound layer, as authored) with the seeds' mix over it.
  if (cancel && !opts.muteSound) { playDefInner('growth-effect', anchors, { ...opts, soundOnly: true }); sfx.growthSeeds(); }
  if (FX_LEDGER_ON) fxOutcome('def:growth-effect', cancel ? 'started' : 'no-renderer');
  return cancel;
}

/** King Oona's banana, from her to the Beast, with the def's own three sounds. Null when it cannot be drawn: the def's layers play instead. */
function playBanana(anchors: FxAnchors, opts: PlayDefOptions): (() => void) | null {
  const { source, target } = anchors;
  if (!source || !target || typeof document === 'undefined') return null;
  const card = (uid: string | null | undefined) => (): Element | null => (uid ? document.querySelector(unitSelector(uid)) : null);
  const cancel = throwLob(source, target, {
    oona: card(opts.uids?.source), beast: card(opts.uids?.target), key: opts.uids?.target, target: opts.target,
    speed: (opts.speed ?? 1) * (fxSlowRate() || 1), onDone: opts.onDone,
  });
  if (!cancel) return null;
  const quiet = opts.muteSound ? null : playDefInner('oona-banana', anchors, { ...opts, onDone: undefined, soundOnly: true });
  if (FX_LEDGER_ON) fxOutcome('def:oona-banana', 'started');
  return () => { cancel(); quiet?.(); };
}

/** Dragonflame's breath on the buffed minion. The fire runs from that minion's own side of the table to the far side. */
function playBreath(anchors: FxAnchors, opts: PlayDefOptions): (() => void) | null {
  const at = anchors.target ?? anchors.source;
  if (!at || typeof document === 'undefined') return null;
  const uid = opts.uids?.target;
  const el = uid ? document.querySelector(unitSelector(uid)) : null;
  const theirs = el ? el.closest('[data-zone="tavern"]') !== null : at.y < window.innerHeight / 2;
  const cancel = breathe(at, el, theirs ? 1 : -1, (opts.speed ?? 1) * (fxSlowRate() || 1));
  if (FX_LEDGER_ON) fxOutcome('def:dragonflame', cancel ? 'started' : 'no-renderer');
  return cancel;
}

/** Pure: every given source / target anchor lies off the screen (by more than `margin` px), so the play draws nothing
 *  a player can see. False when neither is given (a camera-anchored def). */
export function anchorsOffscreen(a: FxAnchors, w: number, h: number, margin = 40): boolean {
  const pts = [a.source, a.target].filter((p): p is { x: number; y: number } => !!p);
  if (pts.length === 0) return false;
  return pts.every((p) => p.x < -margin || p.y < -margin || p.x > w + margin || p.y > h + margin);
}

/**
 * THE `camera` ANCHOR HAS ONE MEANING: the viewport centre.
 *
 * Every anchor a def can name resolves to `ORIGIN` — literally (0, 0), the top-left corner — when the caller
 * did not stage it (`resolveAnchor`). For `source`/`target`/`slot` that is the honest answer: only the caller
 * knows where the cards are. `camera` is different — it is the ONE anchor that does not depend on the caller
 * at all, so a caller omitting it was never expressing "I have no camera", only "I forgot".
 *
 * That is exactly the bug the owner hit on 2026-08-31: Blast Pump's authored def is three camera-anchored
 * bursts, the Equipment-use call staged `{ source, target, cursor }`, and the whole effect fired in the
 * top-left corner of the screen. Three other live call sites had already hand-rolled this same expression,
 * which is the tell that it belonged here rather than at each of them.
 *
 * Filled in HERE, at the single chokepoint every authored effect passes through, so a def authored against
 * the workbench's camera (`viewport centre`) plays in the same place in the real game. Guarded for a
 * DOM-less environment so the pure tests are unaffected.
 */
export function withCamera(anchors: FxAnchors): FxAnchors {
  if (anchors.camera || typeof window === 'undefined') return anchors;
  // Reading innerWidth lays the page out when anything has moved, so one reading serves the frame's effects
  // (R-PERF-FX-READS-FIRST-01).
  const frame = pixiFx.frameId?.();
  if (frame === undefined || frame !== cameraFrame) {
    camera = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    cameraFrame = frame;
  }
  return { ...anchors, camera: { ...camera } };
}
let camera = { x: 0, y: 0 };
let cameraFrame: number | undefined;
// The frame count stands still while no effect runs, so a resize must drop the reading itself.
if (typeof window !== 'undefined') window.addEventListener?.('resize', () => { cameraFrame = undefined; });

/** `retried` is internal: the one-shot guard on the aux-canvas wait below. Callers never pass it. */
function playDefInner(
  id: string, rawAnchors: FxAnchors, opts: PlayDefOptions = {}, retried = false,
): (() => void) | null {
  let anchors = withCamera(rawAnchors);
  const stored = getDef(id);
  if (!stored) {
    // DEV-only because it is an AUTHORING mistake — a binding naming a def that isn't committed. The registry
    // ships now, so this can fire in prod, but a player can't fix a dangling binding and the console noise
    // would repeat for every moment that hit it. `bindings.test.ts` is what catches this before it ships.
    if (import.meta.env.DEV) console.warn(`[fx] playDef: no committed def '${id}' — nothing fired.`);
    if (FX_LEDGER_ON) fxOutcome(`def:${id}`, 'no-def');
    return null;
  }
  // Anchor PARTS ("a target within a source", see `anchorParts.ts`): resolved here, once, for exactly the
  // parts this def's layers ask for, off the units the moment is about (`opts.uids`, through the same
  // `unitSelector` both surfaces' cards answer to). A def with no parts costs nothing extra; a fire without
  // uids (a workbench preview, a bespoke direct call) simply lands every layer on the centre as before.
  anchors = withUnitParts(
    anchors, opts.uids, partsUsedByLayers(stored.layers),
    (uid) => (typeof document === 'undefined' ? null : (document.querySelector(unitSelector(uid)) as UnitElementLike | null)),
  );
  // `createPlayer` and every primitive's `spawn` require a real renderer; the overlay's `attach()`/`init()`
  // is async, so "not yet" is a normal state, not an error. Unlike the workbench (which polls until one
  // exists) a combat moment is gone by the time a poll would resolve, so this simply declines.
  // The def picks its CANVAS: 'over' (the default, the z110 overlay above every card) or 'under' (a second
  // canvas parked inside `.app` beneath the cards). Both the renderer the layers are built against and the
  // stage they mount on must come from the SAME app, or the effect builds its GPU resources in one GL
  // context and is drawn by another.
  const slot = opts.slot ?? stored.slot ?? 'over';
  const renderer = pixiFx.rendererFor(slot);
  if (!renderer) {
    // AN AUX CANVAS ISN'T UP YET → WAIT FOR IT AND PLAY, rather than dropping the fire.
    //
    // Owner report 2026-08-31: "the first prismatic pick doesn't trigger the animation" — and only the
    // first. `under` and `above` are created LAZILY, so the first effect that wants one arrives before it
    // exists. Kicking the init and returning null (what this did) means fire #1 is spent creating the canvas
    // and fire #2 is the first the player actually sees. `ensureDefsReady`'s pre-warm usually hides that by
    // bringing the canvas up early, but it polls for the main renderer with a give-up — a session that sits
    // on the title screen past it never pre-warms, and the drop is back.
    //
    // Waiting is right for an aux slot specifically: the wait is a one-off canvas init at the start of a
    // session, not a frame of gameplay, and these are shop/modal flourishes rather than a combat collision.
    // The `over` slot still declines — its renderer is the main overlay, so a missing one means the overlay
    // itself is gone, and a moment mid-fight is genuinely past by the time a retry could land.
    //
    // Exactly ONE retry (`retried`): if the init FAILED, `ensure…Slot` resolves with the renderer still
    // null (the error is caught and logged there), and an ungated retry would spin on the memoised promise
    // forever. The returned disposer cancels a retry still in flight, so a caller that tears down first —
    // the (Both) marker's loop leaving the list — never gets a late effect it can no longer stop.
    const ensure = slot === 'under' ? pixiFx.ensureUnderSlot()
      : slot === 'above' ? pixiFx.ensureAboveSlot()
        : null;
    if (!ensure || retried) {
      if (FX_LEDGER_ON) fxOutcome(`def:${id}`, 'no-renderer');
      return null;
    }
    if (FX_LEDGER_ON) fxOutcome(`def:${id}`, 'waiting');
    let cancelled = false;
    let stop: (() => void) | null = null;
    void ensure.then(() => {
      if (cancelled) return;
      stop = playDefInner(id, anchors, opts, true);
    });
    return () => {
      cancelled = true;
      stop?.();
      stop = null;
    };
  }

  // RAPID SHOP INPUT (R-PERF-APM-01, `rapidPlay.ts`): while the player acts three or more times a second, a one-shot
  // play with no key of its own is keyed by its recipient (a card carries one copy of an effect, not one per action)
  // and plays in step with the input: faster and with fewer particles, so the load of a fast turn stays about that of
  // a slow one. Never a play the caller sequences on (`onDone`) or owns (a loop, a follow). `null` at normal speed.
  const rapid = opts.dedupeKey === undefined && opts.onDone === undefined && opts.loop !== true && opts.follow === undefined && stored.followSource !== true
    ? rapidPlay({ uids: opts.uids, target: anchors.target, source: anchors.source })
    : null;
  if (rapid && (rapid.intensity < 1 || rapid.speed > 1)) {
    const base = opts.speed !== undefined && Number.isFinite(opts.speed) && opts.speed > 0 ? opts.speed : 1;
    opts = { ...opts, intensity: (opts.intensity ?? 1) * rapid.intensity, speed: base * rapid.speed };
  }

  // Per-call sizing, applied AFTER `getDef` — `scaleDef` reads the primitive registry, and nothing may do
  // that before `playDef`'s own `canPlayDefs()`-gated path (see `fxDefs.ts`'s ORDER MATTERS note). With both
  // axes at their default 1 this returns `playableDef`'s object by identity: an exact no-op.
  const whole = gainScaledDef(staggerLayers(recolorDef(scaleDef(playableDef(stored), opts), opts.recolor, { glow: opts.recolorGlow }), opts.index ?? 0), opts.gain, opts.muteSound);
  const sized = opts.soundOnly ? { ...whole, layers: whole.layers.filter((l) => l.primitive === 'sound') } : whole;
  // Every layer muted = an effect that renders nothing. Declining is cheaper and more honest than mounting
  // a container and running an updater for a guaranteed-empty play.
  if (sized.layers.length === 0) {
    if (FX_LEDGER_ON) fxOutcome(`def:${id}`, 'empty');
    return null;
  }

  // THE BUDGET (see `fxBudget.ts`): make room BEFORE this play exists, so it is never its own victim. Over a
  // cap, the OLDEST play of this same def is retired first — a pile-up pays for itself — then the oldest of
  // any def. Under the caps (every normal moment) this is two counter reads and a Map-free scan of a short
  // array, and nothing is touched. The load is taken off the post-`scaleDef` def, so `intensity` is in it.
  // A loop / follow play is a caller-owned persistent treatment and keeps its authored density; every other play
  // may be THINNED when a same-frame fan would blow the cap (`admit`'s `particleScale` — fewer particles, same
  // effect, nothing cut).
  const persistent = opts.loop === true || opts.follow !== undefined || stored.followSource === true;
  // SHARED FILTERS (`opts.shareFilters`, `sharedFilters.ts`): the def's time-invariant filters move to one
  // group container shared by every play of this def + key; this play draws with its own filters off.
  let filterSeat: FilterGroupSeat | null = null;
  let shared = sized;
  if (opts.shareFilters) {
    const fp = sharedFilterParams(sized);
    if (fp) {
      filterSeat = joinFilterGroup(`${sized.id}|${opts.shareFilters}`, slot, fp, (c, s) => pixiFx.mountLayer(c, s), hasParticleLayer(sized));
      if (filterSeat) shared = stripFilters(sized);
    }
  }
  const admissionLoad = expectedLoad(shared);
  // (`playKey`: the caller's own `dedupeKey`, or the rapid-input one from above.)
  const playKey = opts.dedupeKey ?? rapid?.key;
  const admission = admit(id, admissionLoad, {
    thinnable: !persistent, key: playKey, coalesceMs: opts.dedupeKey === undefined && rapid?.key !== undefined ? rapid.coalesceMs : opts.coalesceMs, authoredScale: opts.intensity,
    droppable: !persistent && opts.onDone === undefined && opts.soundOnly !== true,
  });
  // Deduped (`opts.dedupeKey`): the same moment is already playing on this key, so nothing new spawns.
  if (admission.skip) {
    filterSeat?.release();
    if (FX_LEDGER_ON) fxOutcome(`def:${id}`, 'budget');
    if (admission.crowded && sized.layers.some((l) => l.primitive === 'sound')) return playDefInner(id, rawAnchors, { ...opts, soundOnly: true });
    return null;
  }
  const def = admission.particleScale < 1 || (admission.lifeScale ?? 1) < 1
    ? thinDef(shared, admission.particleScale, admission.lifeScale)
    : shared;
  const layers = def.layers;
  const load = def === shared ? admissionLoad : expectedLoad(def);
  if (FX_LEDGER_ON) {
    // Started, unless its canvas has lost its WebGL context (it would draw nothing); a thinned play is a degrade.
    fxOutcome(`def:${id}`, rendererContextLost(renderer as unknown as Parameters<typeof rendererContextLost>[0]) ? 'ctx-lost' : 'started');
    if (def !== shared) fxOutcome(`def:${id}`, 'thinned');
    if (typeof window !== 'undefined' && anchorsOffscreen(anchors, window.innerWidth, window.innerHeight)) fxOutcome(`def:${id}`, 'offscreen');
  }

  // A def can author "ride my source" (`FxDef.followSource`) instead of the caller passing a per-frame
  // `follow`. An explicit `opts.follow` still wins; otherwise, when the def opts in AND a source uid was
  // given, synthesize the same per-frame re-anchor from that uid's live DOM position (drag-aware).
  // With a DISTINCT target uid the two ends ride their own cards (Kennelmaster's beam to each Beast it buffs): the
  // source end tracks the source card, the target end the target card, so a travel layer still crosses between them.
  // Each end falls back to the caller's target getter / its snapshot when its card has no box this frame.
  const followTargetUid = stored.followSource && !opts.follow && opts.uids?.target && opts.uids.target !== opts.uids.source
    ? opts.uids.target : null;
  const follow: PlayDefOptions['follow'] =
    opts.follow ?? (stored.followSource && !followTargetUid ? () => liveSourcePoint(opts.uids?.source) : undefined);

  // `trackUnits`: the parts to re-read each frame (see the option). Null = the snapshot stands, as before.
  const trackedParts = opts.trackUnits && !follow && !followTargetUid && opts.uids ? partsUsedByLayers(stored.layers) : null;

  const container = new Container();
  if (opts.alpha !== undefined && Number.isFinite(opts.alpha) && opts.alpha < 1) container.alpha = Math.max(0, opts.alpha);
  // THE SCALED STAGE (stage.ts): a def is authored in px at the 1080p layout, and the renderer is in SCREEN px. On
  // a scaled stage the whole effect shrinks with the board: its container scales by `s` and every anchor is fed
  // in divided by `s` (`stageSink`), so sizes, speeds, gravity and positions all land where they would at 1080p,
  // uniformly smaller. `s === 1` (desktop) is the identity: no scale, the player itself is the sink.
  const k = stageScale();
  if (k !== 1) container.scale.set(k);
  const seat = filterSeat;
  const unmountLayer = seat
    ? (seat.host.addChild(container), (): void => { container.removeFromParent(); seat.release(); })
    : pixiFx.mountLayer(container, slot);
  const player = createPlayer(
    def,
    { container, renderer, uids: opts.uids },
    loopOptionsFrom(stored, opts.loop ?? false),
  );
  // A def that saved a LOCKED seed means "this exact roll" — honour it, or the composition the author
  // committed is not the one that plays. No seed (unlocked) hands over `null`: fresh roll per fire, which
  // is what an unlocked composition has always meant.
  player.setSeed(stored.seed ?? null);
  const speed = opts.speed !== undefined && Number.isFinite(opts.speed) && opts.speed > 0 ? opts.speed : 1;
  player.setSpeed(speed);
  // THE LIFETIME CEILING (perf handoff 2026-09-17): this play's honest end in wall-clock ms — the def's
  // own completion (`playLifetimeMs`, in the def's simulated frame) stretched by a slow `speed`, and never
  // past the absolute 15 s. A one-shot that has not retired by then is stuck, and is retired here.
  const lifetimeMs = Math.min(PLAY_TIMEOUT_MS, playLifetimeMs(def) / speed);
  if (opts.loop) player.fireLoop(); else player.fireOnce();
  // Position every layer BEFORE anything can render. `fireOnce` spawns the t=0 layers but a primitive's head
  // starts at (0,0), so this is what guarantees a layer never exists un-positioned — independent of the
  // ticker's updater-vs-render ordering, which lives in another module.
  const sink = stageSink(player, k);
  driveLayerHeads(sink, layers, anchors, 0, null, { timeMs: 0, durationMs: def.duration });

  let wallMs = 0;
  let removeUpdater: (() => void) | null = null;
  let unregisterPlay: (() => void) | null = null;
  const { retire, retired } = createRetire({
    // Teardown order mirrors the workbench's build-effect cleanup exactly: stop being ticked, kill the
    // layers (the player destroys each layer's own child container), unmount from the overlay stage, then
    // destroy our container. Leaving the budget registry rides the first step — whichever path retires us
    // (natural finish, the caller's cancel, the wall-clock cap, or the budget itself), we are gone from it
    // before anything else is torn down.
    removeUpdater: () => {
      unregisterPlay?.();
      unregisterPlay = null;
      removeUpdater?.();
      removeUpdater = null;
    },
    destroyPlayer: () => player.destroy(),
    unmountLayer,
    destroyContainer: () => container.destroy({ children: true }),
    onDone: opts.onDone,
  });
  // Registered only now that `retire` exists. A looping / following play is caller-owned and a play with an
  // `onDone` is being sequenced on, so none of the three may be trimmed (see `fxBudget.ts`'s header).
  unregisterPlay = registerLivePlay({
    id, load, retire, protected: opts.loop === true || follow !== undefined || opts.onDone !== undefined,
    persistent: opts.loop === true || follow !== undefined,
    bornAt: performance.now(), rampMs: rampMsOf(def), key: playKey,
  });

  // `fx:def:<id>` — the def's PER-FRAME cost (its layers' sims + filter retunes), as distinct from the spawn
  // cost `fx:<id>` above. One label per def id, so the offenders list can say WHICH effect is eating frames
  // rather than "something in fx:sim". A passthrough when the monitor is off; two clock reads when it is on.
  const frameLabel = `fx:def:${def.id}`;
  removeUpdater = pixiFx.addUpdater((scaledMs) => {
    if (retired()) return; // same-frame snapshot re-entry — see `FxRetire.retired`
    const dtMs = opts.realTime ? scaledMs / pixiFx.getTimeScale() : scaledMs * fxSlowRate();
    wallMs += dtMs;
    perfMonitor.begin(frameLabel);
    try { player.update(dtMs); } finally { perfMonitor.end(); }
    const overdue = !opts.loop && wallMs >= lifetimeMs; // a loop is caller-owned (see PlayDefOptions.loop)
    if (!player.isPlaying() || overdue) {
      if (overdue && import.meta.env.DEV) {
        console.warn(
          `[fx] playDef('${def.id}') passed its ${Math.round(lifetimeMs)}ms lifetime ceiling without finishing — ` +
            'force-retiring so it cannot leak an updater for the rest of the session.',
        );
      }
      retire();
      return;
    }
    // ONE anchor resolve per layer per frame off the SNAPSHOT — no layout reads. Only `travel` actually
    // varies with progress; the rest are constant lookups.
    // The clock is what makes `travel` run along each layer's OWN window rather than the whole def's, so a
    // trail can land at its target before a burst timed to that arrival fires (see `layerTravelProgress`).
    const nowMs = player.timeMs();
    // A `follow` play re-reads its anchor from a live source each frame so the effect tracks a moving card
    // (see PlayDefOptions.follow). `null` hides the effect for this frame without ending the caller-owned
    // play; a point overrides all three of the snapshot anchors so a single-anchor emitter follows it.
    let live = anchors;
    if (follow) {
      const p = follow();
      if (!p) {
        container.visible = false;
        return;
      }
      container.visible = true;
      live = { source: p, target: p, cursor: p };
    } else if (followTargetUid) {
      const src = liveSourcePoint(opts.uids?.source) ?? anchors.source;
      const tgt = liveSourcePoint(followTargetUid) ?? opts.target?.() ?? anchors.target;
      live = { ...anchors, source: src, target: tgt, cursor: tgt };
    } else if (trackedParts !== null) {
      live = trackedAnchors(anchors, opts.uids, trackedParts);
    } else if (opts.target) {
      const t = opts.target();
      if (t) live = { ...anchors, target: t };
    }
    driveLayerHeads(sink, layers, live, fireProgress(nowMs, def.duration), null, {
      timeMs: nowMs,
      durationMs: def.duration,
    });
  });

  // DEV-only fire log: a Pixi effect paints to a canvas with no DOM class, so the browser harness can't rAF-
  // sample it. This gives the committed harness a way to observe that a def fired, and when. Positive
  // `import.meta.env.DEV` branch so Rollup drops it from production builds.
  if (import.meta.env.DEV && typeof window !== 'undefined') {
    // `uids` (the caller's source/target uids, when given) rides along so a multi-target play — the Starform
    // Collapse's three `starform-pull`s — can be told apart from one play fired three times.
    const w = window as unknown as { __fxFires?: { id: string; t: number; uids?: PlayDefOptions['uids'] }[] };
    (w.__fxFires ??= []).push({ id, t: performance.now(), uids: opts.uids });
  }

  return retire;
}

// ── DEV-only console handle ───────────────────────────────────────────────────────────────────────────
// Test-fire any committed def on the REAL board without waiting for the combat moment that scores it:
//
//   await window.__fx.ready();
//   window.__fx.play('ward-gained', window.__fx.anchors('<uid>', null));
//
// This is the fastest way to see a def in the actual game without waiting for its moment to occur (and some
// moments — `shieldUp` among them — collapse into result runs, so they don't fire on every combat). It
// mirrors the `__pixiFx` handle the shipped overlay already exposes for the same reason.
//
// STAYS DEV-only, even though playback itself now ships: this is an authoring/debug affordance, and putting
// arbitrary def-firing on `window` for players is a console surface with no upside. Written as a positive
// `import.meta.env.DEV` branch so Rollup drops the whole block from a production build.
if (import.meta.env.DEV && typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>).__fx = {
    play: playDef,
    ready: ensureDefsReady,
    canPlay: canPlayDefs,
    poolSize: fxPoolSize,
    anchors: anchorsForUnits,
    list: (): string[] => listDefs().map((d) => d.id),
    /**
     * The FX budget (`fxBudget.ts` / `fxBudgetConfig.ts`), live. `get()` the caps, `set('maxParticles',
     * 1500)` to make one bite on purpose and watch the perf HUD's `culled` counter climb, `reset()` to the
     * shipped defaults, `live()` for what is registered right now, `culled()` for the running total.
     * Persists like the other FX tuners (DEV localStorage); production always ships the defaults.
     */
    budget: {
      get: getFxBudgetConfig,
      set: setFxBudgetValue,
      reset: resetFxBudgetConfig,
      live: livePlaysSnapshot,
      culled: culledTotal,
      /** The scene in force (`'discover'` while the overlay is open, else null) — the cap `admitPlay` reads. */
      scene: fxScene,
    },
    /**
     * Drive the badge counter DIRECTLY on a live card, with no def, binding, layer or combat involved.
     *
     * This exists because "is the roll working?" and "is my effect wired up?" are two questions, and until
     * now the only way to ask the first was to answer the second first — a def, a bound moment, a react
     * layer, two toggles and the right game phase, any one of which fails silently. Three sessions were
     * spent chasing wiring while the mechanism itself was never in doubt.
     *
     * Paste in the console with any minion's uid (grab one from a card's `data-uid`):
     *   window.__fx.roll('<uid>', 6, 600, 6)
     * The badge should hold 6 below its true value, then reel up to it over 600ms.
     *
     * Args: uid, how much to withhold, how long to roll, reel amplitude (0 = honest odometer).
     */
    roll: (uid: string, delta = 4, ms = 600, reel = 6): void => {
      // Defaults to `effect` origin: this handle drives its own rAF below, so the store's ticker must not
      // also advance it.
      holdStat(uid, { attack: delta, health: delta });
      const t0 = performance.now();
      const step = (): void => {
        const p = (performance.now() - t0) / Math.max(1, ms);
        revealStat(uid, Math.min(1, p), reel);
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    },
  };
}
