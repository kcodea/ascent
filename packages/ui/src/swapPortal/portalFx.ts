/**
 * THROUGH THE PORTAL, playing it (R-FX-SWAP-PORTAL-01): Darah's Swap and the Displacement spell. The picture is `portalDraw.ts`.
 *
 * The run has already traded the two minions when this is asked, so each card on screen is the NEW one in its place. It is hidden until it
 * comes out; the one that goes in is the other place's card, which is the same minion. Numbers and clicks never wait: the cards are only
 * unseen, and only for `PORTAL.land`.
 */
import { Container } from 'pixi.js';
import { FireLayer } from '../felFire/fireMesh';
import { moveCard } from '../felFire/fireStage';
import { pixiFx } from '../pixiFx';
import { cardCentre, cardReady, frameBox } from '../shardStream/cardCut';
import { PIC_H, PIC_W, PIC_X, PIC_Y } from '../shardStream/shardDraw';
import { sfx, type SfxHandle } from '../sfx';
import { canSpellEdge } from '../spellEdge/spellEdgeFx';
import type { Pt } from '../lanternCast/lanternDraw';
import { paintWhole } from './portalCard';
import { drawCrossing, drawGate, drawRim, flashOf, landScale, newPose, oldPose, PORTAL, PORTAL_FUEL, type PortalLook, portalAt, seedOf, UNIT } from './portalDraw';
import { loadPortal, PictureMesh, portalSource } from './portalMesh';
import holyUrl from './portalHoly.webp';
import riftUrl from './portalRift.webp';

const URLS: Record<PortalLook, string> = { rift: riftUrl, holy: holyUrl };
/** A card's picture in picture units, and its middle from the card's. */
const K = UNIT / 190, W = PIC_W * K, H = PIC_H * K, OX = PIC_X * K, OY = PIC_Y * K;
const SETTLE_MS = 260;

class Stage {
  readonly low = new FireLayer(PORTAL_FUEL);
  readonly rim = new FireLayer(PORTAL_FUEL, 200);
  readonly top = new FireLayer(PORTAL_FUEL);
  readonly gates = [new PictureMesh(), new PictureMesh()] as const;
  readonly cards = [new PictureMesh(), new PictureMesh()] as const;
  private readonly underBox = new Container();
  private readonly overBox = new Container();
  private offs: (() => void)[] = [];
  constructor() {
    this.underBox.addChild(this.low.mesh, ...this.gates.map((g) => g.mesh), this.rim.mesh);
    this.overBox.addChild(...this.cards.map((c) => c.mesh), this.top.mesh);
  }
  mount(scale: number): void {
    this.underBox.scale.set(scale); this.overBox.scale.set(scale);
    this.offs = [pixiFx.mountLayer(this.underBox, 'under'), pixiFx.mountLayer(this.overBox)];
  }
  release(): void {
    for (const off of this.offs) off();
    this.offs = [];
    this.low.clear(); this.rim.clear(); this.top.clear();
    for (const m of [...this.gates, ...this.cards]) m.hide();
  }
}
let kept: Stage | null = null;
interface Play { end: () => void }
const live = new Set<Play>();
export const swapsLive = (): number => live.size;

const settle = (): Keyframe[] => Array.from({ length: 33 }, (_, i) => ({ scale: i === 32 ? '1' : landScale((SETTLE_MS * i) / 32).toFixed(4) }));

/** Trade them on screen. `board` and `shop`: the cards now standing in the two places. True when it is drawn. */
export function playSwap(board: HTMLElement, shop: HTMLElement, look: PortalLook): boolean {
  if (!canSpellEdge()) return false;
  for (const p of [...live]) p.end(); // one at a time: a second Swap starts from finished cards
  const els = [board, shop] as const, boxes = els.map((el) => frameBox(el)), [a, b] = boxes;
  if (!a || !b || !els.every(cardReady)) return false;
  const pictures = els.map((el) => paintWhole(el));
  if (!pictures[0] || !pictures[1]) return false;
  const scale = a.w / UNIT, places = [a, b].map((f): Pt => { const c = cardCentre(f); return { x: c.x / scale, y: c.y / scale }; }) as [Pt, Pt];
  const stage = kept ?? new Stage(), c = seedOf(look), tint = flashOf(look), url = URLS[look];
  kept = null;
  stage.mount(scale);
  stage.cards.forEach((m, i) => m.setCard(pictures[i]!, pixiFx.renderer));
  void loadPortal(url, pixiFx.renderer);
  for (const el of els) el.setAttribute('data-swapping', '');
  let t = 0, over = false, shown = false, sound: SfxHandle | null = null;
  const show = (): void => { if (shown) return; shown = true; for (const el of els) el.removeAttribute('data-swapping'); };
  const play: Play = {
    end: () => {
      if (over) return;
      over = true;
      clearTimeout(wall); stop(); live.delete(play); show();
      stage.release();
      if (kept) { for (const m of [...stage.cards, ...stage.gates]) m.destroy(); } else kept = stage;
    },
  };
  const wall = setTimeout(() => { sound?.stop(); play.end(); }, 3000); // a hidden tab stops the frame clock
  const step = (ms: number): void => {
    t += ms;
    if (t >= PORTAL.end) { play.end(); return; }
    if (t >= PORTAL.land && !shown) { show(); for (const el of els) if (el.isConnected) moveCard(el, settle(), SETTLE_MS, 1); }
    for (const l of [stage.low, stage.rim, stage.top]) l.buf.reset();
    places.forEach((p, i) => {
      drawGate(stage.low.buf, t, i, p, c); drawRim(stage.rim.buf, t, i, p, c);
      const g = portalAt(t, i), m = stage.gates[i]!;
      m.lend(portalSource(url));
      if (portalSource(url)) m.put(p.x, p.y, 112, 140, { s: g.a, rot: g.rot, twist: 0, pinch: 0, flash: 0, al: 0.95 * Math.min(1, g.a) }, tint.in); else m.hide();
      // Card 0 is the one now on the board: it went in at the Shop and comes out on the board.
      const going = oldPose(t), card = stage.cards[i]!, at = going ? places[1 - i]! : p, pose = going ?? (shown ? null : newPose(t));
      card.put(at.x + OX, at.y + OY, W, H, pose, going ? tint.in : tint.out);
    });
    drawCrossing(stage.top.buf, t, places, c);
    for (const l of [stage.low, stage.rim, stage.top]) l.commit();
  };
  step(0); // in place before the cards behind it are gone
  const stop = pixiFx.addUpdater((dt) => step(dt / Math.max(0.01, pixiFx.getTimeScale())));
  live.add(play);
  sound = sfx.swapPortal();
  return true;
}
/** End it now: the Shop closing, a reset, the hard stop. */
export function clearSwaps(): void { for (const p of [...live]) p.end(); }

let warmed = false;
/** WARM-UP, once at boot (`Game.tsx`): the scene built, its shaders linked, both portals on the GPU, its sounds decoded. */
export function warmSwapPortal(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  pixiFx.onRendererReady((renderer, slot) => {
    if (slot === 'above') return;
    setTimeout(() => {
      kept ??= new Stage();
      if (slot === 'under') { kept.low.link(renderer); kept.gates[0].link(renderer); for (const u of Object.values(URLS)) void loadPortal(u, renderer); }
      else { kept.top.link(renderer); kept.cards[0].link(renderer); }
    }, 0);
  });
  sfx.warmSwapPortal();
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearSwaps); });
}

// DEV / perf bench: how many are on screen. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  (window as unknown as { __swapsLive?: () => number }).__swapsLive = swapsLive;
}
