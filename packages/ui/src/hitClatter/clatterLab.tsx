import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot, type Root } from 'react-dom/client';
import type { CombatEvent, Keyword } from '@game/core';
import { ALL_CARDS, CARD_INDEX } from '@game/content';
import { Unit } from '../Unit';
import type { UnitFrame } from '../useCombatReplay';
import { playContactImpact } from '../choreo/channels/impact';
import { ensureDefsReady } from '../fx/playDef';
import { stageHost, toStage } from '../stage';
import { planClatter, type SlotRect } from './clatterPlan';
import { cancelClatters, clatterKeyframes } from './clatterPlayer';
import { markShake } from '../combatFxStore';
import { clatterLengthMs } from './clatterPose';
import { deathWaitMs, hitPowerFor } from './hitClatterConfig';
import { playMomentClatter } from './playMoment';

/**
 * THE CLATTER LAB (DEV only): two rows of seven real combat units over a plain backdrop, so the hit clatter
 * (R-HIT-CLATTER-01) can be seen and captured without playing a game. The rows are real `Unit`s inside real
 * `data-zone="tavern"` / `"warband"` zones under an `.app.compactui` box, so the Hit Clatter tuner's own buttons find
 * them and every combat card rule applies; the zones are seated by inline styles only.
 *
 * `window.__clatterLab` drives it (the tuner, `scripts/clatter-capture.mjs`):
 *   hit(amount, opts)  one blow through `planClatter` + `playMomentClatter` + the real contact effects
 *   strip(amount)      a contact sheet: twelve copies of one card, each frozen at a time along the same clatter
 *   clear()            back to the fresh board
 * Opened by `toggleClatterLab()` or `?clatterlab=1` (Game.tsx). Never reachable in a production build.
 */
export interface ClatterLabHitOpts {
  /** Index in the enemy row (default 3). */
  target?: number;
  /** Index in the player row (default 3). */
  from?: number;
  /** Also hit the target's two neighbours for the same amount. */
  cleave?: boolean;
  /** The blow kills: the struck bodies die after the big-kill ring-out. */
  kill?: boolean;
  /** False plays the clatter alone: no sparks, dust, ring, sound or knockback over the struck card. Default true. */
  fx?: boolean;
}
export interface ClatterLabApi {
  ready: boolean;
  hit: (amount: number, opts?: ClatterLabHitOpts) => void;
  strip: (amount: number) => void;
  clear: () => void;
}

const ROW = 7;
/** Row centres in the 1920 x 1080 box (layout px at --scale 0.75): an estimate of the combat board's two rows. */
const ENEMY_Y = 300;
const PLAYER_Y = 590;
/** What the attacker takes back from the body it hit. */
const RETALIATION = 30;
/** The contact sheet's times (ms), squeezed to fit a clatter shorter than the last one. */
const STRIP_TIMES = [0, 16, 33, 50, 83, 116, 166, 233, 316, 416, 550, 700];

/** Fourteen real minions, the same ones every time: spread evenly through the id-sorted list. */
function pickCards(): string[] {
  const pool = ALL_CARDS
    .filter((c) => !c.token && !c.spell && !c.whisper && !c.duos && c.attack > 0 && c.health > 0)
    .map((c) => c.id)
    .sort();
  const out: string[] = [];
  for (let i = 0; i < ROW * 2 && pool.length > 0; i++) out.push(pool[Math.floor(((i + 0.5) * pool.length) / (ROW * 2))]!);
  return out;
}

/** Per-slot dressing: Ward on two enemies and one of ours, Rise on one, big stats on some. */
const DRESS: Record<string, { stats?: [number, number]; add?: Keyword[] }> = {
  e1: { add: ['DS'] }, e2: { stats: [520, 480] }, e3: { stats: [48, 6400] }, e5: { add: ['DS'], stats: [1200, 950] }, e6: { add: ['R'] },
  p1: { stats: [5200, 4100] }, p3: { stats: [310, 280] }, p4: { add: ['DS'] }, p5: { add: ['R'], stats: [77, 64] },
};

function frameOf(uid: string, cardId: string): UnitFrame {
  const def = CARD_INDEX[cardId]!;
  const d = DRESS[uid];
  const keywords = [...def.keywords, ...(d?.add ?? []).filter((k) => !def.keywords.includes(k))];
  const [attack, health] = d?.stats ?? [def.attack, def.health];
  return {
    uid, cardId, name: def.name, tribe: def.tribe, attack, health, keywords,
    divineShield: keywords.includes('DS'), alive: true, golden: false, summonBonus: 0, baseAttack: attack, baseHealth: health,
  } as UnitFrame;
}

interface Board { enemy: UnitFrame[]; player: UnitFrame[]; anims: Record<string, string> }
type LabState = ({ mode: 'board' } & Board) | { mode: 'strip'; amount: number; unit: UnitFrame };

function freshBoard(): LabState {
  const ids = pickCards();
  return {
    mode: 'board',
    enemy: ids.slice(0, ROW).map((id, i) => frameOf(`e${i}`, id)),
    player: ids.slice(ROW, ROW * 2).map((id, i) => frameOf(`p${i}`, id)),
    anims: {},
  };
}

let host: HTMLDivElement | null = null;
let root: Root | null = null;
let setLab: ((next: LabState | ((s: LabState) => LabState)) => void) | null = null;
let current: LabState = freshBoard();
const timers = new Set<number>();
const later = (ms: number, fn: () => void): void => {
  const id = window.setTimeout(() => { timers.delete(id); fn(); }, ms);
  timers.add(id);
};
const update = (next: LabState | ((s: LabState) => LabState)): void => { flushSync(() => setLab?.(next)); };

/** The clatter one straight-up blow of `amount` gives a card (the attacker directly below it). */
function straightBlow(amount: number, uid: string): { strength: number; dir: { x: number; y: number }; lever: { x: number; y: number }; seed: number } | null {
  const slots: SlotRect[] = [
    { uid, side: 'enemy', index: 0, cx: 0, cy: 0, w: 140 },
    { uid: 'strip-src', side: 'player', index: 0, cx: 0, cy: 300, w: 140 },
  ];
  const events: CombatEvent[] = [{ type: 'dmg', target: uid, amount, remainingHp: 1, source: 'strip-src' }];
  return planClatter(events, 0, 1, slots).hits[0]?.input ?? null;
}

function slotsOnScreen(): { slots: SlotRect[]; slotH: number } {
  const slots: SlotRect[] = [];
  let slotH = 0;
  for (const [zone, side] of [['tavern', 'enemy'], ['warband', 'player']] as const) {
    host?.querySelectorAll<HTMLElement>(`[data-zone="${zone}"] .unit[data-uid]`).forEach((unit, index) => {
      const r = (unit.querySelector('.card') ?? unit).getBoundingClientRect();
      const uid = unit.getAttribute('data-uid');
      if (!uid || r.width < 1) return;
      slots.push({ uid, side, index, cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: r.width });
      slotH = Math.max(slotH, toStage(r.height));
    });
  }
  return { slots, slotH };
}

const unitEl = (uid: string): HTMLElement | null => host?.querySelector<HTMLElement>(`.unit[data-uid="${uid}"]`) ?? null;

function hit(amount: number, opts: ClatterLabHitOpts = {}): void {
  if (!host || amount <= 0) return;
  if (current.mode !== 'board') clear();
  const board = current as Board;
  const target = board.enemy[Math.min(ROW - 1, Math.max(0, opts.target ?? 3))];
  const from = board.player[Math.min(ROW - 1, Math.max(0, opts.from ?? 3))];
  if (!target || !from) return;
  const ti = board.enemy.indexOf(target);
  const struck = opts.cleave ? [target, board.enemy[ti - 1], board.enemy[ti + 1]].filter((u): u is UnitFrame => !!u) : [target];

  // The moment's events, the way the simulator writes them: a Ward takes its hit as `shield`, a body as `dmg`.
  const events: CombatEvent[] = [];
  const after = new Map<string, Partial<UnitFrame>>();
  const dying: string[] = [];
  for (const u of struck) {
    if (u.divineShield) {
      events.push({ type: 'shield', target: u.uid });
      after.set(u.uid, { divineShield: false, keywords: u.keywords.filter((k) => k !== 'DS') });
      continue;
    }
    const remainingHp = opts.kill ? 0 : Math.max(1, u.health - amount);
    events.push({ type: 'dmg', target: u.uid, amount, remainingHp, source: from.uid });
    after.set(u.uid, { health: remainingHp });
    if (opts.kill) dying.push(u.uid);
  }
  if (from.divineShield) {
    events.push({ type: 'shield', target: from.uid });
    after.set(from.uid, { divineShield: false, keywords: from.keywords.filter((k) => k !== 'DS') });
  } else {
    const remainingHp = Math.max(1, from.health - RETALIATION);
    events.push({ type: 'dmg', target: from.uid, amount: RETALIATION, remainingHp, source: target.uid });
    after.set(from.uid, { health: remainingHp });
  }
  for (const uid of dying) events.push({ type: 'death', target: uid, side: 'enemy' });

  // Read every rect first, then write.
  const { slots, slotH } = slotsOnScreen();
  const a = slots.find((s) => s.uid === from.uid);
  const d = slots.find((s) => s.uid === target.uid);
  const app = host.querySelector<HTMLElement>('.app');
  playMomentClatter(planClatter(events, 0, events.length, slots, { attacker: from.uid, lever: { x: 0, y: -1 } }), {
    findEl: unitEl, slotH, speed: () => 1, baseDelayMs: 0, extras: true,
    rows: () => [...(host?.querySelectorAll('.unit .card') ?? [])], // the board kick, on the cards as in a real fight
    slotOf: (uid) => slots.find((x) => x.uid === uid) ?? null,
    onShake: () => {
      if (!app) return;
      markShake(app, 'crit', true);
      later(300, () => markShake(app, 'crit', false));
    },
  });
  if (a && d && opts.fx !== false) {
    // The real contact effects on the defender (sparks, dust, ring, sound, knockback), sized by the damage.
    playContactImpact(unitEl(target.uid), d.cx - a.cx, d.cy - a.cy, hitPowerFor(amount), 1, undefined, 0,
      false, false, false, false, !!opts.cleave, false, 0, from.cardId, amount);
  }

  const patch = (u: UnitFrame): UnitFrame => (after.has(u.uid) ? { ...u, ...after.get(u.uid) } : u);
  update((s) => (s.mode === 'board' ? { ...s, enemy: s.enemy.map(patch), player: s.player.map(patch) } : s));
  if (dying.length > 0) {
    // A big kill rings out before the death plays (`deathWaitMs`); a small one dies at once.
    later(deathWaitMs(amount), () => {
      update((s) => (s.mode === 'board' ? { ...s, anims: { ...s.anims, ...Object.fromEntries(dying.map((uid) => [uid, 'dying'])) } } : s));
    });
  }
}

function stopAll(): void {
  for (const id of timers) window.clearTimeout(id);
  timers.clear();
  cancelClatters();
  markShake(host?.querySelector('.app'), 'crit', false);
}

function clear(): void {
  stopAll();
  update(freshBoard());
}

function strip(amount: number): void {
  stopAll();
  const base = (current.mode === 'board' ? current.enemy[2] : undefined) ?? frameOf('e2', pickCards()[2]!);
  update({ mode: 'strip', amount, unit: { ...base, divineShield: false, keywords: base.keywords.filter((k) => k !== 'DS') } });
}

const ZONE: React.CSSProperties = { position: 'absolute', left: 0, right: 0, top: 0, padding: 0, flex: 'none', transform: 'translateY(-50%)' };
const y = (px: number): string => `calc(${px}px * var(--scale) / 0.75)`;

function Strip({ amount, unit }: { amount: number; unit: UnitFrame }): JSX.Element {
  const rowRef = useRef<HTMLDivElement>(null);
  const input = straightBlow(amount, unit.uid);
  const length = input ? clatterLengthMs(input.strength) : 0;
  const squeeze = Math.min(1, (length * 0.94) / STRIP_TIMES[STRIP_TIMES.length - 1]!);
  const times = STRIP_TIMES.map((t) => Math.round(t * squeeze));
  useLayoutEffect(() => {
    if (!input) return;
    const anims: Animation[] = [];
    rowRef.current?.querySelectorAll<HTMLElement>('.unit .card').forEach((card, i) => {
      if (typeof card.animate !== 'function') return;
      const h = toStage(card.getBoundingClientRect().height);
      const anim = card.animate(clatterKeyframes(h, input), { duration: length, composite: 'add', fill: 'both' });
      anim.pause();
      anim.currentTime = Math.min(length, times[i] ?? 0);
      anims.push(anim);
    });
    return () => { for (const a of anims) { try { a.cancel(); } catch { /* gone with its element */ } } };
    // One sheet per (amount, card): the input and the times derive from them.
  }, [amount, unit.uid, unit.cardId, length]);
  const caption: React.CSSProperties = { position: 'absolute', left: 0, right: 0, top: '100%', marginTop: 26, textAlign: 'center', font: '700 15px/1 ui-monospace, Consolas, monospace', color: '#e9e2cf', whiteSpace: 'nowrap' };
  return (
    <>
      <div style={{ position: 'absolute', left: 0, right: 0, top: y(190), textAlign: 'center', font: '700 20px/1.3 ui-monospace, Consolas, monospace', color: '#e9e2cf' }}>
        {`clatter of a ${amount} damage blow from straight below · strength ${(input?.strength ?? 0).toFixed(2)} · ${Math.round(length)} ms`}
      </div>
      <div className="zone" data-zone="tavern" data-clatterlab-strip={amount} style={{ ...ZONE, top: y(470) }}>
        <div className="row" ref={rowRef} style={{ gap: 14 }}>
          {times.map((t, i) => (
            <div key={i} style={{ position: 'relative' }}>
              <Unit u={{ ...unit, uid: `strip${i}` }} side="foe" />
              <div style={caption}>{`${t} ms`}</div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

function Lab(): JSX.Element {
  const [state, setState] = useState<LabState>(current);
  current = state;
  useEffect(() => {
    setLab = setState;
    api.ready = true;
    return () => { setLab = null; api.ready = false; };
  }, []);
  return (
    // `.app.compactui` so every combat card rule applies; its own layout (padding, flex) is switched off inline.
    <div className="app compactui combat fighting clatterlab-app" style={{ display: 'block', padding: 0, gap: 0, visibility: 'visible' }}>
      {state.mode === 'strip' ? <Strip amount={state.amount} unit={state.unit} /> : (
        <>
          <div className="zone" data-zone="tavern" style={{ ...ZONE, top: y(ENEMY_Y) }}>
            <div className="row">
              {state.enemy.map((u) => <Unit key={u.uid} u={u} side="foe" anim={state.anims[u.uid]} />)}
            </div>
          </div>
          <div className="zone" data-zone="warband" style={{ ...ZONE, top: y(PLAYER_Y) }}>
            <div className="row warband">
              {state.player.map((u) => <Unit key={u.uid} u={u} side="you" anim={state.anims[u.uid]} />)}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

const api: ClatterLabApi = { ready: false, hit, strip, clear };

export function isClatterLabShown(): boolean { return host !== null; }

export function openClatterLab(): void {
  if (host || typeof document === 'undefined') return;
  void ensureDefsReady(); // the authored hit effects (Game.tsx warms them too; this is the same memoised load)
  current = freshBoard();
  host = document.createElement('div');
  host.className = 'clatterlab';
  host.setAttribute('aria-hidden', 'true');
  // Over the title screen (z 450). The FX canvases and the tuner panels normally sit under that, so while the lab is
  // open its own style sheet lifts them above it; closing the lab removes the sheet with the host.
  host.style.cssText = 'position:fixed;inset:0;z-index:460;display:flex;align-items:center;justify-content:center;overflow:hidden;'
    + 'background:radial-gradient(ellipse at 50% 42%, #33405a 0%, #1b2233 55%, #0d111b 100%);';
  const lift = document.createElement('style');
  lift.textContent = '.pixifx{z-index:470 !important}.pixifx-above{z-index:471 !important}.sfxmix.tunerpanel{z-index:480 !important}';
  host.appendChild(lift);
  stageHost().appendChild(host);
  const mount = document.createElement('div');
  mount.style.cssText = 'display:contents';
  host.appendChild(mount);
  root = createRoot(mount);
  root.render(<Lab />);
  (window as unknown as { __clatterLab?: ClatterLabApi }).__clatterLab = api;
}

export function closeClatterLab(): void {
  if (!host) return;
  stopAll();
  root?.unmount();
  host.remove();
  host = null; root = null; setLab = null;
  api.ready = false;
  delete (window as unknown as { __clatterLab?: ClatterLabApi }).__clatterLab;
}

export function toggleClatterLab(): void {
  if (host) closeClatterLab(); else openClatterLab();
}

/** The lab's own hit, for a tuner button: opens the lab if it is closed. */
export function clatterLabHit(amount: number, opts?: ClatterLabHitOpts): void {
  if (!host) { openClatterLab(); return; }
  hit(amount, opts);
}
