import { REWARD_ART_WAIT_MS, whenArtReadyWithin } from '../../artPreload';
import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import type { PackCard, PackLook, PackOpenResult } from '@game/progression';
import { rectToStage, stageHost, stageScale, stageViewport, xToScreen, yToScreen, type StageRect } from '../../stage';
import { prefersReducedMotion } from '../CrateOpener';
import { SessionDeck } from '../packShop/SessionDeck';
import { AetherTally, type AetherTallyHandle } from './AetherTally';
import { bigPullShakePx, bigPullTier, FACE_PLATE_H } from './bigPull';
import { HOLO_CHARGE_MS, HOLO_HOLD_MS, type HoloStage } from './holoPull';
import { packArtFor } from './packArt';
import { cardBackImage, sealImage } from './packBackImage';
import { FACE_H, FACE_W, HOLO_MEDAL_SRC, PackFace, SLOT_X, SLOT_Y, facePose, warmFaceArt } from './packFaces';
import { getPackFeel } from './packFxConfig';
import { createPackScene, type PackScene } from './packScene';
import { createPackSounds, type PackSounds } from './packSounds';
import { cardText, type PackOpenOutcome } from './PackOpener';
import { rewardPreview } from '../rewardPreview';
import { runPlan, STACK_RUN, type RunPace } from './stackRun';
import './packOpening.css';
import './stackOpener.css';

/**
 * A WHOLE STACK PLAYS ITSELF (R-PROG-PACK-51; the numbers and the pace: stackRun.ts). One press on "Open all" and every
 * pack tears, its five cards fan out, turn over in a wave and go to the session deck, with no more input. "Stop here" or
 * Escape lets the open pack finish and leaves the rest sealed; Escape again leaves at once.
 *
 * One Pixi scene plays the whole stack (`nextPack` seals it again): a new one per pack would cost a start-up each time.
 * The scene owns the pack, the tear, the light behind a great card and the Aether's flight. The cards are DOM from the
 * moment the sleeve drops (`handOffStack`), moved by transform and opacity only.
 *
 * Every pack is its own request, asked as it tears, never before the one before it has answered. So a failure can only
 * touch the pack that is open: it stays owned, and the run ends there. Nothing already opened can be lost by leaving: each
 * answer is given to the parent at once (`onOpened`), and to the deck when its first card lands or the run closes.
 */
export interface StackOpenerProps {
  /** The stack's own look (every pack in it is the same type). */
  look: PackLook;
  /** How many packs the stack holds. */
  count: number;
  /** The next pack to open, or null when there is none. Asked once per pack, as it comes up. */
  next: () => string | null;
  open: (packId: string) => Promise<PackOpenOutcome>;
  /** A pack has been opened (the server's answer is in). */
  onOpened: (packId: string, r: PackOpenResult) => void;
  /** A pack's first card has landed on the deck (or the run has closed first). Exactly once per opened pack. */
  onLanded: (r: PackOpenResult) => void;
  /** The player's Aether as the run starts, and how much its duplicates have paid since. */
  aether: number;
  onAether: (paid: number) => void;
  /** The session deck as it stands (this run's packs join it through `onLanded`). */
  session: readonly PackOpenResult[];
  onClose: () => void;
  onClosed: () => void;
  reducedMotion?: boolean;
  entryFadeMs?: number;
  exitFadeMs?: number;
  sceneFactory?: typeof createPackScene;
}

const CARD_COUNT = 5;
/** The dissolve and its Aether run this much faster than on a pack opened by hand. */
const DISSOLVE_SLOW = 0.45;
/** How long a row stays mounted once its cards have started for the deck. */
const ROW_GONE_MS = 1000;
/** A failed pack's note stays up this long before the shop comes back. */
const FAIL_MS = 2200;
/** The last card is in: a breath before the shop comes back. */
const END_MS = 320;
/** More Aether than one pack can pay back (it sets how many digits the wallet has room for). */
const MAX_REFUND = 1000;
const FAIL_NOTE = 'Could not open this pack. It is still yours.';

interface CellState { pace: RunPace; turned: boolean; turn: number; up: boolean; holo?: HoloStage | 'dup'; stow: { x: number; y: number; delay: number } | null; dissolve: boolean }
interface Row { key: number; result: PackOpenResult; from: StageRect | null; cells: readonly CellState[] }

/** Where card `i` of `n` stands in the row: its centre (stage px) and its scale. The end screen's own row. */
function place(i: number, n: number): { x: number; y: number; k: number } {
  const vp = stageViewport(), p = facePose('summary', { index: i, count: n }, undefined, vp);
  return { x: vp.w * SLOT_X + p.x, y: vp.h * SLOT_Y + p.y, k: p.sx };
}
/** How much a card grows as it steps forward. */
const LIFT: Readonly<Record<RunPace, number>> = { quick: 1, epic: 1.08, standard: 1.24 };

const Cell = memo(function Cell({ card, state, i, n, from, back, seal, still }: {
  card: PackCard; state: CellState; i: number; n: number; from: StageRect | null; back: string; seal: string; still: boolean;
}) {
  const p = place(i, n);
  const style = {
    left: p.x - FACE_W / 2, top: p.y - FACE_H / 2, transform: `scale(${p.k})`, '--so-turn': `${state.turn}ms`, '--so-lift': LIFT[state.pace],
    // (inside the cell's own scale, so every distance is divided by it)
    ...(from ? { '--so-fx': `${(from.left + from.width / 2 - p.x) / p.k}px`, '--so-fy': `${(from.top + from.height / 2 - p.y) / p.k}px`, '--so-fs': from.height / FACE_H / p.k } : null),
    ...(state.stow ? { '--so-sx': `${state.stow.x / p.k}px`, '--so-sy': `${state.stow.y / p.k}px`, '--so-sd': `${state.stow.delay}ms` } : null),
    '--so-i': i,
  } as CSSProperties;
  return (
    <div className={`so-cell${state.up ? ' so-top' : ''}${from && !still ? ' so-fan' : ''}${state.stow ? ' so-stow' : ''}`} style={style} data-testid="so-cell"
         data-turned={state.turned || undefined} data-pace={state.pace}>
      <div className={`so-move${state.up ? ' so-up' : ''}`}>
        <div className={`so-back${state.turned ? ' so-away' : ''}`}>
          {back !== '' && <img decoding="sync" src={back} alt="" draggable={false} />}
          {card.guaranteed && seal !== '' && <img decoding="sync" src={seal} alt="" draggable={false} className="so-seal" />}
        </div>
        {/* the face mounts as its turn starts: it is edge-on for the first half, so its art has that long to be ready */}
        {state.turned && (
          <div className={`so-face${state.dissolve ? ' so-melt' : ''}`}>
            <PackFace card={card} phase="summary" still={still} dissolve={state.dissolve} holoStage={state.holo === 'dup' || state.holo === 'charge' ? state.holo : undefined} />
          </div>
        )}
      </div>
    </div>
  );
});

/** The holographic pull's light, in stage px round a card standing forward in the row (the one-pack opening's own pieces). */
function HoloLight({ box, stage, n, over }: { box: CSSProperties; stage: HoloStage; n: number; over: boolean }) {
  if (over) {
    return (
      <div key={n} className={`pkop-holo pkop-holo-${stage}`} data-testid="pkop-holo" data-stage={stage} aria-hidden>
        <div className="pkop-holo-rim" />
        {stage !== 'charge' && (
          <div className="pkop-holo-at" style={box}>
            <img className="pkop-holo-medal" src={HOLO_MEDAL_SRC} alt="" draggable={false} decoding="sync" />
            <div className="pkop-holo-call"><span>Holographic</span></div>
          </div>
        )}
      </div>
    );
  }
  if (stage === 'out') return null;
  return (
    <div key={`${n}${stage}`} className="pkop-holo-at" style={box} aria-hidden>
      {stage === 'charge'
        ? <><div className="pkop-holo-gather" />{[0, 1, 2, 3, 4].map((i) => <div key={i} className="pkop-holo-pull" style={{ '--i': i } as CSSProperties} />)}</>
        : <><div className="pkop-holo-bloom" /><div className="pkop-holo-burst" />{[0, 1, 2].map((i) => <div key={i} className="pkop-holo-ring" style={{ '--i': i } as CSSProperties} />)}</>}
    </div>
  );
}

export function StackOpener(props: StackOpenerProps) {
  const { look, count, aether, session, reducedMotion, entryFadeMs = 0, exitFadeMs = 0, sceneFactory = createPackScene } = props;
  const [pixiFailed, setPixiFailed] = useState(false);
  const reduced = reducedMotion ?? prefersReducedMotion();
  const still = reduced || pixiFailed;
  const p = useRef(props); p.current = props;
  const stillRef = useRef(still); stillRef.current = still;

  const [at, setAt] = useState(1);
  const [rows, setRows] = useState<readonly Row[]>([]);
  const [holo, setHolo] = useState<{ n: number; i: number; of: number; stage: HoloStage } | null>(null);
  const [quake, setQuake] = useState<{ n: number; px: number } | null>(null);
  const [pulse, setPulse] = useState<{ n: number; big: boolean } | null>(null);
  const [note, setNote] = useState('');
  const [announce, setAnnounce] = useState('');
  const [stopping, setStopping] = useState(false);
  const [entering, setEntering] = useState(entryFadeMs > 0 && !reduced);
  const [closing, setClosing] = useState(false);
  /** The Aether paid so far, for a wallet with no roll (`still`); otherwise the tally is driven by hand. */
  const [paid, setPaid] = useState(0);
  const [back, setBack] = useState('');
  const [seal, setSeal] = useState('');

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const deckRef = useRef<HTMLButtonElement | null>(null);
  const tallyRef = useRef<AetherTallyHandle | null>(null);
  const sceneRef = useRef<PackScene | null>(null);
  const soundsRef = useRef<PackSounds | null>(null);
  const sounds = (): PackSounds => (soundsRef.current ??= createPackSounds());
  const artRef = useRef<HTMLImageElement[]>([]);
  /** The run's own state: what is open, what has been answered, what is still in the air. */
  const run = useRef({
    live: true, started: false, at: 0, key: 0, packId: '', popped: false, sleeveOff: false, result: null as PackOpenResult | null,
    stop: false, closing: false, paid: 0, rowPaid: new Map<number, number>(), waiting: [] as PackOpenResult[], flights: 0, ended: false,
  }).current;
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>()).current;
  const later = useCallback((ms: number, fn: () => void): void => {
    const t = setTimeout(() => { timers.delete(t); if (run.live) fn(); }, ms);
    timers.add(t);
  }, [run, timers]);

  const cell = useCallback((key: number, i: number, to: Partial<CellState>): void => {
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, cells: r.cells.map((c, j) => (j === i ? { ...c, ...to } : c)) } : r)));
  }, []);

  const pay = useCallback((key: number, n: number, done: boolean): void => {
    run.rowPaid.set(key, n);
    run.paid = [...run.rowPaid.values()].reduce((a, b) => a + b, 0);
    tallyRef.current?.setTarget(p.current.aether + run.paid);
    tallyRef.current?.gulp(done);
    if (stillRef.current) setPaid(run.paid);
    p.current.onAether(run.paid);
  }, [run]);

  /** An opened pack joins the session deck, once. */
  const landed = useCallback((r: PackOpenResult): void => {
    const i = run.waiting.indexOf(r);
    if (i < 0) return;
    run.waiting.splice(i, 1);
    p.current.onLanded(r);
  }, [run]);

  const close = useCallback((): void => {
    if (run.closing) return;
    run.closing = true;
    for (const t of timers) clearTimeout(t);
    timers.clear();
    for (const r of run.waiting.slice()) landed(r);
    sceneRef.current?.setInputEnabled(false);
    setClosing(true);
    p.current.onClose();
    later(stillRef.current ? 0 : exitFadeMs, () => p.current.onClosed());
  }, [exitFadeMs, landed, later, run, timers]);

  /** Nothing more to open: the shop comes back once the last flight is in. */
  const endWhenLanded = useCallback((): void => {
    if (run.ended && run.flights === 0) later(END_MS, close);
  }, [close, later, run]);

  const startPack = useCallback((): void => {
    const id = run.stop && run.at > 0 ? null : p.current.next();
    if (id === null) { run.ended = true; endWhenLanded(); return; }
    const first = run.at === 0;
    run.at += 1; run.packId = id; run.popped = false; run.sleeveOff = false; run.result = null;
    setAt(run.at);
    if (stillRef.current) { later(STACK_RUN.riseMs, () => requestRef.current()); return; }
    const scene = sceneRef.current;
    if (!first) scene?.nextPack();
    later(STACK_RUN.riseMs, () => { if (run.stop && !run.popped && run.at > 1) { run.ended = true; endWhenLanded(); } else scene?.quickOpen(); });
  }, [endWhenLanded, later, run]);

  /** The cards start for the deck, and the duplicates for the wallet. */
  const stow = useCallback((row: Row): void => {
    const { result, key } = row, n = result.cards.length;
    const d = deckRef.current?.querySelector('.pks-deck-stack')?.getBoundingClientRect();
    const vp = stageViewport();
    const deck = d && d.width > 0 ? rectToStage(d) : { left: vp.w * 0.9, top: vp.h * 0.78, width: 0, height: 0 };
    const dx = deck.left + deck.width / 2, dy = deck.top + deck.height / 2;
    const fliers = result.cards.map((c, i) => ({ c, i })).filter((x) => !x.c.duplicate);
    run.flights += 1;
    let open = (fliers.length ? 1 : 0) + (fliers.length < n ? 1 : 0);
    const part = (): void => { if (--open <= 0) { run.flights -= 1; endWhenLanded(); } };
    // the duplicates' places are read once, before anything moves
    const els = dialogRef.current?.querySelectorAll<HTMLElement>(`[data-row="${key}"] .so-face`);
    const dups = result.cards.flatMap((c, i) => (c.duplicate && els?.[i] ? [{ i, aether: c.duplicate.aether, r: els[i]!.getBoundingClientRect() }] : []));
    setRows((rs) => rs.map((r) => (r.key !== key ? r : { ...r, cells: r.cells.map((cs, i) => {
      if (result.cards[i]!.duplicate) return { ...cs, dissolve: true };
      const q = place(i, n), nth = fliers.length - 1 - fliers.findIndex((f) => f.i === i);
      return { ...cs, up: false, stow: { x: dx - q.x, y: dy - q.y, delay: nth * STACK_RUN.stowStaggerMs } };
    }) })));
    const flyMs = stillRef.current ? 0 : STACK_RUN.stowMs;
    fliers.forEach((_, j) => later(flyMs + j * STACK_RUN.stowStaggerMs, () => {
      landed(result);
      const last = j === fliers.length - 1;
      setPulse((q) => ({ n: (q?.n ?? 0) + 1, big: last }));
      if (last) part();
    }));
    if (fliers.length < n) {
      if (!fliers.length) landed(result);
      sounds().dissolve(0); sounds().stream();
      const fracs = dups.map(() => 0);
      let finished = 0;
      const orb = dialogRef.current?.querySelector('.so-wallet .pkop-aether-orb')?.getBoundingClientRect();
      const scene = stillRef.current ? null : sceneRef.current;
      const total = dups.reduce((a, x) => a + x.aether, 0);
      if (!scene || !orb || !dups.length) { pay(key, result.cards.reduce((a, c) => a + (c.duplicate?.aether ?? 0), 0), true); part(); }
      else dups.forEach((x, j) => scene.aetherFlow({ x: x.r.left + x.r.width / 2, y: x.r.top + x.r.height / 2, w: x.r.width * 0.935, h: x.r.height * FACE_PLATE_H },
        { x: orb.left + orb.width / 2, y: orb.top + orb.height / 2 }, (frac, done) => {
          if (!run.live || run.closing) return;
          fracs[j] = frac;
          const all = done && ++finished === dups.length;
          pay(key, all ? total : dups.reduce((a, y, m) => a + y.aether * fracs[m]!, 0), all);
          if (all) { sounds().aetherLand(); part(); }
        }));
    }
    sceneRef.current?.lightCard(null);
    later(ROW_GONE_MS, () => setRows((rs) => rs.filter((r) => r.key !== key)));
    if (run.at >= p.current.count || run.stop) { run.ended = true; endWhenLanded(); } else later(STACK_RUN.nextMs, startPack);
  }, [endWhenLanded, landed, later, pay, run, startPack]);

  /** The sleeve is off and the answer is in: the cards fan out and turn over in a wave. */
  const fan = useCallback((): void => {
    const result = run.result;
    if (!result || !run.sleeveOff) return;
    run.sleeveOff = false;
    const scene = stillRef.current ? null : sceneRef.current;
    const r = scene?.handOffStack() ?? null;
    const n = result.cards.length, plan = runPlan(result.cards, getPackFeel().bigPullHoldMs), key = ++run.key;
    const row: Row = { key, result, from: r ? rectToStage(r) : null, cells: plan.cards.map((c) => ({ pace: c.pace, turn: c.turn, turned: false, up: false, stow: null, dissolve: false })) };
    setRows((rs) => [...rs, row]);
    const t0 = STACK_RUN.fanMs;
    const shake = (px: number): void => { if (!stillRef.current && px > 0) setQuake((q) => ({ n: (q?.n ?? 0) + 1, px })); };
    plan.cards.forEach((c, i) => {
      const card = result.cards[i]!, tier = bigPullTier(card.rarity), great = c.pace !== 'quick' && !stillRef.current;
      const firstDup = !!card.duplicate && !result.cards.slice(0, i).some((x) => x.duplicate);
      later(t0 + c.at, () => {
        cell(key, i, { turned: true, up: great, ...(card.holo && !stillRef.current ? { holo: 'dup' as const } : null) });
        sounds().flip(card.rarity, card.guaranteed);
      });
      // its face shows half way through the turn: the light, the sound and the shake of a great pull
      later(t0 + c.at + c.turn / 2, () => {
        if (c.pace !== 'quick' && !card.holo && scene) {
          const q = place(i, n);
          scene.lightCard({ x: xToScreen(q.x), y: yToScreen(q.y), h: FACE_H * q.k * LIFT[c.pace] * FACE_PLATE_H * stageScale(), rarity: card.rarity });
        }
        if (firstDup || card.holo) sounds().stamp();
        if (tier !== 'none') { sounds().bigPull(tier); shake(bigPullShakePx(tier, getPackFeel().bigPullShake)); }
      });
      later(t0 + c.at + c.turn, () => {
        if (c.pace !== 'quick' || i === n - 1) sounds().land(card.rarity);
        sounds().bigLand(tier);
        if (!card.holo) return;
        if (stillRef.current) { sounds().holoReveal(); return; }
        sounds().holoCharge();
        cell(key, i, { holo: 'charge' });
        setHolo((h) => ({ n: (h?.n ?? 0) + 1, i, of: n, stage: 'charge' }));
        later(HOLO_CHARGE_MS, () => {
          sounds().holoBlast(); sounds().holoReveal();
          cell(key, i, { holo: 'blast' });
          setHolo((h) => (h ? { ...h, stage: 'blast' } : h));
          shake(bigPullShakePx('ancient', getPackFeel().bigPullShake));
        });
        later(HOLO_CHARGE_MS + HOLO_HOLD_MS, () => setHolo((h) => (h ? { ...h, stage: 'out' } : h)));
      });
      // it steps back as the next one turns (the last one at the look)
      if (great) later(t0 + c.at + c.wait, () => { cell(key, i, { up: false }); if (!card.holo) scene?.lightCard(null, 1 / LIFT[c.pace]); });
    });
    later(t0 + plan.end, () => {
      setHolo(null);
      setAnnounce(`Pack ${run.at} of ${p.current.count}. ${result.cards.map(cardText).join('. ')}`);
    });
    later(t0 + plan.end + STACK_RUN.lookMs, () => stow(row));
  }, [cell, later, run, stow]);

  const request = useCallback((): void => {
    if (run.popped) return;
    run.popped = true;
    const id = run.packId;
    const fail = (): void => {
      if (!run.live || run.closing) return;
      run.stop = true; run.ended = true;
      setStopping(true);
      setNote(FAIL_NOTE);
      sceneRef.current?.nextPack(); // sealed again: it was not opened
      later(FAIL_MS, close);
    };
    p.current.open(id).then((out) => {
      if (out.status !== 'ok') { fail(); return; }
      // the answer counts even if the run has closed meanwhile: the pack is opened
      p.current.onOpened(id, out.result);
      if (!run.live || run.closing) { p.current.onLanded(out.result); return; }
      run.waiting.push(out.result);
      artRef.current = [...artRef.current.slice(-24), ...warmFaceArt(out.result.cards)];
      // the cards fan out once their pictures are here: a found skin may be one launch did not wait for (R-PERF-GAME-ART-HOLD-01)
      void whenArtReadyWithin(out.result.cards.flatMap((c) => rewardPreview(c.rewardId).art?.url ?? []), REWARD_ART_WAIT_MS).then(() => {
        if (!run.live || run.closing) return; // (it has joined the deck already)
        run.result = out.result;
        if (stillRef.current) run.sleeveOff = true;
        fan();
      });
    }, fail);
  }, [close, fan, later, run]);
  const requestRef = useRef(request); requestRef.current = request;
  const fanRef = useRef(fan); fanRef.current = fan;

  const stop = useCallback((): void => {
    if (run.closing) return;
    // a second stop, or one before anything has been opened, leaves at once
    if (run.stop || (run.at <= 1 && !run.popped)) { run.stop = true; close(); return; }
    run.stop = true;
    setStopping(true);
  }, [close, run]);
  const stopRef = useRef(stop); stopRef.current = stop;

  // the card backs, painted once
  useEffect(() => {
    let on = true;
    void cardBackImage(look).then((u) => { if (on) setBack(u); });
    void sealImage(look.guaranteedFloor).then((u) => { if (on) setSeal(u); });
    return () => { on = false; };
  }, [look]);

  // the one scene, and the run
  useEffect(() => {
    run.live = true;
    const host = hostRef.current;
    let live = true;
    if (!still && host) {
      const scene = sceneFactory(host, look, CARD_COUNT, sounds(), {
        onUnavailable: () => { if (live) setPixiFailed(true); },
        onPop: () => requestRef.current(),
        onStripFree: () => undefined,
        onSleeveDropped: () => { run.sleeveOff = true; fanRef.current(); },
        onZoomed: () => undefined,
        onFlipEdge: () => undefined,
      });
      scene.setInputEnabled(false);
      scene.setSpeed(STACK_SCENE_SPEED);
      sceneRef.current = scene;
    }
    // (a scene that turned out unavailable: the pack it was showing plays on without it)
    if (!run.started) { run.started = true; startPack(); } else if (still && !run.popped) requestRef.current();
    return () => { live = false; sceneRef.current?.destroy(); sceneRef.current = null; };
    // one scene for the whole run; its callbacks read refs
  }, [still]);
  useEffect(() => () => {
    run.live = false; run.started = false; run.at = 0;
    for (const t of timers) clearTimeout(t);
    timers.clear();
    soundsRef.current?.dispose(); soundsRef.current = null;
  }, [run, timers]);

  useLayoutEffect(() => { dialogRef.current?.focus(); }, []);
  useEffect(() => {
    if (!entering) return;
    let raf = requestAnimationFrame(() => { raf = requestAnimationFrame(() => setEntering(false)); });
    return () => cancelAnimationFrame(raf);
  }, [entering]);
  // Escape is the run's alone (window, capture: heard before the shop's and the game's)
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return;
      e.preventDefault(); e.stopPropagation();
      if (!e.repeat) stopRef.current();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const art = packArtFor(look), left = Math.max(0, count - at);
  const holoBox = ((): CSSProperties | null => {
    if (!holo) return null;
    const q = place(holo.i, holo.of), k = q.k * LIFT.standard;
    return { left: q.x - (FACE_W * k) / 2, top: q.y - (FACE_H * k) / 2, width: FACE_W * k, height: FACE_H * k };
  })();
  return createPortal(
    <div className={`pkop so${entering ? ' pkop-entering' : ''}${entryFadeMs > 0 && !reduced ? ' pkop-fade' : ''}${closing ? ' pkop-closing' : ''}${still ? ' so-still' : ''}`}
         role="dialog" aria-modal="true" aria-label={`Opening ${count} packs`} ref={dialogRef} tabIndex={-1} {...(closing ? { inert: '' } : null)}
         style={{ '--pk-entry-ms': `${entryFadeMs}ms`, '--pk-exit-ms': `${exitFadeMs}ms`, '--so-fan': `${STACK_RUN.fanMs}ms`, '--so-gap': `${STACK_RUN.fanStaggerMs}ms`, '--so-stow': `${STACK_RUN.stowMs}ms` } as CSSProperties}>
      <div className="pkop-scrim" aria-hidden />
      <div className={`pkop-quake${quake && !still ? (quake.n % 2 ? ' pkop-quake-a' : ' pkop-quake-b') : ''}`} style={quake && !still ? ({ '--pk-quake': `${quake.px}px` } as CSSProperties) : undefined}>
        {!still && <div className="pkop-fx pkop-still" ref={hostRef} aria-hidden />}
        {holo && holoBox && <HoloLight box={holoBox} stage={holo.stage} n={holo.n} over={false} />}
        {/* over the scene: nothing in it takes the pointer, the run plays itself */}
        <div className="so-rows" aria-hidden>
          {rows.map((r) => (
            <div key={r.key} className="so-row" data-row={r.key} style={{ '--pk-slow': r.cells.some((c) => c.dissolve) ? DISSOLVE_SLOW : 1 } as CSSProperties}>
              {r.result.cards.map((c, i) => <Cell key={i} card={c} state={r.cells[i]!} i={i} n={r.result.cards.length} from={r.from} back={back} seal={seal} still={still} />)}
            </div>
          ))}
        </div>
      </div>
      {holo && holoBox && <HoloLight box={holoBox} stage={holo.stage} n={holo.n} over />}
      {left > 0 && !stopping && art && (
        <div className="so-waiting" aria-hidden>
          <span className="so-waiting-n">{`${left} to go`}</span>
          {Array.from({ length: Math.min(left, 7) }, (_, i) => <img decoding="sync" key={i} src={art} alt="" draggable={false} style={{ '--so-i': Math.min(left, 7) - 1 - i } as CSSProperties} />)}
        </div>
      )}
      <div className="pkop-run" data-testid="pkop-run">
        <span>{`Pack ${Math.min(at, count)} of ${count}`}</span>
        {stopping ? <span className="so-stopping">Stopping after this pack</span>
          : at < count && <button type="button" className="crate-btn crate-btn-quiet pressable" onClick={stop}>Stop here</button>}
      </div>
      <div className="pks-wallet so-wallet" aria-hidden>
        <AetherTally ref={tallyRef} total={still ? aether + paid : aether + count * MAX_REFUND} prefix="" initial={aether} shown still={still} />
      </div>
      <SessionDeck ref={deckRef} session={session} open={false} onOpen={() => undefined} onClose={() => undefined} reduced={still} pulse={pulse} />
      {note !== '' && <div className="pkop-note" role="status">{note}</div>}
      <div className="pkop-live" role="status">{announce}</div>
    </div>,
    stageHost(),
  );
}

/** How fast the scene plays the tear and the sleeve, so a pack takes `STACK_RUN.packMs` in all (measured: its script is a fixed number of frames). */
export const STACK_SCENE_SPEED = 0.88;
