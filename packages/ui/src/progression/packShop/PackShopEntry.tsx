import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { COSMETICS, withStarterCosmetics, PACK_REWARD_EVERY, PACK_REWARD_RARITY, packDuplicateAether } from '@game/progression';
import { ownedIds } from '../collectionModel';
import { closePackShopDoor, leaveCrates, setCollectionIntent, usePhShell } from '../../partyHome/shell/shellStore';
import { getScreenWipeConfig } from '../../screenWipeConfig';
import { sfx } from '../../sfx';
import { stageHost } from '../../stage';
import { VISTA_DOOR_CLIP, VISTA_DOOR_CLIP_ID } from '../../vistaDoor';
import { PACK_LAB_SAMPLES, cancelLabTimers, makeLabOpen, type LabTimers } from '../packOpening/packLabSamples';
import { PackShop, type PackShopProps } from './PackShop';
import { SHOP_LAB_SHELVES, labNextRefresh, labRewardCount, labShopDay, shopLabOffers, labHand, makeLabBuy, type LabState } from './shopLabData';
import { useLabReward } from './useLabReward';
import { useGame } from '../../store';
import { CrateSignInGate } from '../CrateSignInGate';
import { buyPack, claimPackReward, openPack, packsVisible, refreshPackShop, useProgression } from '../progressionStore';
import { warmPackShopSoon } from './warmPackShop';
import { labPackEquip, packEquipFor } from '../packOpening/packEquip';

/**
 * THE WAY INTO THE PACK SHOP FROM THE MENU (owner 2026-11-26: "when clicking shop. i want to use the return to shop
 * transition ... it shows a shop in a meadow and then leaps through the door to the game board, instead of going through
 * the door to the game board, it goes into the shop itself").
 *
 * The nav's Shop tab bumps `packShopDoor` (shellStore). This plays the return trip's VISTA (the same layers, classes and
 * timings as Recruit's: the land rises in, a hold, the dive through the door; styles.css `.wipevista`) over the menu, and
 * mounts the pack shop behind it at the hold, so the dive lands inside the shop.
 *
 * WHICH SHOP IS BEHIND THE DOOR (the pack economy, 2026-12-01): with the server's `packs_enabled` on, the real one
 * (`ServerPackShop`: the `pack_shop` read, and every purchase, opening and reward claim through the server). With it
 * off, a DEV build keeps the Pack Shop lab's fake catalog, wallet and hand (`shopLabData.ts`) for tuning; a production
 * build never mounts this then (the Shop tab is the Chest Shop, `shopTabTarget.ts`).
 */

/** The vista's layers behind the shop, back to front (Recruit's `VISTA_LAYERS`, here as plain CSS pictures). */
const BEHIND = ['sky', 'far', 'mid'] as const;
/** The land has settled this long after the trip starts (Recruit's `VISTA_ARRIVAL_MS`). */
const ARRIVAL_MS = 800;
/** The words in the vista's sky. */
const TITLE = ['To The', 'Shop'] as const;
/**
 * The dive INTO the shop (packShop.css `vistashopdive`, owner 2026-11-27): it eases in and settles slowly with the door's
 * sides on the shop's own doorposts, over DIVE_MS; the picture starts fading FADE_AT_MS in, as the doorway closes on the
 * shop's (owner 2026-11-27: "have the fade out happen sooner with the doorway"), over FADE_MS. Not Recruit's fly-through.
 * The hold before it is 30% shorter than Recruit's (owner 2026-11-27: "make the hold 30% shorter").
 */
const DIVE_MS = 1600;
const FADE_MS = 250; // owner 2026-11-27: the doorway fades "to nothing much faster" (was 650)
const FADE_AT_MS = 350;
/** The hold before the dive: Recruit's, 30% shorter. */
const HOLD_SHARE = 0.7;
/** The woosh into the doorway starts this long before the dive. */
const ENTER_LEAD_MS = 580;
/** A wait this long (from the press) says so, and offers the way back. */
export const SLOW_MS = 5000;
/** The land fading away when the trip turns back. */
const LEAVE_MS = 260;

/** `going`: the shop is ready, and the woosh is under way. `leave`: turned back (Back, Esc, or no answer from the server). */
type Trip = 'in' | 'held' | 'going' | 'dive' | 'leave' | 'done';

/** The soft lights floating up over the meadow while the shop is being made ready: left and top (%), size (px), seconds, delay. */
const MOTES: readonly (readonly [number, number, number, number, number])[] = [
  [9, 84, 30, 6.5, 0], [17, 70, 20, 7.5, -3.1], [26, 92, 36, 6, -1.4], [34, 80, 22, 8, -5.2], [41, 96, 28, 7, -2.3], [55, 94, 32, 6.4, -4.1],
  [63, 82, 20, 7.8, -0.8], [71, 92, 30, 6.8, -3.7], [80, 74, 22, 7.2, -5.8], [89, 88, 36, 6.2, -2],
];

/**
 * The trip: the land rises in, holds at the cottage, and dives through the door. THE DIVE WAITS FOR THE SHOP (R-PROG-PACK-47,
 * owner 2027-01-01): it starts only once `ready`, and never before the hold is over, so a shop ready in time costs nothing.
 * While it waits, the land drifts gently; a long wait says so and offers Back. `failed` turns back onto the shop's own
 * message.
 */
function ShopDoorTrip({ ready, failed, onCovered, onDone, onBack }: { ready: boolean; failed: boolean; onCovered: () => void; onDone: () => void; onBack: () => void }) {
  const [step, setStep] = useState<Trip>('in');
  const [holdOver, setHoldOver] = useState(false);
  const [slow, setSlow] = useState(false);
  const hold = useRef(Math.round(getScreenWipeConfig().holdOutMs * HOLD_SHARE)).current;
  const lead = Math.min(hold, ENTER_LEAD_MS);
  const cb = useRef({ onCovered, onDone, onBack });
  cb.current = { onCovered, onDone, onBack };
  useEffect(() => {
    const timers = [
      window.setTimeout(() => sfx.shopTrip('title'), ARRIVAL_MS - 300),
      window.setTimeout(() => { setStep((s) => (s === 'in' ? 'held' : s)); cb.current.onCovered(); }, ARRIVAL_MS),
      window.setTimeout(() => setHoldOver(true), ARRIVAL_MS + hold - lead),
      window.setTimeout(() => setSlow(true), SLOW_MS),
    ];
    return () => { for (const t of timers) window.clearTimeout(t); };
    // one trip per mount
  }, []);
  // the hold is over and the shop is ready (or is not coming)
  useEffect(() => {
    if (step !== 'held' || !holdOver) return;
    if (failed) setStep('leave');
    else if (ready) setStep('going');
  }, [step, holdOver, ready, failed]);
  const turnedBack = useRef(false);
  const waited = useRef(false);
  useEffect(() => {
    if (step === 'going') {
      sfx.shopTrip('enter');
      const t = window.setTimeout(() => setStep('dive'), lead);
      return () => window.clearTimeout(t);
    }
    if (step === 'dive' || step === 'leave') {
      const t = window.setTimeout(() => {
        setStep('done');
        if (turnedBack.current) cb.current.onBack(); else cb.current.onDone();
      }, step === 'leave' ? LEAVE_MS : Math.max(DIVE_MS, FADE_AT_MS + FADE_MS));
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [step, lead]);
  const outside = step === 'in' || step === 'held';
  const turnBack = useCallback((): void => { turnedBack.current = true; sfx.tick(); setStep('leave'); }, []);
  // Esc outside the shop turns back (heard before the shop's own Esc, and before the game's, which opens Settings).
  useEffect(() => {
    if (!outside) return undefined;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) turnBack();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [outside, turnBack]);
  if (step === 'done') return null;
  const waiting = step === 'held' && holdOver && !ready;
  if (waiting) waited.current = true;
  const cls = `wipevista shoptrip on ${step === 'in' ? 'in' : step === 'dive' ? 'dive' : 'in held'}${waiting ? ' waiting' : ''}${waited.current ? ' waited' : ''}${step === 'leave' ? ' leave' : ''}`;
  return createPortal(
    <div className={cls} style={{ '--wipe-reveal-dur': `${DIVE_MS}ms`, '--shop-fade-ms': `${FADE_MS}ms`, '--shop-fade-at': `${FADE_AT_MS}ms` } as CSSProperties}>
      <svg className="wipevista-defs" width="0" height="0" aria-hidden="true" focusable="false">
        <clipPath id={VISTA_DOOR_CLIP_ID} clipPathUnits="objectBoundingBox"><path clipRule="evenodd" d={VISTA_DOOR_CLIP} /></clipPath>
      </svg>
      <div className="wipevista-dusk" />
      <div className="wipevista-stage" aria-hidden="true">
        <div className="wipevista-masked">
          {BEHIND.map((n) => <div key={n} className={`wipevista-dive wipevista-dive-${n}`}><div className={`wipevista-layer wipevista-${n}`} /></div>)}
          <div className="wipevista-dive wipevista-dive-title"><div className="wipevista-titlebox">
            <div className="wipevista-title wipevs-label"><span>{TITLE[0]}</span><span>{TITLE[1]}</span></div>
          </div></div>
          <div className="wipevista-layer wipevista-shop" />
          <div className="wipevista-layer wipevista-flat" />
        </div>
        {/* no door glow: this trip walks INTO the shop (owner 2026-11-27: "i dont want the door to glow as we move towards it") */}
        <div className="wipevista-doorwrap"><div className="wipevista-doorfill"><div className="wipevista-doordark" /></div></div>
        <div className="wipevista-dive wipevista-dive-fore"><div className="wipevista-layer wipevista-fore" /></div>
      </div>
      <div className="shoptrip-motes">
        {MOTES.map(([x, y, size, s, delay]) => (
          <i key={x} style={{ left: `${x}%`, top: `${y}%`, width: size, height: size, animationDuration: `${s}s`, animationDelay: `${delay}s` }} />
        ))}
      </div>
      <div className="wipevista-flash" />
      {/* inside the land's own layer: nothing in the game sits above the curtain's (R-PRESENT-17) */}
      {waiting && slow && (
        <div className="shoptrip-slow">
          <p role="status">{SHOP_SLOW_NOTE}</p>
          <button type="button" className="cv2-btn pressable" onClick={turnBack}>Back</button>
        </div>
      )}
    </div>,
    stageHost(),
  );
}

/** What a long wait outside the shop says. */
const SHOP_SLOW_NOTE = 'The shop is taking longer than usual to open.';

const START_AETHER = 2000;
const START_HAND = 4;

/** The pack shop on the lab's fake catalog, wallet and hand (as `PackShopLab` runs it, with its default knobs). */
/** The fake account's collection: every third item. */
const LAB_OWNED: ReadonlySet<string> = new Set(COSMETICS.filter((_, i) => i % 3 === 0).map((c) => c.id));

function LabPackShop({ onClose, onReady }: { onClose: () => void; onReady?: () => void }) {
  /** The lab has no account: a local stand-in so the session grid's Equip buttons can be tried (labPackEquip). */
  const [labEquip] = useState(labPackEquip);
  const [state, setStateRaw] = useState<LabState>(() => ({ aether: START_AETHER, hand: labHand(START_HAND) }));
  const stateRef = useRef(state);
  const setState = useCallback((next: LabState): void => { stateRef.current = next; setStateRaw(next); }, []);
  const lab = useLabReward(stateRef, setState);
  const countReward = lab.count;
  const timersRef = useRef<LabTimers>(new Set());
  useEffect(() => { const t = timersRef.current; return () => cancelLabTimers(t); }, []);
  const sampleN = useRef(0);
  // today's shelves, drawn as the shop opens (the featured window rotates by the day); the daily free pack is taken once
  const [day, setDay] = useState(() => labShopDay());
  // the window's end, read as it opens (and again at each refresh, below)
  const [refreshesAt, setRefreshesAt] = useState(() => labNextRefresh());
  const allOffers = useMemo(() => shopLabOffers(day), [day]);
  const [freeTaken, setFreeTaken] = useState<ReadonlySet<string>>(() => new Set());
  // a limited deal's purchases so far (its stock counts down; at 0 it is sold out)
  const [boughtOf, setBoughtOf] = useState<ReadonlyMap<string, number>>(() => new Map());
  const offers = useMemo(() => allOffers.map((o) => {
    if (freeTaken.has(o.offerId)) return { ...o, soldOut: true };
    if (o.stock === undefined) return o;
    const left = Math.max(0, o.stock - (boughtOf.get(o.offerId) ?? 0));
    return { ...o, stock: left, soldOut: left === 0 || o.soldOut };
  }), [allOffers, freeTaken, boughtOf]);
  const buy = useMemo<PackShopProps['buy']>(() => {
    const labBuy = makeLabBuy(() => stateRef.current, setState, { delayMs: 100, mode: 'ok' }, timersRef.current, allOffers);
    const taken = new Set<string>();
    const counted = new Set<string>();
    return async (offerId, requestId) => {
      const out = await labBuy(offerId, requestId);
      if (out.status === 'ok' && !counted.has(requestId)) { counted.add(requestId); countReward(labRewardCount(allOffers.find((o) => o.offerId === offerId), out.packs.length)); }
      if (out.status === 'ok' && !counted.has(`stock:${requestId}`) && allOffers.find((o) => o.offerId === offerId)?.stock !== undefined) {
        counted.add(`stock:${requestId}`);
        setBoughtOf((m) => new Map(m).set(offerId, (m.get(offerId) ?? 0) + 1));
      }
      if (out.status === 'ok' && allOffers.find((o) => o.offerId === offerId)?.badge === 'free' && !taken.has(offerId)) {
        taken.add(offerId);
        setFreeTaken(new Set(taken));
      }
      return out;
    };
  }, [setState, allOffers, countReward]);
  // the day turned over: the new day's window, and its per-day limits start fresh
  const onRefresh = useCallback(() => {
    const now = new Date();
    // the free pack taken stays taken (its id is the window's, so the next window's pack is a fresh id)
    setDay(labShopDay(now)); setRefreshesAt(labNextRefresh(now)); setBoughtOf(new Map());
  }, []);
  const open = useCallback<PackShopProps['open']>(async (packId) => {
    const pack = stateRef.current.hand.find((p) => p.packId === packId);
    const sample = PACK_LAB_SAMPLES[sampleN.current++ % PACK_LAB_SAMPLES.length]!;
    const outcome = await makeLabOpen(sample, pack?.look ?? sample.result.pack, timersRef.current)();
    if (outcome.status === 'ok') {
      const cur = stateRef.current;
      setState({ aether: cur.aether + packDuplicateAether(outcome.result), hand: cur.hand.filter((p) => p.packId !== packId) });
    }
    return outcome;
  }, [setState]);
  return (
    <PackShop shelves={SHOP_LAB_SHELVES} offers={offers} refreshesAt={refreshesAt} onRefresh={onRefresh} hand={state.hand} aether={state.aether}
      reward={lab.reward} claimReward={lab.claim} buy={buy} open={open} equip={labEquip} owned={LAB_OWNED} onClose={onClose} onReady={onReady} />
  );
}

/** The failed state (the read did not answer, or the switch went off under it): one line and the way out. */
const SHOP_FAILED_NOTE = 'The Pack Shop could not be reached. Try again in a moment.';

/** The shop's read did not answer: the generic failed state, over the stage like the shop, with focus on Try again and
 *  Esc to close. */
function PackShopFailed({ onClose, onRetry }: { onClose: () => void; onRetry: () => void }) {
  const tryRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => { tryRef.current?.focus(); }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      e.stopPropagation();
      sfx.tick();
      onCloseRef.current();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
  return createPortal(
    <div className="pks pks-failed" role="dialog" aria-modal="true" aria-label="Pack Shop">
      <p className="pks-failed-note" role="alert">{SHOP_FAILED_NOTE}</p>
      <div className="pks-failed-actions">
        <button ref={tryRef} type="button" className="cv2-btn pressable" onClick={() => { sfx.pulse(); onRetry(); }}>Try again</button>
        <button type="button" className="colls-quiet pressable quiet" onClick={() => { sfx.tick(); onClose(); }}>Close</button>
      </div>
    </div>,
    stageHost(),
  );
}

/**
 * THE PACK SHOP ON THE SERVER (packs on). The shop is read when it opens (and again when its window turns over); a
 * purchase sends the price the shop shows and the shop's request id (one per attempt, reused on its retry, so the
 * server never charges twice); an opening and a reward claim go through the server too. A guest sees everything but
 * spends nothing (R-PROG-PACK-10): a buy, an opening or a claim shows the sign-in gate and never reaches the server, and
 * a server `guest` answer to any of them asks for the gate too (it stands only while the account is a guest).
 */
export function ServerPackShop({ onClose, onReady, onFailed, onRetry }: {
  onClose: () => void;
  /** The shop is drawn whole, on offers that are still good: the door's trip may land in it. */
  onReady?: () => void;
  /** The read did not answer and there is nothing to show: the failed state is up. */
  onFailed?: () => void;
  /** Try again, from the failed state (the door plays its trip again). Omitted = ask again in place. */
  onRetry?: () => void;
}) {
  const state = useProgression((s) => s.packShop);
  const userId = useGame((s) => s.account.userId);
  const anonymous = useGame((s) => s.account.anonymous);
  const anonRef = useRef(anonymous);
  anonRef.current = anonymous;
  const [gate, setGate] = useState(false);
  const closeGate = useCallback((): void => setGate(false), []);
  // Read on open, unless the door's trip already asked (a read in flight is shared, one already back is used).
  useEffect(() => {
    const cur = useProgression.getState().packShop;
    if (!cur || cur.userId !== useGame.getState().account.userId || cur.status === 'failed') void refreshPackShop();
  }, []);
  const mine = state && state.userId === userId ? state : null;
  const shop = mine?.shop ?? null;
  // A kept answer opens the shop at once while the new one is read, unless its window is over: then the new one is waited for.
  const [drawn, setDrawn] = useState(false);
  const current = !!shop && (mine?.status !== 'loading' || shop.nextRefreshAt > Date.now());
  const reportRef = useRef({ onReady, onFailed });
  reportRef.current = { onReady, onFailed };
  useEffect(() => { if (drawn && current) reportRef.current.onReady?.(); }, [drawn, current]);
  const failed = !shop && mine?.status === 'failed';
  // (read again from the store: the mount's own read, above, may have just begun)
  useEffect(() => { if (failed && useProgression.getState().packShop?.status === 'failed') reportRef.current.onFailed?.(); }, [failed]);
  const onDrawn = useCallback((): void => setDrawn(true), []);
  const buy = useCallback<PackShopProps['buy']>(async (offerId, requestId) => {
    if (anonRef.current) { setGate(true); return { status: 'error', reason: 'guest' }; }
    const out = await buyPack(offerId, requestId);
    if (out.status === 'error' && out.reason === 'guest') setGate(true);
    return out;
  }, []);
  const open = useCallback<PackShopProps['open']>(async (packId) => {
    if (anonRef.current) { setGate(true); return { status: 'error', reason: 'guest' }; }
    const out = await openPack(packId);
    if (out.status === 'error' && out.reason === 'guest') setGate(true);
    return out;
  }, []);
  const claim = useCallback<NonNullable<PackShopProps['claimReward']>>(async (requestId) => {
    if (anonRef.current) { setGate(true); return { status: 'error', reason: 'guest' }; }
    const out = await claimPackReward(requestId);
    if (out.status === 'error' && out.reason === 'guest') setGate(true);
    return out;
  }, []);
  const onRefresh = useCallback((): void => { void refreshPackShop(); }, []);
  // the end screen's Equip buttons read the live loadout, so a card shows Equipped the moment the server takes it (a guest
  // opens nothing, so gets none)
  const mirror = useProgression((s) => s.mirror);
  // ASSIGN EMOTE (owner 2026-11-29): a new emote's button leaves the shop for the Collection's emotes on the New tab.
  const assignEmote = useCallback((): void => {
    sfx.pulse();
    onClose();
    leaveCrates();
    setCollectionIntent('newEmotes');
    useGame.getState().goTo('collection');
  }, [onClose]);
  const equip = useMemo(() => (anonymous ? undefined : packEquipFor(mirror && mirror.userId === userId ? mirror : null, assignEmote)), [anonymous, mirror, userId, assignEmote]);
  // what a pack's contents show lit (R-PROG-PACK-24): the Collection's own rule, starter items included
  const owned = useMemo<ReadonlySet<string>>(() => new Set(withStarterCosmetics(mirror && mirror.userId === userId ? ownedIds(mirror) : [])), [mirror, userId]);
  // the reward's size and rarity are the server's (pack_config); the constants only stand in for an older server
  const meter = shop?.packMeter;
  const reward = useMemo(() => (meter ? {
    rarity: meter.rarity ?? PACK_REWARD_RARITY, every: meter.every ?? PACK_REWARD_EVERY, progress: meter.progress, ready: meter.ready,
  } : undefined), [meter]);
  if (!shop) {
    // Loading: nothing yet (the door's trip waits outside). Failed: the generic failed state.
    return failed ? <PackShopFailed onClose={onClose} onRetry={onRetry ?? (() => { void refreshPackShop(); })} /> : null;
  }
  return (
    <>
      <PackShop shelves={shop.shelves} offers={shop.offers} refreshesAt={shop.nextRefreshAt} onRefresh={onRefresh} hand={shop.packs} aether={shop.aether}
        reward={reward} claimReward={claim} buy={buy} open={open} equip={equip} owned={owned} onClose={onClose} onReady={onDrawn} modalAbove={gate && anonymous} />
      {/* over the shop on the stage (the shop is portalled there at z 690; the gate's scrim sits at 720) */}
      {createPortal(<div className="pks-gatehost"><CrateSignInGate open={gate} onClose={closeGate} /></div>, stageHost())}
    </>
  );
}

/** Mounted once by the app shell. Each press of the Shop tab plays the trip and opens the shop behind it. */
export default function PackShopEntry() {
  const packsOn = useProgression(packsVisible);
  const userId = useGame((s) => s.account.userId);
  const door = usePhShell((s) => s.packShopDoor);
  const [trip, setTrip] = useState(0); // the trip playing, a new number each time (0 = none)
  const [shop, setShop] = useState(false);
  /** How the shop behind the door is doing: the trip dives on `ready` and turns back on `failed`. */
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const seq = useRef(0);
  // LOADED EARLY (R-PROG-PACK-47): the packs on offer and the pictures, on the menu's idle time, so the door seldom waits.
  useEffect(() => (packsOn && userId ? warmPackShopSoon(userId) : undefined), [packsOn, userId]);
  const set = useCallback((): void => {
    setShop(false);
    setState('loading');
    setTrip(++seq.current);
    // the shop's read starts with the trip (a fresh one each visit; a read already out is shared)
    if (useProgression.getState().packsCapability === 'on') void refreshPackShop();
  }, []);
  useEffect(() => { if (door > 0) set(); }, [door, set]);
  const close = useCallback((): void => { setShop(false); setTrip(0); closePackShopDoor(); }, []);
  const onReady = useCallback((): void => setState('ready'), []);
  const onFailed = useCallback((): void => setState('failed'), []);
  return (
    <>
      {shop && (packsOn ? <ServerPackShop onClose={close} onReady={onReady} onFailed={onFailed} onRetry={set} /> : import.meta.env.DEV ? <LabPackShop onClose={close} onReady={onReady} /> : null)}
      {trip > 0 && <ShopDoorTrip key={trip} ready={state === 'ready'} failed={state === 'failed'} onCovered={() => setShop(true)} onDone={() => setTrip(0)} onBack={close} />}
    </>
  );
}
