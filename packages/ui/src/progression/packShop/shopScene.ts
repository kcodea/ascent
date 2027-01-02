/**
 * THE PACK SHOP: the Pixi scene (spec docs/superpowers/specs/2026-11-25-pack-shop-design.md, section 4). One stage: the
 * opener's lit stage shader under everything, a shelf of packs across the upper half (five in view, the centre one on
 * the pedestal, `shopLayout.ts`), the counter line and the hand below it.
 *
 * Contract (the React shell owns everything else):
 *  - Lifecycle like the opener's scene (`packOpening/packScene.ts`): `createShopScene` returns at once and starts Pixi
 *    asynchronously; calls made before it is up are kept and applied when it is. When Pixi is not allowed
 *    (`pixiAllowed()`), or init fails, every method is a no-op and the only event fired is `onUnavailable` (once; never
 *    after `destroy()`); when Pixi is not allowed it fires synchronously, inside `createShopScene`.
 *  - Coordinates: the scene lays out in CANVAS px through `shopLayout(app.screen.width, app.screen.height)`. Pointer
 *    positions arrive and every reported rect leaves in SCREEN px, converted through the canvas rect cached on pointer
 *    enter and on resize (never read per frame). `rectOf` is measured from the scene's own numbers, never the DOM.
 *  - The shelf: a pool of `POOL` shelf packs (`shelfPack.ts`), each showing the offer whose index matches its slot
 *    modulo the pool, posed every frame from `shelfPoseInto` while the scroll eases to its whole-step target. Wheel, a
 *    drag on empty shelf space and `scrollBy` move the target. A tab change (`setShelf` with another shelf) slides the
 *    old rack out and the new one in with one overshoot. `onCentre` fires when the scroll settles on a new offer.
 *  - Hover (mouse / pen: touch has no hover): the pack under the pointer lifts, tilts toward it with the opener's tilt
 *    maths and gloss (`packTilt.ts`), its two neighbours lean away a touch, and `onHover` reports it with its lifted rect.
 *    There is no hover while the rack moves (`hoverAllowed`) or while a pack is held or travelling, so a reported rect
 *    never goes stale; it is re-picked from the pointer's last place once settled. A slow wave of light travels along the shelf at rest (`IDLE_AIM`).
 *  - The carry (spec 4.3 to 4.6): every decision goes through the drag state machine (`shopDrag.ts`). A press on a shelf
 *    or hand pack picks it up (`onPickUp`, the crinkle); it follows the pointer with the in-game drag feel (`dragFeel.ts`:
 *    the follow, the recentre and the travel dive), a shelf pack's price tag hangs behind it on a damped spring, and its
 *    place keeps a faint ghost of the pack. The counter line at `lineY` lights while `overLine` (`onOverLine` on each change). An
 *    unaffordable shelf pack carried below the line is pulled back toward it (`rubberY`). Shaking a held pack (three
 *    direction changes within 400 ms, `stepShake`) rattles its cards. Release maps through `release()` to
 *    `onDrop(action, id, rect)` (rect: the pack as drawn at that moment, screen px). `buy` holds the pack at its hand
 *    place with a shimmer until `buySettled(ok)`: ok sends it into the hand, not ok back to the shelf. `play` sends it to
 *    the pedestal, where it stays (the shelf fades) until `setVisible(true)` or the next pick-up. A lost pointer, a
 *    renderer resize, `setInputEnabled(false)` or `setVisible(false)` while holding calls `cancelHeld`: the pack returns
 *    to where it came from, reported as `onDrop('return', ...)`.
 *  - The hand: owned packs fan along the bottom (`handPoseInto`), more than seven stack into a counted pile at the fan's
 *    end (`handPile`); hover lifts one and its neighbours make room; a press on the pile takes its top pack. A purchase
 *    in flight holds a place at the fan's end for the pack on its way in. Each view is bound to ONE pack (`bindFan`):
 *    when the hand changes every pack glides to its new place and a pack new to the fan rises in from below; a hand
 *    that grew by more than one (a box) brings its packs in one after another (`staggerArrivals`), the box itself
 *    sinking into the hand. Hit tests always use the RESTING fan, never the eased poses.
 *  - Returns: a pack put back (above the line, or a hand pack off the pedestal) travels to its place, keeps the tilt it
 *    arrived with and sits down with a small bob (`settleDip`). No snap at arrival.
 *  - One ticker; no allocation per frame; a pack whose pose `alpha` is 0 is not drawn. The ticker idles when nothing
 *    moves only when there is no stage shader (a lit stage never stops: its dust keeps drifting), and always once the
 *    scene has faded out under the opener with no Aether in flight (`hiddenAsleep`); `setVisible(true)` wakes it.
 */
import { isPhone } from '../../deviceClass';
import { Application, CanvasSource, Container, Graphics, Sprite, Text, Texture, type Ticker } from 'pixi.js';
import { ownedEveryNotice, ownsEveryCosmetic, saleOff, type OwnedPack, type PackOffer } from '@game/progression';
import { stageScale } from '../../stage';
import { detachPixiDomEvents } from '../../pixiNoDomEvents';
import { destroyPixiApp, guardAppRender, watchContextLoss } from '../../pixiAppSafety';
import { PIXI_ANTIALIAS } from '../../phoneArt';
import { phonePixiOptions, pixiAllowed } from '../../phoneDiag';
import { followStage } from '../../pixiStageFollow';
import { getDragFeel } from '../../dragFeel';
import { AURA_COLORS } from '../packOpening/packAura';
import { AetherStream, type AetherProgress } from '../packOpening/packAether';
import { makeStage, type StageFx } from '../packOpening/packFx';
import { sealedPackCentre, sealedPackHeight } from '../packOpening/packScene';
import { packGlowRarity } from '../packOpening/packGlow';
import { PACK_GEOM, paintGlossBand } from '../packOpening/packTextures';
import { aimInto, newTilt, stepTilt, tiltEaseK, type TiltState } from '../packOpening/packTilt';
import { CAST_SHADOW_SHIPPED, castShadowTune, onCastShadowTune } from './castShadowTune';
import { CastShadow, LIFT_GROW, STACK_UNDER_MAX, ShelfPack, StackRest, liftPoseInto } from './shelfPack';
import { LOOK_EASE, ShopBackdrop } from './shopBackdrop';
import {
  Placard, SHOP_GROMMET_SRC, SHOP_TAG_SRC, loadTexture, paintContactShadow, paintPackGlow, paintPackShadow, paintTray, placardBadge, placardCount,
} from './shopDressing';
import { AETHER_ICON_SRC } from '../AetherIcon';
import { REFUSED_DROP, shakeAt } from '../../refusedDrop';
import { arrived, buySettled, cancelHeld, canGrabNext, moveHeld, newDrag, pickUp, release, zoneAt, type ShopDrag } from './shopDrag';
import { HAND_FAN_MAX, HAND_RECLINE, clampRack, handPoseInto, isLoopRack, isPairRack, shelfPoseInto, wrapIndex, shopLayout, type PackPose, type ShopLayout } from './shopLayout';
import { HOP_PX, HOP_STEP_MS, hopAt, hopGlowAt, refusedGlide,
  SETTLE_DEPTH, SETTLE_FRAMES, arrivingPlaceHidden, bindFan, handFanInto, hiddenAsleep, inRotatedRect, newPointerVel,
  newShake, newSwing, parksOnArrival, pointerVelDecay, resetPointerVel, resetShake, rubberY, samplePointerVel, settleDip,
  softDead, staggerArrivals, stepShake, stepSwing, chargePoseInto, newChargePose, roomFadeTo, newWarpRing, pulsePoseInto, warpRingInto,
  newReturnFlight, refusedFrom, stepReturn, type HandFan, type ReturnFlight,
  SHELF_DROP_FRAMES, SHELF_DROP_HEIGHT, SHELF_DROP_STAGGER, shelfDropLeft,
} from './shopMotion';
import { startIndex, ownedCount } from './shopModel';
import type { ShopSounds } from './shopSounds';
import { createShopWarp, type ShopWarp } from './shopWarp';

// ---------------------------------------------------------------- public contract

export interface ScreenRect { left: number; top: number; width: number; height: number }

export interface ShopSceneEvents {
  /** Pixi is not allowed here, or its init failed: nothing else will ever fire. */
  onUnavailable(): void;
  /** The shop is drawn with its own pictures (the room, the tags, every pack in view), each one in or given up on. Once. */
  onReady?(): void;
  /** The pack under the pointer changed; `rect` is the lifted pack's, in screen px (null with no pack). */
  onHover(offerId: string | null, rect: ScreenRect | null): void;
  /** The offer on the pedestal changed (null: an empty shelf). */
  onCentre(offerId: string | null): void;
  onPickUp(from: 'shelf' | 'hand', id: string): void;
  onOverLine(over: boolean): void;
  onDrop(action: 'buy' | 'play' | 'return', id: string, rect: ScreenRect): void;
  /** The player asked what is in this pack: its eye, a quick right-click or a long press on it (R-PROG-PACK-24). */
  onInspect(from: 'shelf' | 'hand', id: string): void;
  /** A shelf pack the wallet does not cover (or sold out) was let go below the counter line: it goes back (`onDrop`). */
  onShort(offerId: string): void;
}

export interface ShopScene {
  /** Replaces the rack (a tab change slides it). */
  setShelf(offers: readonly PackOffer[]): void;
  setHand(packs: readonly OwnedPack[]): void;
  setAffordable(ids: ReadonlySet<string>): void;
  scrollBy(steps: number): void;
  buySettled(ok: boolean): void;
  /**
   * A purchase was refused: its pack(s) `packIds` fly, as one, from wherever they are drawn (the counter, the carry, the
   * pedestal) back to `offerId`'s place on the shelf. Call it BEFORE the hand drops them (`setHand`).
   */
  takeBack(packIds: readonly string[], offerId: string): void;
  /** The counter has no room for `look`: the stack in the way (its own, when that is full), or every stack, hops and glows red. */
  hopFull(look: PackOffer['look']): void;
  /**
   * The counter pack `packId` (its stack's top) goes to the pedestal by itself, as if clicked (`onPickUp`, never `onDrop`).
   * The id of the pack that went, or null when none could.
   */
  playFromCounter(packId: string): string | null;
  /** Measured from the scene's own numbers, never the DOM. Null when the pack is not in view. */
  rectOf(id: string): ScreenRect | null;
  /**
   * Aether streams from the wallet gem (`from`, screen px) into the pack `toId` (the one being bought, held at the hand,
   * or on the shelf / in the hand). `progress` hears the fraction landed and `done` exactly once; at once (1, true) with
   * no WebGL, no scene or an unknown pack.
   */
  payAether(from: ScreenRect, toId: string, progress: AetherProgress): void;
  /**
   * Aether comes IN to the wallet (a refund from the duplicates of a pack just opened): it streams up from the middle of
   * the stage, where the opening's Aether tally stood, into the wallet gem at `to` (SCREEN px). With no stream to draw,
   * `progress(1, true)` at once.
   */
  gainAether(to: ScreenRect, progress: AetherProgress): void;
  setInputEnabled(on: boolean): void;
  /** The handoff to the opener. */
  setVisible(on: boolean, fadeMs: number): void;
  /**
   * The opener's showcase stands over the shop (R-PROG-PACK-28): the room and the counter are up, the shelf stays away, and
   * only a pack on the counter can be picked up (no shelf, no scrolling). Off: the shelf comes back.
   */
  setShowcase(on: boolean): void;
  /**
   * The played pack charges up on the pedestal (on: once it has parked it rises slowly and sways over
   * `SHOP_PLAY_CHARGE_MS`, then hovers at the top; off: it stops). Leaving the pedestal clears it too.
   */
  charge(on: boolean): void;
  /** The charge lets go: the pack pulses, the warp aura goes out from it and it settles to rest, over `SHOP_PLAY_PULSE_MS`. */
  releaseCharge(): void;
  destroy(): void;
}

/** The least time a played pack rises on the pedestal before it may let go (owner 2026-11-29: "slowly rise and wiggle"). */
export const SHOP_PLAY_CHARGE_MS = 750;
/** The pulse, its warp aura and the settle back to rest, before the opener takes over ("it should pulse and then settle"). */
export const SHOP_PLAY_PULSE_MS = 620;

// ---------------------------------------------------------------- constants (dt = 60 Hz frames)

/** A pool slot showing nothing (a ring's places run below zero, so -1 is a real place). */
const NO_PLACE = -(1 << 30);
/** Shelf packs in the pool: every index a fractional scroll can show. A pack is visible until 3.6 steps out from the centre
 *  (`shelfPoseInto`), so mid-scroll the NEXT edge pack is already fading in: with 7 it had no slot until the scroll crossed a
 *  whole step, and popped in at the peek alpha (owner 2026-11-27: "can we have the side cards fade in instead of pop in?"). */
const POOL = 9;
const FRAME_MS = 1000 / 60;
/** A cap on one frame's dt: a hitch never jumps the rack. */
const MAX_DT = 3;
/** The scroll's ease toward its target, per 60 Hz frame. */
const SCROLL_EASE = 0.16;
/** Below this the scroll snaps to its target (so it settles exactly and `onCentre` can fire). */
const SCROLL_SETTLE = 0.002;
/** A hovered pack's lift ease, per 60 Hz frame, and its snap. */
const LIFT_EASE = 0.22;
const LIFT_SETTLE = 0.002;
/** A tab change: the old rack leaves (ease in) then the new one arrives (ease out with one overshoot), in dt frames. */
const SLIDE_OUT = 11;
const SLIDE_IN = 28;
/** How far the rack travels to leave, in canvas widths. */
const SLIDE_DIST = 1.1;
/** The arrival's overshoot (easeOutBack's constant: about 4% of the travel). */
const SLIDE_BACK = 1.0;
/** Wheel travel (px) per scroll step. */
const WHEEL_STEP = 60;
/** A pack's width over its height. */
const ASPECT = PACK_GEOM.W / (PACK_GEOM.H + PACK_GEOM.BODY_H);
/** The stage's energy at rest, and its slow breath. */
const STAGE_ENERGY = 0.34;

const SLIDE_NONE = 0, SLIDE_OUT_PHASE = 1, SLIDE_IN_PHASE = 2;

/** A travelling pack's ease toward its target, per 60 Hz frame, and how close (canvas px) counts as arrived. */
const TRAVEL_EASE = 0.2;
/** How many refused packs may fly back to the shelf at once. */
const RETURNS = 3;
const ARRIVE_PX = 0.75;
/** A held pack's size ease toward its carried size (the drag dive's `scale`), per 60 Hz frame. */
const HELD_SIZE_EASE = 0.3;
/** How far past the counter line (in the held pack's heights) an unaffordable pack can be pulled. */
const RUBBER_REACH = 0.22;
/** The buying shimmer: the gloss sweeps back and forth across the waiting pack (radians per frame), and how far up it hangs. */
const SHIMMER_RATE = 0.11;
const BUY_HANG = 0.18;
/** A hovered hand pack rises this share of its height, at full lift. */
const HAND_RISE = 0.35;
/** The glow of a stack in the way of a purchase (the Aether count's refusal red). */
const FULL_RED = 0xff3a2c;
/** A hovered shelf pack's two neighbours lean away (radians) and step aside (pack widths), at full lift. */
const LEAN_ROT = 0.012;
const LEAN_PUSH = 0.03;
/** A shelf place emptied by a pick-up fills back in at this ease (a restock), per 60 Hz frame. */
const RESTOCK_EASE = 0.12;
/** A taken pack's ghost on its place (alpha), and how far a restocked pack swells as it fills back in (its height). */
const GHOST = 0.2;
/** A shelf pack at or below this alpha (one peeking in at the rack's edge) shows no price tag; the tag fades in above it (owner 2026-11-27: "the tag of the ghost card pack is overlapping the card pack actually being displayed"). */
const TAG_PEEK_GONE = 0.45;
const RESTOCK_POP = 0.07;
/** The entrance: its ease per 60 Hz frame, how far the shelf drops in and the hand rises (canvas heights). */
const ENTER_EASE = 0.11;
const ENTER_DROP = 0.05;
const ENTER_RISE = 0.14;
/** Steps taken with every picture in before the scene says it is ready: the frame after the first has uploaded them. */
const READY_FRAMES = 2;
/**
 * THE SHELF'S IDLE LIFE: one slow wave of light travels along the shelf (each pack turns a hair toward it, so its gloss
 * drifts). It replaced a per-pack scale "breath" with random phases, which read as jitter (owner 2026-11-25).
 */
const IDLE_AIM = 0.07;
const IDLE_RATE = 0.011;
const IDLE_PHASE = 0.7;
/**
 * The carried pack's dive: the aim is low-passed (per 60 Hz frame) and the first `DIVE_DEAD` canvas px / frame of speed
 * are taken off (a soft dead zone: a crawl never dives, and there is no step where a crawl becomes a move).
 */
const DIVE_EASE = 0.18;
const DIVE_DEAD = 0.6;
/**
 * The carried pack glides from where it was grabbed onto the pointer at this ease (per 60 Hz frame) at most: a pack is
 * far bigger than a card, so the in-game recentre (`dragFeel.recenter`) would throw it a pack's height in three frames.
 */
const PACK_RECENTER = 0.22;
/**
 * The counter line's pull on an unaffordable pack eases in and out (per 60 Hz frame), so it never jumps when the pack's
 * affordability changes under it.
 */
const RUBBER_EASE = 0.45;
/** The hanging price tag fades in at a pick-up and out at a drop, and a taken pack fades to its ghost (per 60 Hz frame). */
const TAG_FADE = 0.25;
/** A sold box sinks into the hand and fades (per 60 Hz frame) while its packs rise into the fan. */
const BOX_FADE = 0.16;
/** An acceleration below this (pack heights per frame^2) is noise: the tag is left to settle. */
const SWING_NOISE = 2e-4;
/**
 * THE HAND RE-FANS: each hand pack glides to its new place at this ease (per 60 Hz frame) when the hand changes, and
 * snaps once within `HAND_GLIDE_SETTLE` canvas px. A pack new to the fan rises in from this far below its place (its
 * own heights).
 */
const HAND_GLIDE = 0.16;
const HAND_GLIDE_SETTLE = 0.2;
const HAND_RISE_FROM = 1.3;
/** A box's packs arrive one after another, this far apart (60 Hz frames: about 70 ms), the first after a beat. */
const BOX_STAGGER = 70 / FRAME_MS;
const BOX_FIRST = 4;
/** The counter line: resting, while a pack is carried, and its ease; the lit glow eases at the same rate. */
const LINE_REST = 0.14;
const LINE_HELD = 0.4;
const LINE_EASE = 0.2;
const LINE_COLOR = 0xffd27a;

/** The shelf fades out while a played pack goes to the pedestal, per 60 Hz frame. */
const RACK_FADE_EASE = 0.15;
/** The price tag's text and the pile's count, as shares of a shelf / hand pack's height. */
/**
 * THE HAND LIES ON THE COUNTER (owner 2026-11-25): each pack rests tilted back by this many degrees (its top edge away),
 * so it is foreshortened like the counter under it, and stands up to face the player as it is hovered. Each casts a
 * shadow: this dark at rest, offset down and right by these shares of the pack's height, lighter and further as it lifts.
 */
// THE LIGHT IS BEHIND THE PACKS (the lanterns on the back wall), so every shadow falls FORWARD, toward the viewer: it
// shows along a pack's near edge and nowhere else (owner 2026-11-25 / 26: "the shadow should be cast on the front of the
// card packs"). `w` is the soft shadow's width as a share of the pack's: under 1, so none shows at the sides.
// (owner 2026-11-26: "the shadows make the packs look like they are hovering": lighter, and tight to the pack's foot)
// (owner 2026-11-27, the realism pass: a thin pack's cast shadow is SHORT and fairly sharp; as the pack lifts it slides
// further off, spreads by `spread` and fades to `lifted` of its strength)
// (owner 2026-11-27: the contact shadow went "lower that opacity by 65%", then "another 50%"; it is OFF for now, alpha 0: "remove
// the other shadow so we know what is what". The cast shadow follows the pack outline (`CastShadow`); its place, blur, size and
// strength at rest are `castShadowTune.ts` (a dev tuner over them). `lift`, `spread`, `lifted`: how it moves as the pack lifts.)
const HAND_SHADOW = { lift: 0.12, spread: 0.16, lifted: 0.45 } as const;
/**
 * The hand packs' CONTACT shadow (owner 2026-11-25: "add shadows here to make it look a bit more like its against the
 * table"): tight and dark under the pack's own outline, offset by these shares of its height. As the pack lifts it
 * fades to `lifted` of its strength and slides `away` times further off (the pack has left the wood).
 */
/**
 * A SELECTED hand pack glows (owner 2026-11-25: "when the card is selected, have it glow"): the light round a pack as it
 * stands up under the pointer, in its rarity's colour, this strong at full lift.
 */
const HAND_GLOW = 0.85;
const GLOW_TINT: Readonly<Record<string, number>> = { common: 0xdfe6f2, rare: 0x6fb4ff, epic: 0xc88bff, legendary: 0xffc55a, ancient: 0x7ff2e2 };
/**
 * A HOVERED shelf pack glows softly in its own main colour (owner 2026-11-27: "when hovering a card, it should subtly glow
 * its main color"), this strong at full lift: the wrapper's colour for a themed pack (the Launch Pack is wine red), its
 * rarity's for a rarity pack, the foil's teal for a category pack.
 */
const SHELF_GLOW = 0.5;
const THEMED_GLOW: Readonly<Record<string, number>> = { 'themed-launch': 0xe0466e };
const CATEGORY_GLOW = 0x5cc0c4;
export function shelfGlowTint(look: PackOffer['look']): number {
  if (look.kind === 'themed') return THEMED_GLOW[look.id] ?? 0xe07aa2;
  if (look.kind === 'category') return CATEGORY_GLOW;
  return GLOW_TINT[packGlowRarity(look)] ?? 0xffd27a;
}
/** A stack's count ("x4"): its size as a share of a hand pack's height, and where it sits (shares of the pack's width and height from its centre). */
// (owner 2026-11-26: centred on the pack's foot, so a count never lies over the next stack)
const STACK_COUNT = { font: 0.1, x: 0, y: 0.34 } as const; // on the foot edge, under the pack's name
/** A pack's type: packs of one type lie in one stack. */
const lookKeyOf = (look: OwnedPack['look']): string => `${look.kind}:${look.id}`;
const HAND_CONTACT = { alpha: 0, dx: 0, dy: 0.04, lifted: 0.1, away: 3 } as const; // tight to the outline; nearly gone once the pack is off the wood
/** The owned-every notice, in its own units at a pack OWNED_NOTE.packH tall: its width, padding, type, and its centre's drop from the pack's middle (shares of the pack's height). */
const OWNED_NOTE = { packH: 400, w: 236, pad: 14, font: 17, y: 0.06 } as const;
/** The stack behind a deal: at most this many packs (stock 5 = the front pack and 4 behind), each this share of the pack's width right and of its height up, and darker as it goes back. */
const STOCK_STACK = { max: 4, dx: 0.018, dy: 0.01, tints: [0xa8a8a8, 0x8c8c8c, 0x747474, 0x606060] } as const; // owner 2026-11-27: "make the stack less aggressive" (was 0.045 / 0.022)
/**
 * Each pack behind sits a little askew (owner 2026-11-27: "make the stack a bit more natural and slightly askew looking"):
 * its own turn (1 to 3 degrees, either way) and an uneven step, peeking out on both sides. Seeded by the offer, so it never
 * moves between frames.
 */
const STACK_ASKEW_DEG = { min: 1, max: 3 } as const;
/** Per offer: each pack behind's [x step (pack widths, signed), y step (pack heights), turn (radians)]. */
const stackAskewCache = new Map<string, readonly (readonly [number, number, number])[]>();
export function stackAskew(offerId: string): readonly (readonly [number, number, number])[] {
  const hit = stackAskewCache.get(offerId);
  if (hit) return hit;
  let h = 2166136261;
  for (let i = 0; i < offerId.length; i++) { h ^= offerId.charCodeAt(i); h = Math.imul(h, 16777619); }
  const rnd = (): number => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
  const out: (readonly [number, number, number])[] = [];
  for (let k = 0; k < STOCK_STACK.max; k++) {
    const side = k % 2 === 0 ? 1 : -1; // alternate sides, so edges show left and right
    const x = side * STOCK_STACK.dx * (0.6 + 0.9 * rnd()) * (1 + 0.35 * k);
    const y = STOCK_STACK.dy * (0.6 + 0.8 * rnd()) * (k + 1);
    const turn = (rnd() < 0.5 ? -1 : 1) * (STACK_ASKEW_DEG.min + (STACK_ASKEW_DEG.max - STACK_ASKEW_DEG.min) * rnd()) * (Math.PI / 180);
    out.push([x, y, turn]);
  }
  stackAskewCache.set(offerId, out);
  return out;
}
/**
 * A deal's "N left": its type at a SHELF pack STOCK_LABEL.packH tall, and its gap above the pack (a share of a SHELF pack's
 * height). Both follow the layout, never the pack's own size, so every label is the same size and the same height above
 * its pack, featured, hovered or not (owner 2026-11-27: "make each of the numbers and letters the same size no matter what.
 * raise it up slightly"; was gap 0.015 of the pack's own height).
 */
// owner 2026-11-27: 2px smaller, white; 2026-11-28: 1px smaller again, the number light gold
const STOCK_LABEL = { packH: 400, font: 21, gap: 0.04, numberFill: 0xffe08a } as const;
/**
 * THE EYE over the hovered shelf pack's top-left corner, across from its stock label: what is in the pack (Mike 2026-11-30,
 * moving it from under the counter, where the pack's hover card covered it: "lets change it to on hover and make it here
 * instead of the bottom right"). Sizes at a SHELF pack STOCK_LABEL.packH tall, like the label's; `up`: its centre over the
 * label's foot, `right`: in from the pack's edge. The press reaches `hit` art sizes each way, down to the pack's edge, so the pointer can walk from the pack to
 * its eye without the pack losing its hover. `grow`: under the pointer.
 * `fade`: frames it takes to come, and to go, the same curve both ways (Mike: "have it fade in in the same way it fades out
 * after hover").
 */
const EYE = { src: '/medallions/watcher.webp', size: 62, up: 12, right: 10, hit: 0.5, grow: 1.16, fade: 14 } as const;
/** A press that travels no further than this (canvas px) is a click: past it a right press is a slide of the rack. */
export const INSPECT_SLOP = 8;
const TAG_FONT = 0.0525; // owner 2026-11-25: "make the tag smaller by 30%" (was 0.075)
/**
 * THE PRICE TAGS: where the twine is tied (a share of the pack's height in from its top-left corner), how far the tag
 * hangs out to the left at rest (radians, clockwise), and the knot acceleration under which it does not stir.
 */
const TAG_INSET = { x: 0.055, y: 0.068 } as const; // owner 2026-11-26: tied further in and lower, on the spot he marked (was 0.035 both ways)
const TAG_REST = 0.3;
const TAG_ACC_DEAD = 0.00002;
const PILE_FONT = 0.16;
const FONT = 'Outfit, sans-serif';
const ZERO_RECT: ScreenRect = { left: 0, top: 0, width: 0, height: 0 };

const clamp1 = (v: number): number => (v < -1 ? -1 : v > 1 ? 1 : v);
/** `k` per 60 Hz frame as a step over `dt` frames (frame-rate independent). */
const easeK = (k: number, dt: number): number => (k >= 1 ? 1 : 1 - Math.pow(1 - k, dt));

/**
 * Whether a pack may be hovered this frame. Never while the rack moves (a tab slide, a scroll drag, or the scroll still
 * easing to its target): a hovered pack's reported rect would go stale as it travels. Once the rack settles the scene
 * re-picks the hover from the pointer's last position (it need not move) and reports the settled rect.
 */
export function hoverAllowed(
  pointerOn: boolean, inputOn: boolean, shown: boolean, sliding: boolean, scrollDrag: boolean, scrolling: boolean,
): boolean {
  return pointerOn && inputOn && shown && !sliding && !scrollDrag && !scrolling;
}

const easeOutBack = (u: number): number => {
  const c3 = SLIDE_BACK + 1, v = u - 1;
  return 1 + c3 * v * v * v + SLIDE_BACK * v * v;
};

class ShopSceneImpl implements ShopScene {
  private app: Application | null = null;
  private destroyed = false;
  /** Pictures of the dressing still loading (the packs and the backdrop keep their own), and the frames left to `onReady`. */
  private artPending = 0;
  private readonly artIn = (): void => { this.artPending--; };
  private readyFrames = READY_FRAMES;
  private resizeObs: ResizeObserver | null = null;
  private unavailableFired = false;

  // what the shell asked for (kept across init)
  private offers: readonly PackOffer[] = [];
  /** The rack waiting for the old one to slide out (a tab change in flight). */
  private pending: readonly PackOffer[] | null = null;
  private hand: readonly OwnedPack[] = [];
  private affordable: ReadonlySet<string> = new Set();
  private inputOn = true;

  // the scene
  private L: ShopLayout = shopLayout(1, 1);
  /** Where the opener draws its sealed pack on this canvas (a played pack ends there, so the handoff has no jump). */
  private sealed = { x: 0, y: 0, h: 0 };
  private stage: StageFx | null = null;
  private bandTex: Texture | null = null;
  private rack: Container | null = null;
  // the dressing (shopDressing.ts): the hand's light and a price tag (`Placard`) hanging off each shelf slot's pack
  private tray: Sprite | null = null;
  /** The hand packs' shadows on the counter (one per hand view, under the hand). */
  private handShadows: CastShadow[] = [];
  /**
   * THE HAND IS STACKS (owner 2026-11-25): `hand` holds each stack's TOP pack, in the order the types first appear, so a
   * fan place is a stack. `handAll` is every owned pack, `stackN[j]` how many packs stack `j` holds, `handKeys[j]` its
   * type (the views are bound by type, so a stack keeps its view when its top pack is opened).
   */
  private handAll: readonly OwnedPack[] = [];
  private stackN: number[] = [];
  private handKeys: { packId: string }[] = [];
  private readonly stackRests: StackRest[] = [];
  private readonly stackCounts: Text[] = [];
  private readonly stackCountN = new Int32Array(HAND_FAN_MAX).fill(-1);
  private restLayer: Container | null = null;
  private countLayer: Container | null = null;
  /** Scratch: where a tag's knot lands on its (tilted) pack. */
  private readonly tagPt = { x: 0, y: 0 };
  private shadowLayer: Container | null = null;
  /** The room in layers (shopBackdrop.ts): the wall and the counter under the packs, the foreground over them. */
  private backdrop: ShopBackdrop | null = null;
  private readonly placards: Placard[] = [];
  /** Per pool slot: the "you own every cosmetic" notice over its pack, and the text it last showed. */
  private readonly ownedNotes: { view: Container; text: Text; said: string }[] = [];
  /** Per pool slot: the packs stacked behind a limited deal, one per pack left after the front one. */
  private readonly stockStacks: Sprite[][] = [];
  /** Per pool slot: a limited deal's "N left", above its pack's top-right corner. */
  private readonly stockLabels: Text[] = [];
  /** Per pool slot: a themed pack's collection count, "owned/total", under its pack's bottom-right corner. */
  private readonly ownedCounts: Text[] = [];
  /** Per pool slot: its eye; and the slot whose eye the pointer is on (-1: none). */
  private readonly eyes: Sprite[] = [];
  private eyeHover = -1;
  /** Per pool slot: how far its eye's fade has come, 0..1. */
  private readonly eyeFade = new Float32Array(POOL);
  /** A press that may end as a look inside a pack: its pointer, where it began, what it began on. */
  private readonly press = { active: false, id: -1, x: 0, y: 0, from: 'shelf' as 'shelf' | 'hand', pack: '' };
  private readonly dressTex: Texture[] = [];
  /** The cast shadow's texture and the canvas it is painted on (repainted when the dev tuner's blur changes). */
  private castCanvas: HTMLCanvasElement | null = null;
  private castTex: Texture | null = null;
  private castBlur = CAST_SHADOW_SHIPPED.blur;
  private offCastTune: (() => void) | null = null;
  /** The shelf's price tags (in front of the packs): they ride the entrance and fade with the rack. */
  private placardLayer: Container | null = null;
  /** The offer each slot's placard was last written for (offers are immutable quotes): rewritten only on a change. */
  private readonly placardOf: (PackOffer | null)[] = new Array<PackOffer | null>(POOL).fill(null);
  /** Per pool slot: when its returned pack began to sit down (scene frames; -1: not settling). */
  private readonly slotSettle = new Float64Array(POOL).fill(-1);
  /** THE ENTRANCE (0..1): the shelf drops into place and the hand rises, at first show and on every return. */
  private enter = 0;
  /** The price tags' scale for this canvas (`layout`). */
  private placardK = 1;
  /** Per pool slot: its tag's swing, and its knot's last x and speed (the rack moving under it sets it swinging). */
  private readonly tagSwing = Array.from({ length: POOL }, () => newSwing());
  private readonly tagX = new Float64Array(POOL).fill(NaN);
  private readonly tagV = new Float64Array(POOL);
  /** The carried pack's own tag, and the offer it was last written for. */
  private heldTag: Placard | null = null;
  private heldTagOf: PackOffer | null = null;
  private readonly packs: ShelfPack[] = [];
  /** Per pool slot: the offer index and id it shows (-1 / null: none), its eased aim and its lift. */
  private readonly slotIdx = new Int32Array(POOL).fill(NO_PLACE);
  private readonly slotId: (string | null)[] = new Array<string | null>(POOL).fill(null);
  private readonly slotTilt: TiltState[] = Array.from({ length: POOL }, newTilt);
  private readonly slotLift = new Float64Array(POOL);
  /** Per pool slot: its eased lean away from a hovered neighbour (-1..1) and its restock fade (0..1). */
  private readonly slotLean = new Float64Array(POOL);
  private readonly slotShow = new Float64Array(POOL).fill(1);
  private time = 0;
  /** When the shelf began to drop back in after the showcase (`this.time`), or -1. */
  private dropAt = -1;

  // the hand: a pool of HAND_FAN_MAX views, each bound to ONE PACK (`bindFan`) and shown at that pack's fan place (place
  // j shows hand pack j; the last is the pile's top), so a pack keeps its own motion when its place changes
  private handLayer: Container | null = null;
  private readonly handPacks: ShelfPack[] = [];
  /** Per view: the pack it shows (null: free), its hover lift, its eased place (x, y, rotation), aim and settle start. */
  private readonly handViewId: (string | null)[] = new Array<string | null>(HAND_FAN_MAX).fill(null);
  private readonly handLift = new Float64Array(HAND_FAN_MAX);
  private readonly hx = new Float64Array(HAND_FAN_MAX);
  private readonly hy = new Float64Array(HAND_FAN_MAX);
  private readonly hr = new Float64Array(HAND_FAN_MAX);
  private readonly hAimX = new Float64Array(HAND_FAN_MAX);
  private readonly hAimY = new Float64Array(HAND_FAN_MAX);
  private readonly hSettle = new Float64Array(HAND_FAN_MAX).fill(-1);
  /**
   * A pack still gliding in when the next one was grabbed (`handOff`): 1 as it is handed to its own view, easing to 0 on
   * its place; the height it had; whether it lands as a new pack (its sound, its count).
   */
  private readonly hCarry = new Float64Array(HAND_FAN_MAX);
  private readonly hCarryH = new Float64Array(HAND_FAN_MAX);
  private readonly hLands = new Uint8Array(HAND_FAN_MAX);
  /** A hop's start (`this.time`), or -1. */
  private readonly hHop = new Float64Array(HAND_FAN_MAX).fill(-1);
  /** Fan place -> view (-1: none), and the views bound fresh by the last `bindFan`. */
  private readonly placeView = new Int32Array(HAND_FAN_MAX).fill(-1);
  private readonly viewFresh = new Uint8Array(HAND_FAN_MAX);
  /** False when the hand or its fan changed: the views are rebound on the next frame. */
  private handBound = false;
  /** Whether a hand has been shown yet (the first one stands in place: the entrance raises it). */
  private handShown = false;
  /** Packs waiting their turn to arrive (a box's packs come in one by one): pack id -> scene time (frames). */
  private readonly arrivals = new Map<string, number>();
  /** The pile's count as last written. */
  private pileN = -1;
  /** The place under the pointer (-1: none). */
  private handHover = -1;
  private pileText: Text | null = null;
  private readonly fan: HandFan = { places: 0, shown: 0, piled: 0 };
  /** The (hand size, reserve) the fan was last computed for; -1 forces a recompute. */
  private fanKey = -1;

  // the carry
  private readonly drag: ShopDrag = newDrag();
  private heldPack: ShelfPack | null = null;
  /** The Aether stream out of the wallet: above the packs, stepped in the one ticker. Null without WebGL. */
  private aether: AetherStream | null = null;
  private readonly held = {
    pointerId: -1, touch: false, from: 'shelf' as 'shelf' | 'hand',
    /** The dive's aim, low-passed. */
    aimX: 0, aimY: 0,
    /** Where it is drawn (canvas px) and its height and rotation. */
    x: 0, y: 0, h: 0, rot: 0,
    /** Its height when picked up (it is carried at the drag dive's `scale` of this). */
    srcH: 0,
    /** The offset from the pointer to the pack's centre, easing to 0 (the recentre). */
    ax: 0, ay: 0,
    /** The smoothed travel per frame (the dive) and last frame's (the tag's push). */
    vx: 0, vy: 0, pvx: 0,
    /** The hand's size when the purchase was dropped (a place is held at the fan's end until the hand grows). */
    buyN: 0,
    /** The bought pack's type, whether a stack of it already lay in the hand (it lands ON that stack), and how many packs were owned. */
    buyKey: '', onto: false, buyTotal: 0,
    /** The counter line's eased pull (canvas px, added to y), the tag's eased alpha and the pack's own alpha. */
    rub: 0, tagA: 0, alpha: 1,
    /** The purchase is a box (`contains > 1`): its packs rise into the fan one by one, the box itself sinks and fades. */
    box: false,
    /** Where the pointer went down (canvas px), and whether it has since travelled past `INSPECT_SLOP` (then not a click). */
    downX: 0, downY: 0, slid: false,
    /** A refused pack's way home (R-PROG-PACK-48): how far into it (ms; -1: not refused), and where it set off. */
    no: -1, nx: 0, ny: 0, nh: 0, nr: 0,
  };
  /** When the carried pack was let go (`performance.now()`). */
  private letGoAt = 0;
  /** The pointer's velocity while a pack is held, from its coalesced samples (`shopMotion.ts`). */
  private readonly vel = newPointerVel();
  /** A pointer sample in canvas px (scratch). */
  private readonly sample = { x: 0, y: 0 };
  /**
   * Refused purchases flying back to the shelf (`takeBack`), apart from the carry so another pack may be held meanwhile.
   * `offerId` null: free. `fills`: its place stands empty (a ghost) until it lands (one flight per place does).
   */
  private readonly returns: { pack: ShelfPack; fly: ReturnFlight; offerId: string | null; fills: boolean; tint: number }[] = [];
  /** A played pack resting on the pedestal after its travel (the shell hides the scene). */
  private parkedId: string | null = null;
  /**
   * THE CHARGE (owner 2026-11-29: "Every opening", "Charge-up"; R-PROG-PACK-21): a played pack winds up on the pedestal
   * before the opener takes over. `chargeOn` from `charge(true)`; `chargeP` (0..1) runs over `SHOP_PLAY_CHARGE_MS` once
   * the pack is parked, then holds at 1 (the purchase may still be unconfirmed). `pulseU` (0..1, -1 before it):
   * `releaseCharge()` started the pulse and settle (`pulsePoseInto`) and the warp aura (`warp`). Cleared whenever the
   * pack leaves the pedestal.
   */
  private chargeOn = false;
  private chargeP = 0;
  private pulseU = -1;
  private readonly warpRing = newWarpRing();
  /** The pulse's warp aura over the whole stage (WebGL only; enabled only while it plays). */
  private warp: ShopWarp | null = null;
  /** The warp filter is drawn (unseen) for its first frames so its program is built with the scene, never mid-pulse. */
  private warpWarm = 0;
  private chargeTint = 0xffd27a;
  private readonly chargePose = newChargePose();
  /** `setVisible(true)` landed while a played pack was still travelling: it must not park when it arrives. */
  private shownAgain = false;
  private rackAlpha = 1;
  /** The counter's packs (the hand, its shadows, rests and counts): away for a played pack, but UP for the showcase. */
  private counterAlpha = 1;
  /** The opener's showcase is over the shop (`setShowcase`). */
  private showcase = false;
  /** The room (backdrop + the counter's pool of light): it outlasts the cards, fading only at the pulse. */
  private roomAlpha = 1;
  private readonly shake = newShake();
  private readonly swing = newSwing();
  private readonly lastMove = { x: 0, y: 0 };
  private lineBase: Graphics | null = null;
  private lineLit: Graphics | null = null;
  private readonly line = { base: LINE_REST, lit: 0 };
  private readonly tintTo = new Float32Array([0.6, 0.66, 0.78]);

  // the rack's motion
  private scroll = 0;
  private target = 0;
  /** An even rack: centred between `target` and `target + 1`, both at the pedestal size (`shopLayout.ts`). */
  private pair = false;
  /** A ring (more than five offers): `scroll` and `target` are unbounded PLACES, and place `i` shows offer `i mod count`. */
  private loop = false;
  private centreKnown = false;
  private centreId: string | null = null;
  private readonly slide = { phase: SLIDE_NONE, t: 0, from: 0 };
  private rackX = 0;
  private readonly fade = { alpha: 1, to: 1, rate: 1 };

  // input (canvas px)
  private readonly rect = { l: 0, t: 0, w: 0, h: 0, valid: false };
  private pointerOn = false;
  private readonly pointer = { x: 0, y: 0 };
  private readonly scrollDrag = { active: false, id: -1, startX: 0, startTarget: 0 };
  private wheelAcc = 0;
  private hoverSlot = -1;
  /** After a refusal: no counter pack rises until the pointer has moved off where the refused pack was let go. */
  private shy = false; private shyX = 0; private shyY = 0;
  private hoverId: string | null = null;
  private readonly hoverAim = { x: 0, y: 0 };

  // scratch (no per-frame allocation)
  private readonly pose: PackPose = { x: 0, y: 0, h: 0, rot: 0, alpha: 0 };
  private readonly lifted: PackPose = { x: 0, y: 0, h: 0, rot: 0, alpha: 0 };
  /** Where the pack last hit by `packAt` RESTS (no lift, no lean): the stable frame its hover aim is measured in. */
  private readonly rest = { x: 0, y: 0, h: 0 };
  private readonly goal: PackPose = { x: 0, y: 0, h: 0, rot: 0, alpha: 0 };
  private readonly heldPose: PackPose = { x: 0, y: 0, h: 0, rot: 0, alpha: 1 };

  constructor(
    private readonly host: HTMLElement,
    private readonly events: ShopSceneEvents,
    private readonly sounds: ShopSounds,
  ) {}

  // ---------------------------------------------------------------- lifecycle

  async init(): Promise<void> {
    if (this.destroyed) return;
    if (!pixiAllowed()) { this.unavailable(); return; } // no Pixi: every method stays a no-op
    let app: Application | null = null;
    try {
      const res = Math.min(window.devicePixelRatio || 1, 2) * stageScale();
      app = new Application();
      await app.init(phonePixiOptions({
        resizeTo: this.host,
        backgroundAlpha: 0,
        antialias: PIXI_ANTIALIAS,
        autoDensity: true,
        resolution: res,
        preference: 'webgl',
        powerPreference: 'high-performance',
      }, stageScale())); // phone policy (phoneDiag.ts)
      detachPixiDomEvents(app); // our own native pointer listeners below; no Pixi EventSystem
      followStage(app);
      guardAppRender(app, 'shopScene');
      watchContextLoss(app, 'shopScene');
      if (this.destroyed) { destroyPixiApp(app); return; }
      this.app = app;
      this.build(app);
    } catch (e) {
      console.error('[shopScene] pixi init failed; the shell falls back to the scene-less shop:', e);
      if (app && this.app !== app) { try { destroyPixiApp(app); } catch { /* half-built */ } }
      const wanted = !this.destroyed;
      this.teardown();
      if (wanted) this.unavailable();
    }
  }

  private unavailable(): void {
    if (this.unavailableFired) return;
    this.unavailableFired = true;
    this.events.onUnavailable();
  }

  private build(app: Application): void {
    const webgl = (app.renderer as { name?: string }).name === 'webgl';
    this.stage = makeStage(webgl);
    if (webgl) {
      this.warp = createShopWarp();
      app.stage.filters = [this.warp.filter];
      app.stage.filterArea = app.screen;
      this.warp.filter.enabled = true; // drawn at strength 0 for its first frames: its program is built now (`warpWarm`)
      this.warpWarm = 2;
    }
    if (this.stage) { app.stage.addChildAt(this.stage.mesh, 0); this.stage.mesh.visible = true; this.stage.u.uTint.set(this.tintTo); }
    this.bandTex = new Texture({ source: new CanvasSource({ resource: paintGlossBand() }) });
    // THE DRESSING: the hand's pool of light, and (further down) the price placards
    const tex = (c: HTMLCanvasElement): Texture => { const t = new Texture({ source: new CanvasSource({ resource: c }) }); this.dressTex.push(t); return t; };
    this.backdrop = new ShopBackdrop();
    app.stage.addChild(this.backdrop.back);
    this.tray = new Sprite(tex(paintTray()));
    this.tray.anchor.set(0.5);
    app.stage.addChild(this.tray);
    const rack = new Container();
    const shelfGlowTex = tex(paintPackGlow());
    for (let s = 0; s < POOL; s++) {
      const p = new ShelfPack(webgl, this.bandTex);
      p.enableGlow(shelfGlowTex);
      this.packs.push(p);
      rack.addChild(p.view);
    }
    // a daily deal's stock stands behind it as a stack of the same pack (owner 2026-11-27: "create a visual stack of card
    // packs equal to how many are left. this should only be in the featured section")
    for (let s = 0; s < POOL; s++) {
      const row: Sprite[] = [];
      for (let k = 0; k < STOCK_STACK.max; k++) {
        const sp = new Sprite(Texture.EMPTY);
        sp.anchor.set(0.5);
        sp.visible = false;
        sp.eventMode = 'none';
        row.push(sp);
        rack.addChild(sp);
      }
      this.stockStacks.push(row);
    }
    rack.sortableChildren = true; // draw order is set per pack in `rackStep` (outer packs behind inner ones)
    this.rack = rack;
    app.stage.addChild(rack);
    // every pack's price tag hangs off its top-left corner, in FRONT of the packs
    const cards = new Container();
    for (let s = 0; s < POOL; s++) {
      const pl = new Placard(Texture.EMPTY, FONT);
      this.placards.push(pl);
      cards.addChild(pl.view);
    }
    // the notice over a pack the player owns every cosmetic of, under the tags
    for (let s = 0; s < POOL; s++) {
      const view = new Container();
      const bg = new Graphics();
      const text = new Text({ text: '', style: { fontFamily: FONT, fontSize: OWNED_NOTE.font, fontWeight: '700', fill: 0xffffff, align: 'center', wordWrap: true, wordWrapWidth: OWNED_NOTE.w - OWNED_NOTE.pad * 2, lineHeight: OWNED_NOTE.font * 1.25 } });
      text.anchor.set(0.5);
      view.addChild(bg, text);
      view.visible = false;
      view.eventMode = 'none';
      this.ownedNotes.push({ view, text, said: '' });
      cards.addChildAt(view, 0);
    }
    // a limited deal's stock, above its pack (owner 2026-11-27: "put the amount left here, not in the tag"); it reads "Stock: N", the
    // word white and the number light gold, `<n>` (owner 2026-11-28: "can we change from N LEFT to Stock: N ? and lower the
    // size of the font by 1 px? lets have the stock number a light golden yellow")
    for (let s = 0; s < POOL; s++) {
      const t = new Text({ text: '', style: { fontFamily: FONT, fontSize: STOCK_LABEL.font, fontWeight: '800', fill: 0xffffff, letterSpacing: 1, dropShadow: { color: 0x000000, alpha: 0.85, blur: 4, distance: 2, angle: Math.PI / 2 }, tagStyles: { n: { fill: STOCK_LABEL.numberFill } } } });
      t.anchor.set(1, 1);
      t.visible = false;
      t.eventMode = 'none';
      this.stockLabels.push(t);
      cards.addChild(t);
    }
    // a themed pack's collection count, under its pack, the stock label's twin (owner 2026-11-27: "we need to add a counter to each of the themed packs that shows how many of the themed cards they have unlocked of the amount available. show it here, have it in the hover tooltip as well as a N/N value. keep it white and the same size as the card packs in stock numbers")
    for (let s = 0; s < POOL; s++) {
      const t = new Text({ text: '', style: { fontFamily: FONT, fontSize: STOCK_LABEL.font, fontWeight: '800', fill: 0xffffff, letterSpacing: 1, dropShadow: { color: 0x000000, alpha: 0.85, blur: 4, distance: 2, angle: Math.PI / 2 } } });
      t.anchor.set(1, 0);
      t.visible = false;
      t.eventMode = 'none';
      this.ownedCounts.push(t);
      cards.addChild(t);
    }
    for (let s = 0; s < POOL; s++) {
      const sp = new Sprite(Texture.EMPTY);
      sp.anchor.set(0.5);
      sp.visible = false;
      sp.eventMode = 'none';
      this.eyes.push(sp);
      cards.addChild(sp);
    }
    this.artPending++;
    loadTexture(EYE.src, () => !this.destroyed, (t) => {
      this.dressTex.push(t);
      for (const sp of this.eyes) sp.texture = t;
      this.wake();
    }, this.artIn);
    this.placardLayer = cards;
    app.stage.addChild(cards);
    this.artPending++;
    loadTexture(AETHER_ICON_SRC, () => !this.destroyed, (t) => {
      this.dressTex.push(t);
      for (const pl of this.placards) pl.setGem(t);
      this.heldTag?.setGem(t);
      this.placardOf.fill(null); this.heldTagOf = null;
      this.wake();
    }, this.artIn);

    this.artPending++;
    loadTexture(SHOP_GROMMET_SRC, () => !this.destroyed, (t) => {
      this.dressTex.push(t);
      for (const pl of this.placards) pl.setGrommet(t);
      this.heldTag?.setGrommet(t);
      this.wake();
    }, this.artIn);
    this.artPending++;
    loadTexture(SHOP_TAG_SRC, () => !this.destroyed, (t) => {
      this.dressTex.push(t);
      for (const pl of this.placards) pl.setArt(t);
      this.heldTag?.setArt(t);
      this.placardOf.fill(null); this.heldTagOf = null;
      this.wake();
    }, this.artIn);

    // the counter line: a thin rule (dim at rest, brighter while carrying) and its glow (lit while over the line)
    this.lineBase = new Graphics();
    this.lineLit = new Graphics();
    this.lineLit.alpha = 0;
    app.stage.addChild(this.lineBase, this.lineLit);

    const shadows = new Container();
    this.castBlur = castShadowTune().blur;
    this.castCanvas = paintPackShadow(this.castBlur);
    const shadowTex = tex(this.castCanvas);
    this.castTex = shadowTex;
    this.offCastTune = onCastShadowTune((t) => {
      if (t.blur === this.castBlur || !this.castCanvas || !this.castTex) return;
      this.castBlur = t.blur;
      paintPackShadow(t.blur, this.castCanvas);
      this.castTex.source.update();
    });
    for (let j = 0; j < HAND_FAN_MAX; j++) {
      const sh = new CastShadow(shadowTex);
      this.handShadows.push(sh);
      shadows.addChild(sh.view);
    }
    shadows.eventMode = 'none';
    this.shadowLayer = shadows;
    app.stage.addChild(shadows);
    // the rest of each stack: under the hand's top packs, over their shadows on the wood
    const rests = new Container();
    for (let j = 0; j < HAND_FAN_MAX; j++) { const r = new StackRest(); this.stackRests.push(r); rests.addChild(r.view); }
    rests.eventMode = 'none';
    this.restLayer = rests;
    app.stage.addChild(rests);
    const contactTex = tex(paintContactShadow());
    const glowTex = shelfGlowTex; // one glow slab for shelf and hand
    const hand = new Container();
    for (let j = 0; j < HAND_FAN_MAX; j++) {
      const p = new ShelfPack(webgl, this.bandTex);
      p.enableShadow(contactTex);
      p.enableGlow(glowTex);
      p.enableBody(); // a pack on the counter has thickness and a puffed sleeve
      this.handPacks.push(p);
      hand.addChild(p.view);
    }
    this.pileText = new Text({ text: '', style: { fontFamily: FONT, fontSize: 24, fontWeight: '700', fill: 0xffffff } });
    this.pileText.anchor.set(0.5, 1);
    this.pileText.visible = false;
    hand.addChild(this.pileText);
    this.handLayer = hand;
    app.stage.addChild(hand);
    // each stack's count, over the hand
    const counts = new Container();
    for (let j = 0; j < HAND_FAN_MAX; j++) {
      const t = new Text({ text: '', style: { fontFamily: FONT, fontSize: 24, fontWeight: '800', fill: 0xffffff, stroke: { color: 0x120a04, width: 5, join: 'round' } } });
      t.anchor.set(0.5);
      t.visible = false;
      this.stackCounts.push(t);
      counts.addChild(t);
    }
    counts.eventMode = 'none';
    this.countLayer = counts;
    app.stage.addChild(counts);

    // refused purchases fly back to the shelf under whatever is carried
    for (let j = 0; j < RETURNS; j++) {
      const pack = new ShelfPack(webgl, this.bandTex);
      pack.enableGlow(glowTex); // (a pack refused while it charges keeps its light as it leaves)
      pack.view.visible = false;
      this.returns.push({ pack, fly: newReturnFlight(), offerId: null, fills: false, tint: 0xffd27a });
      app.stage.addChild(pack.view);
    }
    // the held pack, its price tag tied to its top-left corner (drawn over it)
    this.heldPack = new ShelfPack(webgl, this.bandTex);
    this.heldPack.enableGlow(glowTex); // lit only by the charge on the pedestal (R-PROG-PACK-21)
    app.stage.addChild(this.heldPack.view);
    this.heldTag = new Placard(Texture.EMPTY, FONT);
    app.stage.addChild(this.heldTag.view);
    app.stage.addChild(this.backdrop.front); // the foreground: nearer than anything on the counter

    app.stage.alpha = this.fade.alpha;
    app.stage.visible = this.fade.alpha > 0;

    const canvas = app.canvas;
    canvas.style.position = 'absolute';
    canvas.style.inset = '0';
    canvas.style.display = 'block';
    canvas.style.pointerEvents = this.fade.to > 0 ? 'auto' : 'none';
    canvas.style.touchAction = 'none'; // a finger drag scrolls the rack, never the page
    canvas.addEventListener('pointerenter', this.onEnter);
    canvas.addEventListener('pointerleave', this.onLeave);
    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointermove', this.onMove);
    canvas.addEventListener('pointerup', this.onUp);
    canvas.addEventListener('pointercancel', this.onUp);
    canvas.addEventListener('lostpointercapture', this.onUp);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    canvas.addEventListener('contextmenu', this.onMenu);
    this.host.appendChild(canvas);

    app.renderer.on('resize', this.layout);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObs = new ResizeObserver(() => { this.app?.queueResize(); });
      this.resizeObs.observe(this.host);
    }
    this.layout();
    this.aether = new AetherStream(webgl, app.renderer.resolution);
    app.stage.addChild(this.aether.root);
    app.ticker.add(this.tick);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.teardown();
  }

  private teardown(): void {
    this.destroyed = true;
    this.resizeObs?.disconnect();
    this.resizeObs = null;
    const app = this.app;
    this.app = null;
    if (!app) return; // pre-init: init()'s "still wanted?" check destroys the late Application
    const canvas = app.canvas;
    canvas.removeEventListener('pointerenter', this.onEnter);
    canvas.removeEventListener('pointerleave', this.onLeave);
    canvas.removeEventListener('pointerdown', this.onDown);
    canvas.removeEventListener('pointermove', this.onMove);
    canvas.removeEventListener('pointerup', this.onUp);
    canvas.removeEventListener('pointercancel', this.onUp);
    canvas.removeEventListener('lostpointercapture', this.onUp);
    canvas.removeEventListener('wheel', this.onWheel);
    canvas.removeEventListener('contextmenu', this.onMenu);
    app.renderer.off('resize', this.layout);
    app.ticker.remove(this.tick);
    app.ticker.stop();
    app.stage.filters = null;
    this.warp?.filter.destroy();
    this.warp = null;
    for (const p of this.packs) p.destroy();
    this.packs.length = 0;
    for (const p of this.handPacks) p.destroy();
    this.handPacks.length = 0;
    for (const r of this.returns) r.pack.destroy();
    this.returns.length = 0;
    this.heldPack?.destroy();
    this.heldPack = null;
    this.aether?.clear();
    this.aether = null;
    for (const pl of this.placards) pl.destroy();
    this.placards.length = 0;
    this.tray = null; this.placardLayer = null;
    for (const s of this.handShadows) s.destroy();
    this.handShadows.length = 0; this.shadowLayer = null;
    for (const r of this.stackRests) r.destroy();
    this.stackRests.length = 0; this.stackCounts.length = 0; this.restLayer = null; this.countLayer = null;
    this.backdrop?.destroy(); this.backdrop = null;
    this.offCastTune?.(); this.offCastTune = null; this.castCanvas = null; this.castTex = null;
    for (const t of this.dressTex) t.destroy(true);
    this.dressTex.length = 0;
    this.rack = null;
    this.handLayer = null;
    this.pileText = null;
    this.heldTag?.destroy(); this.heldTag = null; this.heldTagOf = null;
    this.lineBase = null; this.lineLit = null;
    this.bandTex?.destroy(true);
    this.bandTex = null;
    this.stage = null;
    destroyPixiApp(app); // never releases Pixi's shared global pools (pixiAppSafety.ts)
  }

  private wake(): void {
    const app = this.app;
    if (app && !this.destroyed && !app.ticker.started) app.ticker.start();
  }

  private emit(name: string, fn: () => void): void {
    try { fn(); } catch (e) { console.error(`[shopScene] ${name} handler threw:`, e); }
  }

  private readonly layout = (): void => {
    const app = this.app;
    if (!app) return;
    const w = app.screen.width, h = app.screen.height;
    const resized = w !== this.L.w || h !== this.L.h;
    this.L = shopLayout(w, h, isPhone());
    const sc = sealedPackCentre(w, h);
    this.sealed.x = sc.x; this.sealed.y = sc.y; this.sealed.h = sealedPackHeight(w, h);
    if (this.stage) {
      this.stage.mesh.position.set(w / 2, h / 2); this.stage.mesh.scale.set(w / 2, h / 2);
      const u = this.stage.u;
      u.uAspect = w / Math.max(1, h);
      u.uFocus[0] = 0; u.uFocus[1] = (this.L.shelfY / Math.max(1, h)) * 2 - 1; // the spotlight falls on the pedestal
    }
    this.dress();
    this.drawLine();
    if (this.pileText) this.pileText.style.fontSize = Math.max(10, PILE_FONT * this.L.handPackH);
    for (const t of this.stackCounts) t.style.fontSize = Math.max(10, STACK_COUNT.font * this.L.handPackH);
    for (const t of [...this.stockLabels, ...this.ownedCounts]) t.style.fontSize = Math.max(10, (STOCK_LABEL.font * this.L.packH) / STOCK_LABEL.packH);
    this.cacheRect();
    if (resized) this.cancelHold(); // a resize while holding: the pack returns to where it came from
    this.wake();
  };

  /** Place the dressing for this canvas (on a resize only). */
  private dress(): void {
    const L = this.L, w = L.w;
    this.backdrop?.layout(L);
    if (this.tray) {
      this.tray.position.set(w / 2, L.handY);
      this.tray.width = Math.min(w, L.handPackH * ASPECT * 9); this.tray.height = L.handPackH * 1.7;
    }
    // a tag's size: its price is this share of a shelf pack's height
    this.placardK = (TAG_FONT * L.packH) / 34;
  }

  /** The counter line across the canvas at `lineY` (redrawn only on a resize). */
  private drawLine(): void {
    const base = this.lineBase, lit = this.lineLit, L = this.L;
    if (!base || !lit) return;
    base.clear().rect(0, L.lineY - 1, L.w, 2).fill({ color: LINE_COLOR, alpha: 1 });
    lit.clear()
      .rect(0, L.lineY - 12, L.w, 24).fill({ color: LINE_COLOR, alpha: 0.06 })
      .rect(0, L.lineY - 6, L.w, 12).fill({ color: LINE_COLOR, alpha: 0.12 })
      .rect(0, L.lineY - 2, L.w, 4).fill({ color: LINE_COLOR, alpha: 0.55 })
      .rect(0, L.lineY - 1, L.w, 2).fill({ color: 0xffffff, alpha: 0.9 });
  }

  // ---------------------------------------------------------------- the shell's calls

  setShelf(offers: readonly PackOffer[]): void {
    if (this.destroyed) return;
    const next = offers.slice();
    const current = this.pending ?? this.offers;
    const sameShelf = current.length > 0 && next.length > 0 && current[0]!.shelf === next[0]!.shelf;
    if (this.pending && sameShelf) { this.pending = next; return; } // the arriving shelf, updated mid-slide
    if (!this.app || sameShelf || (this.offers.length === 0 && next.length === 0)) {
      this.replaceRack(next, sameShelf);
      return;
    }
    // a tab change: the old rack slides out, then the new one in
    this.pending = next;
    const sl = this.slide;
    if (sl.phase !== SLIDE_OUT_PHASE) { sl.phase = SLIDE_OUT_PHASE; sl.t = 0; sl.from = this.rackX; }
    this.endScrollDrag();
    this.sounds.rack();
    this.wake();
  }

  setHand(packs: readonly OwnedPack[]): void {
    if (this.destroyed) return;
    const prev = this.handAll;
    this.handAll = packs.slice();
    // one stack per type, in the order the types first appear; its top is the first pack of that type
    const tops: OwnedPack[] = [], counts: number[] = [], keys: { packId: string }[] = [], at = new Map<string, number>();
    for (const p of this.handAll) {
      const k = lookKeyOf(p.look), i = at.get(k);
      if (i === undefined) { at.set(k, tops.length); tops.push(p); counts.push(1); keys.push({ packId: k }); } else counts[i] = counts[i]! + 1;
    }
    this.hand = tops; this.stackN = counts; this.handKeys = keys;
    // a hand that grew by more than one pack (a box): the new packs arrive one after another, each rising into its place
    if (this.app && this.handShown && this.enter >= 1) {
      const had = new Set(prev.map((p) => p.packId));
      staggerArrivals(had, this.hand, this.time + BOX_FIRST, BOX_STAGGER, this.arrivals);
    }
    if (this.arrivals.size > 0) {
      const has = new Set(this.hand.map((p) => p.packId));
      for (const id of [...this.arrivals.keys()]) if (!has.has(id)) this.arrivals.delete(id);
    }
    this.fanKey = -1;
    this.handBound = false;
    this.wake();
  }

  setAffordable(ids: ReadonlySet<string>): void {
    if (this.destroyed) return;
    this.affordable = new Set(ids);
    if (this.isHeld()) this.overLineFrom(this.pointer.x, this.pointer.y); // the line may light (or go dark) under the held pack
  }

  buySettled(ok: boolean): void {
    if (this.destroyed) return;
    const was = this.drag.phase;
    buySettled(this.drag, ok);
    if (was !== 'buying') return;
    if (ok) this.sounds.till(); else { this.sounds.refuse(); this.startRefusal(); }
    this.wake();
  }

  /** The carried pack was refused: it goes home on its own clock, then shakes its head. */
  private startRefusal(): void {
    const H = this.held;
    // the counter pack the pointer happens to rest on stays down, or it would rise like an answer of its own
    this.shy = true; this.shyX = this.pointer.x; this.shyY = this.pointer.y;
    H.no = 0; H.nx = H.x; H.ny = H.y; H.nh = H.h; H.nr = H.rot;
  }

  hopFull(look: PackOffer['look']): void {
    if (this.destroyed || !this.app) return;
    this.syncFan();
    if (!this.handBound) this.bindHandViews();
    const own = this.stackOf(lookKeyOf(look));
    let k = 0;
    for (let j = 0; j < Math.min(this.fan.places, this.hand.length); j++) {
      if (own >= 0 && j !== own) continue;
      const v = this.viewAtPlace(j);
      if (v >= 0) this.hHop[v] = this.time + (k++ * HOP_STEP_MS) / FRAME_MS;
    }
    this.wake();
  }

  playFromCounter(packId: string): string | null {
    if (!this.app || this.destroyed || !this.inputOn || this.showcase || !this.freeHands()) return null;
    this.syncFan();
    const j = this.handIndexOf(packId);
    if (j < 0 || j >= this.fan.places || this.handPlaceHidden(j)) return null;
    const id = this.take('hand', j);
    if (id === null) return null;
    release(this.drag, 'pedestal', true);
    this.sounds.play();
    this.wake();
    return id;
  }

  takeBack(packIds: readonly string[], offerId: string): void {
    if (this.destroyed || !this.app || this.fade.to <= 0 || packIds.length === 0) return;
    const ids = new Set(packIds), d = this.drag;
    const first = this.handAll.find((p) => ids.has(p.packId));
    if (!first) return; // not on the counter
    const type = lookKeyOf(first.look);
    let newest = '';
    for (const p of this.handAll) if (lookKeyOf(p.look) === type) newest = p.packId;
    const from = refusedFrom(d.phase, d.id, this.parkedId, ids, offerId, ids.has(newest));
    if (from === 'none') return;
    const slot = this.freeReturn();
    if (!slot) return;
    const F = slot.fly;
    if (from === 'carried') {
      const q = this.heldPose;
      F.x = q.x; F.y = q.y; F.h = q.h; F.rot = q.rot; F.alpha = q.alpha; F.lie = 0;
      F.glow = this.chargeOn && this.parkedId !== null ? this.chargePose.glow : 0;
      const held = this.isHeld(), id = d.id, over = d.overLine;
      this.parkedId = null;
      this.clearCharge();
      arrived(d); // the carry is over: the flight draws the pack from here
      this.shownAgain = false;
      this.fanKey = -1; // the reserved place (if any) is released
      if (held && id !== null) {
        this.endHold(over);
        const rect = this.screenRect(q) ?? ZERO_RECT;
        this.emit('onDrop', () => this.events.onDrop('return', id, rect));
      }
    } else {
      const j = this.handIndexOf(first.packId);
      if (j < 0) return;
      this.syncFan();
      const place = Math.min(j, this.fan.shown);
      if (place >= this.fan.places) return;
      const q = this.handPlacePose(place), up = this.liftAt(place);
      F.x = q.x; F.y = q.y; F.h = q.h; F.rot = q.rot; F.alpha = 1; F.glow = 0;
      F.lie = HAND_RECLINE * (1 - up);
    }
    slot.fills = !this.returningTo(offerId);
    slot.offerId = offerId;
    slot.tint = shelfGlowTint(first.look);
    slot.pack.setLook(first.look);
    slot.pack.setGlow(F.glow, slot.tint);
    slot.pack.pose(F, 0, 0, 0, F.lie); // drawn from this frame on
    this.wake();
  }

  /** A flight for a pack going back. All in the air (many at once): the one that set off first makes way. */
  private freeReturn(): (typeof this.returns)[number] | null {
    let slot = this.returns.find((r) => r.offerId === null);
    if (!slot) {
      slot = this.returns.shift();
      if (!slot) return null;
      this.returns.push(slot);
      slot.offerId = null;
    }
    return slot;
  }

  /**
   * NEVER MISS A GRAB (R-PROG-PACK-49): whether a new pack may be taken. A pack still travelling is handed over to finish by
   * itself (`handOff`), so the hand is free again.
   */
  private freeHands(): boolean {
    if (this.drag.phase === 'idle') return true;
    return canGrabNext(this.drag.phase, performance.now() - this.letGoAt) && this.handOff();
  }

  /** The travelling pack finishes without the carry: one for the shelf on a `returns` flight, one for the counter on its own view. */
  private handOff(): boolean {
    const d = this.drag, H = this.held, P = this.heldPose, id = d.id, ph = d.phase;
    if (id === null) return false;
    if (ph === 'toShelf' || H.box) {
      // (a box sinking into the counter has no place of its own: it just fades out where it is)
      const offer = this.offers[this.offerIndexOf(id)], slot = offer ? this.freeReturn() : null;
      if (slot && offer) {
        const F = slot.fly, home = ph === 'toShelf';
        F.x = P.x; F.y = P.y; F.h = P.h; F.rot = P.rot; F.alpha = P.alpha; F.lie = 0; F.glow = 0;
        slot.fills = home && !this.returningTo(id);
        slot.offerId = home ? id : '';
        slot.pack.setLook(offer.look);
        slot.pack.pose(F, 0, 0, 0, 0);
      }
      arrived(d);
    } else {
      const key = ph === 'toHand' ? H.buyKey : this.keyOfPack(id);
      const own = this.stackOf(key);
      if (own < 0) return false; // (bought this instant: the hand does not hold it yet)
      arrived(d);
      this.fanKey = -1; // the reserved place (if any) is released
      this.syncFan();
      this.bindHandViews();
      const v = this.viewAtPlace(Math.min(own, this.fan.shown));
      if (v >= 0) {
        this.hx[v] = P.x; this.hy[v] = P.y; this.hr[v] = P.rot;
        this.hCarry[v] = 1; this.hCarryH[v] = P.h; this.hLands[v] = ph === 'toHand' ? 1 : 0;
        this.hAimX[v] = H.aimX; this.hAimY[v] = H.aimY;
      }
    }
    this.fanKey = -1;
    return true;
  }

  /** Whether offer `id`'s place stands empty for a refused pack flying back to it. */
  private returningTo(id: string): boolean {
    for (const r of this.returns) if (r.fills && r.offerId === id) return true;
    return false;
  }

  /** The refused packs' flights back to the shelf. */
  private returnStep(dt: number): boolean {
    let moving = false;
    const ph = this.drag.phase, played = ph === 'toPedestal' || this.parkedId !== null;
    for (const r of this.returns) {
      const id = r.offerId;
      if (id === null) { r.pack.view.visible = false; continue; }
      moving = true;
      const i = this.placeOf(id);
      let g: PackPose | null = null;
      if (i !== NO_PLACE) { g = shelfPoseInto(this.goal, this.L, i, this.scroll, this.pair); g.x += this.rackX; }
      // (no landing on a place whose pack is in the player's hand: it fades on its way)
      const done = stepReturn(r.fly, g, played || (ph === 'heldShelf' && this.drag.id === id), dt);
      r.pack.setGlow(r.fly.glow, r.tint);
      r.pack.pose(r.fly, 0, 0, 0, r.fly.lie);
      if (!done) continue;
      // (it stays drawn this frame: the place's own pack shows on the next, as in `finishTravel`)
      const s = r.fills && r.fly.alpha > 0 ? this.slotId.indexOf(id) : -1;
      if (s >= 0) { this.slotShow[s] = 1; this.slotSettle[s] = this.time; }
      r.offerId = null;
    }
    return moving;
  }

  scrollBy(steps: number): void {
    if (this.destroyed || this.showcase) return;
    const n = Math.round(steps);
    if (!n) return;
    this.target = clampRack(this.target + n, this.offers.length);
    if (!this.app) this.scroll = this.target;
    this.wake();
  }

  rectOf(id: string): ScreenRect | null {
    const app = this.app;
    if (!app || this.destroyed) return null;
    // the held, travelling or parked pack: where it is drawn
    if ((this.drag.phase !== 'idle' && this.drag.id === id) || this.parkedId === id) return this.screenRect(this.heldPose);
    const i = this.placeOf(id);
    if (i !== NO_PLACE) {
      const p = shelfPoseInto(this.pose, this.L, i, this.scroll, this.pair);
      if (p.alpha <= 0) return null;
      p.x += this.rackX;
      const s = this.slotId.indexOf(id);
      return this.screenRect(liftPoseInto(this.lifted, p, s >= 0 ? this.slotLift[s]! : 0));
    }
    const j = this.handIndexOf(id);
    if (j < 0) return null;
    this.syncFan();
    const place = Math.min(j, this.fan.shown);
    if (place >= this.fan.places) return null;
    return this.screenRect(this.handPlacePose(place));
  }

  gainAether(to: ScreenRect, progress: AetherProgress): void {
    const app = this.app, ae = this.aether;
    if (!app || !ae || this.destroyed) { progress(1, true); return; }
    if (!this.rect.valid) this.cacheRect();
    if (!this.rect.valid) { progress(1, true); return; }
    const sx = app.screen.width / this.rect.w, sy = app.screen.height / this.rect.h;
    const unit = Math.max(0.2, stageScale() * sx);
    const L = this.L, src = L.handPackH * 0.5;
    // from where the opener's tally stood (lower middle of the stage)
    ae.emit(L.w / 2, L.h * 0.8, src, src, (to.left + to.width / 2 - this.rect.l) * sx, (to.top + to.height / 2 - this.rect.t) * sy, unit, progress, 'point');
    this.wake();
  }

  payAether(from: ScreenRect, toId: string, progress: AetherProgress): void {
    const app = this.app, ae = this.aether;
    if (!app || !ae || this.destroyed) { progress(1, true); return; }
    const to = this.rectOf(toId);
    if (!to) { progress(1, true); return; }
    if (!this.rect.valid) this.cacheRect();
    if (!this.rect.valid) { progress(1, true); return; }
    // screen px to canvas px (the stream draws in the canvas's own px)
    const sx = app.screen.width / this.rect.w, sy = app.screen.height / this.rect.h;
    const unit = Math.max(0.2, stageScale() * sx);
    ae.emit((from.left + from.width / 2 - this.rect.l) * sx, (from.top + from.height / 2 - this.rect.t) * sy, from.width * sx, from.height * sy,
      (to.left + to.width / 2 - this.rect.l) * sx, (to.top + to.height / 2 - this.rect.t) * sy, unit, progress, 'point');
    this.wake();
  }

  setInputEnabled(on: boolean): void {
    if (this.destroyed) return;
    this.inputOn = on;
    if (!on) { this.endScrollDrag(); this.cancelHold(); }
    this.wake(); // the hover drops (or comes back) on the next frame
  }

  setVisible(on: boolean, fadeMs: number): void {
    if (this.destroyed) return;
    const f = this.fade;
    f.to = on ? 1 : 0;
    f.rate = fadeMs > 0 ? FRAME_MS / fadeMs : 1;
    const app = this.app;
    if (on) {
      this.parkedId = null; // back from the opener: the played pack leaves the pedestal, the shelf returns
      this.clearCharge();
      if (f.alpha < 1) this.enter = 0; // and the shop sets itself up again: the shelf settles, the hand rises
      if (this.drag.phase === 'toPedestal') this.shownAgain = true; // (still on its way: it must not park on arrival)
    }
    if (!app) { f.alpha = f.to; return; }
    app.canvas.style.pointerEvents = on ? 'auto' : 'none';
    if (!on) { this.pointerOn = false; this.endScrollDrag(); this.cancelHold(); }
    this.wake();
  }

  setShowcase(on: boolean): void {
    if (this.destroyed || this.showcase === on) return;
    this.showcase = on;
    if (on) { this.endScrollDrag(); this.target = this.scroll; this.dropAt = -1; } // (the rack stays where it is under the cards)
    else if (this.app) {
      // the shelf comes back by DROPPING in from above, with a bounce (shelfDropLeft), not by fading: it is fully lit at once
      this.dropAt = this.time;
      this.rackAlpha = 1;
      if (this.rack) { this.rack.alpha = 1; this.rack.visible = true; }
      if (this.placardLayer) this.placardLayer.alpha = this.enter;
    }
    this.wake();
  }

  charge(on: boolean): void {
    if (this.destroyed) return;
    if (!on) { this.clearCharge(); this.wake(); return; }
    const was = this.chargeOn;
    this.chargeOn = true; this.chargeP = 0; this.pulseU = -1;
    // already resting on the pedestal: the wind-up sounds now (otherwise when it parks, `finishTravel`)
    if (!was && this.parkedId !== null) this.sounds.charge();
    this.wake();
  }

  releaseCharge(): void {
    if (this.destroyed || !this.chargeOn || this.pulseU >= 0) return;
    this.pulseU = 0;
    this.sounds.pulse(); // the boom goes out with the aura
    this.wake();
  }

  /** The charge stops: no sway, no glow, no aura, the stage's light back to its breath. */
  private clearCharge(): void {
    this.chargeOn = false; this.chargeP = 0; this.pulseU = -1;
    this.chargePose.energy = 0;
    this.heldPack?.setGlow(0, this.chargeTint);
    if (this.warp && this.warpWarm <= 0) this.warp.filter.enabled = false;
  }

  /** Swap the rack's offers in place. `keepCentre`: the same shelf updated, so the pedestal keeps its offer. */
  private replaceRack(next: readonly PackOffer[], keepCentre: boolean): void {
    const centre = keepCentre ? this.offers[wrapIndex(Math.round(this.target), this.offers.length)]?.offerId : undefined;
    this.offers = next;
    this.pair = isPairRack(next.length);
    this.loop = isLoopRack(next.length);
    const kept = centre === undefined ? -1 : next.findIndex((o) => o.offerId === centre);
    this.target = clampRack(kept >= 0 ? kept : keepCentre ? this.target : startIndex(next), next.length);
    if (!keepCentre || !this.app) this.scroll = this.target;
    this.slotId.fill(null); // rebind every slot (a look may have changed under the same id)
    this.wake();
  }

  // ---------------------------------------------------------------- the frame

  private readonly tick = (tk: Ticker): void => {
    const app = this.app;
    if (!app) return;
    // hidden under the opener: nothing here can be seen, so nothing is stepped or drawn until something wakes it
    if (hiddenAsleep(this.fade.alpha, this.fade.to, this.aether?.count ?? 0)) { app.ticker.stop(); return; }
    const dt = Math.min(MAX_DT, tk.deltaTime);
    this.time += dt;
    let moving = this.slideStep(dt);
    if (this.scrollStep(dt)) moving = true;
    this.hoverStep();
    this.handHoverStep();
    if (this.rackStep(dt)) moving = true;
    if (this.handStep(dt)) moving = true;
    if (this.heldStep(dt)) moving = true;
    if (this.returnStep(dt)) moving = true;
    if (this.lineStep(dt)) moving = true;
    if (this.fadeStep(dt)) moving = true;
    if (this.enterStep(dt)) moving = true;
    this.stageStep(dt);
    if (this.warpWarm > 0 && --this.warpWarm === 0 && this.warp && !(this.pulseU >= 0 && this.pulseU < 1)) this.warp.filter.enabled = false;
    if (this.backdrop?.step(easeK(LOOK_EASE, dt))) moving = true;
    this.backdrop?.tickLamps(dt); // (the shelf's idle wave of light keeps the ticker running, so the lanterns always flicker)
    if (this.aether?.count) { this.aether.step(dt); moving = true; }
    if (this.readyFrames > 0) { moving = true; this.readyStep(); }
    if (!moving && !this.stage) app.ticker.stop(); // (a lit stage never stops: its dust keeps drifting)
  };

  /** Count the frames drawn with every picture in (the first ones upload them), then say so, once. */
  private readyStep(): void {
    const waiting = this.artPending > 0 || (this.backdrop?.artPending ?? 0) > 0
      || this.packs.some((p) => p.view.visible && !p.artSettled) || this.handPacks.some((p) => p.view.visible && !p.artSettled);
    if (waiting) { this.readyFrames = READY_FRAMES; return; }
    if (--this.readyFrames === 0) this.emit('onReady', () => this.events.onReady?.());
  }

  /** A tab change in flight: the old rack leaves to the left, the new one arrives from the right and overshoots once. */
  private slideStep(dt: number): boolean {
    const sl = this.slide;
    if (sl.phase === SLIDE_NONE) return false;
    const dist = this.L.w * SLIDE_DIST;
    sl.t += dt;
    if (sl.phase === SLIDE_OUT_PHASE) {
      const u = Math.min(1, sl.t / SLIDE_OUT);
      this.rackX = sl.from + (-dist - sl.from) * u * u;
      if (u >= 1) {
        this.replaceRack(this.pending ?? [], false);
        this.pending = null;
        sl.phase = SLIDE_IN_PHASE; sl.t = 0;
        this.rackX = dist;
      }
    } else {
      const u = Math.min(1, sl.t / SLIDE_IN);
      this.rackX = dist * (1 - easeOutBack(u));
      if (u >= 1) { this.rackX = 0; sl.phase = SLIDE_NONE; }
    }
    return true;
  }

  /** Ease the scroll to its whole-step target; once settled (and no tab change is in flight) report a new centre. */
  private scrollStep(dt: number): boolean {
    let moving = false;
    if (this.scroll !== this.target) {
      this.scroll += (this.target - this.scroll) * (1 - Math.pow(1 - SCROLL_EASE, dt));
      if (Math.abs(this.target - this.scroll) < SCROLL_SETTLE) this.scroll = this.target;
      moving = true;
    }
    if (this.scroll === this.target && this.slide.phase === SLIDE_NONE) {
      const offer = this.offers[wrapIndex(this.target, this.offers.length)];
      const id = offer?.offerId ?? null;
      if (!this.centreKnown || id !== this.centreId) {
        this.centreKnown = true;
        this.centreId = id;
        if (offer) this.tintTo.set(AURA_COLORS[packGlowRarity(offer.look)][0]);
        this.emit('onCentre', () => this.events.onCentre(id));
      }
    }
    return moving;
  }

  /** Which pack is under the pointer (as drawn: with its current lift), and the pointer's aim over it. */
  private hoverStep(): void {
    let slot = -1;
    let eye = -1;
    // (positional, not an options object: this runs every frame and allocates nothing)
    // (and none while a pack is held or travelling: its neighbours would light up under it)
    if (this.drag.phase === 'idle' && this.parkedId === null && hoverAllowed(this.pointerOn, this.inputOn, this.fade.to > 0,
      this.slide.phase !== SLIDE_NONE, this.scrollDrag.active, this.scroll !== this.target)) {
      eye = this.eyeAt(this.pointer.x, this.pointer.y);
      slot = eye >= 0 ? eye : this.packAt(this.pointer.x, this.pointer.y);
      if (slot >= 0 && eye < 0) { // (over its eye the pack stays hovered, its aim where it was)
        const q = this.rest; // where the pack rests (packAt): a stable frame for the aim
        const k = q.h / (PACK_GEOM.H + PACK_GEOM.BODY_H);
        aimInto(this.hoverAim, (this.pointer.x - q.x) / k + PACK_GEOM.W / 2, (this.pointer.y - q.y) / k + (PACK_GEOM.H + PACK_GEOM.BODY_H) / 2,
          PACK_GEOM.W, PACK_GEOM.H + PACK_GEOM.BODY_H);
      }
    }
    this.eyeHover = eye;
    const id = slot >= 0 ? this.slotId[slot]! : null;
    this.hoverSlot = slot;
    if (id === this.hoverId) return;
    this.hoverId = id;
    let rect: ScreenRect | null = null;
    if (slot >= 0) {
      const p = shelfPoseInto(this.pose, this.L, this.slotIdx[slot]!, this.scroll, this.pair);
      p.x += this.rackX;
      rect = this.screenRect(liftPoseInto(this.lifted, p, 1));
    }
    this.emit('onHover', () => this.events.onHover(id, rect));
  }

  /** The pool slot whose eye holds canvas point (x, y), or -1. Only the hovered pack has one. */
  private eyeAt(x: number, y: number): number {
    if (this.rackAlpha < 1 || this.dropAt >= 0) return -1;
    const r = (EYE.size * EYE.hit * this.L.packH) / STOCK_LABEL.packH;
    const s = this.hoverSlot;
    if (s < 0 || this.slotId[s] === null) return -1;
    const e = this.eyes[s]!;
    const dy = y - e.position.y; // (further down than up: no gap between it and the pack for the hover to fall through)
    return e.visible && Math.abs(x - e.position.x) <= r && dy >= -r && dy <= r * 1.5 ? s : -1;
  }

  /** The pack under canvas point (x, y), on the shelf (its eye counts) or in the hand, into `press`. False with none. */
  private pressAt(x: number, y: number): boolean {
    const P = this.press;
    const eye = this.eyeAt(x, y);
    if (eye < 0 && y >= this.L.lineY) {
      const j = this.handAt(x, y);
      P.from = 'hand'; P.pack = j >= 0 ? this.hand[j]?.packId ?? '' : '';
      return P.pack !== '';
    }
    const s = eye >= 0 ? eye : this.packAt(x, y);
    P.from = 'shelf'; P.pack = s >= 0 ? this.slotId[s] ?? '' : '';
    return P.pack !== '';
  }

  private startPress(e: PointerEvent, x: number, y: number): void {
    const P = this.press;
    P.active = true; P.id = e.pointerId; P.x = x; P.y = y;
  }

  /** The press ended as a click (or a long press): the shell hears which pack to look inside. */
  private inspect(from: 'shelf' | 'hand', id: string): void {
    this.press.active = false;
    this.emit('onInspect', () => this.events.onInspect(from, id));
  }

  /** The pool slot whose pack (as drawn) holds canvas point (x, y), or -1. Leaves that pack's lifted pose in `lifted`. */
  private packAt(x: number, y: number): number {
    if (this.rackAlpha < 1 || this.dropAt >= 0) return -1; // the shelf is fading for (or back from) a played pack: nothing on it can be taken
    // STICKY: the hovered pack keeps the pointer while it is over where the pack rests OR where it is drawn lifted
    const hs = this.hoverSlot;
    if (hs >= 0 && this.slotHit(hs, x, y, true)) return hs;
    for (let s = 0; s < POOL; s++) if (s !== hs && this.slotHit(s, x, y, false)) return s;
    return -1;
  }

  /**
   * Whether pool slot `s`'s pack holds (x, y): tested at its RESTING place (no lift, no lean), and for the hovered pack
   * (`sticky`) at its lifted place too. On a hit, leaves the resting pose in `rest` and the drawn pose in `lifted`.
   */
  private slotHit(s: number, x: number, y: number, sticky: boolean): boolean {
    const i = this.slotIdx[s]!;
    if (i === NO_PLACE || this.slotId[s] === null || this.returningTo(this.slotId[s]!)) return false;
    const p = shelfPoseInto(this.pose, this.L, i, this.scroll, this.pair);
    if (p.alpha <= 0) return false;
    p.x += this.rackX;
    const r = this.rest;
    r.x = p.x; r.y = p.y; r.h = p.h;
    let hit = Math.abs(x - p.x) <= (p.h * ASPECT) / 2 && Math.abs(y - p.y) <= p.h / 2;
    // as drawn (rackStep): leaning away from a hovered neighbour, lifted
    const lean = this.slotLean[s]!;
    p.rot += lean * LEAN_ROT;
    p.x += lean * LEAN_PUSH * p.h * ASPECT;
    const q = liftPoseInto(this.lifted, p, this.slotLift[s]!);
    if (!hit && sticky) hit = inRotatedRect(x, y, q.x, q.y, q.h * ASPECT, q.h, q.rot);
    return hit;
  }

  /** Bind each pool slot to its offer, ease its lift and tilt, and pose it. True while anything moves. */
  private rackStep(dt: number): boolean {
    const offers = this.offers, count = offers.length, L = this.L;
    // a pair rack is centred half a step right of `scroll`, so its window of places sits one further right
    const base = Math.floor(this.scroll) - (POOL >> 1) + (this.pair ? 1 : 0);
    const k = tiltEaseK(getDragFeel().tiltEase, dt * FRAME_MS);
    const kl = easeK(LIFT_EASE, dt), kr = easeK(RESTOCK_EASE, dt), ks = easeK(TAG_FADE, dt);
    // the hovered pack's offer index (its neighbours lean away from it)
    const hi = this.hoverSlot >= 0 ? this.slotIdx[this.hoverSlot]! : NO_PLACE;
    // the pack taken off the shelf leaves its place empty until it is back (or bought: then a fresh one restocks it)
    const ph = this.drag.phase;
    const takenId = ph === 'heldShelf' || ph === 'buying' || ph === 'toShelf' || ph === 'toHand' ? this.drag.id : null;
    let moving = count > 0; // the shelf's idle wave of light never rests
    if (this.dropAt >= 0 && this.time - this.dropAt > SHELF_DROP_FRAMES + POOL * SHELF_DROP_STAGGER) this.dropAt = -1;
    for (let s = 0; s < POOL; s++) {
      const pack = this.packs[s]!;
      const i = base + ((((s - base) % POOL) + POOL) % POOL); // the index this slot shows: i = s (mod POOL)
      const tilt = this.slotTilt[s]!;
      if (count === 0 || (!this.loop && (i < 0 || i >= count))) {
        if (this.slotIdx[s] !== NO_PLACE || this.slotId[s] !== null) { this.slotIdx[s] = NO_PLACE; this.slotId[s] = null; }
        tilt.ax = 0; tilt.ay = 0; this.slotLift[s] = 0; this.slotLean[s] = 0;
        pack.view.visible = false;
        this.placards[s]!.view.visible = false; this.tagX[s] = NaN;
        this.ownedNotes[s]!.view.visible = false;
        this.ownedCounts[s]!.visible = false;
        this.eyes[s]!.visible = false;
        this.eyeFade[s] = 0;
        this.stockLabels[s]!.visible = false;
        for (const sp of this.stockStacks[s]!) sp.visible = false;
        continue;
      }
      const offer = offers[this.loop ? wrapIndex(i, count) : i]!;
      if (this.slotId[s] !== offer.offerId) {
        pack.setLook(offer.look);
        this.slotId[s] = offer.offerId;
        tilt.ax = 0; tilt.ay = 0; this.slotLift[s] = 0; this.slotLean[s] = 0; this.slotSettle[s] = -1;
      }
      this.slotIdx[s] = i;
      const taken = offer.offerId === takenId || this.returningTo(offer.offerId);
      // A TAKEN PACK LEAVES ITS GHOST (owner 2026-11-25: "instead of a grey box, lets just have a faded ghost of the card pack
      // in that spot"): the place keeps a faint copy of the pack while it is carried or bought. When it is restocked the
      // ghost fills back in with a small pop, then sits down.
      let show = this.slotShow[s]!;
      if (taken) {
        if (show !== GHOST) { show += (GHOST - show) * ks; if (Math.abs(GHOST - show) < LIFT_SETTLE) show = GHOST; this.slotShow[s] = show; moving = true; }
      } else if (show < 1) {
        show += (1 - show) * kr;
        if (show > 0.995) { show = 1; this.slotSettle[s] = this.time; }
        this.slotShow[s] = show;
        moving = true;
      }
      const p = shelfPoseInto(this.pose, L, i, this.scroll, this.pair);
      p.x += this.rackX;
      // the shelf dropping back in after the showcase: each pack falls into its place, left to right, and bounces. Applied to
      // the pose itself, first, so all that hangs off it falls with it: a deal's stock stack, its tag, its labels.
      if (this.dropAt >= 0) {
        const order = i - Math.floor(this.scroll) + (POOL >> 1);
        const u = (this.time - this.dropAt - Math.max(0, order) * SHELF_DROP_STAGGER) / SHELF_DROP_FRAMES;
        p.y -= SHELF_DROP_HEIGHT * L.h * shelfDropLeft(u);
        moving = true;
      }
      const shelfAlpha = p.alpha;
      p.alpha *= show;
      if (!taken && show < 1) {
        // the restock's pop: it swells past its size as it fills in, feet on the same line
        const grow = RESTOCK_POP * Math.sin(Math.PI * Math.max(0, (show - GHOST) / (1 - GHOST))) * p.h;
        p.h += grow; p.y -= grow / 2;
      }
      // lean away from a hovered neighbour, eased
      const leanTo = hi !== NO_PLACE && (i === hi - 1 || i === hi + 1) ? Math.sign(i - hi) : 0;
      let lean = this.slotLean[s]!;
      if (lean !== leanTo) {
        lean += (leanTo - lean) * kl;
        if (Math.abs(leanTo - lean) < LIFT_SETTLE) lean = leanTo;
        this.slotLean[s] = lean;
      }
      p.rot += lean * LEAN_ROT;
      p.x += lean * LEAN_PUSH * p.h * ASPECT;
      const hovered = s === this.hoverSlot;
      if (stepTilt(tilt, hovered ? this.hoverAim.x : 0, hovered ? this.hoverAim.y : 0, 0, 0, k)) moving = true;
      const liftTo = hovered ? 1 : 0;
      let lift = this.slotLift[s]!;
      if (lift !== liftTo) {
        lift += (liftTo - lift) * kl;
        if (Math.abs(liftTo - lift) < LIFT_SETTLE) lift = liftTo;
        this.slotLift[s] = lift;
        moving = true;
      }
      // DRAW ORDER (owner 2026-11-27: "the card pops in OVER the card pack in shop ... it should always be behind"): the further
      // out a pack stands, the further back it draws, so an edge pack is always behind its inner neighbour; a lifted pack is on top.
      pack.view.zIndex = lift > 0 ? 100 : -Math.abs(i - this.scroll - (this.pair ? 0.5 : 0));
      // its price tag (rewritten only when the offer changed)
      const pl = this.placards[s]!;
      if (this.placardOf[s] !== offer) {
        this.placardOf[s] = offer;
        const count = placardCount(offer.contains), badge = placardBadge(offer.badge, saleOff(offer));
        if (offer.soldOut) pl.set('Sold out', 'sold', count, badge);
        else if (offer.price <= 0) pl.set('Free', 'free', count, badge);
        else pl.set(String(offer.price), 'price', count, badge);
      }
      // the tag hangs off the pack's top-left corner (as drawn: lifted), askew, and swings as the rack moves under it.
      // A taken pack's ghost wears none: the carried pack has its own.
      // A pack peeking in at the rack's edge wears none either: its tag would hang over the full pack beside it.
      const tagA = Math.max(0, (shelfAlpha - TAG_PEEK_GONE) / (1 - TAG_PEEK_GONE)) * Math.max(0, (show - GHOST) / (1 - GHOST));
      pl.view.visible = tagA > 0.01;
      if (pl.view.visible) {
        const q = liftPoseInto(this.lifted, p, lift);
        const kx = q.x - (q.h * ASPECT) / 2 + q.h * TAG_INSET.x, ky = q.y - q.h / 2 + q.h * TAG_INSET.y;
        const sw = this.tagSwing[s]!;
        const v = Number.isNaN(this.tagX[s]!) ? 0 : (kx - this.tagX[s]!) / Math.max(dt, 1e-3);
        const acc = (v - this.tagV[s]!) / Math.max(dt, 1e-3) / Math.max(1, q.h);
        this.tagX[s] = kx; this.tagV[s] = v;
        if (stepSwing(sw, Math.abs(acc) < TAG_ACC_DEAD ? 0 : acc, dt)) moving = true;
        pl.view.alpha = tagA;
        pl.view.position.set(kx, ky);
        pl.view.rotation = TAG_REST + sw.a;
        pl.view.scale.set(this.placardK * Math.sqrt(q.h / Math.max(1, L.packH)));
      } else this.tagX[s] = NaN;
      // OWNED EVERY COSMETIC (owner 2026-11-27: "lightly grey out the pack and overlay a notice"): still buyable
      const owned = ownsEveryCosmetic(offer);
      pack.setMuted(owned && !offer.soldOut);
      pack.setSoldOut(!!offer.soldOut);
      const note = this.ownedNotes[s]!;
      note.view.visible = owned && tagA > 0.01;
      if (note.view.visible) {
        const said = ownedEveryNotice(offer);
        if (note.said !== said) {
          note.said = said;
          note.text.text = said;
          const bg = note.view.children[0] as Graphics, hh = note.text.height + OWNED_NOTE.pad * 2;
          bg.clear().roundRect(-OWNED_NOTE.w / 2, -hh / 2, OWNED_NOTE.w, hh, 12).fill({ color: 0x0b0f1e, alpha: 0.82 }).stroke({ color: 0xd8c08a, width: 2, alpha: 0.7 });
        }
        const q = liftPoseInto(this.lifted, p, lift);
        note.view.alpha = tagA;
        note.view.position.set(q.x, q.y + q.h * OWNED_NOTE.y);
        note.view.rotation = q.rot;
        note.view.scale.set(q.h / OWNED_NOTE.packH);
      }
      // the stack behind a deal: its packs left after the front one, each a step up and to the right, darker as they go back.
      // It stays at the pack's resting place (the front pack lifts off it on hover).
      const row = this.stockStacks[s]!;
      const behind = offer.shelf === 'featured' && offer.stock !== undefined ? Math.min(STOCK_STACK.max, Math.max(0, offer.stock - 1)) : 0;
      const askew = behind > 0 ? stackAskew(offer.offerId) : null;
      for (let k = 0; k < STOCK_STACK.max; k++) {
        const sp = row[k]!;
        sp.visible = k < behind && tagA > 0.01;
        if (!sp.visible) continue;
        if (sp.texture !== pack.face) sp.texture = pack.face;
        const d = k + 1, w = p.h * ASPECT, a = askew![k]!;
        const c = Math.cos(p.rot), sn = Math.sin(p.rot), dx = a[0] * w, dy = -a[1] * p.h;
        sp.position.set(p.x + dx * c - dy * sn, p.y + dx * sn + dy * c);
        sp.rotation = p.rot + a[2];
        sp.width = w; sp.height = p.h;
        sp.tint = STOCK_STACK.tints[k]!;
        sp.alpha = tagA;
        sp.zIndex = pack.view.zIndex - 0.01 * d;
      }
      // a limited deal's stock, over its top-right corner, riding the pack's lift and turn
      const sl = this.stockLabels[s]!;
      sl.visible = offer.stock !== undefined && offer.stock > 0 && tagA > 0.01;
      if (sl.visible) {
        const words = `Stock: <n>${offer.stock}</n>`;
        if (sl.text !== words) sl.text = words;
        const q = liftPoseInto(this.lifted, p, lift);
        const c = Math.cos(q.rot), sn = Math.sin(q.rot), dx = (q.h * ASPECT) / 2, dy = -q.h / 2 - this.L.packH * STOCK_LABEL.gap;
        sl.alpha = tagA;
        sl.position.set(q.x + dx * c - dy * sn, q.y + dx * sn + dy * c);
        sl.rotation = q.rot;
      }
      // a themed pack's collection count, under its bottom-right corner, the same size and gap as the stock label
      const oc = this.ownedCounts[s]!;
      const own = ownedCount(offer);
      oc.visible = !!own && tagA > 0.01;
      if (own && oc.visible) {
        if (oc.text !== own.text) oc.text = own.text;
        const q = liftPoseInto(this.lifted, p, lift);
        const c = Math.cos(q.rot), sn = Math.sin(q.rot), dx = (q.h * ASPECT) / 2, dy = q.h / 2 + this.L.packH * STOCK_LABEL.gap;
        oc.alpha = tagA * (1 - lift); // (the hovered pack's card shows it, over this place)
        oc.position.set(q.x + dx * c - dy * sn, q.y + dx * sn + dy * c);
        oc.rotation = q.rot;
      }
      // its eye, over its top-left corner, fading in on its hover and out after it
      const eye = this.eyes[s]!;
      const fadeTo = s === this.hoverSlot ? 1 : 0;
      let ef = this.eyeFade[s]!;
      if (ef !== fadeTo) {
        ef = fadeTo > ef ? Math.min(1, ef + dt / EYE.fade) : Math.max(0, ef - dt / EYE.fade);
        this.eyeFade[s] = ef;
        moving = true;
      }
      const eyeA = tagA * ef * ef * (3 - 2 * ef);
      eye.visible = eyeA > 0.01;
      if (eye.visible) {
        const u = this.L.packH / STOCK_LABEL.packH, q = liftPoseInto(this.lifted, p, lift);
        const size = EYE.size * u * (s === this.eyeHover ? EYE.grow : 1);
        const c = Math.cos(q.rot), sn = Math.sin(q.rot);
        const dx = -(q.h * ASPECT) / 2 + (EYE.size / 2 + EYE.right) * u, dy = -q.h / 2 - this.L.packH * STOCK_LABEL.gap - EYE.up * u;
        eye.alpha = eyeA;
        eye.position.set(q.x + dx * c - dy * sn, q.y + dx * sn + dy * c);
        eye.rotation = q.rot;
        eye.width = size; eye.height = size;
      }
      // a pack just put back sits down: a small bob into its place
      const st = this.slotSettle[s]!;
      if (st >= 0) {
        const u = (this.time - st) / SETTLE_FRAMES;
        if (u >= 1) this.slotSettle[s] = -1; else p.y += SETTLE_DEPTH * p.h * settleDip(u);
        moving = true;
      }
      pack.setGlow(SHELF_GLOW * lift, shelfGlowTint(offer.look));
      // the shelf's idle wave of light, gone as the pack lifts
      pack.pose(p, tilt.ax + this.idleAim(i, lift), tilt.ay, lift);
      // the tag's knot rides the pack's own corner, through its tilt (and its settle bob)
      if (pl.view.visible) { const a = pack.pointInto(this.tagPt, TAG_INSET.x, TAG_INSET.y); pl.view.position.set(a.x, a.y); }
    }
    // THE CARDS LEAVE, THE ROOM STAYS (owner 2026-11-29: "have the card hover in the shop background and hold the transition
    // until the pulse. in the meantime have all the shop and counter cards fade out"): the shelf and the counter's packs fade
    // as a played pack goes to the pedestal; the room around it (the backdrop, the counter's pool of light) stays while the
    // pack charges, and fades only once the pulse goes out. Both come back with the scene.
    const playedNow = ph === 'toPedestal' || this.parkedId !== null;
    const rackTo = playedNow || this.showcase ? 0 : 1;
    const roomTo = roomFadeTo(playedNow, this.chargeOn, this.pulseU);
    if (this.rackAlpha !== rackTo) {
      this.rackAlpha += (rackTo - this.rackAlpha) * easeK(RACK_FADE_EASE, dt);
      if (Math.abs(rackTo - this.rackAlpha) < LIFT_SETTLE) this.rackAlpha = rackTo;
      if (this.rack) { this.rack.alpha = this.rackAlpha; this.rack.visible = this.rackAlpha > 0; }
      if (this.placardLayer) this.placardLayer.alpha = this.rackAlpha * this.enter;
      moving = true;
    }
    // the counter's packs leave with the shelf for a played pack, but stay up under the showcase (R-PROG-PACK-28)
    const counterTo = playedNow ? 0 : 1;
    if (this.counterAlpha !== counterTo) {
      this.counterAlpha += (counterTo - this.counterAlpha) * easeK(RACK_FADE_EASE, dt);
      if (Math.abs(counterTo - this.counterAlpha) < LIFT_SETTLE) this.counterAlpha = counterTo;
      const ca = this.counterAlpha;
      if (this.handLayer) this.handLayer.alpha = ca;
      if (this.shadowLayer) this.shadowLayer.alpha = ca;
      if (this.restLayer) this.restLayer.alpha = ca;
      if (this.countLayer) this.countLayer.alpha = ca;
      if (this.lineBase) this.lineBase.visible = ca > 0.02;
      moving = true;
    }
    if (this.roomAlpha !== roomTo) {
      this.roomAlpha += (roomTo - this.roomAlpha) * easeK(RACK_FADE_EASE, dt);
      if (Math.abs(roomTo - this.roomAlpha) < LIFT_SETTLE) this.roomAlpha = roomTo;
      if (this.tray) this.tray.alpha = this.roomAlpha;
      this.backdrop?.setAlpha(this.roomAlpha);
      moving = true;
    }
    return moving;
  }

  /** The shelf's idle wave of light on offer `i`'s pack (an aim added to its tilt), gone as the pack lifts. */
  private idleAim(i: number, lift: number): number {
    return IDLE_AIM * Math.sin(this.time * IDLE_RATE - i * IDLE_PHASE) * (1 - lift);
  }

  // ---------------------------------------------------------------- the hand

  /** Recompute the fan when the hand's size or the purchase's reserved place changed (allocates; not per frame). */
  private syncFan(): void {
    const n = this.hand.length, ph = this.drag.phase;
    const reserve = (ph === 'buying' || ph === 'toHand') && n <= this.held.buyN && !this.held.box && !this.held.onto ? 1 : 0;
    const key = n * 2 + reserve;
    if (key === this.fanKey) return;
    this.fanKey = key;
    handFanInto(this.fan, n, reserve);
    this.handBound = false; // the places moved: rebind (each pack keeps its view and glides to its new place)
  }

  /**
   * Bind the fan's places to the pool of views BY PACK (`bindFan`): a pack keeps its view, so when the hand changes it
   * glides from where it is to its new place. A pack new to the fan rises in from below (or, during the entrance and at
   * the first hand, simply stands at its place: the hand layer itself is rising). Then the views are put in place order.
   */
  private bindHandViews(): void {
    this.handBound = true;
    const f = this.fan, count = Math.min(f.places, this.hand.length), L = this.L;
    bindFan(this.handViewId, this.placeView, this.viewFresh, this.handKeys, count);
    const snap = !this.handShown || this.enter < 1;
    for (let j = 0; j < count; j++) {
      const v = this.placeView[j]!;
      if (!this.viewFresh[v]) continue;
      this.viewFresh[v] = 0;
      this.handPacks[v]!.setLook(this.hand[j]!.look);
      this.handLift[v] = 0; this.hAimX[v] = 0; this.hAimY[v] = 0; this.hSettle[v] = -1; this.hCarry[v] = 0; this.hLands[v] = 0; this.hHop[v] = -1;
      const p = handPoseInto(this.pose, L, j, f.places);
      this.hx[v] = p.x; this.hr[v] = snap ? p.rot : 0;
      this.hy[v] = snap ? p.y : p.y + HAND_RISE_FROM * p.h;
    }
    if (count > 0) this.handShown = true;
    const layer = this.handLayer;
    if (layer) {
      for (let j = 0; j < count; j++) layer.setChildIndex(this.handPacks[this.placeView[j]!]!.view, j);
      const hv = this.handHover;
      if (hv >= 0 && hv < count) layer.setChildIndex(this.handPacks[this.placeView[hv]!]!.view, HAND_FAN_MAX - 1);
    }
  }

  /** The hover lift of the pack at hand place `j` (0 with no pack there). */
  private liftAt(j: number): number {
    const v = j >= 0 && j < HAND_FAN_MAX ? this.placeView[j]! : -1;
    return v >= 0 ? this.handLift[v]! : 0;
  }

  /**
   * Hand place `j` as drawn now: where its pack has glided to (its view's eased pose; the resting place with no view),
   * the room made around a hovered pack, its own hover lift and any settle.
   */
  private handPlacePose(j: number): PackPose {
    const p = handPoseInto(this.pose, this.L, j, this.fan.places);
    const v = j < HAND_FAN_MAX ? this.placeView[j]! : -1;
    if (v >= 0) {
      p.x = this.hx[v]!; p.y = this.hy[v]!; p.rot = this.hr[v]!;
      const st = this.hSettle[v]!;
      if (st >= 0) p.y += SETTLE_DEPTH * p.h * settleDip((this.time - st) / SETTLE_FRAMES);
      p.h += (this.hCarryH[v]! - p.h) * this.hCarry[v]!;
    }
    // (the neighbours stay put: they lie on the counter. Owner 2026-11-25: "the other packs slide away, this shouldnt happen")
    const lift = this.liftAt(j);
    p.y -= HAND_RISE * p.h * lift;
    p.rot *= 1 - lift;
    return liftPoseInto(this.lifted, p, lift);
  }

  /** Whether the pack `id` is still waiting its turn to arrive (a box's packs come in one by one). */
  private pendingArrival(id: string): boolean {
    if (this.arrivals.size === 0) return false;
    const t = this.arrivals.get(id);
    return t !== undefined && this.time < t;
  }

  /** Whether hand place `j`'s pack is out of the fan (held, travelling, waiting on the pedestal, or arriving). */
  private handPlaceHidden(j: number): boolean {
    const n = this.hand.length;
    if (j >= n) return true; // a reserved place
    const id = this.hand[j]!.packId, ph = this.drag.phase;
    if (id === this.parkedId || this.pendingArrival(id)) return true;
    if (id === this.drag.id && (ph === 'heldHand' || ph === 'toHandBack' || ph === 'toPedestal')) return true;
    // a purchase waiting or on its way in: the hand already holds it, the held pack is drawn instead
    return !this.held.box && !this.held.onto && arrivingPlaceHidden(ph, n, this.held.buyN, j, this.fan.places);
  }

  /**
   * The hand place under canvas point (x, y), or -1, in draw order topmost first: the raised (hovered) pack, then the
   * rest from the last place down (the resting fan is drawn in index order, `raiseHand`). Tested as drawn: rotated.
   */
  private handAt(x: number, y: number): number {
    this.syncFan();
    const hv = this.handHover;
    if (hv >= 0 && this.handPlaceHit(hv, x, y, true)) return hv;
    for (let j = this.fan.places - 1; j >= 0; j--) if (j !== hv && this.handPlaceHit(j, x, y, false)) return j;
    return -1;
  }

  /**
   * Tested where the pack RESTS in the fan (never where a hover has pushed it: the neighbours making room slid under
   * the pointer and stole the hover, back and forth). The hovered pack (`sticky`) also holds the pointer over where it
   * is drawn raised, and over the gap its rise leaves under it.
   */
  private handPlaceHit(j: number, x: number, y: number, sticky: boolean): boolean {
    if (j >= this.fan.places || this.handPlaceHidden(j)) return false;
    const p = handPoseInto(this.pose, this.L, j, this.fan.places);
    const w = p.h * ASPECT;
    let hit = inRotatedRect(x, y, p.x, p.y, w, p.h, p.rot);
    if (!hit && sticky) {
      const rise = HAND_RISE * p.h * this.liftAt(j);
      hit = Math.abs(x - p.x) <= (w * (1 + LIFT_GROW)) / 2 && y <= p.y + p.h / 2 && y >= p.y - p.h / 2 - rise - p.h * LIFT_GROW;
    }
    return hit;
  }

  /**
   * Draw hand place `j`'s pack over its neighbours (-1: none), first putting the previously raised one back at its own
   * place's index, so the resting fan is always drawn in place order (the pile's count stays on top of all).
   */
  private raiseHand(prev: number, j: number): void {
    const layer = this.handLayer;
    if (!layer) return;
    const pv = prev >= 0 ? this.placeView[prev]! : -1, jv = j >= 0 ? this.placeView[j]! : -1;
    if (pv >= 0) layer.setChildIndex(this.handPacks[pv]!.view, prev);
    if (jv >= 0) layer.setChildIndex(this.handPacks[jv]!.view, HAND_FAN_MAX - 1);
  }

  private handHoverStep(): void {
    let j = -1;
    if (this.shy && Math.hypot(this.pointer.x - this.shyX, this.pointer.y - this.shyY) > INSPECT_SLOP) this.shy = false;
    if (!this.shy && this.drag.phase === 'idle' && this.parkedId === null && hoverAllowed(this.pointerOn, this.inputOn, this.fade.to > 0,
      this.slide.phase !== SLIDE_NONE, this.scrollDrag.active, false) && this.pointer.y > this.L.lineY) {
      j = this.handAt(this.pointer.x, this.pointer.y);
    }
    if (j === this.handHover) return;
    const prev = this.handHover;
    this.handHover = j;
    this.raiseHand(prev, j);
  }

  /**
   * Ease each fan place's pack (keyed by pack: `bindHandViews`) to its resting place, ease its hover lift, settle and
   * aim, and pose it; place the pile's count. Hit tests never read these eased poses: they use the resting fan.
   */
  private handStep(dt: number): boolean {
    this.syncFan();
    if (!this.handBound) this.bindHandViews();
    const f = this.fan, L = this.L, count = Math.min(f.places, this.hand.length);
    const kl = easeK(LIFT_EASE, dt), kg = easeK(HAND_GLIDE, dt), ka = easeK(TRAVEL_EASE, dt);
    let moving = false;
    for (let v = 0; v < HAND_FAN_MAX; v++) {
      this.handShadows[v]?.hide();
      const sr0 = this.stackRests[v], ct0 = this.stackCounts[v];
      if (sr0) sr0.view.visible = false;
      if (ct0) ct0.visible = false;
      if (this.handViewId[v] !== null) continue;
      this.handPacks[v]!.view.visible = false;
      this.handLift[v] = 0;
    }
    for (let j = 0; j < count; j++) {
      const v = this.placeView[j]!;
      const liftTo = j === this.handHover ? 1 : 0;
      let lift = this.handLift[v]!;
      if (lift !== liftTo) {
        lift += (liftTo - lift) * kl;
        if (Math.abs(liftTo - lift) < LIFT_SETTLE) lift = liftTo;
        this.handLift[v] = lift;
        moving = true;
      }
    }
    let pending = 0;
    for (let j = 0; j < count; j++) {
      const v = this.placeView[j]!, id = this.hand[j]!.packId;
      const rest = handPoseInto(this.pose, L, j, f.places), rx = rest.x, ry = rest.y, rr = rest.rot; // (`pose` is reused below)
      const waiting = this.pendingArrival(id);
      if (!waiting && this.arrivals.size > 0 && this.arrivals.has(id)) this.arrivals.delete(id); // its turn: it rises
      const hidden = waiting || this.handPlaceHidden(j);
      if (waiting) {
        // below its place until its turn comes
        this.hx[v] = rest.x; this.hy[v] = rest.y + HAND_RISE_FROM * rest.h; this.hr[v] = 0; this.hCarry[v] = 0;
        moving = true;
      } else if (hidden) {
        // out of the fan (held, travelling, parked): kept at its place, so it is there when it shows again
        this.hx[v] = rest.x; this.hy[v] = rest.y; this.hr[v] = rest.rot; this.hCarry[v] = 0; this.hLands[v] = 0;
      } else {
        const dx = rest.x - this.hx[v]!, dy = rest.y - this.hy[v]!, dr = rest.rot - this.hr[v]!;
        if (dx !== 0 || dy !== 0 || dr !== 0) {
          if (Math.abs(dx) < HAND_GLIDE_SETTLE && Math.abs(dy) < HAND_GLIDE_SETTLE && Math.abs(dr) < 1e-4) {
            this.hx[v] = rest.x; this.hy[v] = rest.y; this.hr[v] = rest.rot;
          } else {
            this.hx[v] = this.hx[v]! + dx * kg; this.hy[v] = this.hy[v]! + dy * kg; this.hr[v] = this.hr[v]! + dr * kg;
          }
          moving = true;
        }
      }
      // a pack handed over mid-glide (`handOff`) comes down onto its stack, and lands
      let carry = this.hCarry[v]!;
      if (carry > 0) {
        carry -= carry * kg;
        if (carry < 0.02) {
          carry = 0;
          this.hSettle[v] = this.time;
          if (this.hLands[v]) { this.hLands[v] = 0; this.sounds.land(); }
        }
        this.hCarry[v] = carry;
        moving = true;
      }
      // the counter is full: the stacks in the way hop and glow red (R-PROG-PACK-48)
      let hop = 0, red = 0;
      if (this.hHop[v]! >= 0) {
        const ms = (this.time - this.hHop[v]!) * FRAME_MS;
        hop = -HOP_PX * hopAt(ms); red = hopGlowAt(ms, REFUSED_DROP.goldMs);
        if (ms >= REFUSED_DROP.goldMs) this.hHop[v] = -1;
        moving = true;
      }
      const st = this.hSettle[v]!;
      if (st >= 0) { if (this.time - st >= SETTLE_FRAMES) this.hSettle[v] = -1; moving = true; }
      let ax = this.hAimX[v]!, ay = this.hAimY[v]!;
      if (ax !== 0 || ay !== 0) {
        ax -= ax * ka; ay -= ay * ka;
        if (Math.abs(ax) < 0.002) ax = 0;
        if (Math.abs(ay) < 0.002) ay = 0;
        this.hAimX[v] = ax; this.hAimY[v] = ay;
        moving = true;
      }
      const q = this.handPlacePose(j);
      if (hidden) q.alpha = 0;
      q.y += hop;
      // (the lift is already in q: pose it unlifted) lying back on the counter, standing up as it lifts
      const up = this.handLift[v]!, lie = HAND_RECLINE * (1 - up) * (1 - carry);
      const away = 1 + (HAND_CONTACT.away - 1) * up;
      if (red > 0) this.handPacks[v]!.setGlow(red, FULL_RED);
      else this.handPacks[v]!.setGlow(HAND_GLOW * up, GLOW_TINT[packGlowRarity(this.hand[j]!.look)] ?? 0xffd27a);
      this.handPacks[v]!.setShadow(HAND_CONTACT.alpha * (1 - (1 - HAND_CONTACT.lifted) * up), HAND_CONTACT.dx * away, HAND_CONTACT.dy * away);
      this.handPacks[v]!.pose(q, ax, ay, 0, lie);
      // the rest of this pack's stack lies under it, askew, and stays on the wood while the top lifts or is carried off
      const stackN = this.stackShown(j), under = Math.min(STACK_UNDER_MAX, stackN - 1), rh = L.handPackH;
      const sr = this.stackRests[v];
      if (sr) {
        sr.setTexture(this.handPacks[v]!.texture);
        // (it stays on its place while its top is still gliding in)
        const on = carry > 0;
        sr.pose(on ? rx : this.hx[v]!, (on ? ry : this.hy[v]!) + hop, rh, on ? rr : this.hr[v]!, waiting ? 0 : 1, HAND_RECLINE, under, v);
      }
      const ct = this.stackCounts[v];
      if (ct) {
        const showN = !waiting && stackN > 1;
        ct.visible = showN;
        if (showN) {
          if (this.stackCountN[v] !== stackN) { this.stackCountN[v] = stackN; ct.text = `x${stackN}`; }
          ct.position.set((carry > 0 ? rx : this.hx[v]!) + rh * ASPECT * STACK_COUNT.x, (carry > 0 ? ry : this.hy[v]!) + hop + rh * STACK_COUNT.y);
        }
      }
      const sh = this.handShadows[v];
      if (sh && (q.alpha > 0 || (under > 0 && !waiting))) {
        // the pack's own outline, flat on the wood (always the full lie: it stays down while the pack stands up)
        const spread = 1 + HAND_SHADOW.spread * up, cs = castShadowTune();
        sh.pose(q.x + q.h * cs.x, q.y, q.h, q.rot, cs.alpha * (1 - (1 - HAND_SHADOW.lifted) * up) * (1 - carry), HAND_RECLINE,
          cs.w * spread, cs.h * spread, cs.y + HAND_SHADOW.lift * up);
      }
    }
    // the piled packs still waiting their turn (their arrivals are dropped once due: the pile draws only its top)
    if (this.arrivals.size > 0 && f.piled > 0) {
      for (let i = f.shown; i < this.hand.length; i++) {
        const id = this.hand[i]!.packId;
        if (this.pendingArrival(id)) pending++;
        else if (i > f.shown && this.arrivals.has(id)) this.arrivals.delete(id);
      }
    }
    // the pile's count: the piled packs that have arrived (rewritten only when it changes)
    const t = this.pileText;
    if (t) {
      let shown = f.piled - pending;
      if (shown < 0) shown = 0;
      if (shown !== this.pileN) {
        this.pileN = shown;
        t.visible = shown > 0;
        if (shown > 0) t.text = `+${shown}`;
      }
      if (t.visible) {
        const q = this.handPlacePose(f.shown);
        t.position.set(q.x, q.y - q.h / 2);
      }
    }
    return moving;
  }

  // ---------------------------------------------------------------- the carry

  private isHeld(): boolean {
    return this.drag.phase === 'heldShelf' || this.drag.phase === 'heldHand';
  }

  /** The PLACE an offer stands at (its index; on a ring, the turn of it nearest the view), or `NO_PLACE`. */
  private placeOf(id: string): number {
    const i = this.offerIndexOf(id), n = this.offers.length;
    if (i < 0) return NO_PLACE;
    return this.loop ? i + n * Math.round((this.scroll - i) / n) : i;
  }

  private offerIndexOf(id: string): number {
    const o = this.offers;
    for (let i = 0; i < o.length; i++) if (o[i]!.offerId === id) return i;
    return -1;
  }

  /** The hand place (stack) holding pack `id`: its own when it is a stack's top, else the stack of its type. */
  private handIndexOf(id: string): number {
    const h = this.hand;
    for (let i = 0; i < h.length; i++) if (h[i]!.packId === id) return i;
    return this.stackOf(this.keyOfPack(id));
  }

  /** The type of owned pack `id` ('' when it is not owned). */
  private keyOfPack(id: string): string {
    for (const p of this.handAll) if (p.packId === id) return lookKeyOf(p.look);
    return '';
  }

  /** The hand place of the stack of type `key` (-1: none). */
  private stackOf(key: string): number {
    if (!key) return -1;
    const k = this.handKeys;
    for (let i = 0; i < k.length; i++) if (k[i]!.packId === key) return i;
    return -1;
  }

  /** How many packs stack `j` shows: a bought pack still on its way onto the stack is not counted yet. */
  private stackShown(j: number): number {
    const n = this.stackN[j] ?? 1, H = this.held, ph = this.drag.phase;
    const arriving = H.onto && (ph === 'buying' || ph === 'toHand') && this.handAll.length > H.buyTotal && this.handKeys[j]?.packId === H.buyKey;
    const v = this.viewAtPlace(j);
    return arriving || (v >= 0 && this.hLands[v]) ? Math.max(1, n - 1) : n;
  }

  /** Pick up the pack at shelf slot / hand place `at` (posed for the hit in `lifted`, as drawn) with the pointer. */
  private startHold(e: PointerEvent, from: 'shelf' | 'hand', at: number): void {
    const app = this.app, H = this.held;
    if (!app || this.take(from, at) === null) return;
    H.pointerId = e.pointerId; H.touch = e.pointerType === 'touch';
    H.ax = H.x - this.pointer.x; H.ay = H.y - this.pointer.y;
    H.downX = this.pointer.x; H.downY = this.pointer.y; H.slid = false;
    resetPointerVel(this.vel, this.pointer.x, this.pointer.y, e.timeStamp);
    this.lastMove.x = this.pointer.x; this.lastMove.y = this.pointer.y;
    try { app.canvas.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
    e.preventDefault();
    this.sounds.pickUp();
  }

  /** The pack at shelf slot / hand place `at` leaves it and is the carried one, where it was drawn. Its id, or null. */
  private take(from: 'shelf' | 'hand', at: number): string | null {
    const offer = from === 'shelf' ? this.offers[wrapIndex(this.slotIdx[at]!, this.offers.length)] : undefined;
    const owned = from === 'hand' ? this.hand[at] : undefined;
    const id = offer?.offerId ?? owned?.packId;
    const look = offer?.look ?? owned?.look;
    if (!id || !look || !this.heldPack) return null;
    if (!pickUp(this.drag, from, id)) return null;
    this.parkedId = null;
    this.clearCharge(); // a pack charging on the pedestal is put down by any new pick-up
    this.chargeTint = shelfGlowTint(look);
    this.shownAgain = false;
    const H = this.held, q = from === 'shelf' ? this.lifted : this.handPlacePose(at); // the shelf hit left its pose in `lifted`
    H.pointerId = -1; H.touch = false; H.from = from; H.no = -1;
    H.x = q.x; H.y = q.y; H.h = q.h; H.rot = q.rot;
    H.srcH = this.L.packH; // carried at shelf pack size, wherever it came from (a pedestal-sized pack hid the stage)
    H.ax = 0; H.ay = 0;
    H.vx = 0; H.vy = 0; H.pvx = 0; H.rub = 0; H.tagA = 0; H.alpha = 1; H.box = false;
    // the pack starts tilted exactly as it was drawn (its hover tilt and the idle wave), so the dive takes over smoothly
    if (from === 'shelf') {
      const t = this.slotTilt[at]!;
      H.aimX = t.ax + this.idleAim(this.slotIdx[at]!, this.slotLift[at]!); H.aimY = t.ay;
    } else {
      const v = this.placeView[at]!;
      H.aimX = v >= 0 ? this.hAimX[v]! : 0; H.aimY = v >= 0 ? this.hAimY[v]! : 0;
    }
    this.heldPose.x = q.x; this.heldPose.y = q.y; this.heldPose.h = q.h; this.heldPose.rot = q.rot; this.heldPose.alpha = 1;
    resetShake(this.shake);
    this.swing.a = 0; this.swing.v = 0;
    this.heldPack.setLook(look);
    if (offer) this.dressTag(offer);
    this.emit('onPickUp', () => this.events.onPickUp(from, id));
    this.wake();
    return id;
  }

  /** Write the carried pack's tag for its offer (on a pick-up: never per frame). */
  private dressTag(offer: PackOffer): void {
    const tag = this.heldTag;
    if (!tag || this.heldTagOf === offer) return;
    this.heldTagOf = offer;
    const count = placardCount(offer.contains), badge = placardBadge(offer.badge, saleOff(offer));
    if (offer.soldOut) tag.set('Sold out', 'sold', count, badge);
    else if (offer.price <= 0) tag.set('Free', 'free', count, badge);
    else tag.set(String(offer.price), 'price', count, badge);
  }

  /** A held pointer moved: shake to listen, and whether the counter line is lit under it. */
  private heldMove(e: PointerEvent): void {
    const p = this.pointer;
    if (stepShake(this.shake, p.x - this.lastMove.x, p.y - this.lastMove.y, e.timeStamp)) this.sounds.shake();
    this.lastMove.x = p.x; this.lastMove.y = p.y;
    const H = this.held;
    if (!H.slid && Math.hypot(p.x - H.downX, p.y - H.downY) > INSPECT_SLOP) H.slid = true;
    this.overLineFrom(p.x, p.y);
    this.wake();
  }

  private overLineFrom(x: number, y: number): void {
    const d = this.drag, was = d.overLine;
    moveHeld(d, zoneAt(this.L, x, y), d.id !== null && this.affordable.has(d.id));
    if (d.overLine === was) return;
    if (d.overLine) this.sounds.overLine();
    const over = d.overLine;
    this.emit('onOverLine', () => this.events.onOverLine(over));
  }

  /** The pointer let go of the held pack: `release()` decides, the shell hears it. */
  private releaseHeld(): void {
    const d = this.drag, id = d.id;
    if (!id || !this.isHeld()) return;
    const fromShelf = d.phase === 'heldShelf', wasOver = d.overLine;
    const zone = zoneAt(this.L, this.pointer.x, this.pointer.y);
    // a counter pack let go where it was picked up is a click: it is played (R-PROG-PACK-42)
    const H = this.held;
    const click = !H.slid && Math.hypot(this.pointer.x - H.downX, this.pointer.y - H.downY) <= INSPECT_SLOP;
    const action = release(d, zone, this.affordable.has(id), click);
    this.letGoAt = performance.now();
    this.endHold(wasOver);
    if (action === 'none') return;
    if (action === 'buy') {
      this.held.buyN = this.hand.length;
      const o = this.offers[this.offerIndexOf(id)];
      this.held.box = !!o && o.contains > 1;
      // a pack of a type already in the hand lands ON that stack; a new type takes a new place at the fan's end
      this.held.buyKey = o ? lookKeyOf(o.look) : '';
      this.held.onto = !this.held.box && this.stackOf(this.held.buyKey) >= 0;
      this.held.buyTotal = this.handAll.length;
    }
    else if (action === 'play') this.sounds.play();
    const short = action === 'return' && fromShelf && zone === 'hand'; // carried across but not affordable
    if (short) { this.sounds.refuse(); this.startRefusal(); }
    const rect = this.screenRect(this.heldPose) ?? ZERO_RECT;
    this.emit('onDrop', () => this.events.onDrop(action, id, rect));
    if (short) this.emit('onShort', () => this.events.onShort(id));
    this.wake();
  }

  /** A held pack goes back where it came from (a lost pointer, a resize, input off, the scene hidden). */
  private cancelHold(): void {
    const d = this.drag, id = d.id;
    if (!id || !this.isHeld()) return;
    const wasOver = d.overLine;
    const action = cancelHeld(d);
    this.letGoAt = performance.now();
    this.endHold(wasOver);
    if (action !== 'return') return;
    const rect = this.screenRect(this.heldPose) ?? ZERO_RECT;
    this.emit('onDrop', () => this.events.onDrop('return', id, rect));
    this.wake();
  }

  private endHold(wasOver: boolean): void {
    const app = this.app, pid = this.held.pointerId;
    this.held.pointerId = -1;
    if (app && pid >= 0) { try { if (app.canvas.hasPointerCapture(pid)) app.canvas.releasePointerCapture(pid); } catch { /* gone */ } }
    if (wasOver) this.emit('onOverLine', () => this.events.onOverLine(false));
  }

  /**
   * Where the held or travelling pack is headed this frame, into `goal` (canvas px). False when its place is gone (the
   * offer left the shelf, the pack left the hand): it then arrives where it is.
   */
  private goalInto(g: PackPose): boolean {
    const d = this.drag, L = this.L, H = this.held, df = getDragFeel();
    switch (d.phase) {
      case 'heldShelf':
      case 'heldHand': {
        // (the counter line's pull on an unaffordable pack is eased on top of this in `heldStep`)
        g.x = this.pointer.x + H.ax; g.y = this.pointer.y + H.ay;
        g.h = H.srcH * df.scale; g.rot = (df.staticRotate * Math.PI) / 180;
        return true;
      }
      case 'buying':
      case 'toHand': {
        if (H.box) {
          // a box goes to the middle of the hand: it hangs there while the purchase settles, then sinks into the tray
          g.x = L.w / 2; g.h = L.handPackH; g.rot = 0;
          g.y = d.phase === 'buying' ? L.handY - BUY_HANG * g.h : L.handY + 0.3 * g.h;
          return true;
        }
        this.syncFan();
        const f = this.fan;
        if (f.places <= 0) return false;
        const onto = H.onto ? this.stackOf(H.buyKey) : -1;
        handPoseInto(g, L, onto >= 0 ? Math.min(onto, f.shown) : f.places - 1, f.places);
        if (d.phase === 'buying') g.y -= BUY_HANG * g.h; // it hangs just above its place while the purchase settles
        return true;
      }
      case 'toHandBack': {
        const j = d.id === null ? -1 : this.handIndexOf(d.id);
        if (j < 0) return false;
        this.syncFan();
        handPoseInto(g, L, Math.min(j, this.fan.shown), this.fan.places);
        return true;
      }
      case 'toShelf': {
        const i = d.id === null ? NO_PLACE : this.placeOf(d.id);
        if (i === NO_PLACE) return false;
        shelfPoseInto(g, L, i, this.scroll, this.pair);
        g.x += this.rackX;
        return true;
      }
      case 'toPedestal':
      case 'idle':
        // the opener's sealed pose: it grows on its way, so the opener's canvas crossfades over it with no jump
        g.x = this.sealed.x; g.y = this.sealed.y; g.h = this.sealed.h; g.rot = 0;
        return true;
    }
  }

  /** The held or travelling pack: follow, travel, the dive, and the tag's swing. */
  private heldStep(dt: number): boolean {
    const hp = this.heldPack, d = this.drag, H = this.held;
    if (!hp) return false;
    const parked = d.phase === 'idle' && this.parkedId !== null;
    if (d.phase === 'idle' && !parked) {
      hp.view.visible = false;
      if (this.heldTag) this.heldTag.view.visible = false;
      return false;
    }
    const df = getDragFeel(), g = this.goal, L = this.L;
    const held = this.isHeld();
    const found = this.goalInto(g);
    if (!found) { g.x = H.x; g.y = H.y; g.h = H.h; g.rot = H.rot; }
    // the counter line's pull on an unaffordable shelf pack below it (rubberY is smooth at the line), eased
    const rubTo = d.phase === 'heldShelf' && d.id !== null && !this.affordable.has(d.id)
      ? rubberY(g.y, L.lineY, RUBBER_REACH * H.h) - g.y : 0;
    if (H.rub !== rubTo) {
      H.rub += (rubTo - H.rub) * easeK(RUBBER_EASE, dt);
      if (Math.abs(rubTo - H.rub) < 0.05) H.rub = rubTo;
    }
    if (held) g.y += H.rub;
    let k: number, kh: number;
    if (held) {
      const follow = H.touch ? Math.max(df.follow, 0.9) : df.follow; // a finger never trails (as Recruit.tsx)
      k = easeK(follow, dt);
      kh = easeK(HELD_SIZE_EASE, dt);
      const kc = easeK(Math.min(df.recenter, PACK_RECENTER), dt);
      H.ax -= H.ax * kc; H.ay -= H.ay * kc;
    } else {
      k = easeK(TRAVEL_EASE, dt);
      kh = k;
    }
    let sx = (g.x - H.x) * k, sy = (g.y - H.y) * k;
    // a refused pack goes home on a clock (R-PROG-PACK-48), and shakes its head once it is there
    const refused = d.phase === 'toShelf' && H.no >= 0;
    let shake = 0;
    if (refused) {
      H.no += dt * FRAME_MS;
      const e = refusedGlide(H.no, REFUSED_DROP.glideMs);
      sx = H.nx + (g.x - H.nx) * e - H.x; sy = H.ny + (g.y - H.ny) * e - H.y;
      H.h = H.nh + (g.h - H.nh) * e;
      H.rot = H.nr + (g.rot - H.nr) * e;
      shake = shakeAt((H.no - REFUSED_DROP.glideMs) / REFUSED_DROP.shakeMs, REFUSED_DROP.shakePx);
    } else {
      H.h += (g.h - H.h) * kh;
      H.rot += (g.rot - H.rot) * kh;
    }
    H.x += sx; H.y += sy;
    // THE DIVE: the leading edge leans down into the motion. Held, the motion is the POINTER'S, measured from its own
    // timestamped samples (smooth whatever the event rate); travelling, it is the pack's own eased travel.
    const idt = 1 / Math.max(dt, 1e-3);
    if (held) {
      const dec = pointerVelDecay(this.vel, performance.now());
      H.vx = this.vel.vx * dec; H.vy = this.vel.vy * dec;
    } else {
      const ek = easeK(df.tiltEase, dt);
      H.vx += (sx * idt - H.vx) * ek;
      H.vy += (sy * idt - H.vy) * ek;
    }
    let accel = ((H.vx - H.pvx) * idt) / Math.max(1, H.h); // pack heights per frame^2, whatever the frame rate
    if (Math.abs(accel) < SWING_NOISE) accel = 0;
    H.pvx = H.vx;
    const gain = df.tiltMax > 0 ? df.tiltGain / df.tiltMax : 0;
    const kd = easeK(DIVE_EASE, dt);
    H.aimX += (clamp1(softDead(H.vx, DIVE_DEAD) * gain) - H.aimX) * kd;
    H.aimY += (clamp1(softDead(H.vy, DIVE_DEAD) * gain) - H.aimY) * kd;
    if (Math.abs(H.aimX) < 0.002) H.aimX = 0;
    if (Math.abs(H.aimY) < 0.002) H.aimY = 0;
    let aimX = H.aimX, aimY = H.aimY;
    if (d.phase === 'buying') aimX = 0.9 * Math.sin(this.time * SHIMMER_RATE); // the shimmer: the gloss sweeps while it waits
    if (parked) { aimX = 0; aimY = 0; }
    // a sold box sinks into the hand and fades while its packs rise into the fan
    const alphaTo = H.box && d.phase === 'toHand' ? 0 : 1;
    if (H.alpha !== alphaTo) {
      H.alpha += (alphaTo - H.alpha) * easeK(BOX_FADE, dt);
      if (Math.abs(alphaTo - H.alpha) < 0.01) H.alpha = alphaTo;
    }

    const arrivedNow = !held && d.phase !== 'buying' && !parked
      && (!refused || H.no >= REFUSED_DROP.glideMs + REFUSED_DROP.shakeMs)
      && (!found || (Math.abs(g.x - H.x) < ARRIVE_PX && Math.abs(g.y - H.y) < ARRIVE_PX && Math.abs(g.h - H.h) < ARRIVE_PX));
    if (arrivedNow && found) { H.x = g.x; H.y = g.y; H.h = g.h; H.rot = g.rot; }
    const P = this.heldPose;
    P.x = H.x + shake; P.y = H.y; P.h = H.h; P.rot = H.rot; P.alpha = H.alpha;
    // the charge, on top of the parked pose (so the opener's crossfade still meets the sealed pose underneath)
    if (parked && this.chargeOn) {
      let c;
      if (this.pulseU >= 0) {
        this.pulseU = Math.min(1, this.pulseU + (dt * FRAME_MS) / SHOP_PLAY_PULSE_MS);
        c = pulsePoseInto(this.chargePose, this.pulseU, this.time, H.h);
      } else {
        this.chargeP = Math.min(1, this.chargeP + (dt * FRAME_MS) / SHOP_PLAY_CHARGE_MS);
        c = chargePoseInto(this.chargePose, this.chargeP, this.time, H.h);
      }
      P.x += c.dx; P.y += c.dy; P.rot += c.rot; P.h *= c.scale;
      hp.setGlow(c.glow, this.chargeTint);
      this.warpStep(P.x, P.y);
    }
    hp.pose(P, aimX, aimY, 0);

    // the price tag hangs from the pack's bottom, behind it, on its spring: it fades in at a pick-up and out at a drop
    const tag = this.heldTag?.view;
    if (tag) {
      const tagTo = d.phase === 'heldShelf' ? 1 : 0;
      if (H.tagA !== tagTo) {
        H.tagA += (tagTo - H.tagA) * easeK(TAG_FADE, dt);
        if (Math.abs(tagTo - H.tagA) < 0.01) H.tagA = tagTo;
      }
      tag.visible = H.tagA > 0 && H.from === 'shelf';
      if (tag.visible) {
        stepSwing(this.swing, Math.abs(accel) < TAG_ACC_DEAD ? 0 : accel, dt);
        tag.alpha = H.tagA;
        const a = hp.pointInto(this.tagPt, TAG_INSET.x, TAG_INSET.y); // on the pack's corner, through its dive
        tag.position.set(a.x, a.y);
        tag.rotation = TAG_REST + this.swing.a;
        tag.scale.set(this.placardK * Math.sqrt(H.h / Math.max(1, this.L.packH)));
      }
    }

    if (arrivedNow) this.finishTravel();
    return true;
  }

  /** A travelling pack reached its place: the state machine goes idle; a played pack stays on the pedestal. */
  private finishTravel(): void {
    const d = this.drag, ph = d.phase, id = d.id;
    arrived(d);
    const shownAgain = this.shownAgain;
    this.shownAgain = false;
    if (parksOnArrival(ph, shownAgain)) {
      this.parkedId = id;
      if (this.chargeOn) this.sounds.charge(); // the wind-up starts as the pack settles on the pedestal
      return;
    }
    if (ph === 'toHand') this.sounds.land();
    const H = this.held;
    if (ph === 'toShelf' && id !== null) {
      const s = this.slotId.indexOf(id);
      if (s >= 0) {
        // back in its place: no restock fade; it keeps the tilt it arrived with (easing to rest) and sits down
        this.slotShow[s] = 1;
        const t = this.slotTilt[s]!;
        t.ax = H.aimX - this.idleAim(this.slotIdx[s]!, 0); t.ay = H.aimY;
        if (H.no < 0) this.slotSettle[s] = this.time; // (a refused pack has already settled: it shook)
      }
    }
    if ((ph === 'toHandBack' || (ph === 'toHand' && !H.box)) && id !== null) {
      // into its fan place (a bought pack: the fan's last), the same way: it keeps its arrival tilt and sits down
      const onto = ph === 'toHand' && H.onto ? this.stackOf(H.buyKey) : -1;
      const v = ph === 'toHand' ? this.viewAtPlace(onto >= 0 ? Math.min(onto, this.fan.shown) : this.fan.places - 1) : this.handViewId.indexOf(this.keyOfPack(id));
      if (v >= 0) { this.hAimX[v] = H.aimX; this.hAimY[v] = H.aimY; this.hSettle[v] = this.time; }
    }
    // (the held pack stays drawn THIS frame, posed exactly on its place: the rack and the hand were posed earlier in
    // the tick with the place still empty, so hiding it now left one empty frame. The next frame shows the place's own
    // pack and `heldStep` hides this one.)
    this.fanKey = -1; // the reserved place (if any) is released
  }

  /** The view showing fan place `j`'s pack (-1: none). */
  private viewAtPlace(j: number): number {
    return j >= 0 && j < HAND_FAN_MAX ? this.placeView[j]! : -1;
  }

  /** The counter line: dim at rest, brighter while a pack is carried, its glow lit while over the line. */
  private lineStep(dt: number): boolean {
    const base = this.lineBase, lit = this.lineLit;
    if (!base || !lit) return false;
    const held = this.isHeld();
    // (no line while a hand pack is carried or played: the line is where a SHELF pack is bought; owner 2026-11-25)
    const ph = this.drag.phase;
    const playing = ph === 'heldHand' || ph === 'toHandBack' || ph === 'toPedestal' || this.parkedId !== null;
    const baseTo = playing ? 0 : held ? LINE_HELD : LINE_REST, litTo = this.drag.overLine ? 1 : 0;
    const ln = this.line;
    if (ln.base === baseTo && ln.lit === litTo) return false;
    const k = easeK(LINE_EASE, dt);
    ln.base += (baseTo - ln.base) * k;
    ln.lit += (litTo - ln.lit) * k;
    if (Math.abs(baseTo - ln.base) < LIFT_SETTLE) ln.base = baseTo;
    if (Math.abs(litTo - ln.lit) < LIFT_SETTLE) ln.lit = litTo;
    base.alpha = ln.base;
    lit.alpha = ln.lit;
    lit.visible = ln.lit > 0;
    return true;
  }

  /** The entrance's frame: eased, then exact. Offsets only (the layers' y), so hit tests settle with it. */
  private enterStep(dt: number): boolean {
    if (this.enter >= 1) return false;
    this.enter += (1 - this.enter) * easeK(ENTER_EASE, dt);
    if (1 - this.enter < 0.002) this.enter = 1;
    const o = 1 - this.enter, h = this.L.h;
    if (this.rack) this.rack.y = -ENTER_DROP * h * o;
    if (this.placardLayer) { this.placardLayer.y = ENTER_DROP * 0.5 * h * o; this.placardLayer.alpha = this.rackAlpha * this.enter; }
    if (this.handLayer) this.handLayer.y = ENTER_RISE * h * o;
    if (this.shadowLayer) this.shadowLayer.y = ENTER_RISE * h * o;
    if (this.restLayer) this.restLayer.y = ENTER_RISE * h * o;
    if (this.countLayer) this.countLayer.y = ENTER_RISE * h * o;
    return true;
  }

  private fadeStep(dt: number): boolean {
    const f = this.fade, app = this.app!;
    if (f.alpha === f.to) return false;
    f.alpha = f.to > f.alpha ? Math.min(f.to, f.alpha + f.rate * dt) : Math.max(f.to, f.alpha - f.rate * dt);
    app.stage.alpha = f.alpha;
    app.stage.visible = f.alpha > 0;
    return true;
  }

  /** The pulse's warp aura, centred on the pack (stage px); off outside the pulse (`warpWarm` keeps it on, unseen, at first). */
  private warpStep(cx: number, cy: number): void {
    const w = this.warp, app = this.app;
    if (!w || !app) return;
    const on = this.pulseU >= 0 && this.pulseU < 1;
    if (on) {
      const r = warpRingInto(this.warpRing, this.pulseU);
      w.set(cx, cy, app.screen.height, r.r, r.s, r.r2, r.s2, this.chargeTint);
    } else if (this.warpWarm <= 0) w.set(cx, cy, app.screen.height, -1, 0, -1, 0, this.chargeTint);
    w.filter.enabled = on || this.warpWarm > 0;
  }

  /** The stage's clock, its slow breath and its pool of light easing to the pedestal pack's colour. Uniforms only. */
  private stageStep(dt: number): void {
    const st = this.stage;
    if (!st) return;
    const u = st.u;
    u.uTime = this.time / 60;
    // the charge gathers the stage's light on the pedestal pack, and the pulse flares it
    const charge = this.chargeOn && this.parkedId !== null ? this.chargePose.energy : 0;
    u.uEnergy = STAGE_ENERGY + 0.1 * Math.sin(this.time * 0.03) + charge;
    const tint = u.uTint, to = this.tintTo, e = Math.min(1, 0.06 * dt);
    for (let c = 0; c < 3; c++) tint[c] = tint[c]! + (to[c]! - tint[c]!) * e;
  }

  // ---------------------------------------------------------------- input

  private cacheRect(): void {
    const app = this.app;
    if (!app) return;
    const r = app.canvas.getBoundingClientRect();
    this.rect.l = r.left; this.rect.t = r.top; this.rect.w = r.width; this.rect.h = r.height;
    this.rect.valid = r.width > 0 && r.height > 0;
  }

  /** A pose (canvas px) as a screen rect. */
  private screenRect(q: PackPose): ScreenRect | null {
    const app = this.app;
    if (!app) return null;
    if (!this.rect.valid) this.cacheRect(); // only when the last measure was unusable, never per frame
    if (!this.rect.valid) return null;
    const sx = this.rect.w / Math.max(1, app.screen.width), sy = this.rect.h / Math.max(1, app.screen.height);
    const w = q.h * ASPECT;
    return { left: this.rect.l + (q.x - w / 2) * sx, top: this.rect.t + (q.y - q.h / 2) * sy, width: w * sx, height: q.h * sy };
  }

  /** A pointer event's position in canvas px (into `this.pointer`). False when there is no usable rect. */
  private toCanvas(e: PointerEvent): boolean {
    if (!this.toCanvasXY(e.clientX, e.clientY)) return false;
    this.pointer.x = this.sample.x; this.pointer.y = this.sample.y;
    return true;
  }

  /** A client position in canvas px (into `this.sample`). False when there is no usable rect. */
  private toCanvasXY(clientX: number, clientY: number): boolean {
    const app = this.app;
    if (!app) return false;
    if (!this.rect.valid) this.cacheRect();
    if (!this.rect.valid) return false;
    this.sample.x = ((clientX - this.rect.l) * app.screen.width) / this.rect.w;
    this.sample.y = ((clientY - this.rect.t) * app.screen.height) / this.rect.h;
    return true;
  }

  private readonly onEnter = (): void => { this.cacheRect(); };

  private readonly onLeave = (): void => { this.pointerOn = false; this.backdrop?.rest(); this.wake(); };

  private readonly onMove = (e: PointerEvent): void => {
    if (!this.app) return;
    const held = this.isHeld();
    if (held && e.pointerId !== this.held.pointerId) return; // a second finger never moves the held pack
    if (!this.toCanvas(e)) return;
    this.backdrop?.lookAt(this.pointer.x, this.pointer.y); // the room looks where the pointer is
    if (held) {
      // every sample the pointer took since the last event (a fast mouse sends several per frame), each with its time
      const list = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : null;
      if (list && list.length > 0) {
        for (let i = 0; i < list.length; i++) {
          const c = list[i]!;
          if (this.toCanvasXY(c.clientX, c.clientY)) samplePointerVel(this.vel, this.sample.x, this.sample.y, c.timeStamp);
        }
      } else samplePointerVel(this.vel, this.pointer.x, this.pointer.y, e.timeStamp);
      this.heldMove(e);
      return;
    }
    const P = this.press;
    if (P.active && e.pointerId === P.id && Math.hypot(this.pointer.x - P.x, this.pointer.y - P.y) > INSPECT_SLOP) P.active = false;
    const d = this.scrollDrag;
    if (d.active && e.pointerId === d.id) {
      // whole steps: the rack follows the drag a pack at a time
      const steps = Math.round((d.startX - this.pointer.x) / Math.max(1, this.L.slotStep));
      this.target = clampRack(d.startTarget + steps, this.offers.length);
      this.wake();
      return;
    }
    this.pointerOn = e.pointerType !== 'touch'; // touch has no hover
    if (this.pointerOn) this.wake();
  };

  private readonly onDown = (e: PointerEvent): void => {
    const app = this.app;
    if (!app || !this.inputOn || this.scrollDrag.active || this.isHeld()) return;
    if (e.button > 0 && e.button !== 2) return; // the main button (or a touch / pen contact), or the right button
    this.cacheRect();
    if (!this.toCanvas(e)) return;
    const { x, y } = this.pointer;
    // the pack last let go, caught again on its way (R-PROG-PACK-49), else free the hand for another
    if (e.button <= 0 && this.catchAgain(e, x, y)) return;
    if (!this.freeHands()) return;
    // a tab change: the counter can be picked from at once, the shelf as soon as the new one is on its way in
    const sliding = this.slide.phase !== SLIDE_NONE;
    if (sliding && e.button === 2) return;
    // under the showcase only the counter can be picked from (R-PROG-PACK-28)
    if (this.showcase) {
      if (e.button === 0 && y >= this.L.lineY) { const j = this.handAt(x, y); if (j >= 0) this.startHold(e, 'hand', j); }
      return;
    }
    // owner 2026-11-27: "make holding right click to drag and slide card pack shop options": the right button slides
    // the rack from anywhere, packs included (it never picks one up)
    // ... and let go where it was pressed, on a pack, it looks inside it (R-PROG-PACK-24)
    if (e.button === 2) { if (this.pressAt(x, y)) this.startPress(e, x, y); this.startScrollDrag(e, x); return; }
    if (this.eyeAt(x, y) >= 0) { if (this.pressAt(x, y)) this.startPress(e, x, y); e.preventDefault(); return; }
    if (y >= this.L.lineY) {
      const j = this.handAt(x, y);
      if (j >= 0) this.startHold(e, 'hand', j);
      return;
    }
    const s = this.slide.phase === SLIDE_OUT_PHASE ? -1 : this.packAt(x, y);
    if (s >= 0) { this.startHold(e, 'shelf', s); return; }
    if (!sliding) this.startScrollDrag(e, x);
  };

  /** A press on the very pack that was just let go, still on its way (or on the place it is going to): it is taken again from where it is. */
  private catchAgain(e: PointerEvent, x: number, y: number): boolean {
    const d = this.drag, id = d.id, ph = d.phase, P = this.heldPose, g = this.goal;
    if (ph === 'idle' || id === null || this.held.box || this.showcase || !canGrabNext(ph, performance.now() - this.letGoAt)) return false;
    const on = inRotatedRect(x, y, P.x, P.y, P.h * ASPECT, P.h, P.rot)
      || (this.goalInto(g) && inRotatedRect(x, y, g.x, g.y, g.h * ASPECT, g.h, g.rot));
    if (!on) return false;
    if (ph === 'toShelf') {
      const s = this.slotId.indexOf(id);
      if (s < 0) return false;
      const q = this.lifted;
      q.x = P.x; q.y = P.y; q.h = P.h; q.rot = P.rot;
      arrived(d);
      this.startHold(e, 'shelf', s);
      return true;
    }
    const j = ph === 'toHand' ? this.stackOf(this.held.buyKey) : this.handIndexOf(id);
    if (j < 0 || j >= this.fan.places || !this.handOff()) return false;
    this.startHold(e, 'hand', j);
    return true;
  }

  private startScrollDrag(e: PointerEvent, x: number): void {
    const d = this.scrollDrag;
    d.active = true; d.id = e.pointerId; d.startX = x; d.startTarget = this.target;
    try { this.app?.canvas.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
    e.preventDefault();
    this.wake();
  }

  /**
   * The right button slides the rack, so it never opens the browser's menu over the shop. A finger's long press arrives here
   * as a made `contextmenu` (touchInput.ts): it looks inside the pack under it, putting back the one it had picked up.
   */
  private readonly onMenu = (e: MouseEvent): void => {
    e.preventDefault();
    if (e.isTrusted || !this.app || !this.inputOn || this.slide.phase !== SLIDE_NONE || this.parkedId !== null) return;
    const d = this.drag;
    if (this.isHeld() && d.id) {
      const from = this.held.from, id = d.id;
      this.cancelHold();
      this.inspect(from, id);
      return;
    }
    if (d.phase !== 'idle' || !this.toCanvasXY(e.clientX, e.clientY) || !this.pressAt(this.sample.x, this.sample.y)) return;
    this.endScrollDrag();
    this.inspect(this.press.from, this.press.pack);
  };

  private readonly onUp = (e: PointerEvent): void => {
    if (this.isHeld() && e.pointerId === this.held.pointerId) {
      // a release decides; a cancel or a lost capture (the pointer went away) sends the pack back
      if (e.type === 'pointerup') { this.toCanvas(e); this.releaseHeld(); } else this.cancelHold();
      return;
    }
    if (this.scrollDrag.active && e.pointerId === this.scrollDrag.id) this.endScrollDrag();
    const P = this.press;
    if (!P.active || e.pointerId !== P.id) return;
    P.active = false;
    if (e.type === 'pointerup' && this.parkedId === null) this.inspect(P.from, P.pack);
  };

  private endScrollDrag(): void {
    this.scrollDrag.active = false;
    this.scrollDrag.id = -1;
  }

  private readonly onWheel = (e: WheelEvent): void => {
    if (!this.app || !this.inputOn || this.slide.phase !== SLIDE_NONE) return;
    e.preventDefault(); // the wheel scrolls the rack, never the page
    if (this.showcase) return; // (no rack under the showcase)
    if (this.isHeld()) return; // the rack stays put under a held pack (its place keeps its ghost)
    const raw = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    const delta = e.deltaMode === 1 ? raw * 16 : e.deltaMode === 2 ? raw * 400 : raw;
    this.wheelAcc += delta;
    if (Math.abs(this.wheelAcc) < WHEEL_STEP) return;
    this.scrollBy(Math.sign(this.wheelAcc));
    this.wheelAcc = 0;
  };
}

export function createShopScene(host: HTMLElement, events: ShopSceneEvents, sounds: ShopSounds): ShopScene {
  const scene = new ShopSceneImpl(host, events, sounds);
  void scene.init();
  return scene;
}
