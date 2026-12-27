/**
 * FABLE'S ADVENTURES, AS SCROLLS (owner 2026-12-27: "Make a bespoke animation and look for them so they look kinda like scrolls and then keep the
 * mouseover for the minion"). Three painted scrolls fall in rolled up, each held by its adventure's own wax seal; the seal flares, the scroll unrolls
 * and the ink comes up. Pick one and it burns away into light that streams into Fable (R-FX-STORY-SCROLL-01).
 *
 * PERF: painted pictures and compositor-only moves (transform, opacity). The paper is uncovered by two opposite moves, never by a changing height.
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
import { DROP, fallAt, openAt, PICK, STEP } from './scrollTimes';
import { openMix, pickMix } from './storyScrollMix';
import rodTop from './art/rod_top.webp';
import rodBottom from './art/rod_bottom.webp';
import paper from './art/paper.webp';
import './storyScroll.css';

const SEALS = import.meta.glob('./art/seal_*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const sealArt = (adventure: string): string | undefined => SEALS[`./art/seal_${adventure}.webp`];

const FRAMES = 40;
type At = (t: number) => Keyframe;
/** `at` from `from` to `to` ms, as frames the compositor runs alone. */
function run(el: Element | null, at: At, from: number, to: number, wait: number, speed: number, fill: FillMode): Animation | null {
  if (!el || typeof (el as HTMLElement).animate !== 'function') return null;
  const frames = Array.from({ length: FRAMES + 1 }, (_, i) => at(from + ((to - from) * i) / FRAMES));
  return (el as HTMLElement).animate(frames, { duration: (to - from) / speed, delay: (wait + from) / speed, easing: 'linear', fill });
}
const pct = (v: number): string => `0 ${(v * 100).toFixed(3)}%`;
/** The paper `open` (0 to 1) uncovered: the window goes up, the sheet inside it stays, the lower rod hangs on the window's edge. */
function unroll(scroll: Element, open: (t: number) => number, from: number, to: number, wait: number, speed: number, fill: FillMode): (Animation | null)[] {
  return [
    run(scroll.querySelector('.sc-win'), (t) => ({ translate: pct(open(t) - 1) }), from, to, wait, speed, fill),
    run(scroll.querySelector('.sc-sheet'), (t) => ({ translate: pct(1 - open(t)) }), from, to, wait, speed, fill),
    run(scroll.querySelector('.sc-low'), (t) => ({ translate: pct(open(t) - 1) }), from, to, wait, speed, fill),
    // the rolled paper on the lower rod is thicker while there is still some on it
    run(scroll.querySelector('.sc-rod-bottom'), (t) => ({ scale: `1 ${(1 + 0.22 * (1 - open(t))).toFixed(4)}` }), from, to, wait, speed, fill),
  ];
}
const flare = (scroll: Element, wait: number, speed: number): (Animation | null)[] => {
  const o: KeyframeAnimationOptions = { duration: 300 / speed, delay: wait / speed, easing: 'ease-out' };
  return [
    (scroll.querySelector('.sc-seal') as HTMLElement | null)?.animate([{ scale: '1' }, { scale: '0.88', offset: 0.22 }, { scale: '1.16', offset: 0.55 }, { scale: '1' }], o) ?? null,
    (scroll.querySelector('.sc-glow') as HTMLElement | null)?.animate([{ opacity: 0 }, { opacity: 1, offset: 0.4 }, { opacity: 0 }], { ...o, duration: 520 / speed }) ?? null,
  ];
};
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
  for (const src of [rodTop, rodBottom, paper, ...Object.values(SEALS), ...legends]) { const i = new Image(); i.src = src; void i.decode?.().catch(() => undefined); }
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
      all.push(run(s.querySelector('.sc-fall'), (t) => { const f = fallAt(t); return { translate: `0 calc(${f.y.toFixed(3)} * var(--sc-roll))`, rotate: `${((i - 1 || 0.5) * f.rot).toFixed(3)}deg` }; }, 0, 700, w, speed, 'backwards'));
      all.push(...unroll(s, openAt, 0, DROP.end, w, speed, 'backwards'), ...flare(s, w + DROP.seal, speed));
      [...s.querySelectorAll('.sc-ink')].forEach((k, n) => all.push((k as HTMLElement).animate([{ opacity: 0, translate: '0 6px' }, { opacity: 1, translate: '0 0' }], { duration: 260 / speed, delay: (w + DROP.open + 130 + n * 95) / speed, easing: 'ease-out', fill: 'backwards' })));
      timers.push(setTimeout(() => puff(s.querySelector('.sc-rod-top')), (w + DROP.land) / speed));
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
                <div className="sc-win"><div className="sc-sheet">
                  <img className="sc-paper" src={paper} alt="" draggable={false} />
                  {/* the end of the tale: who Fable becomes, painted into the foot of the scroll (owner pick 2026-12-27) */}
                  <div className="sc-ink sc-scene"><img src={artFor(card.cardId)} alt="" draggable={false} decoding="sync" /></div>
                  <div className="sc-body">
                    {/* never seen: the painting's hover, which opens the minion's full card */}
                    <div className="sc-legend"><Card card={card} mine suppressPop /></div>
                    {captions[i]}
                    {touchUi().small && <OfferEye card={card} />}
                  </div>
                </div></div>
                <img className="sc-rod-top" src={rodTop} alt="" draggable={false} />
                <div className="sc-low">
                  <img className="sc-rod-bottom" src={rodBottom} alt="" draggable={false} />
                  <span className="sc-glow" aria-hidden="true" />
                  <img className="sc-seal" src={sealArt(adventures[i]!)} alt="" draggable={false} />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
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
      unroll(s, shut, 0, PICK.rolled, 0, speed, 'both');
      (s.querySelector('.sc-fall') as HTMLElement).animate([{ opacity: 1, translate: '0 0' }, { opacity: 0, translate: `0 40px` }], { duration: 220 / speed, delay: 170 / speed, fill: 'both', easing: 'ease-in' });
      return;
    }
    (s as HTMLElement).style.zIndex = '2';
    const paperBox = s.querySelector('.sc-win')!.getBoundingClientRect();
    // the seal and the lower rod go first, then the edge climbs, and the top rod is last
    fade(s.querySelector('.sc-low'), 170, PICK.burn - 60); fade(s.querySelector('.sc-rod-top'), 130, PICK.burnt - 90);
    unroll(s, leftAt, 0, PICK.burnt, 0, speed, 'both');
    playScrollEnergy(paperBox, fable, speed);
  });
  sfx.storyScroll(pickMix(), speed);
  // he swells as the light goes in, and settles
  setTimeout(() => moveCard(fable, [{ scale: '1' }, { scale: '1.07', offset: 0.55 }, { scale: '1.12', offset: 0.68 }, { scale: '0.98', offset: 0.86 }, { scale: '1' }], 800, speed), (PICK.land - 500) / speed);
  setTimeout(() => ghost.remove(), (PICK.burnt + 80) / speed);
}
