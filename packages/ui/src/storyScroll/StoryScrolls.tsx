/**
 * FABLE'S ADVENTURES, AS SCROLLS (owner 2026-12-27: "Make a bespoke animation and look for them so they look kinda like scrolls and then keep the
 * mouseover for the minion"; 2026-12-28: "It looks way off compared to other effects and animations of similar type. Keep the overall concept but
 * improve and clarify it"). Three painted scrolls, in the dark leather brown and antique gold of the game's card frames, arrive in place rolled shut under one wax
 * seal; the seal breaks into light and each opens from its middle, up and down at once. Pick one and it burns away into light that streams into
 * Fable (R-FX-STORY-SCROLL-01).
 *
 * PERF: painted pictures and compositor-only moves (transform, opacity). The sheet is uncovered by opposite moves of nested windows, never by a
 * changing height.
 */
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { STORY_ADVENTURE_INDEX } from '@game/content';
import { artFor } from '../art';
import { Card, type CardView } from '../Card';
import { OfferEye } from '../discoverEntrance/DiscoverDialog';
import { OfferBanner } from '../discoverEntrance/OfferBanner';
import { prefersReducedMotion } from '../discoverEntrance/entrance';
import { canPlayDefs, playDef } from '../fx/playDef';
import { moveCard } from '../felFire/fireStage';
import { sfx, type SfxHandle } from '../sfx';
import { useGame } from '../store';
import { stageHost } from '../stage';
import { touchUi } from '../touchUi';
import { leftAt } from './scrollEnergyDraw';
import { playScrollEnergy, warmScrollEnergy } from './scrollEnergyFx';
import { arriveAt, DROP, openAt, PICK, STEP } from './scrollTimes';
import { openMix, pickMix } from './storyScrollMix';
import rodTop from './art/rod_top.webp';
import rodBottom from './art/rod_bottom.webp';
import paper from './art/paper.webp';
import seal from './art/seal.webp';
import './storyScroll.css';

const FRAMES = 40;
type At = (t: number) => Keyframe;
/** `at` from `from` to `to` ms, as frames the compositor runs alone. */
function run(el: Element | null, at: At, from: number, to: number, wait: number, speed: number, fill: FillMode): Animation | null {
  if (!el || typeof (el as HTMLElement).animate !== 'function') return null;
  const frames = Array.from({ length: FRAMES + 1 }, (_, i) => at(from + ((to - from) * i) / FRAMES));
  return (el as HTMLElement).animate(frames, { duration: (to - from) / speed, delay: (wait + from) / speed, easing: 'linear', fill });
}
const pct = (v: number): string => `0 ${(v * 100).toFixed(3)}%`;
/** How much of the sheet is covered, 0 to 1 of its height: from the top, from the bottom. */
type Cover = (t: number) => readonly [top: number, bottom: number];
/** The outer window covers the top and the inner one the bottom; the sheet inside them stays still, and each rod rides its own edge. */
function cover(scroll: Element, at: Cover, from: number, to: number, wait: number, speed: number, fill: FillMode): (Animation | null)[] {
  const move = (sel: string, y: (top: number, bottom: number) => number): Animation | null => run(scroll.querySelector(sel), (t) => ({ translate: pct(y(...at(t))) }), from, to, wait, speed, fill);
  return [move('.sc-win', (a) => a), move('.sc-win2', (a, b) => -a - b), move('.sc-sheet', (_, b) => b), move('.sc-high', (a) => a), move('.sc-low', (_, b) => -b)];
}
/** Open by `o` (0 to 1), from the middle. */
const middle = (o: number): readonly [number, number] => [(1 - o) / 2, (1 - o) / 2];
/** The seal swells and breaks into light, and the light stays in the gap while the scroll opens. */
function unseal(scroll: Element, wait: number, speed: number): (Animation | null)[] {
  const go = (sel: string, frames: Keyframe[], at: number, ms: number): Animation | null => {
    const el = scroll.querySelector<HTMLElement>(sel);
    return typeof el?.animate === 'function' ? el.animate(frames, { duration: ms / speed, delay: (wait + at) / speed, easing: 'ease-out', fill: 'backwards' }) : null;
  };
  return [
    run(scroll.querySelector('.sc-seal'), (t) => ({ opacity: Math.min(1, t / 150) * (1 - Math.max(0, (t - DROP.seal - 40) / (DROP.open - DROP.seal - 20)) ** 1.6), scale: `${1 + 0.34 * Math.max(0, (t - DROP.seal) / (DROP.open + 20 - DROP.seal)) ** 2}` }), 0, DROP.open + 20, wait, speed, 'backwards'),
    go('.sc-burst', [{ opacity: 0, scale: '0.5' }, { opacity: 1, scale: '1', offset: 0.2 }, { opacity: 0, scale: '1.35' }], DROP.seal, 520),
    go('.sc-spill', [{ opacity: 0 }, { opacity: 1, offset: 0.16 }, { opacity: 0 }], DROP.open - 30, 460),
    go('.dce-sheen-band', [{ transform: 'translate3d(-160%, 0, 0) skewX(-16deg)' }, { transform: 'translate3d(330%, 0, 0) skewX(-16deg)' }], DROP.opened - 60, 620),
  ];
}
/** A puff of gold where a scroll lands. Read once, at that moment. */
function puff(el: Element | null): void {
  if (!el?.isConnected || !canPlayDefs()) return;
  const r = el.getBoundingClientRect(), p = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  playDef('discover-arrive', { source: p, target: p, cursor: p }, { intensity: 0.8 });
}

/** The openings already played: a Peek and back shows the scrolls open. */
const played = new Set<string>();

export interface StoryScrollsProps {
  title: string; cards: readonly CardView[]; captions: readonly ReactNode[]; adventures: readonly string[];
  occasion: string; speed: number; pingKeyOf: (i: number) => string; onPick: (i: number) => void;
}
let warmed = false;
/** The paintings and the sounds, decoded before the scrolls fall. */
export function warmStoryScrolls(): void {
  if (warmed || typeof Image === 'undefined') return;
  warmed = true;
  const legends = useGame.getState().run.story?.offers.map((o) => artFor(STORY_ADVENTURE_INDEX[o.adventure]?.legend) ?? paper) ?? [];
  for (const src of [rodTop, rodBottom, paper, seal, ...legends]) { const i = new Image(); i.src = src; void i.decode?.().catch(() => undefined); }
  sfx.warmStoryScroll();
  warmScrollEnergy();
}
export function StoryScrolls({ title, cards, captions, adventures, occasion, speed, pingKeyOf, onPick }: StoryScrollsProps): JSX.Element {
  const root = useRef<HTMLDivElement | null>(null);
  const opening = useRef<{ skip: () => void } | null>(null);
  const swallow = useRef(false), picked = useRef(false);

  useLayoutEffect(() => {
    const el = root.current;
    picked.current = false;
    if (!el || played.has(occasion) || prefersReducedMotion()) return undefined;
    const all: (Animation | null)[] = [], timers: ReturnType<typeof setTimeout>[] = [];
    const scrolls = [...el.querySelectorAll('.story-scroll')];
    scrolls.forEach((s, i) => {
      const w = i * STEP;
      all.push(run(s.querySelector('.sc-fall'), (t) => { const f = arriveAt(t); return { opacity: f.al, translate: `0 calc(${f.y.toFixed(3)} * var(--u))`, scale: f.s.toFixed(4) }; }, 0, DROP.rest, w, speed, 'backwards'));
      all.push(...cover(s, (t) => middle(openAt(t)), 0, DROP.end, w, speed, 'backwards'), ...unseal(s, w, speed));
      [...s.querySelectorAll('.sc-ink')].forEach((k, n) => all.push((k as HTMLElement).animate([{ opacity: 0, translate: '0 6px' }, { opacity: 1, translate: '0 0' }], { duration: 260 / speed, delay: (w + DROP.ink + n * 110) / speed, easing: 'ease-out', fill: 'backwards' })));
      timers.push(setTimeout(() => puff(s.querySelector('.sc-seal')), (w + DROP.land) / speed));
    });
    const sound: SfxHandle | null = sfx.storyScroll(openMix(scrolls.length), speed);
    const done = (): void => { opening.current = null; played.add(occasion); if (played.size > 40) played.delete(played.values().next().value as string); };
    const stop = (): void => { for (const t of timers) clearTimeout(t); for (const a of all) a?.cancel(); };
    timers.push(setTimeout(done, ((scrolls.length - 1) * STEP + DROP.end) / speed));
    opening.current = { skip: () => { stop(); sound?.stop(); done(); } };
    return () => { if (opening.current) { stop(); sound?.stop(); opening.current = null; } };
  }, [occasion, speed]);

  const pick = (i: number): void => {
    if (swallow.current) { swallow.current = false; return; }
    if (picked.current) return;
    picked.current = true;
    if (root.current) sendOff(root.current, i, speed);
    onPick(i);
  };
  return (
    <div ref={root} className="discover-ov disc-look story-ov" role="dialog" aria-label={title}
      // a press while they open shows them open; it never picks
      onPointerDownCapture={() => { swallow.current = opening.current !== null; opening.current?.skip(); }}>
      <div className="disc-panel">
        <OfferBanner title={title} />
        <div className="disc-cards">
          {cards.map((card, i) => (
            <div className="disc-slot story-scroll" data-pick-sfx key={adventures[i]} data-ping={pingKeyOf(i)} role="button" tabIndex={0} aria-label={card.name}
              onClick={() => pick(i)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); swallow.current = false; pick(i); } }}>
              <div className="sc-fall">
                <div className="sc-win"><div className="sc-win2"><div className="sc-sheet">
                  <img className="sc-paper" src={paper} alt="" draggable={false} />
                  {/* who Fable becomes, painted into the foot of the scroll (owner pick 2026-12-27) */}
                  <div className="sc-scene"><img src={artFor(card.cardId)} alt="" draggable={false} decoding="sync" /></div>
                  <div className="sc-body">
                    {/* never seen: the painting's hover, which opens the minion's full card */}
                    <div className="sc-legend"><Card card={card} mine suppressPop /></div>
                    {captions[i]}
                    {touchUi().small && <OfferEye card={card} />}
                  </div>
                  <span className="dce-sheen" aria-hidden="true"><span className="dce-sheen-band" /></span>
                </div></div></div>
                <span className="sc-spill" aria-hidden="true" />
                <div className="sc-high"><img className="sc-rod-top" src={rodTop} alt="" draggable={false} /></div>
                <div className="sc-low"><img className="sc-rod-bottom" src={rodBottom} alt="" draggable={false} /></div>
                <span className="sc-burst" aria-hidden="true" />
                <img className="sc-seal" src={seal} alt="" draggable={false} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** The mouse is still where the scroll was, over the Shop: nothing under it opens a hover card on top of Fable until it moves. */
function stayStill(ms: number): void {
  const el = document.createElement('div'), off = (): void => el.remove();
  let x = NaN, y = NaN;
  el.className = 'sc-still';
  el.addEventListener('pointermove', (e) => { if (Number.isNaN(x)) { x = e.clientX; y = e.clientY; } else if (Math.hypot(e.clientX - x, e.clientY - y) > 12) off(); });
  el.addEventListener('pointerdown', off);
  stageHost().appendChild(el);
  setTimeout(off, ms);
}
/** The pick itself has already happened; a copy of the three scrolls plays it out over the board. */
function sendOff(from: HTMLElement, chosen: number, speed: number): void {
  if (prefersReducedMotion()) return;
  const ghost = from.cloneNode(true) as HTMLElement;
  ghost.classList.add('sc-ghost');
  for (const a of ['role', 'aria-label']) ghost.removeAttribute(a);
  ghost.setAttribute('aria-hidden', 'true'); ghost.inert = true;
  ghost.querySelectorAll('[data-ping]').forEach((n) => n.removeAttribute('data-ping'));
  const dim = document.createElement('div');
  dim.className = 'sc-dim'; ghost.prepend(dim);
  stageHost().appendChild(ghost);
  const fade = (el: Element | null, ms: number, wait = 0): void => { (el as HTMLElement | null)?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms / speed, delay: wait / speed, fill: 'both', easing: 'ease-out' }); };
  fade(dim, 420); fade(ghost.querySelector('.disc-ornate'), 200);
  const uid = useGame.getState().run.board.find((c) => c.cardId === 'pip')?.uid;
  const fable = uid === undefined ? null : document.querySelector<HTMLElement>(`[data-zone="warband"] .card[data-uid="${uid}"]`);
  const shut = (t: number): number => { const u = Math.min(1, t / PICK.rolled); return 1 - u * u * (3 - 2 * u); };
  [...ghost.querySelectorAll('.story-scroll')].forEach((s, i) => {
    if (i !== chosen) {
      cover(s, (t) => middle(shut(t)), 0, PICK.rolled, 0, speed, 'both');
      (s.querySelector('.sc-fall') as HTMLElement).animate([{ opacity: 1, translate: '0 0' }, { opacity: 0, translate: '0 14px' }], { duration: 220 / speed, delay: 170 / speed, fill: 'both', easing: 'ease-in' });
      return;
    }
    (s as HTMLElement).style.zIndex = '2';
    const paperBox = s.querySelector('.sc-win')!.getBoundingClientRect();
    // the seal and the lower rod go first, then the edge climbs, and the top rod is last
    fade(s.querySelector('.sc-low'), 170, PICK.burn - 60); fade(s.querySelector('.sc-high'), 130, PICK.burnt - 90);
    cover(s, (t) => [0, 1 - leftAt(t)], 0, PICK.burnt, 0, speed, 'both');
    playScrollEnergy(paperBox, fable, speed);
  });
  if (!touchUi().on) stayStill(PICK.end / speed);
  sfx.storyScroll(pickMix(), speed);
  // he swells as the light goes in, and settles
  setTimeout(() => moveCard(fable, [{ scale: '1' }, { scale: '1.07', offset: 0.55 }, { scale: '1.12', offset: 0.68 }, { scale: '0.98', offset: 0.86 }, { scale: '1' }], 800, speed), (PICK.land - 500) / speed);
  setTimeout(() => ghost.remove(), (PICK.burnt + 80) / speed);
}
