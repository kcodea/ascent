import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { COSMETIC_RARITIES, packDuplicateAether, type PackCard, type PackLook, type PackOpenResult } from '@game/progression';
import { rectToStage, stageHost, stageViewport, type StageRect } from '../../stage';
import { prefersReducedMotion } from '../CrateOpener';
import { rewardPreview } from '../rewardPreview';
import { createPackScene, type PackScene } from './packScene';
import { createPackSounds, type PackSounds } from './packSounds';
import { packRarityLabel } from './packRarity';
import { AetherTally, type AetherTallyHandle } from './AetherTally';
import { FACE_H, HOLO_MEDAL_SRC, PackFace, SLOT_X, SLOT_Y, SUMMARY_DEAL_MS, facePose, slotBox, warmFaceArt, type PackFacePhase } from './packFaces';
import type { PackEquip } from './packEquip';
import { flipHalfMs } from './cardFlip';
import { HOLO_CHARGE_MS, HOLO_HOLD_MS, type HoloStage } from './holoPull';
import { bigPullShakePx, bigPullTier, FACE_PLATE_H } from './bigPull';
import { getPackFeel } from './packFxConfig';
import './packOpening.css';

/**
 * THE PACK OPENER SHELL (spec sections 3, 5, 10). Hosts the Pixi pack scene and drives the opening around it: the
 * phases, the server request (asked at the POP only), the failure reset, the reveal flow and the summary. Dev-only for
 * now: nothing outside the DevMenu mounts it.
 *
 * Ownership: the scene owns the tear, the sleeve, the stack and the first half of each flip; this shell owns the
 * request, the DOM card faces (`packFaces.tsx`: the handoff, the revealed pile, the summary row), the sounds on the DOM side (stamp, aether, summary) and the
 * single `PackSounds` for the theatre. Clicks after the zoom bubble from the canvas to `.pkop-fx`, where `flipNext`
 * decides. Reduced motion: no scene; a sealed pack and an Open button, then the backs in a row with a crossfade. The
 * same path is taken when the scene reports `onUnavailable` (Pixi not allowed, or its init failed).
 *
 * Face phases are tracked PER CARD (`revealPhase`): a face is `handoff` from its edge event until its own DOM turn has
 * had its time (`turning`), whatever else happens meanwhile (Reveal all chaining the next flip in the same task, a
 * fast click); only then does it settle as the pile's top (`featured`) or tuck under it (`tray`).
 *
 * THE BIG PULL (bigPull.ts): a Legendary / Ancient card's edge event plays its big-pull sound, shakes the theatre
 * content once (`.pkop-quake`, a one-shot CSS transform; never on the reduced-motion path) and HOLDS the next flip until
 * its face has turned in plus `bigPullHoldMs` (slow-mo scaled): a click or key in the hold does nothing (it is not
 * queued) and Reveal all waits it out. The scene plays the light burst itself.
 */

export type PackOpenOutcome = { status: 'ok'; result: PackOpenResult } | { status: 'error'; reason: string };
export interface PackQueueItem { packId: string; look: PackLook }
/**
 * THE SHOWCASE OVER THE SHOP (owner 2026-12-03: "have the dark background fade back to the shop once the final card is
 * revealed and the final showcase starts, with the counter rising into view, holding the players purchased packs";
 * R-PROG-PACK-28). Given by the Pack Shop: at the summary the scrim and the stage's light fade out, the shop comes back
 * behind the cards (`start`), only the end screen's own buttons take the pointer, and the duplicates' Aether flows into
 * the shop's wallet (`aetherTo`, `aether`) instead of the medallion. `leave` asks the end screen to go (a pack picked up
 * off the counter). Never under reduced motion.
 */
export interface PackShowcase {
  /** The summary has started: the shop comes back behind it. Once per pack. */
  start(): void;
  /** Where the duplicates' Aether flows (screen px): the wallet's gem. Null: it lands at once. */
  aetherTo(): { x: number; y: number } | null;
  /** How much of the refund has arrived (Aether), and whether all of it has. */
  aether(arrived: number, done: boolean): void;
  /** The shop asks the end screen to leave: the cards go to the deck at once. */
  leave: boolean;
  /** Where the cards slide to (screen px): the session deck's centre (R-PROG-PACK-29). Null: the bottom right. */
  deckAt(): { x: number; y: number } | null;
  /** The cards have started to slide into the deck. Once per pack. */
  stowing?(): void;
  /** A card has landed on the deck (`last`: the last of the pack's to fly), for the deck's burst of light. */
  landed?(last: boolean): void;
}

export interface PackOpenerProps {
  queue: readonly PackQueueItem[];
  open: (packId: string) => Promise<PackOpenOutcome>;
  onOpened?: (r: PackOpenResult) => void;
  /** The opener asks to close (with `exitFadeMs`: as its exit fade STARTS, so the parent can rise while it leaves). */
  onClose?: () => void;
  /** The exit fade is done (at once, right after `onClose`, when there is none): the parent may unmount the opener now. */
  onClosed?: () => void;
  reducedMotion?: boolean;
  /** Dev-only clock multiplier (the Pack Lab's slow-mo): scales the scene and the DOM handoff transitions. Default 1. */
  speed?: number;
  /** The shop's handoff: when > 0 the dialog mounts transparent (`pkop-entering`) and fades in over this many ms (slow-mo scaled). Omitted = no fade. */
  entryFadeMs?: number;
  /**
   * The way back to the shop: when > 0 a close fades the dialog out (`pkop-closing`, inert meanwhile) over this many ms
   * (slow-mo scaled) between `onClose` and `onClosed`. Omitted, or under reduced motion = no fade.
   */
  exitFadeMs?: number;
  /** The end screen's close button (default "Done"): the shop says "Return to shop". */
  doneLabel?: string;
  /**
   * The end screen's Equip buttons (owner 2026-11-29: "under each card a button to say Equip (not for dupes)"): one
   * under each new card the shop says can be worn (`packEquip.ts`). Omitted = no buttons (the Pack Lab).
   */
  equip?: PackEquip;
  /**
   * This pack is one of a whole stack being opened (R-PROG-PACK-51): a line at the top says which, with a button to stop.
   * Stopping a sealed pack leaves it unopened; stopping an open one finishes it first. Esc stops too.
   */
  run?: { at: number; of: number; stop: () => void };
  /** The end screen stands over the shop (see `PackShowcase`). Omitted = its own dark backdrop (the Pack Lab). */
  showcase?: PackShowcase;
  /** Tests inject a fake. */
  sceneFactory?: typeof createPackScene;
}
export type PackPhase = 'sealed' | 'tearing' | 'sleeve' | 'zooming' | 'waiting' | 'reveal' | 'summary' | 'error';

const FAIL_NOTE = 'Could not open the pack. Try again.';
const CARD_COUNT = 5;
/** Reveal all: how long the last face stays up before the summary. */
const REVEAL_ALL_HOLD_MS = 600;
/**
 * THE STOW (R-PROG-PACK-29, owner 2026-12-03: "can we have the cards slide over into a deck on the side?", "Auto after a
 * hold"): over the shop, once the row has been dealt and its Aether has landed, it holds for `STOW_HOLD_MS`, then the
 * cards slide into the shop's session deck one after another, the rightmost first. Nothing pauses the hold (owner
 * 2026-12-04: "the final reveal should hold for a moment and then automatically move to the stack"): the pointer that
 * turned the last card rests over the row, so a hover pause held it forever.
 */
export const STOW_HOLD_MS = 1300; // (owner 2026-12-04: shorter, then "have the cards hold a bit longer")
export const STOW_STAGGER_MS = 70;
/**
 * A row with duplicates does not wait for its Aether (owner 2026-12-04: "while the duplicate cards are fading and the
 * aether is being added to the top nav, can we have the session rewards head to the corner a bit earlier? they hold too
 * long"): this long after the first duplicate starts to glow, the new cards fly to the deck while the duplicates carry on
 * coming apart where they stand. The end screen closes once both are done.
 */
export const STOW_DUP_HOLD_MS = 700; // (owner 2026-12-04: "have the cards hold a bit longer before moving to the session deck")
export const STOW_MS = 520;
/** How small a face is as it lands on the deck (packOpening.css reads it as `--pkf-stow-s`). */
export const STOW_SCALE = 0.22;
/**
 * How long the final reveal holds on its own backdrop before that fades to the shop (owner 2026-12-04: "hold before the
 * fade a bit longer"). packOpening.css's `.pkop-showcase .pkop-scrim` delay must match.
 */
export const SHOWCASE_FADE_DELAY_MS = 700;
/** After the deal, a row with no duplicates is settled (no Aether to wait for). */
const STOW_SETTLE_MS = 500;
/** Reveal all: how often to retry a flip the scene refused (one still in flight). */
const REVEAL_ALL_RETRY_MS = 40;

const cardText = (c: PackCard): string => {
  const name = rewardPreview(c.rewardId).label.name;
  const rarity = packRarityLabel(c.rarity);
  if (c.holo) return `${name}, ${rarity}, holographic version`;
  return c.duplicate ? `${name}, ${rarity}, duplicate, +${c.duplicate.aether} Aether` : `${name}, ${rarity}, new`;
};

/** A revealed face's phase: its own turn first, then the pile's top while no newer card is flipping, else under it. */
export function revealPhase(index: number, flipped: number, turning: ReadonlySet<number>, flipping: boolean): PackFacePhase {
  if (turning.has(index)) return 'handoff';
  return index === flipped - 1 && !flipping ? 'featured' : 'tray';
}

/**
 * The summary's best pulls, best first: the indices of the cards at Epic or above, by rarity (the earlier card on a
 * tie). The first is raised in the row; the first two are lit by the stage.
 */
/** The Aether ending's clock (ms, slow-mo scaled): the wait after the deal, the gap between duplicates, the glow before a card comes apart. */
export const AETHER_START_MS = 600; // (owner 2026-12-04: "have the reveal hold shorter before they all start either dissolving to aether or travvling")
export const AETHER_STAGGER_MS = 340;
export const AETHER_GLOW_MS = 120;
/** The shake as the last Aether lands (stage px). */
export const AETHER_QUAKE_PX = 5;

export function summaryBest(cards: readonly PackCard[]): number[] {
  return cards
    .map((c, i) => ({ i, r: COSMETIC_RARITIES.indexOf(c.rarity) }))
    .filter((x) => x.r >= 2 && !cards[x.i]!.duplicate) // a duplicate dissolves into Aether: it is never the one raised
    .sort((a, b) => b.r - a.r || a.i - b.i)
    .map((x) => x.i);
}

export function PackOpener({ queue, open, onOpened, onClose, onClosed, reducedMotion, speed = 1, entryFadeMs = 0, exitFadeMs = 0, doneLabel = 'Done', equip, run, showcase, sceneFactory = createPackScene }: PackOpenerProps) {
  /** The scene said Pixi is unavailable (not allowed, or init failed): the reduced-motion path from then on. */
  const [pixiFailed, setPixiFailed] = useState(false);
  const reduced = (reducedMotion ?? prefersReducedMotion()) || pixiFailed;
  const [qi, setQi] = useState(0);
  /**
   * The entry fade: the class holds the dialog at opacity 0, released TWO frames later (as the shop's own entrance: a
   * mount from a click flushes its effects before the first paint, so one frame could release it before it was ever
   * drawn, and the dialog would pop in). Never under reduced motion.
   */
  const [entering, setEntering] = useState(entryFadeMs > 0 && !reduced);
  useEffect(() => {
    if (!entering) return;
    let raf = requestAnimationFrame(() => { raf = requestAnimationFrame(() => setEntering(false)); });
    return () => cancelAnimationFrame(raf);
  }, [entering]);
  /** The exit fade (`exitFadeMs`): set once a close has started; the dialog is inert until the parent unmounts it. */
  const [closing, setClosing] = useState(false);
  const closingRef = useRef(false);
  const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [phase, setPhaseState] = useState<PackPhase>('sealed');
  const [note, setNote] = useState<string | null>(null);
  const [result, setResult] = useState<PackOpenResult | null>(null);
  const [flipped, setFlipped] = useState(0);
  /** Each revealed card's flat rect at its edge-on handoff (stage px, converted AT the edge event). */
  const [froms, setFroms] = useState<readonly (StageRect | undefined)[]>([]);
  /** The faces still in their own DOM turn (each from its edge event for its flip-half time, slow-mo scaled). */
  const [turning, setTurning] = useState<ReadonlySet<number>>(() => new Set());
  /** A scene flip is in flight: the previous top face has tucked into the pile while the next card flips in. */
  const [flipping, setFlipping] = useState(false);
  const turnTimersRef = useRef(new Set<ReturnType<typeof setTimeout>>());
  /** The big-pull hold: set while the next flip must wait (bigPull.ts). */
  const bigHoldRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** The big-pull shake: a fresh `n` restarts the one-shot keyframe (it alternates two identical names); `px` its amplitude. */
  const [quake, setQuake] = useState<{ n: number; px: number } | null>(null);
  /** The holographic pull (holoPull.ts): whose it is and its stage; a fresh `n` is a fresh moment. Never set under reduced motion. */
  const [holoFx, setHoloFx] = useState<{ n: number; index: number; stage: HoloStage } | null>(null);
  /** The holographic cards whose pulse has fired: their faces show the foil, no longer the duplicate. */
  const [holoShown, setHoloShown] = useState<ReadonlySet<number>>(() => new Set());
  const [announce, setAnnounce] = useState('');
  /** The summary's duplicates that have begun to dissolve into Aether, and whether the Aether tally is up. */
  const [dissolved, setDissolved] = useState<readonly number[]>([]);
  /** The end screen's Equip buttons, by card index: a request in flight, or one the server refused. */
  const [equipBusy, setEquipBusy] = useState<ReadonlySet<number>>(new Set());
  const [equipFailed, setEquipFailed] = useState<ReadonlySet<number>>(new Set());
  const [tallyOn, setTallyOn] = useState(false);
  /** The stow: the row has settled (dealt, its Aether in), and each face's slide. */
  const [settled, setSettled] = useState(false);
  const [stow, setStow] = useState<readonly ({ x: number; y: number; delay: number } | null)[] | null>(null);
  /** Every card is going (none left behind coming apart): the effects behind them fade with them. */
  const [stowFull, setStowFull] = useState(false);
  const stowRef = useRef(false);
  const stowTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  /** The duplicates have started coming apart (over the shop), and the flown cards are all on the deck. */
  const [aetherGo, setAetherGo] = useState(false);
  const [flown, setFlown] = useState(false);
  const settledRef = useRef(false);
  const tallyRef = useRef<AetherTallyHandle | null>(null);

  const phaseRef = useRef<PackPhase>('sealed');
  const resultRef = useRef<PackOpenResult | null>(null);
  const flippedRef = useRef(0);
  const poppedRef = useRef(false);
  const closeWantedRef = useRef(false);
  const revealAllRef = useRef(false);
  const reqRef = useRef(0);
  const mountedRef = useRef(true);
  const sceneRef = useRef<PackScene | null>(null);
  const onTurnStart = useCallback((startMs: number, durMs: number) => sceneRef.current?.faceTurnStarted(startMs, durMs), []);
  const soundsRef = useRef<PackSounds | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const slotRef = useRef<HTMLDivElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  /** The result's warmed face art, held until the next pack so the decode is not dropped. */
  const artRef = useRef<HTMLImageElement[]>([]);
  const item = queue[qi];
  const speedRef = useRef(speed);
  speedRef.current = speed;
  const itemRef = useRef(item);
  itemRef.current = item;

  const go = useCallback((p: PackPhase): void => { phaseRef.current = p; setPhaseState(p); }, []);
  const showcaseRef = useRef(showcase); showcaseRef.current = showcase;
  const sounds = useCallback((): PackSounds => (soundsRef.current ??= createPackSounds()), []);
  const holdRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopTimer = useCallback((): void => {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
    if (holdRef.current) { clearTimeout(holdRef.current); holdRef.current = null; }
  }, []);
  const clearBigHold = useCallback((): void => {
    if (bigHoldRef.current) { clearTimeout(bigHoldRef.current); bigHoldRef.current = null; }
  }, []);
  /** Hold the next flip for `ms` (none when 0). */
  const startBigHold = useCallback((ms: number): void => {
    clearBigHold();
    if (!(ms > 0)) return;
    bigHoldRef.current = setTimeout(() => { bigHoldRef.current = null; }, ms);
  }, [clearBigHold]);
  /** Forget every face's turn (a reset, the summary, the next pack, unmount). */
  const clearTurns = useCallback((): void => {
    for (const t of turnTimersRef.current) clearTimeout(t);
    turnTimersRef.current.clear();
    if (mountedRef.current) { setTurning(new Set()); setFlipping(false); }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      reqRef.current++;
      stopTimer();
      clearBigHold();
      clearTurns();
      if (exitTimerRef.current) { clearTimeout(exitTimerRef.current); exitTimerRef.current = null; }
      for (const t of stowTimersRef.current) clearTimeout(t);
      stowTimersRef.current = [];
    };
  }, [clearBigHold, clearTurns, stopTimer]);

  const goSummary = useCallback((): void => {
    stopTimer();
    revealAllRef.current = false;
    sceneRef.current?.setInputEnabled(false);
    clearBigHold();
    clearTurns();
    go('summary');
    sounds().summary();
    sceneRef.current?.showSummary([]); // the pile leaves; the stage stays lit for the row
  }, [clearBigHold, clearTurns, go, sounds, stopTimer]);

  /** A failed or malformed answer: back to a fresh sealed pack, nothing consumed. */
  const fail = useCallback((): void => {
    stopTimer();
    revealAllRef.current = false;
    // The scene contract (Task 6): disable input and reset in the SAME synchronous turn.
    sceneRef.current?.setInputEnabled(false);
    sceneRef.current?.resetSealed();
    poppedRef.current = false;
    closeWantedRef.current = false;
    resultRef.current = null;
    flippedRef.current = 0;
    setResult(null);
    setFlipped(0);
    setFroms([]);
    clearBigHold();
    setQuake(null);
    clearTurns();
    artRef.current = [];
    setAnnounce('');
    setNote(FAIL_NOTE);
    go('sealed');
  }, [clearBigHold, clearTurns, go, stopTimer]);

  /** The server request: only ever started by a pop. */
  const request = useCallback((packId: string): void => {
    const id = ++reqRef.current;
    poppedRef.current = true;
    setNote(null);
    const settle = (out: PackOpenOutcome): void => {
      if (id !== reqRef.current || !mountedRef.current) return;
      if (phaseRef.current === 'summary') return;
      if (out.status !== 'ok') { fail(); return; }
      resultRef.current = out.result;
      setResult(out.result);
      artRef.current = warmFaceArt(out.result.cards);
      sceneRef.current?.setBacks(out.result.cards.map((c) => ({ rarity: c.rarity, guaranteed: c.guaranteed })));
      onOpened?.(out.result);
      if (closeWantedRef.current) { goSummary(); return; }
      if (phaseRef.current === 'waiting' || reduced) go('reveal');
    };
    open(packId).then(settle, () => settle({ status: 'error', reason: 'rejected' }));
  }, [fail, go, goSummary, onOpened, open, reduced]);

  // Read through refs by the scene's handlers, so a parent's new `open` / `onOpened` is honoured.
  const requestRef = useRef(request);
  requestRef.current = request;
  const soundsFn = useRef(sounds);
  soundsFn.current = sounds;

  // The scene: one per pack, destroyed on unmount or when the next pack takes over.
  useEffect(() => {
    if (reduced || !item) return;
    const host = hostRef.current;
    if (!host) return;
    let live = true;
    const scene = sceneFactory(host, item.look, CARD_COUNT, soundsFn.current(), {
      // No Pixi (not allowed, or init failed): may fire during `sceneFactory` itself. Nothing has popped yet, so the
      // reduced-motion path takes over from the sealed pack (this effect's cleanup destroys the dead scene).
      onUnavailable: () => { if (live && mountedRef.current) setPixiFailed(true); },
      onPop: () => { go('tearing'); requestRef.current(itemRef.current!.packId); },
      onStripFree: () => { if (phaseRef.current === 'tearing') go('sleeve'); },
      onSleeveDropped: () => { if (phaseRef.current === 'tearing' || phaseRef.current === 'sleeve') go('zooming'); },
      onZoomed: () => {
        if (phaseRef.current === 'summary' || phaseRef.current === 'sealed') return;
        go(resultRef.current ? 'reveal' : 'waiting');
      },
      onFlipEdge: (index, rect) => {
        const r = resultRef.current;
        const card = r?.cards[index];
        if (!r || !card) return;
        flippedRef.current = index + 1;
        setFlipped(index + 1);
        // Measured NOW (the edge event), so a resize since mount is honoured.
        const from = rectToStage(rect);
        setFroms((prev) => { const next = prev.slice(); next[index] = from; return next; });
        // This face turns in for its own flip-half time, whatever happens next (Reveal all chains the next flip in
        // this same task; a click may start one mid-turn): it leaves `handoff` only when its turn is done.
        setFlipping(false);
        setTurning((prev) => new Set(prev).add(index));
        const turnMs = flipHalfMs(card.rarity, card.guaranteed) / (speedRef.current > 0 ? speedRef.current : 1);
        const t = setTimeout(() => {
          turnTimersRef.current.delete(t);
          soundsFn.current().land(card.rarity); // the face comes to rest on the pile
          soundsFn.current().bigLand(bigPullTier(card.rarity)); // a Legendary / Ancient lands with a boom
          if (card.holo) holoChargeRef.current(index); // it has landed as a duplicate: the charge starts at once
          setTurning((prev) => { const next = new Set(prev); next.delete(index); return next; });
        }, turnMs);
        turnTimersRef.current.add(t);
        setAnnounce(cardText(card));
        if (card.duplicate || card.holo) { soundsFn.current().stamp(); soundsFn.current().aether(); } // a holographic pull lands as its duplicate
        // A big pull: its sound, one shake, and the hold (set BEFORE Reveal all chains, so the chain waits it out).
        bigPullRef.current(card, turnMs, true);
        if (card.holo) startBigHoldRef.current(turnMs + (HOLO_CHARGE_MS + HOLO_HOLD_MS) / (speedRef.current > 0 ? speedRef.current : 1)); // after the big pull: its longer hold wins
        if (revealAllRef.current && flippedRef.current < r.cards.length) flipNextRef.current();
      },
    });
    scene.setSpeed(speedRef.current);
    sceneRef.current = scene;
    return () => {
      live = false;
      scene.destroy();
      if (sceneRef.current === scene) sceneRef.current = null;
    };
    // The scene is per pack; its callbacks read refs updated every render, so the deps are only the pack and the mode.
  }, [reduced, qi]);

  useEffect(() => { speedRef.current = speed; sceneRef.current?.setSpeed(speed); }, [speed]);

  /**
   * A revealed card's big-pull beat (none for Common..Epic): the tier burst sound, the theatre shake (`shake`: the scene
   * path only, never reduced motion) and the hold: the face's own turn (`turnMs`, already slow-mo scaled) plus
   * `bigPullHoldMs`, scaled by the same slow-mo.
   */
  const bigPull = useCallback((card: PackCard, turnMs: number, shake: boolean): void => {
    const tier = bigPullTier(card.rarity);
    if (tier === 'none') return;
    const feel = getPackFeel();
    const slow = speedRef.current > 0 ? 1 / speedRef.current : 1;
    soundsFn.current().bigPull(tier);
    const px = shake ? bigPullShakePx(tier, feel.bigPullShake) : 0;
    if (px > 0) setQuake((q) => ({ n: (q?.n ?? 0) + 1, px }));
    startBigHold(turnMs + feel.bigPullHoldMs * slow);
  }, [startBigHold]);
  const bigPullRef = useRef(bigPull);
  bigPullRef.current = bigPull;

  /**
   * THE HOLOGRAPHIC PULL (holoPull.ts): the card has landed as the duplicate it replaces. CHARGE at once (it shakes, light
   * is pulled in, the charge sound), then after `HOLO_CHARGE_MS` the BLAST (the pulse, the shake, the foil card and its
   * two sounds), then after `HOLO_HOLD_MS` the fade. The hold on the next flip is set at the edge event.
   */
  const holoCharge = useCallback((index: number): void => {
    const slow = speedRef.current > 0 ? 1 / speedRef.current : 1;
    const later = (fn: () => void, ms: number): void => {
      const t = setTimeout(() => { turnTimersRef.current.delete(t); fn(); }, ms * slow);
      turnTimersRef.current.add(t);
    };
    soundsFn.current().holoCharge();
    setHoloFx((h) => ({ n: (h?.n ?? 0) + 1, index, stage: 'charge' }));
    later(() => {
      soundsFn.current().holoBlast();
      soundsFn.current().holoReveal();
      setHoloShown((prev) => new Set(prev).add(index));
      setHoloFx((h) => (h ? { ...h, stage: 'blast' } : h));
      const px = bigPullShakePx('ancient', getPackFeel().bigPullShake);
      if (px > 0) setQuake((q) => ({ n: (q?.n ?? 0) + 1, px }));
    }, HOLO_CHARGE_MS);
    later(() => { setHoloFx((h) => (h ? { ...h, stage: 'out' } : h)); }, HOLO_CHARGE_MS + HOLO_HOLD_MS);
  }, []);
  const holoChargeRef = useRef(holoCharge);
  holoChargeRef.current = holoCharge;
  const startBigHoldRef = useRef(startBigHold);
  startBigHoldRef.current = startBigHold;
  // The moment belongs to the reveal: nothing of it survives into the summary or the next pack.
  useEffect(() => { if (phase !== 'reveal') { setHoloFx(null); setHoloShown(new Set()); } }, [phase]);

  // Declared AFTER the scene effect so its cleanup runs after `scene.destroy()` on unmount.
  useEffect(() => () => { soundsRef.current?.dispose(); soundsRef.current = null; }, []);

  /** Flip the next card (or go to the summary once every card is shown). Returns whether anything happened. */
  const flipNext = useCallback((): boolean => {
    const r = resultRef.current;
    if (phaseRef.current !== 'reveal' || !r) return false;
    // A big pull's hold: ignored, not queued (Reveal all retries until it ends).
    if (bigHoldRef.current) return false;
    if (flippedRef.current >= r.cards.length) { goSummary(); return true; }
    if (reduced) {
      const index = flippedRef.current;
      const card = r.cards[index]!;
      flippedRef.current = index + 1;
      setFlipped(index + 1);
      setAnnounce(cardText(card));
      if (card.duplicate) { sounds().stamp(); sounds().aether(); }
      bigPull(card, 0, false); // reduced motion: the sound and the hold (a pacing beat), never the shake
      sounds().bigLand(bigPullTier(card.rarity)); // (no turn to wait for: it is down at once)
      if (card.holo) { sounds().holoReveal(); startBigHold(HOLO_HOLD_MS); }
      return true;
    }
    const scene = sceneRef.current;
    if (!scene) return false;
    // Where the face will land: measured now (the click), never per frame.
    const slot = slotRef.current?.getBoundingClientRect();
    const to = slot ? { x: slot.left + slot.width / 2, y: slot.top + slot.height / 2 } : { x: 0, y: 0 };
    const started = scene.flipTop(to);
    // The top face settles into the revealed pile while the next card flips in on top of it (a face still turning
    // finishes its turn first: `revealPhase`).
    if (started) setFlipping(true);
    return started;
  }, [bigPull, goSummary, reduced, sounds, startBigHold]);
  const flipNextRef = useRef(flipNext);
  flipNextRef.current = flipNext;

  const revealAll = useCallback((): void => {
    if (phaseRef.current !== 'reveal') return;
    revealAllRef.current = true;
    stopTimer();
    flipNextRef.current();
    timerRef.current = setInterval(() => {
      if (!revealAllRef.current || phaseRef.current !== 'reveal') { stopTimer(); return; }
      const r = resultRef.current;
      if (r && flippedRef.current >= r.cards.length) {
        if (bigHoldRef.current) return; // a big pull last: wait its hold out first
        // Hold the last face so the player sees it, then the summary.
        stopTimer();
        holdRef.current = setTimeout(() => { holdRef.current = null; if (phaseRef.current === 'reveal') goSummary(); }, REVEAL_ALL_HOLD_MS);
        return;
      }
      flipNextRef.current();
    }, REVEAL_ALL_RETRY_MS);
  }, [goSummary, stopTimer]);

  // THE LAST CARD LEADS INTO THE SHOWCASE (owner 2026-12-03: "it should reveal and then after a brief hold, all four other
  // cards from under it should slide back out from under it to the left. as that is happening, it should fade to the
  // shop"; R-PROG-PACK-28): once the last face has turned in (and any big pull's hold is over), it holds for a moment and
  // the summary deals the row out from under it, with no Continue to press. Reduced motion keeps its Continue.
  const lastIn = !reduced && phase === 'reveal' && result !== null && flipped >= result.cards.length && turning.size === 0 && !flipping;
  useEffect(() => {
    if (!lastIn) return;
    const slow = speed > 0 ? 1 / speed : 1;
    let hold: ReturnType<typeof setTimeout> | null = null;
    const wait = setInterval(() => {
      if (bigHoldRef.current || hold) return;
      clearInterval(wait);
      hold = setTimeout(() => { if (phaseRef.current === 'reveal') goSummary(); }, REVEAL_ALL_HOLD_MS * slow);
    }, REVEAL_ALL_RETRY_MS);
    return () => { clearInterval(wait); if (hold) clearTimeout(hold); };
  }, [lastIn, goSummary, speed]);

  const quickOpen = useCallback((): void => {
    if (phaseRef.current !== 'sealed') return;
    if (reduced) { if (item) { go('zooming'); request(item.packId); } return; }
    sceneRef.current?.quickOpen();
  }, [go, item, reduced, request]);

  /** Close: with an exit fade, `onClose` as it starts and `onClosed` when it is done; else both at once. Only once. */
  const closeOutRef = useRef({ onClose, onClosed, ms: 0 });
  closeOutRef.current = { onClose, onClosed, ms: exitFadeMs > 0 && !reduced ? exitFadeMs * (speed > 0 ? 1 / speed : 1) : 0 };
  const close = useCallback((): void => {
    if (closingRef.current) return;
    const { onClose: started, onClosed: done, ms } = closeOutRef.current;
    if (ms <= 0) { started?.(); done?.(); return; }
    closingRef.current = true;
    setClosing(true);
    sceneRef.current?.setInputEnabled(false);
    started?.();
    exitTimerRef.current = setTimeout(() => { exitTimerRef.current = null; closeOutRef.current.onClosed?.(); }, ms);
  }, []);

  const runRef = useRef(run); runRef.current = run;
  const requestClose = useCallback((): void => {
    if (closingRef.current) return;
    runRef.current?.stop();
    if (phaseRef.current === 'summary' || !poppedRef.current) { close(); return; }
    if (resultRef.current) { goSummary(); return; }
    // Popped but no answer yet: the cards are not known. Wait for them, then show the summary.
    closeWantedRef.current = true;
    go('waiting');
  }, [close, go, goSummary]);

  const openNext = useCallback((): void => {
    stopTimer();
    setEquipBusy(new Set());
    setEquipFailed(new Set());
    revealAllRef.current = false;
    poppedRef.current = false;
    closeWantedRef.current = false;
    resultRef.current = null;
    flippedRef.current = 0;
    reqRef.current++;
    setResult(null);
    setFlipped(0);
    setFroms([]);
    clearBigHold();
    setQuake(null);
    clearTurns();
    artRef.current = [];
    setAnnounce('');
    setNote(null);
    go('sealed');
    setQi((n) => n + 1);
    // "Open next" is about to unmount: keep keyboard focus in the dialog.
    dialogRef.current?.focus();
  }, [clearBigHold, clearTurns, go, stopTimer]);

  // THE SHOWCASE: the summary stands over the shop (once per pack), and leaves when the shop asks (a counter pick-up)
  const over = !!showcase && !reduced && phase === 'summary';
  useEffect(() => {
    if (!over) return;
    showcaseRef.current?.start();
    // the stage's light goes out with the backdrop, after the same hold
    const slow = speedRef.current > 0 ? 1 / speedRef.current : 1;
    const t = window.setTimeout(() => sceneRef.current?.setLit(false), SHOWCASE_FADE_DELAY_MS * slow);
    return () => window.clearTimeout(t);
  }, [over, qi]);
  const fromsRef = useRef(froms); fromsRef.current = froms;
  /** The cards slide into the shop's deck, then the end screen closes (R-PROG-PACK-29). Once. */
  // `early`: the Aether is still on its way, so the duplicates stay where they are (coming apart) and only the new cards fly
  const stowNow = useCallback((early = false): void => {
    if (stowRef.current || closingRef.current) return;
    const res = resultRef.current, sc = showcaseRef.current;
    if (!res || !sc) { close(); return; }
    stowRef.current = true;
    sc.stowing?.();
    const keep = early && !settledRef.current;
    // the auras behind the best pulls go as the cards leave (the canvas itself stays: the Aether is still on it)
    if (keep) sceneRef.current?.showSummary([]);
    const slow = speedRef.current > 0 ? 1 / speedRef.current : 1;
    const vp = stageViewport();
    const at = sc.deckAt();
    const deck = at ? rectToStage({ left: at.x, top: at.y, width: 0, height: 0 }) : { left: vp.w * 0.93, top: vp.h * 0.85 };
    const n = res.cards.length;
    // measured once, from the row's own pose (never the DOM): from where each face stands to the deck. The CSS shrink sits
    // OUTSIDE the face's own pose transform (`translate` -> `scale` -> `transform`), so it shrinks the pose's offset from the
    // slot too: the move answers for that, or an outer card lands wide of the deck (owner 2026-12-04: "some zoom way passed
    // it at a much larger size. all should shrink and land right at the session deck").
    const fly = res.cards.map((c) => !(keep && c.duplicate));
    // the stagger counts only the cards that fly, the rightmost first
    const order = fly.map((f, i) => (f ? fly.slice(i + 1).filter(Boolean).length : -1));
    const stows = res.cards.map((c, i) => {
      if (!fly[i]) return null;
      const pose = facePose('summary', { index: i, count: n }, fromsRef.current[i], vp, c.guaranteed);
      return { x: deck.left - (vp.w * SLOT_X + STOW_SCALE * pose.x), y: deck.top - (vp.h * SLOT_Y + STOW_SCALE * pose.y), delay: order[i]! * STOW_STAGGER_MS * slow };
    });
    setStowFull(!keep);
    setStow(stows);
    const flying = stows.flatMap((st, i) => (st ? [{ i, at: st.delay + STOW_MS * slow }] : []));
    const end = Math.max(0, ...flying.map((f) => f.at));
    // each card's landing lights the deck; the last one's is the big one
    const lastAt = Math.max(...flying.map((f) => f.at));
    for (const f of flying) stowTimersRef.current.push(setTimeout(() => sc.landed?.(f.at === lastAt), f.at));
    stowTimersRef.current.push(setTimeout(() => setFlown(true), end));
  }, [close]);
  // the flown cards are on the deck and the Aether (if any) is in: the end screen closes
  const leaveWanted = !!showcase?.leave;
  useEffect(() => { if (stow && flown && (settled || stowFull || leaveWanted) && !closingRef.current) close(); }, [stow, flown, settled, stowFull, leaveWanted, close]);
  // the hold: once the row has settled, or (sooner) once its duplicates have started coming apart
  // (counted from whichever came first: a row's Aether landing mid-hold never restarts it)
  const holdFrom = aetherGo ? 'aether' : settled ? 'settled' : null;
  useEffect(() => {
    if (!over || stow || !holdFrom) return;
    const early = holdFrom === 'aether';
    const t = setTimeout(() => stowNow(early), (early ? STOW_DUP_HOLD_MS : STOW_HOLD_MS) * (speed > 0 ? 1 / speed : 1));
    return () => clearTimeout(t);
  }, [over, holdFrom, stow, stowNow, speed]);
  settledRef.current = settled;
  const leave = !!showcase?.leave;
  // a pack picked up off the counter: over the shop the cards go to the deck now, else the end screen just closes
  // (already flying early: the flights finish, then the end screen goes without waiting for the Aether, which the shop
  // lands in the wallet itself; owner 2026-12-04: "if you pull a card to open from the counter too early it gets buggy")
  useEffect(() => { if (leave) { if (over && !stowRef.current) stowNow(); else if (!over) close(); } }, [leave, over, close, stowNow]);

  // Focus the dialog on mount, and once more a frame later: something behind it (the shop that mounted us) may have
  // moved focus as it hid, and the keys (Esc) belong to the opener.
  useEffect(() => {
    dialogRef.current?.focus();
    const raf = requestAnimationFrame(() => { const d = dialogRef.current; if (d && !d.contains(document.activeElement)) d.focus(); });
    return () => cancelAnimationFrame(raf);
  }, []);
  // The keys, heard FIRST (window, capture) by ONE listener for the opener's life, reading the handlers through refs.
  // Esc is the opener's alone: it stops there, so the game's own Esc listener (Game.tsx: it opens Settings) never sees
  // it. Both matter in the real app: that listener's store update re-renders our parent mid-dispatch, and a listener
  // removed and re-added in that re-render (as a deps change would) is skipped by the DOM for the event in flight.
  const keysRef = useRef({ flipNext, quickOpen, requestClose });
  keysRef.current = { flipNext, quickOpen, requestClose };
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const t = e.target as HTMLElement | null;
      if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (!e.repeat) keysRef.current.requestClose(); return; }
      if (e.repeat || closingRef.current) return;
      if (e.key !== 'Enter' && e.key !== ' ') return;
      if ((e.target as HTMLElement | null)?.tagName === 'BUTTON') return;
      if (phaseRef.current === 'sealed') { e.preventDefault(); keysRef.current.quickOpen(); }
      else if (phaseRef.current === 'reveal') { e.preventDefault(); keysRef.current.flipNext(); }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  // THE SUMMARY: once the row has been dealt and has settled, each card lands with its sound and the best pulls light up.
  // Measured once, after the deal (never per frame).
  useEffect(() => {
    if (phase !== 'summary' || reduced || !result) return;
    const slow = speed > 0 ? 1 / speed : 1;
    const timers: ReturnType<typeof setTimeout>[] = [];
    // ONE landing sound for the whole deal, the best card's (owner 2026-11-25: a sound per card, 90 ms apart, read as one
    // sound "firing extremely fast one after another")
    const top = result.cards.reduce((b, c) => (COSMETIC_RARITIES.indexOf(c.rarity) > COSMETIC_RARITIES.indexOf(b) ? c.rarity : b), result.cards[0]?.rarity ?? 'common');
    timers.push(setTimeout(() => soundsFn.current().land(top), 300 * slow));
    // Light the best pulls once their cards have ARRIVED in the row and stopped. Their places are measured only after the
    // whole deal has had time to start AND each card's box has then held still across two looks (owner 2026-11-25: the
    // light sat, far too large, behind another card: the old wait took the end of ANY move, so a card could be measured
    // where it was revealed, at its reveal size, and its light was left there).
    const best = summaryBest(result.cards).slice(0, 2);
    const faces = dialogRef.current?.querySelectorAll<HTMLElement>('[data-testid="pack-face"]');
    const els = best.map((i) => faces?.[i]).filter((e): e is HTMLElement => !!e);
    const last = new Map<HTMLElement, { x: number; y: number; w: number }>();
    let lit = false;
    const light = (): void => {
      if (lit) return;
      lit = true;
      const spots = best.flatMap((i) => {
        const el = faces?.[i];
        if (!el) return [];
        const r = el.getBoundingClientRect();
        return [{ x: r.left + r.width / 2, y: r.top + r.height / 2, h: r.height * FACE_PLATE_H, rarity: result.cards[i]!.rarity }];
      });
      sceneRef.current?.showSummary(spots);
    };
    const settle = (): void => {
      let still = true;
      for (const el of els) {
        const r = el.getBoundingClientRect(), was = last.get(el);
        if (!was || Math.abs(was.x - r.left) > 0.5 || Math.abs(was.y - r.top) > 0.5 || Math.abs(was.w - r.width) > 0.5) still = false;
        last.set(el, { x: r.left, y: r.top, w: r.width });
      }
      if (still) light(); else timers.push(setTimeout(settle, 140));
    };
    if (els.length > 0) timers.push(setTimeout(settle, (result.cards.length * SUMMARY_DEAL_MS + 500) * slow));
    return () => {
      for (const t of timers) clearTimeout(t);
    };
  }, [phase, reduced, result, speed]);

  // THE AETHER: once the row has settled, each duplicate glows white-blue and comes apart into Aether that flows into
  // the medallion under the row; the medallion springs as it swallows the light and its counter rolls up to the refund
  // (owner 2026-11-25). The counter follows what has actually ARRIVED (the scene reports it), never a guessed delay.
  useEffect(() => {
    if (phase !== 'summary') { setDissolved([]); setTallyOn(false); setSettled(false); setStow(null); setStowFull(false); setAetherGo(false); setFlown(false); stowRef.current = false; return; }
    if (reduced || !result) return;
    const intoWallet = !!showcaseRef.current;
    const dups = result.cards.map((c, i) => ({ i, aether: c.duplicate?.aether ?? 0, dup: !!c.duplicate })).filter((d) => d.dup);
    const slow = speed > 0 ? 1 / speed : 1;
    if (dups.length === 0) {
      // nothing to flow: the row has settled once it has been dealt
      const t = setTimeout(() => setSettled(true), (result.cards.length * SUMMARY_DEAL_MS + STOW_SETTLE_MS) * slow);
      return () => clearTimeout(t);
    }
    const total = dups.reduce((n, d) => n + d.aether, 0);
    const fracs = dups.map(() => 0);
    const timers: ReturnType<typeof setTimeout>[] = [];
    let alive = true, finished = 0;
    const t0 = (result.cards.length * SUMMARY_DEAL_MS + AETHER_START_MS) * slow;
    if (!intoWallet) timers.push(setTimeout(() => setTallyOn(true), Math.max(0, t0 - 350 * slow)));
    else timers.push(setTimeout(() => setAetherGo(true), t0));
    dups.forEach((d, k) => {
      const at = t0 + k * AETHER_STAGGER_MS * slow;
      timers.push(setTimeout(() => {
        setDissolved((prev) => (prev.includes(d.i) ? prev : [...prev, d.i]));
        soundsFn.current().dissolve(k);
      }, at));
      // it comes apart: the shatter, and with the first one the stream's rush
      timers.push(setTimeout(() => { soundsFn.current().shatter(k); if (k === 0) soundsFn.current().stream(); }, at + (AETHER_GLOW_MS + 300) * slow));
      // the card has gone white-hot: it comes apart (measured once, here)
      timers.push(setTimeout(() => {
        const progress = (frac: number, done: boolean): void => {
          if (!alive) return;
          fracs[k] = frac;
          const tally = tallyRef.current;
          const arrived = dups.reduce((n, x, j) => n + x.aether * fracs[j]!, 0);
          tally?.setTarget(arrived);
          const all = arrived / Math.max(1, total);
          const last = done && ++finished === dups.length;
          if (intoWallet) {
            // over the shop: the wallet takes it (its own count and pulse), no medallion and no shake
            showcaseRef.current?.aether(last ? total : arrived, last);
            if (last) { soundsFn.current().aetherLand(); soundsFn.current().aether(); setSettled(true); } else soundsFn.current().tally(all);
            return;
          }
          if (last) {
            // the last of it is in: the medallion's impact, a burst of light from the scene and a short shake
            tally?.setTarget(total); tally?.gulp(true);
            soundsFn.current().aetherLand(); soundsFn.current().aether();
            sceneRef.current?.aetherBurst();
            setQuake((q) => ({ n: (q?.n ?? 0) + 1, px: AETHER_QUAKE_PX }));
          } else { tally?.gulp(); soundsFn.current().tally(all); }
        };
        const root = dialogRef.current;
        const face = root?.querySelectorAll<HTMLElement>('[data-testid="pack-face"]')[d.i];
        const orb = intoWallet ? null : root?.querySelector<HTMLElement>('.pkop-aether-orb');
        const o = orb?.getBoundingClientRect();
        const to = intoWallet ? showcaseRef.current?.aetherTo() ?? null : o ? { x: o.left + o.width / 2, y: o.top + o.height / 2 } : null;
        const scene = sceneRef.current;
        if (!face || !to || !scene) { progress(1, true); return; }
        const r = face.getBoundingClientRect();
        scene.aetherFlow({ x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width * 0.935, h: r.height * FACE_PLATE_H }, to, progress);
      }, at + AETHER_GLOW_MS * slow));
    });
    return () => { alive = false; for (const t of timers) clearTimeout(t); };
  }, [phase, reduced, result, speed]);

  if (!item) return null;
  const hasMore = qi < queue.length - 1;
  const cards = result?.cards ?? [];
  const allFlipped = result !== null && flipped >= cards.length;
  const aetherTotal = result ? packDuplicateAether(result) : 0;
  const showBacks = reduced && result !== null && phase !== 'summary';
  const dupCount = cards.filter((c) => c.duplicate).length;
  // a holographic version (R-PROG-PACK-35) is neither new nor a duplicate: it is counted on its own
  const holoCount = cards.filter((c) => c.holo).length;
  const newCount = cards.length - dupCount - holoCount;
  const bestIndex = summaryBest(cards)[0] ?? -1;

  const exitMs = closeOutRef.current.ms;
  const theatre = (
    <div className={`pkop${entering ? ' pkop-entering' : ''}${entryFadeMs > 0 && !reduced ? ' pkop-fade' : ''}${closing ? ' pkop-closing' : ''}${over ? ' pkop-showcase' : ''}${stow && stowFull ? ' pkop-stowing' : ''}`} role="dialog" aria-modal={over ? 'false' : 'true'} aria-label="Opening a pack" ref={dialogRef} tabIndex={-1}
         {...(closing ? { inert: '' } : null)}
         style={speed === 1 && !(entryFadeMs > 0) && !closing ? undefined : ({ ...(speed === 1 ? null : { '--pk-slow': 1 / speed }), ...(entryFadeMs > 0 ? { '--pk-entry-ms': `${entryFadeMs * (speed > 0 ? 1 / speed : 1)}ms` } : null), ...(closing ? { '--pk-exit-ms': `${exitMs}ms` } : null) } as CSSProperties)}>
      <div className="pkop-scrim" aria-hidden />
      {/* The theatre content (the scene + the faces) shakes as one on a big pull; the slot, notes and buttons stay put. */}
      <div
        className={`pkop-quake${quake && !reduced ? (quake.n % 2 ? ' pkop-quake-a' : ' pkop-quake-b') : ''}`}
        style={quake && !reduced ? ({ '--pk-quake': `${quake.px}px` } as CSSProperties) : undefined}
      >
        {!reduced && (
          <div
            className={`pkop-fx${phase === 'summary' ? ' pkop-still' : ''}`}
            ref={hostRef}
            aria-hidden
            onClick={(e) => { if (phaseRef.current === 'reveal' && sceneRef.current?.onTopCard(e.clientX, e.clientY)) flipNext(); }}
          />
        )}
        {/* the holographic pull: light pulled in to the card, then the pulse blasting out; behind the faces (holoPull.ts) */}
        {holoFx && phase === 'reveal' && holoFx.stage !== 'out' && (
          <div key={`${holoFx.n}${holoFx.stage}`} className="pkop-holo-at" style={slotBox()} aria-hidden>
            {holoFx.stage === 'charge'
              ? <><div className="pkop-holo-gather" />{[0, 1, 2, 3, 4].map((i) => <div key={i} className="pkop-holo-pull" style={{ '--i': i } as CSSProperties} />)}</>
              : <><div className="pkop-holo-bloom" /><div className="pkop-holo-burst" />{[0, 1, 2].map((i) => <div key={i} className="pkop-holo-ring" style={{ '--i': i } as CSSProperties} />)}</>}
          </div>
        )}
        {(phase === 'summary' || (!reduced && phase === 'reveal')) && cards.length > 0 && (
          // only the card back turns a card: a click on a face (or anywhere else) does nothing (owner 2026-11-27)
          <div className="pkop-faces" aria-hidden>
            {cards.map((c, i) => {
              if (phase !== 'summary' && i >= flipped) return null;
              const facePhase = phase === 'summary' ? 'summary' : revealPhase(i, flipped, turning, flipping);
              return <PackFace key={i} card={c} phase={facePhase} from={froms[i]} slot={{ index: i, count: cards.length }} slow={1 / speed} still={reduced} holoStage={c.holo && !reduced && phase === 'reveal' && !holoShown.has(i) ? (holoFx?.index === i && holoFx.stage === 'charge' ? 'charge' : 'dup') : undefined} best={i === bestIndex} onTurnStart={onTurnStart} dissolve={dissolved.includes(i)} stow={stow?.[i] ?? undefined} />;
            })}
          </div>
        )}
      </div>
      <div className="pkop-slot" ref={slotRef} style={slotBox()} aria-hidden />
      {/* the holographic pull: the prismatic rim over the theatre; at the pulse, the medallion and the callout (holoPull.ts) */}
      {holoFx && phase === 'reveal' && (
        <div key={holoFx.n} className={`pkop-holo pkop-holo-${holoFx.stage}`} data-testid="pkop-holo" data-stage={holoFx.stage} aria-hidden>
          <div className="pkop-holo-rim" />
          {holoFx.stage !== 'charge' && (
            <div className="pkop-holo-at" style={slotBox()}>
              <img className="pkop-holo-medal" src={HOLO_MEDAL_SRC} alt="" draggable={false} decoding="sync" />
              <div className="pkop-holo-call"><span>Holographic</span></div>
            </div>
          )}
        </div>
      )}
      {reduced && !result && phase !== 'summary' && <div className="pkop-pack" aria-hidden>{item.look.name}</div>}
      {showBacks && (
        <div className="pkop-row" onClick={() => flipNext()}>
          {cards.map((c, i) => (
            <div key={i} className={`pkop-back r-${c.rarity}${i < flipped ? ' flipped' : ''}`} aria-hidden>
              <span className="pkop-back-mark">{c.guaranteed ? 'Guaranteed' : item.look.name}</span>
              <PackFace card={c} phase="tray" still />
            </div>
          ))}
        </div>
      )}

      {run && (
        <div className="pkop-run" data-testid="pkop-run">
          <span>{`Pack ${run.at} of ${run.of}`}</span>
          {run.at < run.of && <button type="button" className="crate-btn crate-btn-quiet pressable" onClick={() => { if (poppedRef.current) run.stop(); else requestClose(); }}>Stop here</button>}
        </div>
      )}
      {phase === 'waiting' && <div className="pkop-note" role="status">Still opening</div>}
      {note && phase === 'sealed' && <div className="pkop-note" role="status">{note}</div>}
      <div className="pkop-live" role="status">{announce}</div>
      {phase === 'summary' && result && (
        <div className="pkop-sumhead" aria-hidden>
          <div className="pkop-sumtitle">{item.look.name}</div>
          <div className="pkop-sumline">
            <span>{`${cards.length} cards`}</span>
            {newCount > 0 && <span>{`${newCount} new`}</span>}
            {holoCount > 0 && <span>{`${holoCount} holographic`}</span>}
            {dupCount > 0 && <span>{`${dupCount} duplicate${dupCount === 1 ? '' : 's'}`}</span>}
          </div>
        </div>
      )}

      {phase === 'summary' && result && (
        <div className="pkop-summary">
          <ul>
            {cards.map((c, i) => <li key={i}>{cardText(c)}</li>)}
          </ul>
          {aetherTotal > 0 && <div className="pkop-summary-total">{`Duplicates: +${aetherTotal} Aether`}</div>}
        </div>
      )}
      {phase === 'summary' && result && equip && !over && (
        // EQUIP (owner 2026-11-29): a button under each new card that can be worn, never on a duplicate or an emote.
        // Placed from the summary row's own pose (facePose), so it sits under its card at any theatre size; it fades in
        // once the row has been dealt.
        <div className="pkop-equips" style={{ '--pkop-equip-delay': `${reduced ? 0 : (cards.length * SUMMARY_DEAL_MS + 450) * (speed > 0 ? 1 / speed : 1)}ms` } as CSSProperties}>
          {cards.map((c, i) => {
            const st = equip.state(c);
            if (!st) return null;
            const vp = stageViewport();
            const pose = facePose('summary', { index: i, count: cards.length }, froms[i], vp);
            const left = vp.w * SLOT_X + pose.x;
            const top = vp.h * SLOT_Y + pose.y + (pose.sy * FACE_H) / 2 + 16;
            const busy = equipBusy.has(i);
            const label = st === 'assign' ? 'Assign emote' : st === 'equipped' ? 'Equipped' : busy ? 'Equipping' : equipFailed.has(i) ? 'Try again' : 'Equip';
            const name = rewardPreview(c.rewardId).label.name;
            return (
              <button
                key={i}
                type="button"
                className={`crate-btn crate-btn-quiet pressable pkop-equip${st === 'equipped' ? ' pkop-equip-on' : ''}`}
                style={{ left, top }}
                disabled={st === 'equipped' || busy}
                aria-label={st === 'assign' ? `Assign ${name} in your emotes` : st === 'equipped' ? `${name} is equipped` : `Equip ${name}`}
                onClick={() => {
                  if (st === 'assign') { equip.assignEmote?.(); return; }
                  setEquipBusy((b) => new Set(b).add(i));
                  setEquipFailed((f) => { const n = new Set(f); n.delete(i); return n; });
                  void equip.equip(c).then((ok) => {
                    setEquipBusy((b) => { const n = new Set(b); n.delete(i); return n; });
                    if (!ok) setEquipFailed((f) => new Set(f).add(i));
                  });
                }}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}
      {phase === 'summary' && result && aetherTotal > 0 && !over && (
        <AetherTally ref={tallyRef} total={aetherTotal} still={reduced} shown={reduced || tallyOn} slow={speed > 0 ? 1 / speed : 1} />
      )}

      {/* the end screen's buttons are the screen's one action: large, and raised toward the cards (owner 2026-11-25);
          they stay under the Aether tally when the pack paid any. Quick open and Reveal all share one spot, so ripping
          pack after pack never moves the mouse (owner 2026-12-08, R-PROG-PACK-43) */}
      <div className={`pkop-btns${over ? ' pkop-btns-showcase' : phase === 'summary' ? ` pkop-btns-end${aetherTotal > 0 ? '' : ' pkop-btns-high'}` : phase === 'reveal' || phase === 'sealed' ? ' pkop-btns-reveal' : ''}`}>
        {phase === 'sealed' && (
          <button type="button" className="crate-btn crate-btn-quiet pressable" onClick={quickOpen}>{reduced ? 'Open' : 'Quick open'}</button>
        )}
        {phase === 'reveal' && !allFlipped && (
          <button type="button" className="crate-btn crate-btn-quiet pressable" onClick={revealAll}>Reveal all</button>
        )}
        {phase === 'reveal' && allFlipped && reduced && (
          <button type="button" className="crate-btn pressable" onClick={() => goSummary()}>Continue</button>
        )}
        {phase === 'summary' && hasMore && (
          <button type="button" className="crate-btn pressable" onClick={openNext}>Open next</button>
        )}
        {phase === 'summary' && !over && (
          <button type="button" className="crate-btn crate-btn-quiet pressable" onClick={close}>{doneLabel}</button>
        )}
      </div>
    </div>
  );
  return createPortal(theatre, stageHost());
}
